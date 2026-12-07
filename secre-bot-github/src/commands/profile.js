import { EmbedBuilder, SlashCommandBuilder } from "discord.js";
import { pool } from "../db/client.js";
import { xpForNextLevel } from "../utils/leveling.js";

export const data = new SlashCommandBuilder()
  .setName("profile")
  .setDescription("View a member's leveling profile")
  .addUserOption((option) => option.setName("user").setDescription("Member"));

export async function execute(interaction) {
  const user = interaction.options.getUser("user") || interaction.user;
  const result = await pool.query(
    "SELECT xp, level, messages FROM users WHERE guild_id = $1 AND user_id = $2",
    [interaction.guildId, user.id],
  );
  const row = result.rows[0] || { xp: 0, level: 0, messages: 0 };
  const embed = new EmbedBuilder()
    .setTitle(`${user.username}'s Profile`)
    .addFields(
      { name: "Level", value: String(row.level), inline: true },
      { name: "XP", value: `${row.xp}/${xpForNextLevel(row.level)}`, inline: true },
      { name: "Messages", value: String(row.messages), inline: true },
    );
  await interaction.reply({ embeds: [embed] });
}
