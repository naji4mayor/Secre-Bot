import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
  ModalBuilder,
  PermissionFlagsBits,
  SlashCommandBuilder,
  TextInputBuilder,
  TextInputStyle,
} from "discord.js";
import { pool } from "../db/client.js";

const questions = [
  { id: "experience", label: "What moderation experience do you have?" },
  { id: "motivation", label: "Why would you like to be a moderator?" },
  { id: "availability", label: "How often can you be active here?" },
  { id: "scenario", label: "How do you handle rule-breaking arguments?" },
  { id: "additional", label: "Anything else we should know?" },
];

export const data = new SlashCommandBuilder()
  .setName("modapp")
  .setDescription("Apply for moderator or review applications")
  .addSubcommand((subcommand) =>
    subcommand.setName("apply").setDescription("Submit a moderator application"))
  .addSubcommand((subcommand) =>
    subcommand.setName("review").setDescription("Review the pending moderator application queue")
      .addUserOption((option) =>
        option.setName("applicant").setDescription("Review a specific applicant")))
  .addSubcommand((subcommand) =>
    subcommand.setName("status").setDescription("Check your latest moderator application"));

function isModerator(interaction) {
  return interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild) ?? false;
}

function applicationModal() {
  const modal = new ModalBuilder()
    .setCustomId("modapp:submit")
    .setTitle("Moderator Application");

  for (const question of questions) {
    const input = new TextInputBuilder()
      .setCustomId(question.id)
      .setLabel(question.label)
      .setStyle(TextInputStyle.Paragraph)
      .setMaxLength(1000)
      .setRequired(true);
    modal.addComponents(new ActionRowBuilder().addComponents(input));
  }
  return modal;
}

function applicationEmbed(application, applicantId) {
  const embed = new EmbedBuilder()
    .setTitle(`Moderator application #${application.id}`)
    .setDescription(`Applicant: <@${applicantId}>\nSubmitted: <t:${Math.floor(new Date(application.created_at).getTime() / 1000)}:R>`)
    .setColor(0x5865f2);

  for (const question of questions) {
    embed.addFields({
      name: question.label,
      value: application.answers[question.id] || "No answer provided.",
    });
  }
  return embed;
}

function reviewButtons(applicationId) {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`modapp:approve:${applicationId}`)
      .setLabel("Approve")
      .setStyle(ButtonStyle.Success),
    new ButtonBuilder()
      .setCustomId(`modapp:reject:${applicationId}`)
      .setLabel("Decline")
      .setStyle(ButtonStyle.Danger),
  );
}

function nextButton() {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId("modapp:next")
      .setLabel("Review next")
      .setStyle(ButtonStyle.Primary),
  );
}

async function showPendingApplication(interaction, applicantId, update = false) {
  const values = [interaction.guildId];
  let applicantFilter = "";
  if (applicantId) {
    values.push(applicantId);
    applicantFilter = " AND user_id = $2";
  }
  const result = await pool.query(
    `SELECT id, user_id, answers, created_at
     FROM mod_applications
     WHERE guild_id = $1 AND status = 'pending'${applicantFilter}
     ORDER BY created_at ASC
     LIMIT 1`,
    values,
  );

  if (!result.rows[0]) {
    const payload = {
      content: applicantId
        ? "That member has no pending moderator application."
        : "There are no pending moderator applications.",
      embeds: [],
      components: [],
    };
    if (update) return interaction.update(payload);
    return interaction.reply({ ...payload, ephemeral: true });
  }

  const application = result.rows[0];
  const payload = {
    content: "",
    embeds: [applicationEmbed(application, application.user_id)],
    components: [reviewButtons(application.id)],
  };
  if (update) return interaction.update(payload);
  return interaction.reply({ ...payload, ephemeral: true });
}

export async function execute(interaction) {
  if (!interaction.inGuild()) {
    return interaction.reply({ content: "Use moderator applications in a server.", ephemeral: true });
  }

  const subcommand = interaction.options.getSubcommand();
  if (subcommand === "apply") {
    const existing = await pool.query(
      "SELECT 1 FROM mod_applications WHERE guild_id = $1 AND user_id = $2 AND status = 'pending'",
      [interaction.guildId, interaction.user.id],
    );
    if (existing.rowCount > 0) {
      return interaction.reply({
        content: "You already have a pending moderator application.",
        ephemeral: true,
      });
    }
    return interaction.showModal(applicationModal());
  }

  if (subcommand === "status") {
    const result = await pool.query(
      `SELECT status, created_at FROM mod_applications
       WHERE guild_id = $1 AND user_id = $2
       ORDER BY created_at DESC LIMIT 1`,
      [interaction.guildId, interaction.user.id],
    );
    const application = result.rows[0];
    return interaction.reply({
      content: application
        ? `Your latest moderator application is **${application.status}**.`
        : "You have not submitted a moderator application yet.",
      ephemeral: true,
    });
  }

  if (!isModerator(interaction)) {
    return interaction.reply({
      content: "You need the Manage Server permission to review applications.",
      ephemeral: true,
    });
  }
  const applicant = interaction.options.getUser("applicant");
  return showPendingApplication(interaction, applicant?.id);
}

export async function handleModalSubmit(interaction) {
  if (!interaction.inGuild()) {
    return interaction.reply({ content: "Submit moderator applications in a server.", ephemeral: true });
  }
  const answers = Object.fromEntries(
    questions.map(({ id }) => [id, interaction.fields.getTextInputValue(id)]),
  );
  const result = await pool.query(
    `INSERT INTO mod_applications (guild_id, user_id, answers)
     VALUES ($1, $2, $3)
     ON CONFLICT (guild_id, user_id) WHERE status = 'pending' DO NOTHING
     RETURNING id`,
    [interaction.guildId, interaction.user.id, answers],
  );
  return interaction.reply({
    content: result.rowCount
      ? "Your moderator application has been submitted for review."
      : "You already have a pending moderator application.",
    ephemeral: true,
  });
}

export async function handleButton(interaction) {
  if (!interaction.inGuild()) {
    return interaction.reply({ content: "Review applications in a server.", ephemeral: true });
  }
  if (!isModerator(interaction)) {
    return interaction.reply({
      content: "You need the Manage Server permission to review applications.",
      ephemeral: true,
    });
  }

  if (interaction.customId === "modapp:next") {
    return showPendingApplication(interaction, undefined, true);
  }

  const [, decision, applicationId] = interaction.customId.split(":");
  const status = decision === "approve" ? "approved" : "rejected";
  const result = await pool.query(
    `UPDATE mod_applications
     SET status = $1, reviewed_at = NOW(), reviewed_by = $2
     WHERE id = $3 AND guild_id = $4 AND status = 'pending'
     RETURNING user_id`,
    [status, interaction.user.id, applicationId, interaction.guildId],
  );

  return interaction.update({
    content: result.rowCount
      ? `Application from <@${result.rows[0].user_id}> was **${status}**.`
      : "This application has already been reviewed or is no longer available.",
    embeds: [],
    components: [nextButton()],
  });
}
