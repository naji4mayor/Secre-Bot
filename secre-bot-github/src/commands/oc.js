import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
  PermissionFlagsBits,
  SlashCommandBuilder,
} from "discord.js";
import { pool } from "../db/client.js";
import { createStage, completeOc, getStages, familyIsUnlocked } from "../oc/spins.js";

const theme = {
  green: 0x17452f,
  gold: 0xc9a646,
  rarity: {
    Common: 0x8b9398,
    Uncommon: 0x4f9b68,
    Rare: 0x4f83c2,
    Epic: 0x9062bb,
    Legendary: 0xc9a646,
    Mythic: 0xc34d4d,
  },
};

const stageLabels = {
  race: "Race",
  class: "Class",
  family: "Family",
  kingdom: "Kingdom",
  grimoire: "Grimoire",
  combat: "Combat Rank",
};

const maxRerolls = 3;
const maxRollsPerStage = maxRerolls + 1;
const maxDailyCharacterCreations = 1;
const rollCountsKey = "_rollCounts";
const uniqueGrimoire = "5 Leaf Grimoire";

async function createAvailableStage(stage, draftData, guildId, userId) {
  if (stage !== "grimoire") return createStage(stage, draftData);

  const claimResult = await pool.query(
    "SELECT grimoire FROM unique_grimoire_claims WHERE grimoire = $1",
    [uniqueGrimoire],
  );
  const stageResult = createStage(stage, draftData, {
    fiveLeafAvailable: claimResult.rows.length === 0,
  });
  if (stageResult.grimoire !== uniqueGrimoire) return stageResult;

  const result = await pool.query(
    `INSERT INTO unique_grimoire_claims (grimoire, guild_id, user_id)
     VALUES ($1, $2, $3)
     ON CONFLICT (grimoire) DO NOTHING
     RETURNING grimoire`,
    [uniqueGrimoire, guildId, userId],
  );
  if (result.rows.length) return stageResult;

  return createStage(stage, draftData, { fiveLeafAvailable: false });
}

function spinProgress(completed, total) {
  const bar = Array.from({ length: total }, (_, index) =>
    index < completed ? "●" : "○",
  ).join(" ");
  return `${bar}\nStep **${completed}/${total}**`;
}

function getRollCounts(draftData) {
  return draftData[rollCountsKey] || {};
}

function spinResultEmbed(stage, result, completed, total, rerollsRemaining, nextStep) {
  return new EmbedBuilder()
    .setColor(theme.rarity[result[`${stage}Rarity`]] || theme.green)
    .setTitle(`🍀 ${stageLabels[stage]} Spin`)
    .setDescription(`**${result.value}**`)
    .addFields(
      ...(result[`${stage}Rarity`]
        ? [{ name: "Rarity", value: result[`${stage}Rarity`], inline: true }]
        : []),
      ...(result.familyBenefit
        ? [{ name: "Inherited gift", value: result.familyBenefit, inline: true }]
        : []),
      ...(stage === "race" && result.race === "Elf"
        ? [{ name: "Class", value: "Commoner (Elf characters skip Class Spin)", inline: true }]
        : []),
      ...(stage === "family"
        ? [{ name: "Kingdom", value: "Clover Kingdom (guaranteed)", inline: true }]
        : []),
      { name: "Journey progress", value: spinProgress(completed, total) },
      { name: "Rerolls remaining", value: `${rerollsRemaining} of ${maxRerolls}` },
      { name: "Next step", value: nextStep },
    )
    .setFooter({ text: "The roll sets your starting point—not your final strength." });
}

function spinResultComponents(userId, stage, rerollsRemaining, hasNextStage) {
  const buttons = [];
  if (rerollsRemaining > 0) {
    buttons.push(
      new ButtonBuilder()
        .setCustomId(`oc:reroll:${userId}:${stage}`)
        .setLabel(`Reroll (${rerollsRemaining})`)
        .setStyle(ButtonStyle.Secondary),
    );
  }
  if (hasNextStage) {
    buttons.push(
      new ButtonBuilder()
        .setCustomId(`oc:next:${userId}:${stage}`)
        .setLabel("Next Category")
        .setStyle(ButtonStyle.Primary),
    );
  }
  return buttons.length ? [new ActionRowBuilder().addComponents(buttons)] : [];
}

async function saveCompletedCharacter(interaction, draft) {
  const { [rollCountsKey]: _rollCounts, ...draftData } = draft.draft_data;
  const completed = completeOc(draftData);
  const guildId = interaction.guildId;
  const userId = interaction.user.id;

  await pool.query(
    `INSERT INTO oc_characters
     (guild_id, user_id, name, race, kingdom, class, grimoire, combat_rank, family, rarity, rarity_score, generated_data)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
    [
      guildId,
      userId,
      completed.name,
      draftData.race || null,
      draftData.kingdom || null,
      draftData.class || null,
      draftData.grimoire || null,
      draftData.combat || null,
      draftData.family || null,
      "Generated",
      completed.rarityScore,
      JSON.stringify(draftData),
    ],
  );
  await pool.query(
    "DELETE FROM oc_drafts WHERE guild_id = $1 AND user_id = $2",
    [guildId, userId],
  );

  const embed = new EmbedBuilder()
    .setColor(theme.green)
    .setTitle("🍀 Magic Knight Registered")
    .setDescription(`**${completed.name}**\nA new journey in the Clover Kingdom begins.`)
    .addFields(
      { name: "Race", value: draftData.race, inline: true },
      { name: "Class", value: draftData.class, inline: true },
      { name: "Kingdom", value: draftData.kingdom, inline: true },
      { name: "Grimoire", value: draftData.grimoire, inline: true },
      { name: "Combat Rank", value: draftData.combat, inline: true },
      ...(draftData.family ? [{
        name: "Family bloodline",
        value: `${draftData.family}\n${draftData.familyBenefit}`,
        inline: true,
      }] : []),
    )
    .setFooter({ text: "Starting characteristics are only the beginning." });
  return interaction.reply({ embeds: [embed] });
}

export async function reroll(interaction, requestedStage, updateMessage = false) {
  const { guildId } = interaction;
  const userId = interaction.user.id;
  const replyWithResult = (payload) =>
    updateMessage ? interaction.update(payload) : interaction.reply(payload);

  const draftResult = await pool.query(
    `SELECT stage, stage_index, draft_data FROM oc_drafts
     WHERE guild_id = $1 AND user_id = $2`,
    [guildId, userId],
  );
  if (!draftResult.rows.length) {
    return interaction.reply({ content: "Start first with `/oc start`." });
  }

  const draft = draftResult.rows[0];
  const stages = getStages(draft.draft_data);
  if (draft.stage_index === 0) {
    return interaction.reply({
      content: "Spin a category with `/oc spin` before rerolling.",
    });
  }

  const stage = stages[draft.stage_index - 1];
  if (requestedStage && requestedStage !== stage) {
    return interaction.reply({
      content: "That spin is no longer the most recent category. Use the latest Reroll button instead.",
    });
  }

  const rollCounts = getRollCounts(draft.draft_data);
  const currentRollCount = rollCounts[stage] || 1;
  if (currentRollCount >= maxRollsPerStage) {
    return interaction.reply({
      content: `You've used all 3 rerolls for ${stageLabels[stage]}. Use \`/oc spin\` to continue or \`/oc-finish\` to save.`,
    });
  }

  const stageResult = await createAvailableStage(stage, draft.draft_data, guildId, userId);
  const updatedData = {
    ...stageResult,
    [rollCountsKey]: {
      ...rollCounts,
      [stage]: currentRollCount + 1,
    },
  };
  const updatedStages = getStages(updatedData);
  const nextIndex = updatedStages.indexOf(stage) + 1;
  const nextStage = updatedStages[nextIndex] || stage;
  await pool.query(
    `UPDATE oc_drafts SET stage = $3, stage_index = $4, draft_data = $5,
     updated_at = NOW() WHERE guild_id = $1 AND user_id = $2`,
    [guildId, userId, nextStage, nextIndex, JSON.stringify(updatedData)],
  );

  const rerollsRemaining = maxRerolls - currentRollCount;
  const nextStep = nextIndex < updatedStages.length
    ? `Use the Reroll button for another ${stageLabels[stage]} result or \`/oc spin\` to reveal ${stageLabels[nextStage]}.`
    : `Use the Reroll button for another ${stageLabels[stage]} result or \`/oc-finish\` to save your character.`;
  const embed = spinResultEmbed(
    stage,
    stageResult,
    nextIndex,
    updatedStages.length,
    rerollsRemaining,
    nextStep,
  );
  return replyWithResult({
    embeds: [embed],
    components: spinResultComponents(
      userId,
      stage,
      rerollsRemaining,
      nextIndex < updatedStages.length,
    ),
  });
}

export async function spin(interaction, expectedStage, updateMessage = false) {
  const guildId = interaction.guildId;
  const userId = interaction.user.id;
  const replyWithResult = (payload) =>
    updateMessage ? interaction.update(payload) : interaction.reply(payload);

  const draftResult = await pool.query(
    `SELECT stage, stage_index, draft_data FROM oc_drafts
     WHERE guild_id = $1 AND user_id = $2`,
    [guildId, userId],
  );
  if (!draftResult.rows.length) {
    return interaction.reply({ content: "Start first with `/oc start`." });
  }

  const draft = draftResult.rows[0];
  const stages = getStages(draft.draft_data);
  if (expectedStage && (
    draft.stage_index === 0 || stages[draft.stage_index - 1] !== expectedStage
  )) {
    return interaction.reply({
      content: "That Next Category button is outdated. Use the button on your latest spin result.",
    });
  }
  if (draft.stage_index >= stages.length) {
    return interaction.reply({
      content: "All categories are complete. Use `/oc reroll` for your last category or `/oc-finish` to save your character.",
    });
  }

  const stage = stages[draft.stage_index];
  if (stage === "family" && !familyIsUnlocked(draft.draft_data.class)) {
    await pool.query(
      "DELETE FROM oc_drafts WHERE guild_id = $1 AND user_id = $2",
      [guildId, userId],
    );
    return interaction.reply({
      embeds: [
        new EmbedBuilder()
          .setColor(theme.gold)
          .setTitle("Family Spin Locked")
          .setDescription("A Royal Class result is required to reveal a family bloodline."),
      ],
    });
  }

  const stageResult = await createAvailableStage(stage, draft.draft_data, guildId, userId);
  const rollCounts = getRollCounts(draft.draft_data);
  const draftData = {
    ...stageResult,
    [rollCountsKey]: {
      ...rollCounts,
      [stage]: (rollCounts[stage] || 0) + 1,
    },
  };
  const nextStages = getStages(draftData);
  const nextIndex = nextStages.indexOf(stage) + 1;
  await pool.query(
    `UPDATE oc_drafts SET stage = $3, stage_index = $4, draft_data = $5,
     updated_at = NOW() WHERE guild_id = $1 AND user_id = $2`,
    [guildId, userId, nextStages[nextIndex] || stage, nextIndex, JSON.stringify(draftData)],
  );
  const rerollsRemaining = maxRerolls - (rollCounts[stage] || 0);
  const hasNextStage = nextIndex < nextStages.length;
  const nextStep = hasNextStage
    ? `Use the Reroll button for another ${stageLabels[stage]} result or Next Category to reveal ${stageLabels[nextStages[nextIndex]]}.`
    : `Use the Reroll button for another ${stageLabels[stage]} result or \`/oc-finish\` to save your character.`;
  const embed = spinResultEmbed(
    stage,
    stageResult,
    nextIndex,
    nextStages.length,
    rerollsRemaining,
    nextStep,
  );
  return replyWithResult({
    embeds: [embed],
    components: spinResultComponents(userId, stage, rerollsRemaining, hasNextStage),
  });
}

export async function finishCharacter(interaction) {
  const result = await pool.query(
    `SELECT stage_index, draft_data FROM oc_drafts
     WHERE guild_id = $1 AND user_id = $2`,
    [interaction.guildId, interaction.user.id],
  );
  if (!result.rows.length) {
    return interaction.reply({ content: "Start first with `/oc start`." });
  }

  const draft = result.rows[0];
  if (draft.stage_index < getStages(draft.draft_data).length) {
    return interaction.reply({
      content: "Finish every category with `/oc spin` before saving your character.",
    });
  }
  return saveCompletedCharacter(interaction, draft);
}

export async function resetSpin(interaction) {
  if (!interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)) {
    return interaction.reply({
      content: "Only server administrators can reset another member's OC spin.",
    });
  }

  const target = interaction.options.getUser("user");
  const result = await pool.query(
    `UPDATE oc_drafts
     SET stage = 'race', stage_index = 0, draft_data = '{}'::jsonb, updated_at = NOW()
     WHERE guild_id = $1 AND user_id = $2
     RETURNING user_id`,
    [interaction.guildId, target.id],
  );
  if (!result.rows.length) {
    return interaction.reply({
      content: `${target.username} does not have an active OC spin to reset.`,
    });
  }
  return interaction.reply({
    content: `Reset ${target}'s active OC spin to Race. Saved characters and daily creation count are unchanged.`,
  });
}

export async function deleteCharacter(interaction) {
  if (!interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)) {
    return interaction.reply({
      content: "Only server administrators can delete a member's saved OC.",
    });
  }

  const target = interaction.options.getUser("user");
  const characterNameOrId = interaction.options.getString("character");
  const matches = await pool.query(
    `SELECT id, name FROM oc_characters
     WHERE guild_id = $1 AND user_id = $2
       AND (name = $3 OR id::text = $3)
     ORDER BY created_at DESC
     LIMIT 2`,
    [interaction.guildId, target.id, characterNameOrId],
  );
  if (!matches.rows.length) {
    return interaction.reply({
      content: `No saved OC named or numbered "${characterNameOrId}" was found for ${target}.`,
    });
  }
  if (matches.rows.length > 1) {
    return interaction.reply({
      content: `More than one saved OC matches "${characterNameOrId}". Run this again using one of these IDs: ${matches.rows.map((row) => row.id).join(", ")}.`,
    });
  }

  const character = matches.rows[0];
  const deleted = await pool.query(
    `DELETE FROM oc_characters
     WHERE guild_id = $1 AND user_id = $2 AND id = $3
     RETURNING id`,
    [interaction.guildId, target.id, character.id],
  );
  if (!deleted.rows.length) {
    return interaction.reply({ content: "That saved OC was already deleted." });
  }
  return interaction.reply({
    content: `Deleted **${character.name}** from ${target}'s saved OCs.`,
  });
}

export async function startCharacter(interaction, bypassDailyLimit = false) {
  if (
    bypassDailyLimit &&
    !interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)
  ) {
    return interaction.reply({
      content: "Only server administrators can bypass the daily OC creation limit.",
    });
  }

  const { guildId } = interaction;
  const userId = interaction.user.id;
  const usage = await pool.query(
    `INSERT INTO users (guild_id, user_id)
     VALUES ($1, $2)
     ON CONFLICT (guild_id, user_id)
     DO UPDATE SET
       spins_today = CASE
         WHEN users.spins_reset_at::date < CURRENT_DATE THEN 0
         ELSE users.spins_today
       END,
       spins_reset_at = CASE
         WHEN users.spins_reset_at::date < CURRENT_DATE THEN NOW()
         ELSE users.spins_reset_at
       END
     RETURNING spins_today`,
    [guildId, userId],
  );
  if (!bypassDailyLimit && usage.rows[0].spins_today >= maxDailyCharacterCreations) {
    return interaction.reply({ content: "You've used today's OC spin. Try again tomorrow." });
  }

  await pool.query(
    "UPDATE users SET spins_today = spins_today + 1 WHERE guild_id = $1 AND user_id = $2",
    [guildId, userId],
  );
  await pool.query(
    `INSERT INTO oc_drafts (guild_id, user_id, stage, stage_index, draft_data)
     VALUES ($1, $2, 'race', 0, '{}'::jsonb)
     ON CONFLICT (guild_id, user_id)
     DO UPDATE SET stage = 'race', stage_index = 0,
                   draft_data = '{}'::jsonb, updated_at = NOW()`,
    [guildId, userId],
  );
  const startEmbed = new EmbedBuilder()
    .setColor(theme.green)
    .setTitle("🍀 The Grimoire Registry Awaits")
    .setDescription("Your character's journey begins. Spin each stage in order; a Royal class also unlocks a Family Spin.")
    .addFields({
      name: "Spin sequence",
      value: "Race → Class → Family* → Kingdom → Grimoire → Combat Rank\n*Family is exclusive to Royal class.",
    })
    .setFooter({ text: "Use /oc spin to reveal Race, then Next Category to continue. Each category gets 3 rerolls." });
  return interaction.reply({
    embeds: [startEmbed],
  });
}

export async function resetCharacterLimit(interaction) {
  if (!interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)) {
    return interaction.reply({
      content: "Only server administrators can reset a member's daily OC creation limit.",
    });
  }

  const target = interaction.options.getUser("user");
  await pool.query(
    `INSERT INTO users (guild_id, user_id, spins_today, spins_reset_at)
     VALUES ($1, $2, 0, NOW())
     ON CONFLICT (guild_id, user_id)
     DO UPDATE SET spins_today = 0, spins_reset_at = NOW()`,
    [interaction.guildId, target.id],
  );
  return interaction.reply({
    content: `Reset ${target}'s daily OC creation limit. They can start one character now.`,
  });
}

export const data = new SlashCommandBuilder()
  .setName("oc")
  .setDescription("Create and manage original characters")
  .addSubcommand((sub) =>
    sub.setName("start").setDescription("Start a staged OC spin"))
  .addSubcommand((sub) =>
    sub.setName("spin").setDescription("Spin the next stage of your OC"))
  .addSubcommand((sub) =>
    sub.setName("reroll").setDescription("Reroll the most recent stage, up to 3 times"))
  .addSubcommand((sub) =>
    sub.setName("collection").setDescription("View your OC collection"))
  .addSubcommand((sub) =>
    sub.setName("profile").setDescription("View OC spin status"));

export async function execute(interaction) {
  const guildId = interaction.guildId;
  const userId = interaction.user.id;
  const subcommand = interaction.options.getSubcommand();

  if (subcommand === "profile") {
    const result = await pool.query(
      `INSERT INTO users (guild_id, user_id)
       VALUES ($1, $2)
       ON CONFLICT (guild_id, user_id)
       DO UPDATE SET
         spins_today = CASE
           WHEN users.spins_reset_at::date < CURRENT_DATE THEN 0
           ELSE users.spins_today
         END,
         spins_reset_at = CASE
           WHEN users.spins_reset_at::date < CURRENT_DATE THEN NOW()
           ELSE users.spins_reset_at
         END
       RETURNING spins_today`,
      [guildId, userId],
    );
    const row = result.rows[0];
    const remaining = row ? Math.max(0, maxDailyCharacterCreations - row.spins_today) : maxDailyCharacterCreations;
    const embed = new EmbedBuilder()
      .setColor(theme.green)
      .setTitle("🍀 Character Spin Status")
      .setDescription(`You have **${remaining} of ${maxDailyCharacterCreations}** character creation remaining today.`)
      .setFooter({ text: "Your character grows through training, experience, and roleplay." });
    return interaction.reply({
      embeds: [embed],
    });
  }

  if (subcommand === "collection") {
    const result = await pool.query(
      `SELECT name, race, kingdom, class, grimoire, combat_rank, family
       FROM oc_characters
       WHERE guild_id = $1 AND user_id = $2
       ORDER BY rarity_score DESC, created_at DESC
       LIMIT 10`,
      [guildId, userId],
    );
    if (!result.rows.length) {
      const emptyEmbed = new EmbedBuilder()
        .setColor(theme.green)
        .setTitle("🍀 Your Grimoire Collection")
        .setDescription("No characters recorded yet. Begin with `/oc start`.");
      return interaction.reply({ embeds: [emptyEmbed] });
    }
    const embed = new EmbedBuilder()
      .setColor(theme.green)
      .setTitle("🍀 Your Grimoire Collection")
      .setDescription(
        result.rows.map((row, index) =>
          `**${index + 1}. ${row.name}**\n${row.race || "Race unknown"} · ${row.class || "Class unknown"} · ${row.kingdom || "Kingdom unknown"}\n${row.grimoire || "No grimoire"} · ${row.combat_rank || "Unranked"}${row.family ? ` · ${row.family}` : ""}`,
        ).join("\n\n"),
      )
      .setFooter({ text: "Character strength develops with their journey." });
    return interaction.reply({ embeds: [embed] });
  }

  if (subcommand === "start") {
    return startCharacter(interaction);
  }

  if (subcommand === "reroll") {
    return reroll(interaction);
  }

  return spin(interaction);
}
