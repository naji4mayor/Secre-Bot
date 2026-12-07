import { PermissionFlagsBits } from "discord.js";

export function hasModerationPermission(member) {
  return member.permissions.has([
    PermissionFlagsBits.KickMembers,
    PermissionFlagsBits.BanMembers,
    PermissionFlagsBits.ModerateMembers,
  ]);
}
