import test from "node:test";
import assert from "node:assert/strict";
import {
  completeOc,
  createStage,
  rarities,
  rarityDistribution,
  grimoirePool,
  familyOutcomes,
  getStages,
  getGrimoireOptions,
  getGrimoireSelectionChances,
  getSpinOptionSummary,
  rollRarity,
} from "../src/oc/spins.js";
import { xpForNextLevel } from "../src/utils/leveling.js";

test("createStage returns a value from a known stage", () => {
  const result = createStage("race");
  assert.equal(typeof result.race, "string");
  assert.ok(result.race.length > 0);
});

test("completeOc creates a Black Clover character", () => {
  const character = completeOc({
    race: "Human",
    raceRarityScore: 100,
    class: "Peasant",
    classRarityScore: 100,
    grimoire: "Common Fire Grimoire",
    grimoireRarityScore: 100,
    combat: "Village Scout",
    combatRarityScore: 100,
  });
  assert.equal(typeof character.name, "string");
  assert.equal(typeof character.rarityScore, "number");
});

test("rollRarity always returns a score", () => {
  const result = rollRarity("race");
  assert.equal(typeof result.rarity, "string");
  assert.equal(typeof result.rarityScore, "number");
});

test("XP requirement increases every level", () => {
  assert.ok(xpForNextLevel(10) > xpForNextLevel(9));
});

test("Race Spin distribution totals 100%", () => {
  const total = rarityDistribution.race.reduce((sum, chance) => sum + chance, 0);
  assert.equal(total, 100);
});

test("Race Spin rarity maps to the selected race", () => {
  assert.deepEqual(rarityDistribution.race, [95.5, 0, 0, 3, 1, 0.5]);
  const race = createStage("race");
  const allowed = {
    Common: "Human",
    Epic: "Elf",
    Legendary: "Dwarf",
    Mythic: "Devil",
  };
  assert.equal(race.race, allowed[race.raceRarity]);
});

test("Elf race skips Class Spin and assigns Commoner", () => {
  const originalRandom = Math.random;
  Math.random = () => 0.96;
  try {
    const elf = createStage("race");
    assert.equal(elf.race, "Elf");
    assert.equal(elf.class, "Commoner");
    assert.deepEqual(getStages(elf), ["race", "kingdom", "grimoire", "combat"]);
  } finally {
    Math.random = originalRandom;
  }
});

test("Kingdom Spin distribution totals 100%", () => {
  const total = rarityDistribution.kingdom.reduce((sum, chance) => sum + chance, 0);
  assert.equal(total, 100);
});

test("Kingdom Spin maps rarities to the four kingdoms", () => {
  assert.deepEqual(rarityDistribution.kingdom, [50, 0, 25, 20, 5, 0]);
  const allowed = {
    Common: "Clover Kingdom",
    Rare: "Diamond Kingdom",
    Epic: "Heart Kingdom",
    Legendary: "Spade Kingdom",
  };
  const kingdom = createStage("kingdom");
  assert.equal(kingdom.kingdom, allowed[kingdom.kingdomRarity]);
});

test("Class Spin maps normalized rarities to the configured classes", () => {
  const allowed = {
    Common: "Commoner",
    Rare: "Peasant",
    Epic: "Noble",
    Legendary: "Royal",
  };
  assert.ok(Math.abs(
    rarityDistribution.class.reduce((sum, chance) => sum + chance, 0) - 100,
  ) < Number.EPSILON * 100);

  for (let spin = 0; spin < 100; spin += 1) {
    const result = createStage("class");
    assert.equal(result.class, allowed[result.classRarity]);
  }
});

test("Combat Rank Spin maps normalized rarities to the configured ranks", () => {
  const allowed = {
    Common: "Junior Magic",
    Uncommon: "Intermediate Magic",
    Epic: "Senior Magic",
    Legendary: "Grand Magic",
    Mythic: "Wizard King Magic",
  };
  const total = rarityDistribution.combat.reduce((sum, chance) => sum + chance, 0);
  assert.ok(Math.abs(total - 100) < Number.EPSILON * 100);

  for (let spin = 0; spin < 100; spin += 1) {
    const result = createStage("combat");
    assert.equal(result.combat, allowed[result.combatRarity]);
  }
});

test("Spin option summary includes all categories and rarity information", () => {
  const options = getSpinOptionSummary();
  assert.deepEqual(options.race.map((outcome) => outcome.name), [
    "Human", "Elf", "Dwarf", "Devil",
  ]);
  assert.equal(options.kingdom.length, 4);
  assert.equal(options.class.length, 4);
  assert.equal(options.family.length, 3);
  assert.equal(options.grimoires.length, grimoirePool.length);
  assert.ok(options.grimoires.some((grimoire) => grimoire.name === "5 Leaf Grimoire"));
  assert.deepEqual(options.combat.map((outcome) => outcome.name), [
    "Junior Magic",
    "Intermediate Magic",
    "Senior Magic",
    "Grand Magic",
    "Wizard King Magic",
  ]);
  assert.equal(options.grimoireRarityChances.reduce((sum, chance) => sum + chance, 0), 100);
});

test("Grimoire Spin distribution totals 100%", () => {
  assert.deepEqual(rarityDistribution.grimoire, [40, 30, 18, 8, 3, 1]);
});

test("Noble class doubles the relative weight of Rare and higher grimoires", () => {
  for (const kingdom of ["Clover Kingdom", "Diamond Kingdom", "Heart Kingdom", "Spade Kingdom"]) {
    const standard = getGrimoireSelectionChances(kingdom, undefined, "Commoner");
    const noble = getGrimoireSelectionChances(kingdom, undefined, "Noble");
    const rareOrHigherChance = (options) =>
      options
        .filter((option) => rarities.indexOf(option.rarity) >= rarities.indexOf("Rare"))
        .reduce((sum, option) => sum + option.chance, 0);
    const standardRare = rareOrHigherChance(standard);
    const nobleRare = rareOrHigherChance(noble);

    assert.ok(nobleRare > standardRare);
    assert.ok(Math.abs(
      (nobleRare / (1 - nobleRare)) / (standardRare / (1 - standardRare)) - 2,
    ) < 1e-12);
    assert.ok(Math.abs(noble.reduce((sum, option) => sum + option.chance, 0) - 1) < 1e-12);
  }
});

test("Elf race doubles the relative weight of Rare and higher grimoires", () => {
  for (const kingdom of ["Clover Kingdom", "Diamond Kingdom", "Heart Kingdom", "Spade Kingdom"]) {
    const standard = getGrimoireSelectionChances(kingdom, undefined, "Commoner");
    const elf = getGrimoireSelectionChances(kingdom, undefined, "Commoner", { race: "Elf" });
    const rareOrHigherChance = (options) =>
      options
        .filter((option) => rarities.indexOf(option.rarity) >= rarities.indexOf("Rare"))
        .reduce((sum, option) => sum + option.chance, 0);
    const standardRare = rareOrHigherChance(standard);
    const elfRare = rareOrHigherChance(elf);

    assert.ok(elfRare > standardRare);
    assert.ok(Math.abs(
      (elfRare / (1 - elfRare)) / (standardRare / (1 - standardRare)) - 2,
    ) < 1e-12);
  }

  const kingdom = "Clover Kingdom";
  const commonerOptions = getGrimoireSelectionChances(kingdom, undefined, "Commoner");
  const elfOptions = getGrimoireSelectionChances(
    kingdom,
    undefined,
    "Commoner",
    { race: "Elf" },
  );
  const rarityAt = (options, selection) => {
    let cumulativeChance = 0;
    return options.find((option) => {
      cumulativeChance += option.chance;
      return selection < cumulativeChance;
    })?.rarity;
  };
  let selectionPoint;
  for (let index = 0; index < 10_000; index += 1) {
    const selection = index / 10_000;
    if (
      rarities.indexOf(rarityAt(commonerOptions, selection)) < rarities.indexOf("Rare") &&
      rarities.indexOf(rarityAt(elfOptions, selection)) >= rarities.indexOf("Rare")
    ) {
      selectionPoint = selection;
      break;
    }
  }
  assert.notEqual(selectionPoint, undefined);

  const originalRandom = Math.random;
  Math.random = () => selectionPoint;
  try {
    const elfSpin = createStage("grimoire", {
      kingdom,
      class: "Commoner",
      race: "Elf",
    });
    assert.ok(rarities.indexOf(elfSpin.grimoireRarity) >= rarities.indexOf("Rare"));
  } finally {
    Math.random = originalRandom;
  }
});

test("Every kingdom has at least one compatible grimoire", () => {
  for (const kingdom of ["Clover Kingdom", "Diamond Kingdom", "Heart Kingdom", "Spade Kingdom"]) {
    assert.ok(grimoirePool.some((grimoire) => grimoire.kingdoms.includes(kingdom)));
  }
});

test("Grimoire spins require a kingdom before rolling", () => {
  assert.throws(
    () => createStage("grimoire"),
    /Kingdom Spin must be completed before Grimoire Spin/,
  );
});

test("Family comes before Kingdom and is only included for Royal class", () => {
  assert.deepEqual(getStages({ class: "Royal" }), [
    "race", "class", "family", "kingdom", "grimoire", "combat",
  ]);
  assert.deepEqual(getStages({ class: "Noble" }), [
    "race", "class", "kingdom", "grimoire", "combat",
  ]);
  assert.deepEqual(getStages({ class: "Commoner" }), [
    "race", "class", "kingdom", "grimoire", "combat",
  ]);
  assert.deepEqual(getStages({
    class: "Royal",
    family: "Solarious Family",
    kingdom: "Clover Kingdom",
  }), ["race", "class", "family", "grimoire", "combat"]);
});

test("Family Spin has three equally likely Royal-only outcomes", () => {
  assert.equal(familyOutcomes.length, 3);
  assert.deepEqual(familyOutcomes.map((family) => family.name), [
    "Solarious Family",
    "Vespera Family",
    "Caelum Family",
  ]);
  assert.throws(
    () => createStage("family", { class: "Noble" }),
    /Family Spin requires Royal class/,
  );
  const result = createStage("family", { class: "Royal" });
  assert.ok(familyOutcomes.some((family) =>
    family.name === result.family && family.benefit === result.familyBenefit,
  ));
  assert.equal(result.kingdom, "Clover Kingdom");
  assert.deepEqual(getStages(result), ["race", "class", "family", "grimoire", "combat"]);
});

test("Solarious Family gives Light Grimoire an 80% chance when available", () => {
  const normalChances = getGrimoireSelectionChances("Clover Kingdom");
  const solariousChances = getGrimoireSelectionChances("Clover Kingdom", "Solarious Family");
  const lightChance = (chances) =>
    chances.find((grimoire) => grimoire.name === "Light Grimoire").chance;
  const normalLightChance = lightChance(normalChances);
  const boostedLightChance = lightChance(solariousChances);

  assert.ok(normalLightChance > 0);
  assert.equal(boostedLightChance, 0.8);
  assert.ok(Math.abs(normalChances.reduce((sum, option) => sum + option.chance, 0) - 1) < 1e-12);
  assert.ok(Math.abs(solariousChances.reduce((sum, option) => sum + option.chance, 0) - 1) < 1e-12);

  const normalLightStart = normalChances
    .slice(0, normalChances.findIndex((option) => option.name === "Light Grimoire"))
    .reduce((sum, option) => sum + option.chance, 0);
  const boostedLightStart = solariousChances
    .slice(0, solariousChances.findIndex((option) => option.name === "Light Grimoire"))
    .reduce((sum, option) => sum + option.chance, 0);
  const selection = (normalLightStart + boostedLightStart) / 2;
  const originalRandom = Math.random;
  Math.random = () => selection;
  try {
    assert.notEqual(
      createStage("grimoire", { kingdom: "Clover Kingdom" }).grimoire,
      "Light Grimoire",
    );
    assert.equal(
      createStage("grimoire", {
        kingdom: "Clover Kingdom",
        family: "Solarious Family",
      }).grimoire,
      "Light Grimoire",
    );
  } finally {
    Math.random = originalRandom;
  }
});

test("Noble class bonus affects grimoire spins but not other classes", () => {
  const kingdom = "Clover Kingdom";
  const commonerOptions = getGrimoireSelectionChances(kingdom, undefined, "Commoner");
  const nobleOptions = getGrimoireSelectionChances(kingdom, undefined, "Noble");
  const rarityAt = (options, selection) => {
    let cumulativeChance = 0;
    return options.find((option) => {
      cumulativeChance += option.chance;
      return selection < cumulativeChance;
    })?.rarity;
  };
  let selectionPoint;
  for (let index = 0; index < 10_000; index += 1) {
    const selection = index / 10_000;
    if (
      rarities.indexOf(rarityAt(commonerOptions, selection)) < rarities.indexOf("Rare") &&
      rarities.indexOf(rarityAt(nobleOptions, selection)) >= rarities.indexOf("Rare")
    ) {
      selectionPoint = selection;
      break;
    }
  }
  assert.notEqual(selectionPoint, undefined);

  const originalRandom = Math.random;
  Math.random = () => selectionPoint;
  try {
    const commoner = createStage("grimoire", {
      kingdom,
      class: "Commoner",
    });
    const noble = createStage("grimoire", {
      kingdom,
      class: "Noble",
    });
    assert.ok(rarities.indexOf(noble.grimoireRarity) >= rarities.indexOf("Rare"));
    assert.ok(rarities.indexOf(commoner.grimoireRarity) < rarities.indexOf("Rare"));
  } finally {
    Math.random = originalRandom;
  }
});

test("Grimoire spins only return options available in the selected kingdom", () => {
  for (const kingdom of ["Clover Kingdom", "Diamond Kingdom", "Heart Kingdom", "Spade Kingdom"]) {
    const options = getGrimoireOptions(kingdom);
    for (let spin = 0; spin < 100; spin += 1) {
      const result = createStage("grimoire", { kingdom });
      assert.ok(options.some((grimoire) =>
        grimoire.name === result.grimoire &&
        grimoire.rarity === result.grimoireRarity,
      ));
    }
  }
});

test("5 Leaf Grimoire is listed and only available to Peasants", () => {
  const fiveLeaf = grimoirePool.find((grimoire) => grimoire.name === "5 Leaf Grimoire");
  assert.deepEqual(fiveLeaf.classes, ["Peasant"]);
  assert.equal(fiveLeaf.hidden, true);

  for (const className of ["Commoner", "Noble", "Royal", undefined]) {
    const options = getGrimoireSelectionChances("Clover Kingdom", undefined, className);
    assert.ok(!options.some((grimoire) => grimoire.name === "5 Leaf Grimoire"));
  }

  const peasantOptions = getGrimoireSelectionChances("Clover Kingdom", undefined, "Peasant");
  assert.ok(peasantOptions.some((grimoire) => grimoire.name === "5 Leaf Grimoire"));
  assert.ok(!getGrimoireSelectionChances(
    "Clover Kingdom",
    undefined,
    "Peasant",
    { fiveLeafAvailable: false },
  ).some((grimoire) => grimoire.name === "5 Leaf Grimoire"));
});
