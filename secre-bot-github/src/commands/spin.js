import { EmbedBuilder, SlashCommandBuilder } from "discord.js";
import { getSpinOptionSummary, rarities } from "../oc/spins.js";

const colors = {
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

const kingdomNames = {
  "Clover Kingdom": "Clover",
  "Diamond Kingdom": "Diamond",
  "Heart Kingdom": "Heart",
  "Spade Kingdom": "Spade",
};

function percentage(value) {
  return `${Number(value.toFixed(2))}%`;
}

function outcomeLines(outcomes) {
  return outcomes.map((outcome) =>
    `**${outcome.rarity} · ${percentage(outcome.chance)}** — ${outcome.name}`,
  ).join("\n");
}

export const data = new SlashCommandBuilder()
  .setName("spin")
  .setDescription("View character spin information")
  .addSubcommand((subcommand) =>
    subcommand.setName("list").setDescription("List all spin options and rarity chances"));

export async function execute(interaction) {
  const options = getSpinOptionSummary();

  const raceEmbed = new EmbedBuilder()
    .setColor(colors.green)
    .setTitle("🍀 Race Spin")
    .setDescription(outcomeLines(options.race))
    .setFooter({ text: "Elf characters skip Class Spin and are assigned Commoner." });

  const classEmbed = new EmbedBuilder()
    .setColor(colors.gold)
    .setTitle("⚜️ Class Spin")
    .setDescription(outcomeLines(options.class))
    .setFooter({ text: "Royal class unlocks Family Spin." });

  const kingdomEmbed = new EmbedBuilder()
    .setColor(colors.green)
    .setTitle("🏰 Kingdom Spin")
    .setDescription(outcomeLines(options.kingdom));

  const familyEmbed = new EmbedBuilder()
    .setColor(colors.gold)
    .setTitle("🛡️ Family Spin")
    .setDescription(
      options.family.map((family) =>
        `**${percentage(family.chance)}** — ${family.name}\n${family.benefit}`,
      ).join("\n\n"),
    )
    .setFooter({ text: "Royal only · Families have equal odds; guarantees Clover Kingdom." });

  const grimoireEmbed = new EmbedBuilder()
    .setColor(colors.rarity.Rare)
    .setTitle("📖 Grimoire Spin")
    .setDescription(
      `Base rarity odds: ${rarities.map((rarity, index) =>
        `${rarity} ${percentage(options.grimoireRarityChances[index])}`,
      ).join(" · ")}\nGrimoires are restricted by Kingdom; unavailable tiers are normalized across that Kingdom's options. Noble class and Elf race each double the weight of Rare and higher tiers. The 5 Leaf Grimoire is Peasant-only and can only be claimed once.`,
    );

  for (const rarity of rarities) {
    const grimoires = options.grimoires.filter((grimoire) => grimoire.rarity === rarity);
    if (!grimoires.length) continue;

    grimoireEmbed.addFields({
      name: `${rarity} Grimoires`,
      value: grimoires.map((grimoire) =>
        `• ${grimoire.name} — ${grimoire.kingdoms.map((kingdom) => kingdomNames[kingdom]).join(", ")}`,
      ).join("\n"),
      inline: true,
    });
  }

  const combatEmbed = new EmbedBuilder()
    .setColor(colors.green)
    .setTitle("⚔️ Combat Rank Spin")
    .setDescription(outcomeLines(options.combat))
    .setFooter({ text: "Your rank marks a starting point for growth." });

  await interaction.reply({
    embeds: [raceEmbed, classEmbed, kingdomEmbed, familyEmbed, grimoireEmbed, combatEmbed],
  });
}
