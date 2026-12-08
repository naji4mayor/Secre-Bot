import { SlashCommandBuilder } from "discord.js";
import { deleteCharacter } from "./oc.js";

export const data = new SlashCommandBuilder()
  .setName("oc-delete")
  .setDescription("Admin: delete one of a member's saved OCs")
  .addUserOption((option) =>
    option.setName("user").setDescription("Member who owns the character").setRequired(true))
  .addStringOption((option) =>
    option.setName("character").setDescription("Exact character name, or ID if names are duplicated").setRequired(true));

export async function execute(interaction) {
  return deleteCharacter(interaction);
}
