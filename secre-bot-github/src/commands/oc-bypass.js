import { PermissionFlagsBits, SlashCommandBuilder } from "discord.js";
import { startCharacter } from "./oc.js";

export const data = new SlashCommandBuilder()
  .setName("oc-bypass")
  .setDescription("Admin: start an OC spin without the daily creation limit")
  .setDefaultMemberPermissions(PermissionFlagsBits.Administrator);

export async function execute(interaction) {
  return startCharacter(interaction, true);
}
