// Item movement: chutes, funnels, depots, basins, machine buffers and vanilla containers.
import { ItemStack } from "@minecraft/server";
import { B, TUNING } from "./config.js";
import { readStore, writeStore, entryKey, getBlockAt, dropItemStack } from "./registry.js";
import { getFacing } from "./kinetics.js";
import { DIRS, OPPOSITE, DIR_VEC } from "./config.js";
import {
  MILL_BY_INPUT, CRUSH_BY_INPUT, SAW_BY_INPUT, FAN_BY_MODE, DEPLOYER_ITEMS,
} from "./recipes.js";

export function getVanillaContainer(block) {
  if (!block) return undefined;
  try {
    const comp = block.getComponent("minecraft:inventory");
    return comp && comp.container ? comp.container : undefined;
  } catch {
    return undefined;
  }
}

function sumCounts(obj) {
  let t = 0;
  if (obj) for (const v of Object.values(obj)) t += v;
  return t;
}

/** True when a buffer machine accepts this item as an input. */
export function machineAccepts(typeId, itemId) {
  switch (typeId) {
    case B.MILLSTONE:
      return MILL_BY_INPUT.has(itemId);
    case B.CRUSHER:
      return CRUSH_BY_INPUT.has(itemId);
    case B.SAW:
      return SAW_BY_INPUT.has(itemId);
    case B.FAN:
      return FAN_BY_MODE.washing.has(itemId) || FAN_BY_MODE.haunting.has(itemId);
    case B.DEPLOYER:
      return DEPLOYER_ITEMS.has(itemId);
    default:
      return false;
  }
}

/** Sum of item counts stored in a tracked block (any container type, including vanilla). */
export function countItems(block) {
  if (!block) return 0;
  const typeId = block.typeId;
  if (typeId === B.DEPOT || typeId === B.CHUTE) {
    const s = readStore(entryKey(block.dimension, block.location));
    return s && s.n > 0 ? s.n : 0;
  }
  if (typeId === B.BASIN) {
    const s = readStore(entryKey(block.dimension, block.location));
    return s && s.items ? sumCounts(s.items) : 0;
  }
  if (typeId === B.MILLSTONE || typeId === B.CRUSHER || typeId === B.SAW || typeId === B.FAN || typeId === B.DEPLOYER) {
    const s = readStore(entryKey(block.dimension, block.location));
    if (!s) return 0;
    return sumCounts(s.in) + sumCounts(s.out);
  }
  const c = getVanillaContainer(block);
  if (c) {
    let total = 0;
    try {
      for (let i = 0; i < c.size; i++) {
        const st = c.getItem(i);
        if (st) total += st.amount;
      }
    } catch {
      /* ignore */
    }
    return total;
  }
  return 0;
}

/**
 * Insert up to `max` items into a block.
 * Supports Depot, Basin, Chute, buffer machines (input side) and vanilla containers.
 * @returns {number} amount actually inserted
 */
export function insertIntoBlock(block, itemId, max = 1, maxStack = 64) {
  if (!block || !itemId || max <= 0) return 0;
  const typeId = block.typeId;
  const key = entryKey(block.dimension, block.location);
  const limit = Math.min(max, maxStack);

  if (typeId === B.DEPOT || typeId === B.CHUTE) {
    const store = readStore(key) || { i: null, n: 0 };
    if (store.n > 0 && store.i !== itemId) return 0;
    const room = TUNING.DEPOT_CAP - (store.n || 0);
    const add = Math.min(limit, room);
    if (add <= 0) return 0;
    store.i = itemId;
    store.n = (store.n || 0) + add;
    writeStore(key, store);
    return add;
  }

  if (typeId === B.BASIN) {
    const store = readStore(key) || { items: {} };
    if (!store.items) store.items = {};
    const cur = store.items[itemId] || 0;
    const total = sumCounts(store.items);
    const add = Math.min(limit, TUNING.BASIN_PER_ITEM_CAP - cur, TUNING.BASIN_TOTAL_CAP - total);
    if (add <= 0) return 0;
    store.items[itemId] = cur + add;
    writeStore(key, store);
    return add;
  }

  if (typeId === B.MILLSTONE || typeId === B.CRUSHER || typeId === B.SAW || typeId === B.FAN || typeId === B.DEPLOYER) {
    if (!machineAccepts(typeId, itemId)) return 0;
    const store = readStore(key) || { in: {}, out: {} };
    if (!store.in) store.in = {};
    if (!store.out) store.out = {};
    const cur = store.in[itemId] || 0;
    const total = sumCounts(store.in);
    const add = Math.min(limit, TUNING.MACHINE_IN_CAP - total, 64 - cur);
    if (add <= 0) return 0;
    store.in[itemId] = cur + add;
    writeStore(key, store);
    return add;
  }

  const container = getVanillaContainer(block);
  if (container) {
    try {
      const leftover = container.addItem(new ItemStack(itemId, limit));
      const added = limit - (leftover && typeof leftover.amount === "number" ? leftover.amount : 0);
      return Math.max(0, added);
    } catch {
      return 0;
    }
  }
  return 0;
}

/**
 * Extract up to `max` items from a block.
 * Machines only give away items from their output buffer.
 * @returns {{id: string, count: number}|null}
 */
export function extractFromBlock(block, max = 1, maxStack = 64) {
  if (!block || max <= 0) return null;
  const typeId = block.typeId;
  const key = entryKey(block.dimension, block.location);
  const limit = Math.min(max, maxStack);

  if (typeId === B.DEPOT || typeId === B.CHUTE) {
    const store = readStore(key);
    if (!store || !store.i || !(store.n > 0)) return null;
    const take = Math.min(limit, store.n);
    store.n -= take;
    if (store.n <= 0) writeStore(key, null);
    else writeStore(key, store);
    return { id: store.i, count: take };
  }

  if (typeId === B.BASIN) {
    const store = readStore(key);
    if (!store || !store.items) return null;
    let pick = null;
    for (const [id, n] of Object.entries(store.items)) {
      if (n > 0) {
        pick = id;
        break;
      }
    }
    if (!pick) return null;
    const take = Math.min(limit, store.items[pick]);
    store.items[pick] -= take;
    if (store.items[pick] <= 0) delete store.items[pick];
    if (Object.keys(store.items).length === 0) writeStore(key, null);
    else writeStore(key, store);
    return { id: pick, count: take };
  }

  if (typeId === B.MILLSTONE || typeId === B.CRUSHER || typeId === B.SAW || typeId === B.FAN || typeId === B.DEPLOYER) {
    const store = readStore(key);
    if (!store || !store.out) return null;
    let pick = null;
    for (const [id, n] of Object.entries(store.out)) {
      if (n > 0) {
        pick = id;
        break;
      }
    }
    if (!pick) return null;
    const take = Math.min(limit, store.out[pick]);
    store.out[pick] -= take;
    if (store.out[pick] <= 0) delete store.out[pick];
    if (Object.keys(store.out).length === 0 && (!store.in || Object.keys(store.in).length === 0)) writeStore(key, null);
    else writeStore(key, store);
    return { id: pick, count: take };
  }

  const container = getVanillaContainer(block);
  if (container) {
    try {
      for (let i = 0; i < container.size; i++) {
        const stack = container.getItem(i);
        if (!stack || stack.amount <= 0) continue;
        const take = Math.min(limit, stack.amount);
        if (take >= stack.amount) {
          container.setItem(i, undefined);
        } else {
          container.setItem(i, new ItemStack(stack.typeId, stack.amount - take));
        }
        return { id: stack.typeId, count: take };
      }
    } catch {
      return null;
    }
  }
  return null;
}

// ------------------------------------------------------------------ logistics ticks
/** Chute: pulls one item from the block above, pushes one item into the block below. */
export function tickChute(entry, block) {
  const key = entry.key;
  const { x, y, z } = entry;
  const dim = entry.dim;
  const above = getBlockAt(dim, x, y + 1, z);
  const below = getBlockAt(dim, x, y - 1, z);
  const store = readStore(key) || { i: null, n: 0 };

  if (above && (!store.i || store.n < TUNING.DEPOT_CAP)) {
    const got = extractFromBlock(above, 1, 64);
    if (got) {
      if (!store.i || store.i === got.id) {
        store.i = got.id;
        store.n = (store.n || 0) + got.count;
      } else {
        // should not happen (guarded by above), but never delete items
        const back = insertIntoBlock(above, got.id, got.count, 64);
        if (back < got.count) dropItemStack(dim, x, y + 1, z, got.id, got.count - back);
      }
    }
  }

  if (below && store.i && store.n > 0) {
    const moved = insertIntoBlock(below, store.i, 1, 64);
    if (moved > 0) {
      store.n -= moved;
      if (store.n <= 0) {
        store.i = null;
        store.n = 0;
      }
    }
  }

  if (store.i && store.n > 0) writeStore(key, store);
  else writeStore(key, null);
}

/** Andesite Funnel: pulls from the block behind, pushes into the block in front. */
export function tickFunnel(entry, block) {
  const dim = entry.dim;
  const { x, y, z } = entry;
  let facing = 2;
  try {
    facing = getFacing(block);
  } catch {
    facing = 2;
  }
  const front = DIRS[facing];
  const back = OPPOSITE[front];
  const fv = DIR_VEC[front], bv = DIR_VEC[back];
  const source = getBlockAt(dim, x + bv.x, y + bv.y, z + bv.z);
  const target = getBlockAt(dim, x + fv.x, y + fv.y, z + fv.z);
  if (!source || !target) return;
  const got = extractFromBlock(source, 1, 64);
  if (!got) return;
  const moved = insertIntoBlock(target, got.id, got.count, 64);
  if (moved < got.count) {
    const rest = got.count - moved;
    const back = insertIntoBlock(source, got.id, rest, 64);
    if (back < rest) dropItemStack(dim, x + fv.x, y + fv.y, z + fv.z, got.id, rest - back);
  }
}
