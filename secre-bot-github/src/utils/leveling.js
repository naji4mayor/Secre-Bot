export function xpForNextLevel(level) {
  return 100 + level * 75;
}

export async function awardMessageXp(pool, guildId, userId) {
  const result = await pool.query(
    `INSERT INTO users (guild_id, user_id, xp, level, messages)
     VALUES ($1, $2, 25, 0, 1)
     ON CONFLICT (guild_id, user_id)
     DO UPDATE SET xp = users.xp + 25, messages = users.messages + 1
     RETURNING xp, level`,
    [guildId, userId],
  );

  let { xp, level } = result.rows[0];
  let leveledUp = false;
  let needed = xpForNextLevel(level);

  while (xp >= needed) {
    xp -= needed;
    level += 1;
    leveledUp = true;
    needed = xpForNextLevel(level);
  }

  if (leveledUp) {
    await pool.query(
      "UPDATE users SET xp = $3, level = $4 WHERE guild_id = $1 AND user_id = $2",
      [guildId, userId, xp, level],
    );
  }

  return { leveledUp, level };
}
