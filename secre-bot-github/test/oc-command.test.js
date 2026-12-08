import test from "node:test";
import assert from "node:assert/strict";
import { PermissionFlagsBits } from "discord.js";
import { execute, reroll, spin } from "../src/commands/oc.js";
import { pool } from "../src/db/client.js";

function createInteraction(subcommand) {
  const replies = [];
  return {
    guildId: "guild",
    user: { id: "user" },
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
    /\/oc finish/,
  );

  const finalReroll = createInteraction("reroll");
  await execute(finalReroll);
  assert.equal(finalReroll.replies[0].ephemeral, undefined);
  assert.equal(draft.draft_data._rollCounts.combat, 2);

  const finish = createInteraction("finish");
  await execute(finish);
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
  await execute(unauthorized);
  assert.equal(unauthorized.replies[0].ephemeral, undefined);
  assert.match(unauthorized.replies[0].content, /Only server administrators/);
  assert.equal(queryValues, undefined);

  const administrator = createResetInteraction(true);
  await execute(administrator);
  assert.deepEqual(queryValues, ["guild", "target-user"]);
  assert.equal(administrator.replies[0].ephemeral, undefined);
  assert.match(administrator.replies[0].content, /active OC spin to Race/);
  assert.match(administrator.replies[0].content, /Saved characters and daily creation count are unchanged/);

  activeDraft = false;
  const noDraft = createResetInteraction(true);
  await execute(noDraft);
  assert.match(noDraft.replies[0].content, /does not have an active OC spin/);
});
