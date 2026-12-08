import { PermissionFlagsBits, SlashCommandBuilder } from "discord.js";
import { resetCharacterLimit } from "./oc.js";

export const data = new SlashCommandBuilder()
  .setName("oc-limit-reset")
  .setDescription("Admin: reset a member's daily OC creation limit")
  .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
  .addUserOption((option) =>
    option
      .setName("user")
      .setDescription("Member whose daily creation limit to reset")
      .setRequired(true));

export async function execute(interaction) {
  return resetCharacterLimit(interaction);
}
