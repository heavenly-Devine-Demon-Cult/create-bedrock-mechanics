// Persistent block registry, virtual storage and small engine helpers.
import { world, ItemStack } from "@minecraft/server";

const REG_PREFIX = "cm:";      // tracked position marker
const STORE_PREFIX = "cs:";    // JSON storage for depot/basin/chute/machine/pump
const PARAM_PREFIX = "cp:";    // misc parameters (motor speed, crank expiry, fuel...)
const DIM_PREFIX = "cp:dm:";   // custom dimension short-name mapping

const STANDARD_DIMS = {
  "minecraft:overworld": "o",
  "minecraft:nether": "n",
  "minecraft:the_end": "e",
};
let dimShortCache = { ...STANDARD_DIMS }; // full id -> short
let shortDimId = { o: "minecraft:overworld", n: "minecraft:nether", e: "minecraft:the_end" };
let dimensionObjects = new Map();

/** key -> { key, short, dimId, dim, x, y, z } */
export const tracked = new Map();

function shortHash(str) {
  let h = 5381;
  for (let i = 0; i < str.length; i++) h = ((h * 33) ^ str.charCodeAt(i)) >>> 0;
  return h.toString(36).slice(0, 5);
}

export function dimShort(dim) {
  const id = typeof dim === "string" ? dim : dim.id;
  if (dimShortCache[id]) return dimShortCache[id];
  const short = "x" + shortHash(id);
  dimShortCache[id] = short;
  shortDimId[short] = id;
  try {
    dynSet(DIM_PREFIX + short, id);
  } catch {
    /* ignore */
  }
  return short;
}

export function getDim(dimId) {
  let d = dimensionObjects.get(dimId);
  if (!d) {
    d = world.getDimension(dimId);
    dimensionObjects.set(dimId, d);
  }
  return d;
}

export function resetDimCache() {
  dimensionObjects = new Map();
}

export function entryKey(dim, loc) {
  const short = dimShort(dim);
  return `${short}:${Math.floor(loc.x)}:${Math.floor(loc.y)}:${Math.floor(loc.z)}`;
}

export function keyFrom(dim, x, y, z) {
  return `${dimShort(dim)}:${Math.floor(x)}:${Math.floor(y)}:${Math.floor(z)}`;
}

export function keyAtShort(short, x, y, z) {
  return `${short}:${Math.floor(x)}:${Math.floor(y)}:${Math.floor(z)}`;
}

export function parseKey(key) {
  const parts = String(key).split(":");
  return { short: parts[0], x: Number(parts[1]), y: Number(parts[2]), z: Number(parts[3]) };
}

// ------------------------------------------------------------------ dynamic props
export function dynGet(id, fallback) {
  try {
    const v = world.getDynamicProperty(id);
    return v === undefined ? fallback : v;
  } catch {
    return fallback;
  }
}

export function dynSet(id, value) {
  try {
    world.setDynamicProperty(id, value);
  } catch (e) {
    console.warn("[create] dynamic property write failed", id, e);
  }
}

export function getParam(key, name, fallback) {
  return dynGet(`${PARAM_PREFIX}${name}:${key}`, fallback);
}

export function setParam(key, name, value) {
  if (value === undefined || value === null) dynSet(`${PARAM_PREFIX}${name}:${key}`, undefined);
  else dynSet(`${PARAM_PREFIX}${name}:${key}`, value);
}

// ------------------------------------------------------------------ virtual storage
export function readStore(key) {
  const raw = dynGet(STORE_PREFIX + key, undefined);
  if (typeof raw !== "string" || raw.length === 0) return null;
  try {
    const v = JSON.parse(raw);
    return v && typeof v === "object" ? v : null;
  } catch {
    return null;
  }
}

export function writeStore(key, value) {
  if (value === null || value === undefined) {
    dynSet(STORE_PREFIX + key, undefined);
    return;
  }
  dynSet(STORE_PREFIX + key, JSON.stringify(value));
}

// ------------------------------------------------------------------ registry
export function loadRegistry() {
  tracked.clear();
  dimShortCache = { ...STANDARD_DIMS };
  shortDimId = { o: "minecraft:overworld", n: "minecraft:nether", e: "minecraft:the_end" };
  resetDimCache();
  let ids = [];
  try {
    ids = world.getDynamicPropertyIds();
  } catch {
    ids = [];
  }
  // custom dimension mappings first
  for (const id of ids) {
    if (id.startsWith(DIM_PREFIX)) {
      const short = id.slice(DIM_PREFIX.length);
      const dimId = dynGet(id, undefined);
      if (typeof dimId === "string") {
        shortDimId[short] = dimId;
        dimShortCache[dimId] = short;
      }
    }
  }
  for (const id of ids) {
    if (!id.startsWith(REG_PREFIX)) continue;
    if (!dynGet(id, false)) continue;
    const key = id.slice(REG_PREFIX.length);
    const p = parseKey(key);
    const dimId = shortDimId[p.short];
    if (!dimId) continue;
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y) || !Number.isFinite(p.z)) continue;
    try {
      tracked.set(key, { key, short: p.short, dimId, dim: getDim(dimId), x: p.x, y: p.y, z: p.z });
    } catch {
      /* dimension unavailable */
    }
  }
}

export function registerBlock(block) {
  if (!block) return undefined;
  const key = entryKey(block.dimension, block.location);
  let e = tracked.get(key);
  if (!e) {
    const p = parseKey(key);
    e = { key, short: p.short, dimId: block.dimension.id, dim: block.dimension, x: p.x, y: p.y, z: p.z };
    tracked.set(key, e);
    dynSet(REG_PREFIX + key, true);
  }
  return e;
}

export function unregisterKey(key) {
  tracked.delete(key);
  dynSet(REG_PREFIX + key, undefined);
  dynSet(STORE_PREFIX + key, undefined);
  for (const name of ["ms", "cr", "bf"]) dynSet(`${PARAM_PREFIX}${name}:${key}`, undefined);
}

export function getBlockAt(dim, x, y, z) {
  try {
    return dim.getBlock({ x: Math.floor(x), y: Math.floor(y), z: Math.floor(z) });
  } catch {
    return undefined;
  }
}

export function getEntryBlock(entry) {
  if (!entry) return undefined;
  return getBlockAt(entry.dim, entry.x, entry.y, entry.z);
}

// ------------------------------------------------------------------ items
export function maxStackFor(itemId) {
  return itemId === "create:wrench" || itemId === "create:goggles" ? 1 : 64;
}

export function dropItemStack(dim, x, y, z, itemId, count) {
  let left = Math.floor(count);
  if (!itemId || left <= 0) return;
  try {
    while (left > 0) {
      const n = Math.min(64, left);
      left -= n;
      dim.spawnItem(new ItemStack(itemId, n), { x: x + 0.5, y: y + 0.7, z: z + 0.5 });
    }
  } catch (e) {
    console.warn("[create] dropItemStack failed", itemId, e);
  }
}

/** Drop everything described by a virtual store object at a block position. */
export function dropStoreContents(dim, x, y, z, store) {
  if (!store) return;
  if (typeof store.i === "string" && store.n > 0) dropItemStack(dim, x, y, z, store.i, store.n);
  if (store.items && typeof store.items === "object") {
    for (const [id, n] of Object.entries(store.items)) dropItemStack(dim, x, y, z, id, n);
  }
  if (store.in && typeof store.in === "object") {
    for (const [id, n] of Object.entries(store.in)) dropItemStack(dim, x, y, z, id, n);
  }
  if (store.out && typeof store.out === "object") {
    for (const [id, n] of Object.entries(store.out)) dropItemStack(dim, x, y, z, id, n);
  }
}

export function getPlayerContainer(player) {
  try {
    const inv = player.getComponent("minecraft:inventory");
    return inv && inv.container ? inv.container : undefined;
  } catch {
    return undefined;
  }
}

export function getHeldItem(player) {
  try {
    const c = getPlayerContainer(player);
    if (!c) return undefined;
    const slot = player.selectedSlotIndex ?? 0;
    return c.getItem(slot);
  } catch {
    return undefined;
  }
}

/**
 * Remove up to `amount` of `itemId` from the player's selected hotbar stack.
 * Returns how many were actually removed.
 */
export function consumeHeld(player, itemId, amount = 1) {
  try {
    const c = getPlayerContainer(player);
    if (!c) return 0;
    const slot = player.selectedSlotIndex ?? 0;
    const stack = c.getItem(slot);
    if (!stack || stack.typeId !== itemId) return 0;
    const take = Math.min(amount, stack.amount);
    const remaining = stack.amount - take;
    if (remaining > 0) {
      const ns = new ItemStack(itemId, remaining);
      c.setItem(slot, ns);
    } else {
      c.setItem(slot, undefined);
    }
    return take;
  } catch (e) {
    console.warn("[create] consumeHeld failed", e);
    return 0;
  }
}

export function giveItem(player, itemId, count = 1) {
  let left = Math.floor(count);
  if (!itemId || left <= 0) return 0;
  const givenTotal = left;
  try {
    const c = getPlayerContainer(player);
    while (left > 0 && c) {
      const n = Math.min(64, left);
      const leftover = c.addItem(new ItemStack(itemId, n));
      const used = leftover && typeof leftover.amount === "number" ? n - leftover.amount : n;
      left -= used;
      if (used <= 0) break;
    }
    if (left > 0) {
      // inventory full (or unavailable) -> drop at the player's feet
      dropItemStack(player.dimension, Math.floor(player.location.x), Math.floor(player.location.y),
        Math.floor(player.location.z), itemId, left);
      left = 0;
    }
  } catch (e) {
    console.warn("[create] giveItem failed", itemId, e);
  }
  return givenTotal - left;
}

// ------------------------------------------------------------------ feedback
export function actionBar(player, text) {
  try {
    player.onScreenDisplay.setActionBar(text);
  } catch {
    /* ignore */
  }
}

export function playSound(dim, soundId, loc, options) {
  try {
    dim.playSound(soundId, { x: loc.x + 0.5, y: loc.y + 0.5, z: loc.z + 0.5 }, options || { volume: 0.6, pitch: 1.0 });
  } catch {
    /* sound ids can differ between versions; never fail gameplay for feedback */
  }
}

export function particle(dim, particleId, loc) {
  try {
    dim.spawnParticle(particleId, { x: loc.x + 0.5, y: loc.y + 0.8, z: loc.z + 0.5 });
  } catch {
    /* ignore */
  }
}

export function safeCall(fn, fallback) {
  try {
    const v = fn();
    return v === undefined ? fallback : v;
  } catch {
    return fallback;
  }
}
