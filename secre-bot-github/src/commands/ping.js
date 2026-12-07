import { SlashCommandBuilder } from "discord.js";

export const data = new SlashCommandBuilder()
  .setName("ping")
  .setDescription("Check bot latency");

export async function execute(interaction) {
  const sent = await interaction.reply({ content: "Pinging...", withResponse: true });
  await interaction.editReply(
    `Pong! API: ${interaction.client.ws.ping}ms | Round-trip: ${sent.resource.message.createdTimestamp - interaction.createdTimestamp}ms`,
  );
}
