import {
  PermissionFlagsBits,
  SlashCommandBuilder,
} from "discord.js";

export const data = new SlashCommandBuilder()
  .setName("moderation")
  .setDescription("Server moderation tools")
  .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
  .addSubcommand((sub) =>
    sub.setName("timeout").setDescription("Timeout a member")
      .addUserOption((option) => option.setName("user").setDescription("Member").setRequired(true))
      .addIntegerOption((option) => option.setName("minutes").setDescription("Duration").setMinValue(1).setMaxValue(10080).setRequired(true)))
  .addSubcommand((sub) =>
    sub.setName("kick").setDescription("Kick a member")
      .addUserOption((option) => option.setName("user").setDescription("Member").setRequired(true))
      .addStringOption((option) => option.setName("reason").setDescription("Reason")))
  .addSubcommand((sub) =>
    sub.setName("ban").setDescription("Ban a member")
      .addUserOption((option) => option.setName("user").setDescription("Member").setRequired(true))
      .addStringOption((option) => option.setName("reason").setDescription("Reason")))
  .addSubcommand((sub) =>
    sub.setName("purge").setDescription("Delete recent messages")
      .addIntegerOption((option) => option.setName("amount").setDescription("Number of messages").setMinValue(1).setMaxValue(100).setRequired(true)));

export async function execute(interaction) {
  const subcommand = interaction.options.getSubcommand();
  const user = interaction.options.getUser("user");
  const reason = interaction.options.getString("reason") || "No reason provided";

  if (subcommand === "purge") {
    const amount = interaction.options.getInteger("amount");
    const deleted = await interaction.channel.bulkDelete(amount, true);
    return interaction.reply({ content: `Deleted ${deleted.size} messages.`, ephemeral: true });
  }

  const member = await interaction.guild.members.fetch(user.id).catch(() => null);
  if (!member) return interaction.reply({ content: "That member is not in this server.", ephemeral: true });

  if (subcommand === "timeout") {
    const minutes = interaction.options.getInteger("minutes");
    await member.timeout(minutes * 60_000, reason);
    return interaction.reply({ content: `${member.user.tag} was timed out for ${minutes} minutes.`, ephemeral: true });
  }
  if (subcommand === "kick") {
    await member.kick(reason);
    return interaction.reply({ content: `${member.user.tag} was kicked.`, ephemeral: true });
  }
  await member.ban({ reason });
  await interaction.reply({ content: `${member.user.tag} was banned.`, ephemeral: true });
}
