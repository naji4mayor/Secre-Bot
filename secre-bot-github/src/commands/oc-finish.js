import { SlashCommandBuilder } from "discord.js";
import { finishCharacter } from "./oc.js";

export const data = new SlashCommandBuilder()
  .setName("oc-finish")
  .setDescription("Save your completed OC");

export async function execute(interaction) {
  return finishCharacter(interaction);
}
