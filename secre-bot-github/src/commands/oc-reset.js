import { SlashCommandBuilder } from "discord.js";
import { resetSpin } from "./oc.js";

export const data = new SlashCommandBuilder()
  .setName("oc-reset")
  .setDescription("Admin: reset another member's active OC spin")
  .addUserOption((option) =>
    option.setName("user").setDescription("Member whose active spin to reset").setRequired(true));

export async function execute(interaction) {
  return resetSpin(interaction);
}
