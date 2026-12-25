// Pure processing recipe tables. No engine imports: easy to test and audit.
import { B, I, WATER_IDS, HAUNTING_MEDIUM } from "./config.js";

const r = (inPairs, outPairs, extra = {}) => ({
  in: inPairs.map(([id, count]) => ({ id, count: count ?? 1 })),
  out: outPairs.map(([id, count]) => ({ id, count: count ?? 1 })),
  ...extra,
});

// ------------------------------------------------------------------ pressing
export const PRESS_RECIPES = [
  r([["minecraft:iron_ingot"]], [[I.IRON_SHEET]]),
  r([["minecraft:gold_ingot"]], [[I.GOLDEN_SHEET]]),
  r([["minecraft:copper_ingot"]], [[I.COPPER_SHEET]]),
  r([[I.BRASS_INGOT]], [[I.BRASS_SHEET]]),
  r([["minecraft:sugar_cane"]], [["minecraft:paper"]]),
  r([["minecraft:dirt"]], [["minecraft:dirt_path"]]),
  r([["minecraft:coarse_dirt"]], [["minecraft:dirt_path"]]),
  r([["minecraft:rooted_dirt"]], [["minecraft:dirt_path"]]),
  r([["minecraft:mycelium"]], [["minecraft:dirt_path"]]),
  r([["minecraft:podzol"]], [["minecraft:dirt_path"]]),
  r([["minecraft:grass_block"]], [["minecraft:dirt_path"]]),
];

// ------------------------------------------------------------------ milling
export const MILL_RECIPES = [
  r([["minecraft:andesite"]], [["minecraft:cobblestone"]]),
  r([["minecraft:cobblestone"]], [["minecraft:gravel"]]),
  r([["minecraft:gravel"]], [["minecraft:flint"]]),
  r([["minecraft:wheat"]], [[I.WHEAT_FLOUR], ["minecraft:wheat_seeds"]]),
  r([["minecraft:bone"]], [["minecraft:bone_meal", 3]]),
  r([["minecraft:blaze_rod"]], [["minecraft:blaze_powder", 3]]),
  r([["minecraft:glowstone"]], [["minecraft:glowstone_dust", 3]]),
  r([[I.RAW_ZINC]], [[I.CRUSHED_RAW_ZINC]]),
];

// ------------------------------------------------------------------ crushing
export const CRUSH_RECIPES = [
  r([["minecraft:stone"]], [["minecraft:cobblestone"]]),
  r([["minecraft:cobblestone"]], [["minecraft:gravel"]]),
  r([["minecraft:gravel"]], [["minecraft:sand"], ["minecraft:flint"]]),
  r([["minecraft:deepslate"]], [["minecraft:cobbled_deepslate"]]),
  r([["minecraft:andesite"]], [["minecraft:cobblestone"]]),
  r([[B.ZINC_ORE]], [[I.CRUSHED_RAW_ZINC], [I.ZINC_NUGGET]]),
  r([[B.DEEPSLATE_ZINC_ORE]], [[I.CRUSHED_RAW_ZINC], [I.ZINC_NUGGET]]),
  r([[I.RAW_ZINC]], [[I.CRUSHED_RAW_ZINC, 2]]),
  r([["minecraft:glowstone"]], [["minecraft:glowstone_dust", 3]]),
  r([["minecraft:prismarine_crystals"]], [["minecraft:prismarine_shard", 2]]),
];

// ------------------------------------------------------------------ mixing (basin)
// Recipes with heated:true require a lit Blaze Burner directly under the Basin.
export const MIX_RECIPES = [
  r([["minecraft:andesite"], ["minecraft:iron_nugget"]], [[I.ANDESITE_ALLOY]]),
  r([["minecraft:andesite"], [I.ZINC_NUGGET]], [[I.ANDESITE_ALLOY]]),
  r([["minecraft:copper_ingot"], [I.ZINC_INGOT]], [[I.BRASS_INGOT, 2]], { heated: true }),
  r([[I.WHEAT_FLOUR], ["minecraft:water_bucket"]], [[I.DOUGH], ["minecraft:bucket"]]),
  r([["minecraft:dirt"], ["minecraft:water_bucket"]], [["minecraft:mud"], ["minecraft:bucket"]]),
  r([["minecraft:red_sand"], ["minecraft:water_bucket"]], [["minecraft:clay"], ["minecraft:bucket"]]),
];

// ------------------------------------------------------------------ encased fan
// washing: fan blows through water; haunting: fan blows through soul fire based blocks
export const FAN_RECIPES = [
  r([["minecraft:gravel"]], [["minecraft:iron_nugget"], ["minecraft:flint"]], { mode: "washing" }),
  r([["minecraft:soul_sand"]], [["minecraft:quartz"], ["minecraft:gold_nugget"]], { mode: "washing" }),
  r([["minecraft:red_sand"]], [["minecraft:gold_nugget", 3]], { mode: "washing" }),
  r([["minecraft:sand"]], [["minecraft:soul_sand"]], { mode: "haunting" }),
];

// ------------------------------------------------------------------ sawing
const OVERWORLD_WOODS = ["oak", "spruce", "birch", "jungle", "acacia", "dark_oak", "mangrove", "cherry", "pale_oak"];
const NETHER_WOODS = ["crimson", "warped"];

export const SAW_RECIPES = [];
for (const w of OVERWORLD_WOODS) {
  const planks = `minecraft:${w}_planks`;
  for (const suffix of ["log", "wood"]) {
    SAW_RECIPES.push(r([[`minecraft:${w}_${suffix}`]], [[planks, 6]]));
    SAW_RECIPES.push(r([[`minecraft:stripped_${w}_${suffix}`]], [[planks, 6]]));
  }
  SAW_RECIPES.push(r([[planks]], [["minecraft:stick", 6]]));
}
for (const w of NETHER_WOODS) {
  const planks = `minecraft:${w}_planks`;
  for (const suffix of ["stem", "hyphae"]) {
    SAW_RECIPES.push(r([[`minecraft:${w}_${suffix}`]], [[planks, 6]]));
    SAW_RECIPES.push(r([[`minecraft:stripped_${w}_${suffix}`]], [[planks, 6]]));
  }
  SAW_RECIPES.push(r([[planks]], [["minecraft:stick", 6]]));
}
SAW_RECIPES.push(r([["minecraft:bamboo_block"]], [["minecraft:bamboo_planks", 6]]));
SAW_RECIPES.push(r([["minecraft:stripped_bamboo_block"]], [["minecraft:bamboo_planks", 6]]));
SAW_RECIPES.push(r([["minecraft:bamboo_planks"]], [["minecraft:stick", 6]]));

// Logs stripped by placing them in front of a rotating Mechanical Saw.
export const STRIP_MAP = {};
for (const w of OVERWORLD_WOODS) {
  STRIP_MAP[`minecraft:${w}_log`] = `minecraft:stripped_${w}_log`;
  STRIP_MAP[`minecraft:${w}_wood`] = `minecraft:stripped_${w}_wood`;
}
for (const w of NETHER_WOODS) {
  STRIP_MAP[`minecraft:${w}_stem`] = `minecraft:stripped_${w}_stem`;
  STRIP_MAP[`minecraft:${w}_hyphae`] = `minecraft:stripped_${w}_hyphae`;
}
STRIP_MAP["minecraft:bamboo_block"] = "minecraft:stripped_bamboo_block";

export function stripResult(typeId) {
  return STRIP_MAP[typeId] || null;
}

// ------------------------------------------------------------------ deployer
// Deployer applies casing materials to stripped logs/wood placed in front of it.
const CASING_FOR_ITEM = {
  [I.ANDESITE_ALLOY]: B.ANDESITE_CASING,
  [I.BRASS_INGOT]: B.BRASS_CASING,
  ["minecraft:copper_ingot"]: B.COPPER_CASING,
};
export const DEPLOYER_ITEMS = new Set(Object.keys(CASING_FOR_ITEM));
const STRIPPED_BLOCKS = new Set();
for (const w of OVERWORLD_WOODS) {
  STRIPPED_BLOCKS.add(`minecraft:stripped_${w}_log`);
  STRIPPED_BLOCKS.add(`minecraft:stripped_${w}_wood`);
}
for (const w of NETHER_WOODS) {
  STRIPPED_BLOCKS.add(`minecraft:stripped_${w}_stem`);
  STRIPPED_BLOCKS.add(`minecraft:stripped_${w}_hyphae`);
}
STRIPPED_BLOCKS.add("minecraft:stripped_bamboo_block");

export function isStrippedLog(typeId) {
  return STRIPPED_BLOCKS.has(typeId);
}

export function deployerResult(heldItemId, frontBlockId) {
  if (!STRIPPED_BLOCKS.has(frontBlockId)) return null;
  return CASING_FOR_ITEM[heldItemId] || null;
}

// ------------------------------------------------------------------ lookups
export function indexSingleInput(table) {
  const m = new Map();
  for (const rec of table) {
    if (rec.in.length === 1) m.set(rec.in[0].id, rec);
  }
  return m;
}

export const PRESS_BY_INPUT = indexSingleInput(PRESS_RECIPES);
export const MILL_BY_INPUT = indexSingleInput(MILL_RECIPES);
export const CRUSH_BY_INPUT = indexSingleInput(CRUSH_RECIPES);
export const SAW_BY_INPUT = indexSingleInput(SAW_RECIPES);

export const FAN_BY_MODE = { washing: new Map(), haunting: new Map() };
for (const rec of FAN_RECIPES) {
  if (rec.in.length === 1) FAN_BY_MODE[rec.mode].set(rec.in[0].id, rec);
}

export function fanModeForMedium(typeId) {
  if (!typeId) return null;
  if (WATER_IDS.has(typeId) || typeId === "minecraft:bubble_column") return "washing";
  if (HAUNTING_MEDIUM.has(typeId)) return "haunting";
  return null;
}

/** Returns true when counts map contains all ingredients of a recipe. */
export function hasIngredients(counts, recipe) {
  if (!counts) return false;
  for (const ing of recipe.in) {
    if ((counts[ing.id] || 0) < ing.count) return false;
  }
  return true;
}

/** Consume recipe ingredients from a counts map (mutates). */
export function consumeIngredients(counts, recipe) {
  for (const ing of recipe.in) {
    counts[ing.id] = (counts[ing.id] || 0) - ing.count;
    if (counts[ing.id] <= 0) delete counts[ing.id];
  }
  return counts;
}

/** Add recipe outputs to a counts map, honoring per-item and total caps. */
export function addOutputs(counts, recipe, perItemCap = 64, totalCap = 999999) {
  // check capacity first so we never lose items
  let total = 0;
  for (const n of Object.values(counts)) total += n;
  const needed = {};
  for (const o of recipe.out) needed[o.id] = (needed[o.id] || 0) + o.count;
  for (const [id, add] of Object.entries(needed)) {
    const cur = counts[id] || 0;
    if (cur + add > perItemCap) return false;
    total += add;
  }
  if (total > totalCap) return false;
  for (const [id, add] of Object.entries(needed)) counts[id] = (counts[id] || 0) + add;
  return true;
}

export function canFitOutputs(counts, recipe, perItemCap = 64, totalCap = 999999) {
  let total = 0;
  for (const n of Object.values(counts)) total += n;
  const needed = {};
  for (const o of recipe.out) {
    const key = o.id;
    const left = o.count;
    needed[key] = (needed[key] || 0) + left;
  }
  for (const [id, add] of Object.entries(needed)) {
    const cur = counts[id] || 0;
    if (cur + add > perItemCap) return false;
    total += add;
  }
  return total <= totalCap;
}

/** Basin pressing: recipe list is same shape as MIX_RECIPES. */
export function findBasinRecipe(table, counts, heated = false) {
  for (const rec of table) {
    if (rec.heated && !heated) continue;
    if (hasIngredients(counts, rec)) return rec;
  }
  return null;
}
