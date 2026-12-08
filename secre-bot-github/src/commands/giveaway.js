import { PermissionFlagsBits, SlashCommandBuilder } from "discord.js";
import {
  createGiveaway,
  endGiveaway,
  rerollGiveaway,
} from "../utils/giveaways.js";

export const data = new SlashCommandBuilder()
  .setName("giveaway")
  .setDescription("Host and manage server giveaways")
  .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
  .addSubcommand((subcommand) =>
    subcommand.setName("create").setDescription("Create a giveaway")
      .addStringOption((option) =>
        option.setName("prize").setDescription("What members can win").setMaxLength(256).setRequired(true))
      .addIntegerOption((option) =>
        option.setName("duration_minutes").setDescription("How long the giveaway runs")
          .setMinValue(1).setMaxValue(10080).setRequired(true))
      .addIntegerOption((option) =>
        option.setName("winners").setDescription("Number of winners")
          .setMinValue(1).setMaxValue(20).setRequired(true)))
  .addSubcommand((subcommand) =>
    subcommand.setName("end").setDescription("End a giveaway early")
      .addStringOption((option) =>
        option.setName("message_id").setDescription("Giveaway message ID").setRequired(true)))
  .addSubcommand((subcommand) =>
    subcommand.setName("reroll").setDescription("Draw a new winner for an ended giveaway")
      .addStringOption((option) =>
        option.setName("message_id").setDescription("Giveaway message ID").setRequired(true)));

export async function execute(interaction) {
  if (!interaction.inGuild()) {
    return interaction.reply({ content: "Use giveaway commands in a server." });
  }
  const subcommand = interaction.options.getSubcommand();
  if (subcommand === "create") {
    if (!interaction.channel?.isTextBased()) {
      return interaction.reply({ content: "Create giveaways in a server text channel." });
    }
    return createGiveaway(interaction);
  }

  const messageId = interaction.options.getString("message_id");
  if (subcommand === "end") {
    return endGiveaway(interaction, messageId, interaction.client);
  }
  return rerollGiveaway(interaction, messageId, interaction.client);
}
