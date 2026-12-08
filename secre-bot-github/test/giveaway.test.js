import test from "node:test";
import assert from "node:assert/strict";
import { enterGiveaway } from "../src/utils/giveaways.js";
import { pool } from "../src/db/client.js";

function createInteraction() {
  return {
    guildId: "guild",
    user: { id: "member" },
    replies: [],
    async deferReply(options) {
      this.deferred = options;
    },
    async editReply(payload) {
      this.replies.push(payload);
      return payload;
    },
    async reply(payload) {
      this.replies.push(payload);
      return payload;
    },
  };
}

test("giveaway entries are unique and closed giveaways reject entries", async (t) => {
  const originalConnect = pool.connect;
  const entries = new Set();
  let closed = false;
  pool.connect = async () => ({
    async query(query, values) {
      if (query === "BEGIN" || query === "COMMIT" || query === "ROLLBACK") {
        return { rows: [] };
      }
      if (query.includes("SELECT ends_at, ended_at FROM giveaways")) {
        return {
          rows: [{
            ends_at: new Date(Date.now() + 60_000),
            ended_at: closed ? new Date() : null,
          }],
        };
      }
      if (query.startsWith("INSERT INTO giveaway_entries")) {
        const key = `${values[0]}:${values[1]}`;
        if (entries.has(key)) return { rows: [] };
        entries.add(key);
        return { rows: [{ user_id: values[1] }] };
      }
      throw new Error(`Unexpected database query: ${query}`);
    },
    release() {},
  });
  t.after(() => {
    pool.connect = originalConnect;
  });

  const firstEntry = createInteraction();
  await enterGiveaway(firstEntry, "message");
  assert.equal(firstEntry.replies[0].content, "You're entered in the giveaway!");
  assert.equal(firstEntry.deferred.ephemeral, true);

  const duplicateEntry = createInteraction();
  await enterGiveaway(duplicateEntry, "message");
  assert.equal(duplicateEntry.replies[0].content, "You're already entered in this giveaway.");
  assert.equal(entries.size, 1);

  closed = true;
  const lateEntry = createInteraction();
  await enterGiveaway(lateEntry, "message");
  assert.equal(lateEntry.replies[0].content, "This giveaway has ended.");
});
