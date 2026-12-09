import test from "node:test";
import assert from "node:assert/strict";
import { data, execute, handleButton, handleModalSubmit } from "../src/commands/modapp.js";
import { pool } from "../src/db/client.js";

function createInteraction(overrides = {}) {
  return {
    guildId: "guild",
    user: { id: "member" },
    inGuild: () => true,
    options: {
      getSubcommand: () => "apply",
      getUser: () => null,
    },
    replies: [],
    async reply(payload) {
      this.replies.push(payload);
      return payload;
    },
    ...overrides,
  };
}

test("modapp command exposes application, review, and status actions", () => {
  const command = data.toJSON();
  assert.equal(command.name, "modapp");
  assert.deepEqual(command.options.map((option) => option.name), ["apply", "review", "status"]);
});

test("applying opens the fixed-question modal when there is no pending application", async (t) => {
  const originalQuery = pool.query;
  pool.query = async () => ({ rowCount: 0, rows: [] });
  t.after(() => {
    pool.query = originalQuery;
  });

  const interaction = createInteraction({
    async showModal(modal) {
      this.modal = modal;
    },
  });
  await execute(interaction);
  assert.equal(interaction.modal.data.custom_id, "modapp:submit");
  assert.equal(interaction.modal.components.length, 5);
  assert.equal(interaction.modal.components[0].components[0].data.label, "What moderation experience do you have?");
  assert.ok(interaction.modal.components.every(
    (row) => row.components[0].data.label.length <= 45,
  ));
});

test("an existing pending application cannot be submitted again", async (t) => {
  const originalQuery = pool.query;
  pool.query = async () => ({ rowCount: 1, rows: [{ "?column?": 1 }] });
  t.after(() => {
    pool.query = originalQuery;
  });

  const interaction = createInteraction();
  await execute(interaction);
  assert.equal(interaction.replies[0].ephemeral, undefined);
  assert.match(interaction.replies[0].content, /already have a pending/);
});

test("modal submission persists all five answers", async (t) => {
  const originalQuery = pool.query;
  let inserted;
  pool.query = async (query, values) => {
    inserted = { query, values };
    return { rowCount: 1, rows: [{ id: "1" }] };
  };
  t.after(() => {
    pool.query = originalQuery;
  });

  const answers = {
    experience: "Some",
    motivation: "Help",
    availability: "Often",
    scenario: "De-escalate",
    additional: "No",
  };
  const interaction = createInteraction({
    fields: { getTextInputValue: (key) => answers[key] },
  });
  await handleModalSubmit(interaction);
  assert.deepEqual(inserted.values, ["guild", "member", answers]);
  assert.match(inserted.query, /ON CONFLICT/);
  assert.equal(interaction.replies[0].ephemeral, undefined);
  assert.match(interaction.replies[0].content, /submitted/);
});

test("only Manage Server members can decide applications", async (t) => {
  const originalQuery = pool.query;
  let queried = false;
  pool.query = async () => {
    queried = true;
    return { rowCount: 1, rows: [{ user_id: "applicant" }] };
  };
  t.after(() => {
    pool.query = originalQuery;
  });

  const interaction = createInteraction({
    customId: "modapp:approve:123",
    memberPermissions: { has: () => false },
  });
  await handleButton(interaction);
  assert.equal(queried, false);
  assert.equal(interaction.replies[0].ephemeral, undefined);
});

test("application decisions only update pending applications in the current server", async (t) => {
  const originalQuery = pool.query;
  let queryValues;
  pool.query = async (_query, values) => {
    queryValues = values;
    return { rowCount: 1, rows: [{ user_id: "applicant" }] };
  };
  t.after(() => {
    pool.query = originalQuery;
  });

  const interaction = createInteraction({
    customId: "modapp:approve:123",
    memberPermissions: { has: () => true },
    async update(payload) {
      this.updated = payload;
    },
  });
  await handleButton(interaction);
  assert.deepEqual(queryValues, ["approved", "member", "123", "guild"]);
  assert.match(interaction.updated.content, /was \*\*approved\*\*/);
  assert.equal(interaction.updated.components.length, 1);
});
