export const rarities = ["Common", "Uncommon", "Rare", "Epic", "Legendary", "Mythic"];

export const rarityDistribution = {
  race: [95.5, 0, 0, 3, 1, 0.5],
  kingdom: [50, 0, 25, 20, 5, 0],
  class: [50 / 71.5 * 100, 0, 13 / 71.5 * 100, 6 / 71.5 * 100, 2.5 / 71.5 * 100, 0],
  grimoire: [40, 30, 18, 8, 3, 1],
  combat: [
    55 / 90 * 100,
    28 / 90 * 100,
    0,
    5 / 90 * 100,
    1.75 / 90 * 100,
    0.25 / 90 * 100,
  ],
  family: [35, 30, 18, 10, 5, 2],
};

const tables = {
  race: [
    "Human",
    "Elf",
    "Dwarf",
    "Devil",
  ],
  kingdom: ["Clover Kingdom", "Diamond Kingdom", "Heart Kingdom", "Spade Kingdom"],
  class: ["Peasant", "Commoner", "Noble", "Royal"],
  grimoire: [
    "Fire",
    "Wind",
    "Earth",
    "Water",
    "Lightning",
    "Beast",
    "Light",
    "Shadow",
    "Blood",
    "Bone",
    "Body",
    "Crystal",
    "Chain",
    "Ice",
    "Iron",
    "Mist",
    "Mud",
    "Painting",
    "Poison",
    "Plant",
    "Sand",
    "Snow",
    "Wing",
    "Spatial",
  ],
  combat: [
    "Village Scout",
    "Magic Knight Aspirant",
    "Junior Knight",
    "Senior Knight",
    "Captain Candidate",
    "Elite Captain",
  ],
  family: ["Solarious Family", "Vespera Family", "Caelum Family"],
};

export const familyOutcomes = [
  {
    name: "Solarious Family",
    benefit: "80% chance to receive Light Grimoire when available in your Kingdom",
  },
  {
    name: "Vespera Family",
    benefit: "Mastered Fire and Flame Magic",
  },
  {
    name: "Caelum Family",
    benefit: "Gains mana awakenings sooner",
  },
];

const rarityOutcomes = {
  race: {
    Common: "Human",
    Epic: "Elf",
    Legendary: "Dwarf",
    Mythic: "Devil",
  },
  kingdom: {
    Common: "Clover Kingdom",
    Rare: "Diamond Kingdom",
    Epic: "Heart Kingdom",
    Legendary: "Spade Kingdom",
  },
  class: {
    Common: "Commoner",
    Rare: "Peasant",
    Epic: "Noble",
    Legendary: "Royal",
  },
  combat: {
    Common: "Junior Magic",
    Uncommon: "Intermediate Magic",
    Epic: "Senior Magic",
    Legendary: "Grand Magic",
    Mythic: "Wizard King Magic",
  },
};

export const grimoirePool = [
  { name: "Fire Grimoire 1", rarity: "Common", kingdoms: ["Clover Kingdom", "Diamond Kingdom", "Heart Kingdom"] },
  { name: "Fire Grimoire 2", rarity: "Uncommon", kingdoms: ["Clover Kingdom", "Diamond Kingdom", "Spade Kingdom"] },
  { name: "Wind Grimoire 1", rarity: "Uncommon", kingdoms: ["Clover Kingdom", "Diamond Kingdom", "Heart Kingdom", "Spade Kingdom"] },
  { name: "Wind Grimoire 2", rarity: "Rare", kingdoms: ["Clover Kingdom", "Heart Kingdom", "Spade Kingdom"] },
  { name: "Earth Grimoire 1", rarity: "Common", kingdoms: ["Clover Kingdom", "Heart Kingdom", "Spade Kingdom", "Diamond Kingdom"] },
  { name: "Earth Grimoire 2", rarity: "Uncommon", kingdoms: ["Clover Kingdom", "Spade Kingdom", "Diamond Kingdom"] },
  { name: "Water Grimoire 1", rarity: "Common", kingdoms: ["Clover Kingdom", "Heart Kingdom", "Spade Kingdom", "Diamond Kingdom"] },
  { name: "Water Grimoire 2", rarity: "Epic", kingdoms: ["Clover Kingdom", "Heart Kingdom"] },
  { name: "Lightning Grimoire 1", rarity: "Common", kingdoms: ["Clover Kingdom", "Heart Kingdom", "Spade Kingdom", "Diamond Kingdom"] },
  { name: "Lightning Grimoire 2", rarity: "Rare", kingdoms: ["Clover Kingdom", "Diamond Kingdom"] },
  { name: "Lightning Grimoire 3", rarity: "Rare", kingdoms: ["Heart Kingdom", "Spade Kingdom"] },
  { name: "Beast Grimoire", rarity: "Rare", kingdoms: ["Diamond Kingdom"] },
  { name: "Light Grimoire", rarity: "Legendary", kingdoms: ["Clover Kingdom"] },
  { name: "Shadow Grimoire", rarity: "Legendary", kingdoms: ["Clover Kingdom"] },
  { name: "Blood Grimoire", rarity: "Legendary", kingdoms: ["Spade Kingdom"] },
  { name: "Bone Grimoire", rarity: "Legendary", kingdoms: ["Spade Kingdom"] },
  { name: "Body Grimoire", rarity: "Legendary", kingdoms: ["Spade Kingdom"] },
  { name: "Crystal Grimoire", rarity: "Rare", kingdoms: ["Heart Kingdom", "Diamond Kingdom"] },
  { name: "Chain Grimoire", rarity: "Epic", kingdoms: ["Clover Kingdom", "Diamond Kingdom"] },
  { name: "Ice Grimoire", rarity: "Rare", kingdoms: ["Clover Kingdom", "Diamond Kingdom", "Heart Kingdom"] },
  { name: "Iron Grimoire", rarity: "Epic", kingdoms: ["Clover Kingdom", "Diamond Kingdom", "Spade Kingdom"] },
  { name: "Mist Grimoire", rarity: "Rare", kingdoms: ["Spade Kingdom", "Heart Kingdom"] },
  { name: "Mud Grimoire", rarity: "Rare", kingdoms: ["Clover Kingdom", "Heart Kingdom", "Diamond Kingdom"] },
  { name: "Painting Grimoire", rarity: "Mythic", kingdoms: ["Clover Kingdom"] },
  { name: "5 Leaf Grimoire", rarity: "Mythic", kingdoms: ["Clover Kingdom"], classes: ["Peasant"], hidden: true },
  { name: "Poison Grimoire", rarity: "Rare", kingdoms: ["Clover Kingdom", "Spade Kingdom", "Diamond Kingdom"] },
  { name: "Plant Grimoire", rarity: "Rare", kingdoms: ["Clover Kingdom", "Heart Kingdom"] },
  { name: "Sand Grimoire", rarity: "Epic", kingdoms: ["Clover Kingdom", "Diamond Kingdom"] },
  { name: "Snow Grimoire", rarity: "Rare", kingdoms: ["Spade Kingdom", "Clover Kingdom"] },
  { name: "Wing Grimoire", rarity: "Rare", kingdoms: ["Clover Kingdom", "Heart Kingdom", "Spade Kingdom"] },
  { name: "Spatial Grimoire", rarity: "Rare", kingdoms: ["Clover Kingdom", "Heart Kingdom", "Spade Kingdom", "Diamond Kingdom"] },
];

export function getStages(data = {}) {
  return [
    "race",
    ...(data.race === "Elf" ? [] : ["class"]),
    ...(familyIsUnlocked(data.class) ? ["family"] : []),
    ...(data.family ? [] : ["kingdom"]),
    "grimoire",
    "combat",
  ];
}

function pick(items) {
  return items[Math.floor(Math.random() * items.length)];
}

export function rollRarity(category) {
  const weights = rarityDistribution[category];
  if (!weights) throw new Error(`Unknown spin category: ${category}`);

  const roll = Math.random() * 100;
  let cumulative = 0;
  for (let index = 0; index < weights.length; index += 1) {
    cumulative += weights[index];
    if (roll < cumulative) {
      return {
        rarity: rarities[index],
        rarityScore: 100 - index * 12,
      };
    }
  }
  return { rarity: "Mythic", rarityScore: 40 };
}

export function getGrimoireOptions(kingdom) {
  return grimoirePool.filter((grimoire) => grimoire.kingdoms.includes(kingdom));
}

export function getGrimoireSelectionChances(
  kingdom,
  family,
  className,
  { fiveLeafAvailable = true, race } = {},
) {
  const compatible = getGrimoireOptions(kingdom).filter((grimoire) =>
    (!grimoire.classes || grimoire.classes.includes(className)) &&
    (fiveLeafAvailable || grimoire.name !== "5 Leaf Grimoire"),
  );
  if (!compatible.length) {
    throw new Error(`No grimoires are configured for ${kingdom}.`);
  }

  const higherRarityBonus = className === "Noble" || race === "Elf";
  const rarityWeight = (index) => {
    const weight = rarityDistribution.grimoire[index];
    return higherRarityBonus && index >= rarities.indexOf("Rare") ? weight * 2 : weight;
  };
  const availableRarities = new Set(compatible.map((grimoire) => grimoire.rarity));
  const totalRarityWeight = rarityDistribution.grimoire.reduce(
    (sum, _weight, index) =>
      sum + (availableRarities.has(rarities[index]) ? rarityWeight(index) : 0),
    0,
  );
  const baseChances = compatible.map((grimoire) => {
    const rarityIndex = rarities.indexOf(grimoire.rarity);
    const sameRarityCount = compatible.filter((option) => option.rarity === grimoire.rarity).length;
    return rarityWeight(rarityIndex) / totalRarityWeight / sameRarityCount;
  });

  const lightIndex = compatible.findIndex((grimoire) =>
    grimoire.name === "Light Grimoire",
  );
  if (lightIndex >= 0 && family === "Solarious Family") {
    const baseLightChance = baseChances[lightIndex];
    const otherChance = 1 - baseLightChance;
    if (otherChance <= 0) {
      throw new Error("Solarious Family requires another compatible grimoire to apply its bonus.");
    }

    const otherScale = 0.2 / otherChance;
    for (let index = 0; index < baseChances.length; index += 1) {
      if (index !== lightIndex) baseChances[index] *= otherScale;
    }
    baseChances[lightIndex] = 0.8;
  }

  return compatible.map((grimoire, index) => ({
    ...grimoire,
    chance: baseChances[index],
  }));
}

export function getSpinOptionSummary() {
  const mappedOptions = (category) =>
    Object.entries(rarityOutcomes[category]).map(([rarity, name]) => ({
      name,
      rarity,
      chance: rarityDistribution[category][rarities.indexOf(rarity)],
    }));

  return {
    race: mappedOptions("race"),
    kingdom: mappedOptions("kingdom"),
    class: mappedOptions("class"),
    family: familyOutcomes.map((outcome) => ({ ...outcome, chance: 100 / 3 })),
    grimoires: grimoirePool,
    grimoireRarityChances: rarityDistribution.grimoire,
    combat: mappedOptions("combat"),
  };
}

export function createStage(category, data = {}, options = {}) {
  if (!tables[category]) throw new Error(`Unknown spin category: ${category}`);

  if (category === "family") {
    if (!familyIsUnlocked(data.class)) {
      throw new Error("Family Spin requires Royal class.");
    }

    const outcome = pick(familyOutcomes);
    return {
      ...data,
      family: outcome.name,
      familyBenefit: outcome.benefit,
      kingdom: "Clover Kingdom",
      value: outcome.name,
      stage: category,
    };
  }

  if (category === "grimoire") {
    if (!data.kingdom) {
      throw new Error("Kingdom Spin must be completed before Grimoire Spin.");
    }

    const grimoireOptions = getGrimoireSelectionChances(
      data.kingdom,
      data.family,
      data.class,
      { ...options, race: data.race },
    );
    let selection = Math.random();
    let cumulativeChance = 0;
    const selected = grimoireOptions.find((option) => {
      cumulativeChance += option.chance;
      return selection < cumulativeChance;
    }) || grimoireOptions[grimoireOptions.length - 1];
    const rarityIndex = rarities.indexOf(selected.rarity);

    return {
      ...data,
      grimoire: selected.name,
      grimoireRarity: selected.rarity,
      grimoireRarityScore: 100 - rarityIndex * 12,
      value: selected.name,
      stage: category,
    };
  }

  let { rarity, rarityScore } = rollRarity(category);
  let value = pick(tables[category]);

  if (rarityOutcomes[category]) {
    value = rarityOutcomes[category][rarity];
  }

  const result = {
    category,
    value,
    rarity,
    rarityScore,
  };

  return {
    ...data,
    [category]: result.value,
    ...(category === "race" && result.value === "Elf" ? { class: "Commoner" } : {}),
    [`${category}Rarity`]: rarity,
    [`${category}RarityScore`]: rarityScore,
    value: result.value,
    stage: category,
  };
}

export function familyIsUnlocked(className) {
  return className === "Royal";
}

export function completeOc(draft) {
  const seed = [
    draft.race,
    draft.kingdom,
    draft.class,
    draft.grimoire,
    draft.combat,
    draft.family || "Commoner Origin",
  ].join("-");

  let hash = 0;
  for (const char of seed) hash = (hash * 31 + char.charCodeAt(0) % 65535) >>> 0;
  const prefixes = ["Alder", "Bram", "Cael", "Doran", "Elric", "Finn", "Garr", "Lio"];
  const suffixes = ["Silva", "Vale", "Voss", "Reed", "Storm", "Flare", "Noct", "Rose"];

  const rarityScores = [
    draft.raceRarityScore,
    draft.classRarityScore,
    draft.grimoireRarityScore,
    draft.combatRarityScore,
    draft.familyRarityScore,
  ].filter(Number.isFinite);

  return {
    name: `${prefixes[hash % prefixes.length]} ${suffixes[(hash >>> 8) % suffixes.length]}`,
    rarityScore: Math.round(rarityScores.reduce((sum, score) => sum + score, 0) / rarityScores.length),
  };
}

