import {
  ChannelType,
  PermissionFlagsBits,
  SlashCommandBuilder,
} from "discord.js";
import { pool } from "../db/client.js";

export const data = new SlashCommandBuilder()
  .setName("ticket")
  .setDescription("Create or close a support ticket")
  .addSubcommand((sub) => sub.setName("open").setDescription("Open a ticket"))
  .addSubcommand((sub) => sub.setName("close").setDescription("Close this ticket"));

export async function execute(interaction) {
  if (interaction.options.getSubcommand() === "close") {
    if (!interaction.channel.name.startsWith("ticket-")) {
      return interaction.reply({ content: "Run this command inside a ticket channel.", ephemeral: true });
    }
    await interaction.reply("Closing this ticket...");
    return setTimeout(() => interaction.channel.delete("Ticket closed").catch(() => {}), 2000);
  }

  const settings = await pool.query(
    "SELECT ticket_category_id FROM guild_settings WHERE guild_id = $1",
    [interaction.guildId],
  );
  const categoryId = settings.rows[0]?.ticket_category_id;
  const channel = await interaction.guild.channels.create({
    name: `ticket-${interaction.user.username}`.toLowerCase().replace(/[^a-z0-9-]/g, "-").slice(0, 90),
    type: ChannelType.GuildText,
    parent: categoryId || null,
    permissionOverwrites: [
      { id: interaction.guild.roles.everyone, deny: [PermissionFlagsBits.ViewChannel] },
      { id: interaction.user.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages] },
      { id: interaction.client.user.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages] },
    ],
  });
  await interaction.reply({ content: `Ticket created: ${channel}`, ephemeral: true });
}
