// Mechanical processing machines: press, mixer, millstone, crushing wheels,
// saw, encased fan, deployer, pump + blaze burner fuel ticking.
import { BlockPermutation } from "@minecraft/server";
import {
  B, TUNING, DIRS, DIR_VEC, MACHINE_TYPES, WATER_IDS, LAVA_IDS,
} from "./config.js";
import {
  tracked, getBlockAt, readStore, writeStore, getParam, setParam, entryKey, playSound, particle,
} from "./registry.js";
import { getNetResult, getFacing, getLit, setLit } from "./kinetics.js";
import {
  PRESS_RECIPES, PRESS_BY_INPUT, MIX_RECIPES, MILL_BY_INPUT, CRUSH_BY_INPUT, SAW_BY_INPUT,
  FAN_BY_MODE, fanModeForMedium, findBasinRecipe, consumeIngredients, addOutputs, canFitOutputs,
  stripResult, deployerResult, DEPLOYER_ITEMS,
} from "./recipes.js";

const progressMap = new Map();

export function getProgress(key) {
  return progressMap.get(key) || 0;
}

export function resetProgress(key) {
  progressMap.delete(key);
}

/** Clear all in-flight machine progress (tests / reloads). */
export function _resetProgress() {
  progressMap.clear();
}

function decayProgress(key, delta) {
  const p = (progressMap.get(key) || 0) - Math.max(1, delta);
  if (p <= 0) progressMap.delete(key);
  else progressMap.set(key, p);
}

function sumObj(o) {
  let t = 0;
  if (o) for (const v of Object.values(o)) t += v;
  return t;
}

function isAir(typeId) {
  return typeId === "minecraft:air" || typeId === "minecraft:cave_air" || typeId === "minecraft:void_air";
}

function findTargetBelow(block, dim, accept) {
  const { x, y, z } = block.location;
  const b1 = getBlockAt(dim, x, y - 1, z);
  if (b1 && accept.has(b1.typeId)) return b1;
  if (b1 && isAir(b1.typeId)) {
    const b2 = getBlockAt(dim, x, y - 2, z);
    if (b2 && accept.has(b2.typeId)) return b2;
  }
  return null;
}

export function frontBlock(block) {
  try {
    const v = DIR_VEC[DIRS[getFacing(block)]];
    return getBlockAt(block.dimension, block.location.x + v.x, block.location.y + v.y, block.location.z + v.z);
  } catch {
    return undefined;
  }
}

function basinCanApply(items, rec) {
  const c = { ...items };
  consumeIngredients(c, rec);
  return canFitOutputs(c, rec, TUNING.BASIN_PER_ITEM_CAP, TUNING.BASIN_TOTAL_CAP);
}

function basinApply(items, rec) {
  consumeIngredients(items, rec);
  addOutputs(items, rec, TUNING.BASIN_PER_ITEM_CAP, TUNING.BASIN_TOTAL_CAP);
}

function depotCanApply(store, rec) {
  if (!store || !store.i || store.n < 1) return false;
  if (rec.in.length !== 1 || rec.out.length !== 1) return false;
  const out = rec.out[0];
  if (rec.in[0].id !== store.i || rec.in[0].count > store.n) return false;
  // A depot holds a single item type, so one press cycle converts the whole
  // stack on it into the matching number of output items.
  if (out.id === store.i) return true; // same item id: count is 1:1 in practice
  return store.n * out.count <= TUNING.DEPOT_CAP;
}

function depotApply(store, rec) {
  const out = rec.out[0];
  if (out.id === store.i) return;
  store.i = out.id;
  store.n = store.n * out.count;
}

function replaceBlockPreservingAxis(block, typeId) {
  try {
    const axis = block.permutation.getState("pillar_axis");
    const perm = BlockPermutation.resolve(typeId);
    if (axis !== undefined) {
      try {
        block.setPermutation(perm.withState("pillar_axis", axis));
        return true;
      } catch {
        /* fall through */
      }
    }
    block.setPermutation(perm);
    return true;
  } catch {
    try {
      block.setType(typeId);
      return true;
    } catch {
      return false;
    }
  }
}

// ------------------------------------------------------------------ press
function tickPress(entry, block, delta, rpm) {
  const dim = entry.dim;
  const target = findTargetBelow(block, dim, new Set([B.DEPOT, B.BASIN]));
  if (!target || rpm <= 0) {
    decayProgress(entry.key, Math.max(2, delta || 10));
    return;
  }
  const tkey = entryKey(dim, target.location);
  const store = readStore(tkey);
  let rec = null;
  if (target.typeId === B.DEPOT) {
    if (store && store.i && PRESS_BY_INPUT.has(store.i)) {
      rec = PRESS_BY_INPUT.get(store.i);
      if (!depotCanApply(store, rec)) rec = null;
    }
  } else if (store && store.items) {
    rec = findBasinRecipe(PRESS_RECIPES, store.items, false);
    if (rec && !basinCanApply(store.items, rec)) rec = null;
  }
  if (!rec) {
    decayProgress(entry.key, Math.max(2, delta || 10));
    return;
  }
  const p = (progressMap.get(entry.key) || 0) + delta;
  if (p < TUNING.PRESS_COST) {
    progressMap.set(entry.key, p);
    return;
  }
  progressMap.set(entry.key, 0);
  if (target.typeId === B.DEPOT) {
    depotApply(store, rec);
    writeStore(tkey, store.i && store.n > 0 ? store : null);
  } else {
    basinApply(store.items, rec);
    writeStore(tkey, Object.keys(store.items).length > 0 ? store : null);
  }
  particle(dim, "minecraft:basic_crit_particle", target.location);
  playSound(dim, "random.anvil_use", target.location, { volume: 0.5, pitch: 1.25 });
}

// ------------------------------------------------------------------ mixer
function tickMixer(entry, block, delta, rpm) {
  const dim = entry.dim;
  const basin = findTargetBelow(block, dim, new Set([B.BASIN]));
  if (!basin || rpm <= 0) {
    decayProgress(entry.key, Math.max(2, delta || 10));
    return;
  }
  const tkey = entryKey(dim, basin.location);
  const store = readStore(tkey);
  if (!store || !store.items) {
    decayProgress(entry.key, Math.max(2, delta || 10));
    return;
  }
  let heated = false;
  const under = getBlockAt(dim, basin.location.x, basin.location.y - 1, basin.location.z);
  if (under && under.typeId === B.BLAZE_BURNER) heated = getLit(under);
  const rec = findBasinRecipe(MIX_RECIPES, store.items, heated);
  if (!rec || !basinCanApply(store.items, rec)) {
    decayProgress(entry.key, Math.max(2, delta || 10));
    return;
  }
  const p = (progressMap.get(entry.key) || 0) + delta;
  if (p < TUNING.MIXER_COST) {
    progressMap.set(entry.key, p);
    return;
  }
  progressMap.set(entry.key, 0);
  basinApply(store.items, rec);
  writeStore(tkey, Object.keys(store.items).length > 0 ? store : null);
  particle(dim, "minecraft:basic_smoke_particle", basin.location);
  playSound(dim, "random.fizz", basin.location, { volume: 0.4, pitch: heated ? 0.8 : 1.1 });
}

// ------------------------------------------------------------------ buffer machines
const COST_BY_TYPE = {
  [B.MILLSTONE]: TUNING.MILL_COST,
  [B.CRUSHER]: TUNING.CRUSH_COST,
  [B.SAW]: TUNING.SAW_COST,
  [B.FAN]: TUNING.FAN_COST,
  [B.DEPLOYER]: TUNING.DEPLOY_COST,
};

function firstBufferRecipe(store, tableMap) {
  for (const id of Object.keys(store.in)) {
    if (!(store.in[id] > 0)) continue;
    const rec = tableMap.get(id);
    if (!rec) continue;
    if (canFitOutputs(store.out, rec, TUNING.MACHINE_OUT_PER_ITEM_CAP, TUNING.MACHINE_OUT_CAP)) {
      return { kind: "recipe", inputId: id, recipe: rec };
    }
    return null; // buffer full for this recipe; pause until space frees up
  }
  return null;
}

function planBufferAction(typeId, block, store) {
  switch (typeId) {
    case B.MILLSTONE:
      return firstBufferRecipe(store, MILL_BY_INPUT);
    case B.CRUSHER:
      return firstBufferRecipe(store, CRUSH_BY_INPUT);
    case B.SAW: {
      const front = frontBlock(block);
      if (front) {
        const to = stripResult(front.typeId);
        if (to) return { kind: "strip", targetBlock: front, to };
      }
      return firstBufferRecipe(store, SAW_BY_INPUT);
    }
    case B.FAN: {
      const front = frontBlock(block);
      const mode = front ? fanModeForMedium(front.typeId) : null;
      if (!mode) return null;
      return firstBufferRecipe(store, FAN_BY_MODE[mode]);
    }
    case B.DEPLOYER: {
      const front = frontBlock(block);
      if (!front) return null;
      for (const heldId of Object.keys(store.in)) {
        if (!(store.in[heldId] > 0)) continue;
        if (!DEPLOYER_ITEMS.has(heldId)) continue;
        const to = deployerResult(heldId, front.typeId);
        if (to) return { kind: "deploy", heldId, targetBlock: front, to };
      }
      return null;
    }
    default:
      return null;
  }
}

function tickBufferMachine(entry, block, typeId, delta, rpm) {
  const key = entry.key;
  const dim = entry.dim;
  let store = readStore(key);
  if (!store) store = { in: {}, out: {} };
  if (!store.in) store.in = {};
  if (!store.out) store.out = {};
  const action = planBufferAction(typeId, block, store);
  if (!action || rpm <= 0) {
    decayProgress(key, Math.max(2, delta || 10));
    return;
  }
  const cost = COST_BY_TYPE[typeId] || 40;
  const p = (progressMap.get(key) || 0) + delta;
  if (p < cost) {
    progressMap.set(key, p);
    return;
  }
  progressMap.set(key, 0);

  let sound = null;
  let pitch = 1.0;
  if (action.kind === "recipe") {
    store.in[action.inputId] -= 1;
    if (store.in[action.inputId] <= 0) delete store.in[action.inputId];
    if (!addOutputs(store.out, action.recipe, TUNING.MACHINE_OUT_PER_ITEM_CAP, TUNING.MACHINE_OUT_CAP)) {
      // should have been checked; restore input
      store.in[action.inputId] = (store.in[action.inputId] || 0) + 1;
      return;
    }
    sound = typeId === B.MILLSTONE ? "dig.stone" : typeId === B.CRUSHER ? "dig.stone"
      : typeId === B.SAW ? "dig.wood" : typeId === B.FAN ? "random.fizz" : "random.click";
    pitch = typeId === B.MILLSTONE || typeId === B.CRUSHER ? 0.7 : 1.2;
  } else if (action.kind === "strip") {
    if (!replaceBlockPreservingAxis(action.targetBlock, action.to)) {
      decayProgress(key, 10);
      return;
    }
    sound = "dig.wood";
    pitch = 1.4;
  } else if (action.kind === "deploy") {
    if (!replaceBlockPreservingAxis(action.targetBlock, action.to)) {
      decayProgress(key, 10);
      return;
    }
    store.in[action.heldId] -= 1;
    if (store.in[action.heldId] <= 0) delete store.in[action.heldId];
    sound = "random.click";
    pitch = 1.0;
  }

  const empty = sumObj(store.in) === 0 && sumObj(store.out) === 0;
  writeStore(key, empty ? null : store);
  if (sound) playSound(dim, sound, block.location, { volume: 0.45, pitch });
  particle(dim, "minecraft:basic_crit_particle", block.location);
}

// ------------------------------------------------------------------ pump
function tickPump(entry, block, delta, rpm) {
  const key = entry.key;
  const dim = entry.dim;
  let store = readStore(key);
  if (!store) store = { fluid: null, amount: 0 };
  if (!(store.amount > 0)) {
    store.fluid = null;
    store.amount = 0;
  }
  const front = frontBlock(block);
  let kind = null;
  if (front) {
    if (WATER_IDS.has(front.typeId)) kind = "water";
    else if (LAVA_IDS.has(front.typeId)) kind = "lava";
  }
  const canPump = !!kind && rpm > 0 && store.amount < TUNING.TANK_CAP && (!store.fluid || store.fluid === kind);
  if (!canPump) {
    decayProgress(key, Math.max(2, delta || 10));
    return;
  }
  const p = (progressMap.get(key) || 0) + delta;
  if (p < TUNING.PUMP_COST) {
    progressMap.set(key, p);
    return;
  }
  // consume one bucket of fluid from the world
  try {
    front.setType("minecraft:air");
  } catch {
    decayProgress(key, 10);
    return;
  }
  progressMap.set(key, 0);
  store.fluid = kind;
  store.amount += 1;
  writeStore(key, store);
  playSound(dim, kind === "lava" ? "random.fizz" : "bucket.fill_water", block.location, { volume: 0.5, pitch: 1.0 });
}

// ------------------------------------------------------------------ entry points
export function tickMachines(elapsed) {
  for (const entry of tracked.values()) {
    const block = getBlockAt(entry.dim, entry.x, entry.y, entry.z);
    if (!block) continue;
    const typeId = block.typeId;
    if (!MACHINE_TYPES.has(typeId)) continue;
    const res = getNetResult(entry.key);
    const active = !!(res && res.running && res.speed > 0);
    const rpm = active ? res.speed : 0;
    const delta = rpm * (elapsed / 20);
    switch (typeId) {
      case B.PRESS:
        tickPress(entry, block, delta, rpm);
        break;
      case B.MIXER:
        tickMixer(entry, block, delta, rpm);
        break;
      case B.MILLSTONE:
      case B.CRUSHER:
      case B.SAW:
      case B.FAN:
      case B.DEPLOYER:
        tickBufferMachine(entry, block, typeId, delta, rpm);
        break;
      case B.PUMP:
        tickPump(entry, block, delta, rpm);
        break;
      default:
        break;
    }
  }
}

// ------------------------------------------------------------------ blaze burner
export function getBurnerFuel(key) {
  const v = Number(getParam(key, "bf", 0));
  return Number.isFinite(v) && v > 0 ? v : 0;
}

export function addBurnerFuel(block, key, fuelTicks) {
  const cur = getBurnerFuel(key);
  const next = Math.min(TUNING.BURNER_FUEL_CAP, cur + fuelTicks);
  setParam(key, "bf", next > 0 ? next : undefined);
  setLit(block, next > 0);
  return next;
}

export function tickBurners(elapsed) {
  for (const entry of tracked.values()) {
    const block = getBlockAt(entry.dim, entry.x, entry.y, entry.z);
    if (!block || block.typeId !== B.BLAZE_BURNER) continue;
    let fuel = getBurnerFuel(entry.key);
    if (fuel > 0) {
      fuel = Math.max(0, fuel - elapsed);
      setParam(entry.key, "bf", fuel > 0 ? fuel : undefined);
    }
    const shouldBeLit = fuel > 0;
    if (getLit(block) !== shouldBeLit) {
      setLit(block, shouldBeLit);
      if (!shouldBeLit) playSound(entry.dim, "random.fizz", block.location, { volume: 0.4, pitch: 0.9 });
    }
  }
}
