import { EmbedBuilder, SlashCommandBuilder } from "discord.js";
import { pool } from "../db/client.js";

export const data = new SlashCommandBuilder()
  .setName("leaderboard")
  .setDescription("Show the server XP leaderboard");

export async function execute(interaction) {
  const result = await pool.query(
    `SELECT user_id, level, xp FROM users
     WHERE guild_id = $1
     ORDER BY level DESC, xp DESC
     LIMIT 10`,
    [interaction.guildId],
  );
  if (!result.rows.length) {
    return interaction.reply("No activity yet.");
  }
  const lines = await Promise.all(result.rows.map(async (row, index) => {
    const user = await interaction.client.users.fetch(row.user_id).catch(() => null);
    return `**${index + 1}.** ${user?.tag || "Unknown"} — Level ${row.level} (${row.xp} XP)`;
  }));
  const embed = new EmbedBuilder().setTitle("XP Leaderboard").setDescription(lines.join("\n"));
  await interaction.reply({ embeds: [embed] });
}
