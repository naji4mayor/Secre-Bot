import {
  ChannelType,
  PermissionFlagsBits,
  SlashCommandBuilder,
} from "discord.js";
import { pool } from "../db/client.js";

export const data = new SlashCommandBuilder()
  .setName("setup")
  .setDescription("Configure Secre Bot")
  .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
  .addSubcommand((sub) =>
    sub.setName("welcome").setDescription("Set the welcome channel")
      .addChannelOption((option) => option.setName("channel").setDescription("Channel").addChannelTypes(ChannelType.GuildText).setRequired(true)))
  .addSubcommand((sub) =>
    sub.setName("logs").setDescription("Set the server log channel")
      .addChannelOption((option) => option.setName("channel").setDescription("Channel").addChannelTypes(ChannelType.GuildText).setRequired(true)))
  .addSubcommand((sub) =>
    sub.setName("tickets").setDescription("Set the ticket category")
      .addChannelOption((option) => option.setName("category").setDescription("Category").addChannelTypes(ChannelType.GuildCategory).setRequired(true)));

export async function execute(interaction) {
  const subcommand = interaction.options.getSubcommand();
  const channel = subcommand === "tickets"
    ? interaction.options.getChannel("category")
    : interaction.options.getChannel("channel");

  const column = subcommand === "welcome"
    ? "welcome_channel_id"
    : subcommand === "logs"
      ? "log_channel_id"
      : "ticket_category_id";

  await pool.query(
    `INSERT INTO guild_settings (guild_id, ${column})
     VALUES ($1, $2)
     ON CONFLICT (guild_id)
     DO UPDATE SET ${column} = EXCLUDED.${column}, updated_at = NOW()`,
    [interaction.guildId, channel.id],
  );
  await interaction.reply({ content: `Configured **${subcommand}** as ${channel}.`, ephemeral: true });
}
