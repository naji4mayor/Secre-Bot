import test from "node:test";
import assert from "node:assert/strict";
import { PermissionFlagsBits } from "discord.js";
import {
  deleteCharacter,
  execute,
  finishCharacter,
  reroll,
  resetCharacterLimit,
  resetSpin,
  spin,
  startCharacter,
} from "../src/commands/oc.js";
import { pool } from "../src/db/client.js";
import { getGrimoireSelectionChances } from "../src/oc/spins.js";

function createInteraction(subcommand, userId = "user") {
  const replies = [];
  return {
    guildId: "guild",
    user: { id: userId },
    options: { getSubcommand: () => subcommand },
    replies,
    updates: [],
    async reply(payload) {
      replies.push(payload);
      return payload;
    },
    async update(payload) {
      this.updates.push(payload);
      return payload;
    },
  };
}

test("OC spins are public and each category allows three rerolls", async (t) => {
  const originalQuery = pool.query;
  let draft;
  pool.query = async (query, values) => {
    if (query.includes("RETURNING spins_today")) {
      return { rows: [{ spins_today: 0 }] };
    }
    if (query.startsWith("INSERT INTO oc_drafts")) {
      draft = { stage: "race", stage_index: 0, draft_data: {} };
      return { rows: [] };
    }
    if (query.startsWith("SELECT stage, stage_index, draft_data FROM oc_drafts")) {
      return { rows: draft ? [{ ...draft }] : [] };
    }
    if (query.startsWith("UPDATE oc_drafts")) {
      draft = {
        stage: values[2],
        stage_index: values[3],
        draft_data: JSON.parse(values[4]),
      };
      return { rows: [] };
    }
    if (query.startsWith("UPDATE users")) return { rows: [] };
    throw new Error(`Unexpected database query: ${query}`);
  };
  t.after(() => {
    pool.query = originalQuery;
  });

  const start = createInteraction("start");
  await execute(start);
  assert.equal(start.replies[0].ephemeral, undefined);

  const firstSpin = createInteraction("spin");
  await execute(firstSpin);
  assert.equal(firstSpin.replies[0].ephemeral, undefined);
  assert.equal(draft.draft_data._rollCounts.race, 1);
  assert.equal(
    firstSpin.replies[0].components[0].toJSON().components[0].custom_id,
    "oc:reroll:user:race",
  );
  assert.equal(
    firstSpin.replies[0].components[0].toJSON().components[1].custom_id,
    "oc:next:user:race",
  );

  const buttonInteraction = createInteraction("button");
  await reroll(buttonInteraction, "race", true);
  assert.equal(buttonInteraction.updates.length, 1);
  assert.equal(buttonInteraction.replies.length, 0);
  assert.equal(draft.draft_data._rollCounts.race, 2);

  for (let rerollCount = 0; rerollCount < 2; rerollCount += 1) {
    const interaction = createInteraction("reroll");
    await execute(interaction);
    assert.equal(interaction.replies[0].ephemeral, undefined);
    assert.equal(draft.draft_data._rollCounts.race, rerollCount + 3);
  }

  const exhausted = createInteraction("reroll");
  await execute(exhausted);
  assert.equal(exhausted.replies[0].ephemeral, undefined);
  assert.match(exhausted.replies[0].content, /used all 3 rerolls/);
});

test("OC creation is limited to one character per day", async (t) => {
  const originalQuery = pool.query;
  let updateCount = 0;
  pool.query = async (query) => {
    if (query.includes("RETURNING spins_today")) {
      return { rows: [{ spins_today: 1 }] };
    }
    if (query.startsWith("UPDATE users")) {
      updateCount += 1;
      return { rows: [] };
    }
    if (query.startsWith("INSERT INTO oc_drafts")) {
      throw new Error("Draft should not be created after the daily limit");
    }
    throw new Error(`Unexpected database query: ${query}`);
  };
  t.after(() => {
    pool.query = originalQuery;
  });

  const profile = createInteraction("profile");
  await execute(profile);
  assert.match(
    profile.replies[0].embeds[0].toJSON().description,
    /0 of 1.*character creation/,
  );

  const start = createInteraction("start");
  await execute(start);
  assert.match(start.replies[0].content, /used today's OC spin/);
  assert.equal(updateCount, 0);
});

test("the final category can be rerolled before publicly finishing the character", async (t) => {
  const originalQuery = pool.query;
  let draft = {
    stage: "combat",
    stage_index: 4,
    draft_data: {
      race: "Human",
      raceRarity: "Common",
      raceRarityScore: 100,
      class: "Commoner",
      classRarity: "Common",
      classRarityScore: 100,
      kingdom: "Clover Kingdom",
      kingdomRarity: "Common",
      kingdomRarityScore: 100,
      grimoire: "Fire Grimoire 1",
      grimoireRarity: "Common",
      grimoireRarityScore: 100,
      _rollCounts: { race: 1, class: 1, kingdom: 1, grimoire: 1 },
    },
  };
  let insertedCharacter;
  pool.query = async (query, values) => {
    if (query.startsWith("SELECT") && query.includes("FROM oc_drafts")) {
      return { rows: [{ ...draft }] };
    }
    if (query.startsWith("UPDATE oc_drafts")) {
      draft = {
        stage: values[2],
        stage_index: values[3],
        draft_data: JSON.parse(values[4]),
      };
      return { rows: [] };
    }
    if (query.startsWith("INSERT INTO oc_characters")) {
      insertedCharacter = JSON.parse(values[11]);
      return { rows: [] };
    }
    if (query.startsWith("DELETE FROM oc_drafts")) {
      draft = null;
      return { rows: [] };
    }
    throw new Error(`Unexpected database query: ${query}`);
  };
  t.after(() => {
    pool.query = originalQuery;
  });

  const finalSpin = createInteraction("spin");
  await execute(finalSpin);
  assert.equal(finalSpin.replies[0].ephemeral, undefined);
  assert.equal(draft.stage_index, 5);
  assert.match(
    finalSpin.replies[0].embeds[0].toJSON().fields.find((field) => field.name === "Next step").value,
    /\/oc-finish/,
  );

  const finalReroll = createInteraction("reroll");
  await execute(finalReroll);
  assert.equal(finalReroll.replies[0].ephemeral, undefined);
  assert.equal(draft.draft_data._rollCounts.combat, 2);

  const finish = createInteraction("finish");
  await finishCharacter(finish);
  assert.equal(finish.replies[0].ephemeral, undefined);
  assert.equal(insertedCharacter._rollCounts, undefined);
  assert.equal(draft, null);
});

test("the Next Category button advances the active spin and rejects stale buttons", async (t) => {
  const originalQuery = pool.query;
  let draft = {
    stage: "class",
    stage_index: 1,
    draft_data: {
      race: "Human",
      raceRarity: "Common",
      raceRarityScore: 100,
      _rollCounts: { race: 1 },
    },
  };
  pool.query = async (query, values) => {
    if (query.startsWith("SELECT stage, stage_index, draft_data FROM oc_drafts")) {
      return { rows: [{ ...draft }] };
    }
    if (query.startsWith("UPDATE oc_drafts")) {
      draft = {
        stage: values[2],
        stage_index: values[3],
        draft_data: JSON.parse(values[4]),
      };
      return { rows: [] };
    }
    throw new Error(`Unexpected database query: ${query}`);
  };
  t.after(() => {
    pool.query = originalQuery;
  });

  const nextButton = createInteraction("button");
  await spin(nextButton, "race", true);
  assert.equal(nextButton.updates.length, 1);
  assert.equal(nextButton.replies.length, 0);
  assert.equal(draft.stage_index, 2);
  assert.equal(draft.draft_data._rollCounts.class, 1);
  assert.deepEqual(
    nextButton.updates[0].components[0].toJSON().components.map((button) => button.custom_id),
    ["oc:reroll:user:class", "oc:next:user:class"],
  );

  const staleButton = createInteraction("button");
  await spin(staleButton, "race", true);
  assert.equal(staleButton.updates.length, 0);
  assert.equal(staleButton.replies[0].ephemeral, undefined);
  assert.match(staleButton.replies[0].content, /button is outdated/);
});

test("Elf race advances directly to Kingdom and assigns Commoner", async (t) => {
  const originalQuery = pool.query;
  const originalRandom = Math.random;
  let draft = { stage: "race", stage_index: 0, draft_data: {} };
  pool.query = async (query, values) => {
    if (query.startsWith("SELECT stage, stage_index, draft_data FROM oc_drafts")) {
      return { rows: [{ ...draft }] };
    }
    if (query.startsWith("UPDATE oc_drafts")) {
      draft = {
        stage: values[2],
        stage_index: values[3],
        draft_data: JSON.parse(values[4]),
      };
      return { rows: [] };
    }
    throw new Error(`Unexpected database query: ${query}`);
  };
  Math.random = () => 0.96;
  t.after(() => {
    pool.query = originalQuery;
    Math.random = originalRandom;
  });

  const interaction = createInteraction("spin");
  await spin(interaction);

  assert.equal(draft.draft_data.race, "Elf");
  assert.equal(draft.draft_data.class, "Commoner");
  assert.equal(draft.stage, "kingdom");
  assert.equal(draft.stage_index, 1);
  assert.match(
    interaction.replies[0].embeds[0].toJSON().fields.find((field) => field.name === "Class").value,
    /Commoner.*skip Class Spin/,
  );
});

test("Family Spin sets Clover and advances directly to Grimoire", async (t) => {
  const originalQuery = pool.query;
  let draft = {
    stage: "family",
    stage_index: 2,
    draft_data: { race: "Human", class: "Royal" },
  };
  pool.query = async (query, values) => {
    if (query.startsWith("SELECT stage, stage_index, draft_data FROM oc_drafts")) {
      return { rows: [{ ...draft }] };
    }
    if (query.startsWith("UPDATE oc_drafts")) {
      draft = {
        stage: values[2],
        stage_index: values[3],
        draft_data: JSON.parse(values[4]),
      };
      return { rows: [] };
    }
    throw new Error(`Unexpected database query: ${query}`);
  };
  t.after(() => {
    pool.query = originalQuery;
  });

  const interaction = createInteraction("spin");
  await spin(interaction);

  assert.equal(draft.draft_data.kingdom, "Clover Kingdom");
  assert.equal(draft.stage, "grimoire");
  assert.equal(draft.stage_index, 3);
  assert.match(
    interaction.replies[0].embeds[0].toJSON().fields.find((field) => field.name === "Kingdom").value,
    /Clover Kingdom \(guaranteed\)/,
  );
});

test("the 5 Leaf Grimoire can only be claimed once", async (t) => {
  const originalQuery = pool.query;
  const originalRandom = Math.random;
  const draftData = {
    race: "Human",
    class: "Peasant",
    kingdom: "Clover Kingdom",
    _rollCounts: { race: 1, class: 1, kingdom: 1 },
  };
  const drafts = new Map([
    ["first-user", { stage: "grimoire", stage_index: 3, draft_data: draftData }],
    ["second-user", { stage: "grimoire", stage_index: 3, draft_data: draftData }],
  ]);
  const fiveLeafOptions = getGrimoireSelectionChances(
    "Clover Kingdom",
    undefined,
    "Peasant",
  );
  const fiveLeafIndex = fiveLeafOptions.findIndex((option) => option.name === "5 Leaf Grimoire");
  const fiveLeafStart = fiveLeafOptions
    .slice(0, fiveLeafIndex)
    .reduce((sum, option) => sum + option.chance, 0);
  Math.random = () => fiveLeafStart + fiveLeafOptions[fiveLeafIndex].chance / 2;
  let claimed = false;
  pool.query = async (query, values) => {
    if (query.startsWith("SELECT stage, stage_index, draft_data FROM oc_drafts")) {
      return { rows: [{ ...drafts.get(values[1]) }] };
    }
    if (query.startsWith("SELECT grimoire FROM unique_grimoire_claims")) {
      return { rows: claimed ? [{ grimoire: "5 Leaf Grimoire" }] : [] };
    }
    if (query.startsWith("INSERT INTO unique_grimoire_claims")) {
      if (claimed) return { rows: [] };
      claimed = true;
      return { rows: [{ grimoire: "5 Leaf Grimoire" }] };
    }
    if (query.startsWith("UPDATE oc_drafts")) {
      drafts.set(values[1], {
        stage: values[2],
        stage_index: values[3],
        draft_data: JSON.parse(values[4]),
      });
      return { rows: [] };
    }
    throw new Error(`Unexpected database query: ${query}`);
  };
  t.after(() => {
    pool.query = originalQuery;
    Math.random = originalRandom;
  });

  const firstSpin = createInteraction("spin", "first-user");
  await spin(firstSpin);
  assert.match(firstSpin.replies[0].embeds[0].toJSON().description, /5 Leaf Grimoire/);

  const secondSpin = createInteraction("spin", "second-user");
  await spin(secondSpin);
  assert.doesNotMatch(secondSpin.replies[0].embeds[0].toJSON().description, /5 Leaf Grimoire/);
  assert.equal(claimed, true);
});

test("only administrators can reset another user's active OC spin", async (t) => {
  const originalQuery = pool.query;
  let activeDraft = true;
  let queryValues;
  pool.query = async (query, values) => {
    assert.match(query, /^UPDATE oc_drafts/);
    queryValues = values;
    return { rows: activeDraft ? [{ user_id: values[1] }] : [] };
  };
  t.after(() => {
    pool.query = originalQuery;
  });

  const target = { id: "target-user", username: "Target", toString: () => "<@target-user>" };
  const createResetInteraction = (isAdmin) => ({
    guildId: "guild",
    user: { id: "admin-user" },
    memberPermissions: {
      has: (permission) => isAdmin && permission === PermissionFlagsBits.Administrator,
    },
    options: {
      getSubcommand: () => "reset",
      getUser: () => target,
    },
    replies: [],
    async reply(payload) {
      this.replies.push(payload);
      return payload;
    },
  });

  const unauthorized = createResetInteraction(false);
  await resetSpin(unauthorized);
  assert.equal(unauthorized.replies[0].ephemeral, undefined);
  assert.match(unauthorized.replies[0].content, /Only server administrators/);
  assert.equal(queryValues, undefined);

  const administrator = createResetInteraction(true);
  await resetSpin(administrator);
  assert.deepEqual(queryValues, ["guild", "target-user"]);
  assert.equal(administrator.replies[0].ephemeral, undefined);
  assert.match(administrator.replies[0].content, /active OC spin to Race/);
  assert.match(administrator.replies[0].content, /Saved characters and daily creation count are unchanged/);

  activeDraft = false;
  const noDraft = createResetInteraction(true);
  await resetSpin(noDraft);
  assert.match(noDraft.replies[0].content, /does not have an active OC spin/);
});

test("only administrators can delete one saved OC and duplicate names require an ID", async (t) => {
  const originalQuery = pool.query;
  let matches = [{ id: "42", name: "Asta Silva" }];
  const deletedIds = [];
  const queries = [];
  pool.query = async (query, values) => {
    queries.push(query);
    if (query.startsWith("SELECT id, name FROM oc_characters")) {
      return {
        rows: matches.filter((row) =>
          row.name === values[2] || row.id === values[2],
        ).slice(0, 2),
      };
    }
    if (query.startsWith("DELETE FROM oc_characters")) {
      deletedIds.push(values[2]);
      return { rows: [{ id: values[2] }] };
    }
    throw new Error(`Unexpected database query: ${query}`);
  };
  t.after(() => {
    pool.query = originalQuery;
  });

  const target = { id: "target-user", username: "Target", toString: () => "<@target-user>" };
  const createDeleteInteraction = (isAdmin, character) => ({
    guildId: "guild",
    user: { id: "admin-user" },
    memberPermissions: {
      has: (permission) => isAdmin && permission === PermissionFlagsBits.Administrator,
    },
    options: {
      getSubcommand: () => "delete",
      getUser: () => target,
      getString: () => character,
    },
    replies: [],
    async reply(payload) {
      this.replies.push(payload);
      return payload;
    },
  });

  const unauthorized = createDeleteInteraction(false, "Asta Silva");
  await deleteCharacter(unauthorized);
  assert.match(unauthorized.replies[0].content, /Only server administrators/);
  assert.equal(queries.length, 0);

  const administrator = createDeleteInteraction(true, "Asta Silva");
  await deleteCharacter(administrator);
  assert.deepEqual(deletedIds, ["42"]);
  assert.match(administrator.replies[0].content, /Deleted \*\*Asta Silva\*\*/);

  matches = [
    { id: "43", name: "Asta Silva" },
    { id: "44", name: "Asta Silva" },
  ];
  const duplicate = createDeleteInteraction(true, "Asta Silva");
  await deleteCharacter(duplicate);
  assert.match(duplicate.replies[0].content, /using one of these IDs: 43, 44/);
  assert.deepEqual(deletedIds, ["42"]);

  const byId = createDeleteInteraction(true, "44");
  await deleteCharacter(byId);
  assert.deepEqual(deletedIds, ["42", "44"]);
});

test("only administrators can bypass the daily limit, and bypass starts another OC", async (t) => {
  const originalQuery = pool.query;
  const queries = [];
  pool.query = async (query) => {
    queries.push(query);
    if (query.includes("RETURNING spins_today")) return { rows: [{ spins_today: 1 }] };
    if (query.startsWith("UPDATE users") || query.startsWith("INSERT INTO oc_drafts")) {
      return { rows: [] };
    }
    throw new Error(`Unexpected database query: ${query}`);
  };
  t.after(() => {
    pool.query = originalQuery;
  });

  const createBypassInteraction = (isAdmin) => ({
    guildId: "guild",
    user: { id: "admin-user" },
    memberPermissions: {
      has: (permission) => isAdmin && permission === PermissionFlagsBits.Administrator,
    },
    replies: [],
    async reply(payload) {
      this.replies.push(payload);
      return payload;
    },
  });

  const unauthorized = createBypassInteraction(false);
  await startCharacter(unauthorized, true);
  assert.match(unauthorized.replies[0].content, /Only server administrators/);
  assert.equal(queries.length, 0);

  const administrator = createBypassInteraction(true);
  await startCharacter(administrator, true);
  assert.equal(administrator.replies[0].embeds.length, 1);
  assert.equal(queries.length, 3);
});

test("only administrators can reset a member's daily character limit", async (t) => {
  const originalQuery = pool.query;
  let queryValues;
  pool.query = async (_query, values) => {
    queryValues = values;
    return { rows: [] };
  };
  t.after(() => {
    pool.query = originalQuery;
  });

  const target = { id: "target-user", username: "Target", toString: () => "<@target-user>" };
  const createResetInteraction = (isAdmin) => ({
    guildId: "guild",
    user: { id: "admin-user" },
    memberPermissions: {
      has: (permission) => isAdmin && permission === PermissionFlagsBits.Administrator,
    },
    options: { getUser: () => target },
    replies: [],
    async reply(payload) {
      this.replies.push(payload);
      return payload;
    },
  });

  const unauthorized = createResetInteraction(false);
  await resetCharacterLimit(unauthorized);
  assert.match(unauthorized.replies[0].content, /Only server administrators/);
  assert.equal(queryValues, undefined);

  const administrator = createResetInteraction(true);
  await resetCharacterLimit(administrator);
  assert.deepEqual(queryValues, ["guild", "target-user"]);
  assert.match(administrator.replies[0].content, /Reset <@target-user>'s daily OC creation limit/);
});
