// Kinetic network solver: graph of shafts/cogs/machines with rotation direction,
// speed, stress capacity and stress demand.
import {
  B, DIRS, ALL_DIRS, DIR_VEC, OPPOSITE, AXIS_DIRS, CONSUMER_IMPACT, KINETIC_TYPES, KINETIC_SOURCES,
  TUNING, WATER_IDS,
} from "./config.js";
import { tracked, getBlockAt, getParam, keyFrom, parseKey, entryKey } from "./registry.js";

// ------------------------------------------------------------------ state helpers
export function stateOfPerm(perm, name, fallback) {
  try {
    const v = perm.getState(name);
    return v === undefined ? fallback : v;
  } catch {
    return fallback;
  }
}

export function stateOf(block, name, fallback) {
  if (!block) return fallback;
  return stateOfPerm(block.permutation, name, fallback);
}

export function getAxis(block) {
  const v = Number(stateOf(block, "create:axis", 1));
  return v === 0 || v === 1 || v === 2 ? v : 1;
}

export function getFacing(block) {
  const v = Number(stateOf(block, "create:facing", 2));
  return Number.isInteger(v) && v >= 0 && v <= 5 ? v : 2;
}

export function getRunning(block) {
  const v = stateOf(block, "create:running", 0);
  return v === 1 || v === true;
}

export function getLit(block) {
  const v = stateOf(block, "create:lit", 0);
  return v === 1 || v === true;
}

export function setStateNum(block, name, value) {
  if (!block) return false;
  try {
    const cur = block.permutation.getState(name);
    if (cur === value) return false;
    block.setPermutation(block.permutation.withState(name, value));
    return true;
  } catch {
    return false;
  }
}

export function setRunning(block, on) {
  return setStateNum(block, "create:running", on ? 1 : 0);
}

export function setLit(block, on) {
  return setStateNum(block, "create:lit", on ? 1 : 0);
}

export function isPowered(block) {
  try {
    const p = block.getRedstonePower?.();
    return typeof p === "number" && p > 0;
  } catch {
    return false;
  }
}

/** Rotate a block's facing or axis (wrench behaviour). Returns true if changed. */
export function rotateBlock(block) {
  if (!block) return false;
  try {
    const perm = block.permutation;
    const facing = perm.getState("create:facing");
    if (facing !== undefined) {
      const next = (Number(facing) + 1) % 6;
      block.setPermutation(perm.withState("create:facing", next));
      return true;
    }
    const axis = perm.getState("create:axis");
    if (axis !== undefined) {
      const next = (Number(axis) + 1) % 3;
      block.setPermutation(perm.withState("create:axis", next));
      return true;
    }
  } catch {
    /* ignore */
  }
  return false;
}

// ------------------------------------------------------------------ ports
function alongPorts(dirs, kind) {
  const p = {};
  for (const d of dirs) p[d] = kind;
  return p;
}

/**
 * Return a map dir -> "axial" | "mesh" describing where this block can connect.
 * Edge rule: an edge flips rotation sign when either endpoint uses a "mesh" port
 * (cogwheels meshing at 90 degrees, or two cogwheels side by side).
 */
export function getPortsFor(typeId, axis, facing, powered) {
  const along = AXIS_DIRS[axis] || AXIS_DIRS[1];
  if (typeId === B.CLUTCH) return powered ? {} : alongPorts(along, "axial");
  if (typeId === B.SHAFT || typeId === B.GEARSHIFT || typeId === B.CHAIN_DRIVE || KINETIC_SOURCES.has(typeId)) {
    return alongPorts(along, "axial");
  }
  if (typeId === B.COGWHEEL || typeId === B.LARGE_COGWHEEL) {
    const p = {};
    for (const d of ALL_DIRS) p[d] = along.includes(d) ? "axial" : "mesh";
    return p;
  }
  if (typeId === B.GEARBOX || typeId === B.MILLSTONE) return alongPorts(ALL_DIRS, "axial");
  if (typeId === B.PRESS || typeId === B.MIXER) return { up: "axial", down: "axial" };
  if (typeId === B.CRUSHER) return alongPorts(along, "axial");
  // directional consumers: drill, saw, encased fan, deployer, pump
  if (CONSUMER_IMPACT[typeId] !== undefined) {
    const front = DIRS[facing];
    const p = {};
    for (const d of ALL_DIRS) if (d !== front) p[d] = "axial";
    return p;
  }
  return {};
}

// ------------------------------------------------------------------ sources
export function hasAdjacentWater(block) {
  if (!block) return false;
  try {
    const dim = block.dimension;
    const { x, y, z } = block.location;
    for (const d of ALL_DIRS) {
      const v = DIR_VEC[d];
      const nb = getBlockAt(dim, x + v.x, y + v.y, z + v.z);
      if (nb && WATER_IDS.has(nb.typeId)) return true;
    }
  } catch {
    /* ignore */
  }
  return false;
}

export function countSails(block) {
  if (!block) return 0;
  try {
    const dim = block.dimension;
    const { x, y, z } = block.location;
    const seen = new Set([`${x},${y},${z}`]);
    const queue = [{ x, y, z }];
    let head = 0;
    let count = 0;
    let explored = 0;
    while (head < queue.length && count < TUNING.WINDMILL_MAX_SAILS && explored < 600) {
      const cur = queue[head++];
      explored++;
      for (const d of ALL_DIRS) {
        const v = DIR_VEC[d];
        const nx = cur.x + v.x, ny = cur.y + v.y, nz = cur.z + v.z;
        const k = `${nx},${ny},${nz}`;
        if (seen.has(k)) continue;
        seen.add(k);
        const nb = getBlockAt(dim, nx, ny, nz);
        if (!nb) continue;
        if (nb.typeId === B.SAIL) {
          count++;
          if (count < TUNING.WINDMILL_MAX_SAILS) queue.push({ x: nx, y: ny, z: nz });
        }
      }
    }
    return count;
  } catch {
    return 0;
  }
}

export function windmillStats(sails) {
  if (sails < TUNING.WINDMILL_MIN_SAILS) return null;
  const speed = Math.min(16, 4 + 2 * Math.floor(sails / 8));
  const capacity = 128 + Math.min(896, sails * 8);
  return { speed, capacity };
}

/** Returns {speed, capacity, label} for an active source or null when idle. */
export function getSourceInfo(block, typeId, key, now) {
  switch (typeId) {
    case B.CREATIVE_MOTOR: {
      let speed = Number(getParam(key, "ms", TUNING.CREATIVE_MOTOR_DEFAULT_SPEED));
      if (!Number.isFinite(speed)) speed = TUNING.CREATIVE_MOTOR_DEFAULT_SPEED;
      speed = Math.max(-256, Math.min(256, speed));
      if (speed === 0) return null;
      return { speed, capacity: TUNING.CREATIVE_MOTOR_CAPACITY, label: "Creative Motor" };
    }
    case B.HAND_CRANK: {
      const expiry = Number(getParam(key, "cr", 0));
      if (!(now < expiry)) return null;
      return { speed: TUNING.HAND_CRANK_SPEED, capacity: TUNING.HAND_CRANK_CAPACITY, label: "Hand Crank" };
    }
    case B.WATER_WHEEL: {
      if (!hasAdjacentWater(block)) return null;
      return { speed: TUNING.WATER_WHEEL_SPEED, capacity: TUNING.WATER_WHEEL_CAPACITY, label: "Water Wheel" };
    }
    case B.LARGE_WATER_WHEEL: {
      if (!hasAdjacentWater(block)) return null;
      return { speed: TUNING.LARGE_WATER_WHEEL_SPEED, capacity: TUNING.LARGE_WATER_WHEEL_CAPACITY, label: "Large Water Wheel" };
    }
    case B.WINDMILL_BEARING: {
      const sails = countSails(block);
      const st = windmillStats(sails);
      if (!st) return null;
      return { speed: st.speed, capacity: st.capacity, label: "Windmill Bearing" };
    }
    default:
      return null;
  }
}

// ------------------------------------------------------------------ solver
/** A powered Gearshift reverses rotation across its axis: ports on the negative side get -1. */
const NEG_AXIS_DIR = { 0: "west", 1: "down", 2: "north" };
export function gearshiftPolarity(node, dir) {
  if (!node.flip) return 1;
  return dir === (NEG_AXIS_DIR[node.axis] || "down") ? -1 : 1;
}

let lastResults = new Map();
let lastNetworks = [];
let netDirty = true;

export function markNetDirty() {
  netDirty = true;
}

export function isNetDirty() {
  return netDirty;
}

export function getNetResult(key) {
  return lastResults.get(key) || null;
}

export function getNetworks() {
  return lastNetworks;
}

export function nearestNetwork(dimId, loc, maxDist = TUNING.GOGGLE_RANGE) {
  let best = null;
  let bestD = maxDist * maxDist;
  for (const net of lastNetworks) {
    if (net.dimId !== dimId) continue;
    const dx = net.center.x - loc.x, dy = net.center.y - loc.y, dz = net.center.z - loc.z;
    const d = dx * dx + dy * dy + dz * dz;
    if (d <= bestD) {
      bestD = d;
      best = net;
    }
  }
  return best;
}

/**
 * Recompute every kinetic network.
 * @param {number} now current tick counter used for hand crank expiry
 * @returns {{results: Map, networks: Array}}
 */
export function solveNetworks(now = 0) {
  const nodes = new Map();

  // 1. gather loaded kinetic nodes
  for (const [key, e] of tracked) {
    const block = getBlockAt(e.dim, e.x, e.y, e.z);
    if (!block) continue;
    const typeId = block.typeId;
    if (!KINETIC_TYPES.has(typeId)) continue;
    const axis = getAxis(block);
    const facing = getFacing(block);
    const powered = isPowered(block);
    const ports = getPortsFor(typeId, axis, facing, powered);
    const flip = typeId === B.GEARSHIFT && powered;
    nodes.set(key, {
      key, entry: e, block, typeId, axis, facing, powered, ports, flip,
      isSource: KINETIC_SOURCES.has(typeId),
      isConsumer: CONSUMER_IMPACT[typeId] !== undefined,
      impact: CONSUMER_IMPACT[typeId] || 0,
      source: null,
    });
  }

  // 2. evaluate sources
  for (const n of nodes.values()) {
    if (n.isSource) n.source = getSourceInfo(n.block, n.typeId, n.key, now);
  }

  // 3. connected components with relative rotation sign
  const results = new Map();
  const networks = [];
  const visited = new Set();
  let networkId = 0;

  for (const start of nodes.values()) {
    if (visited.has(start.key)) continue;
    const comp = [];
    const signs = new Map();
    const queue = [start];
    signs.set(start.key, 1);
    visited.add(start.key);
    let head = 0;

    while (head < queue.length) {
      const u = queue[head++];
      comp.push(u);
      for (const dir of Object.keys(u.ports)) {
        const kindU = u.ports[dir];
        const v = DIR_VEC[dir];
        const p = parseKey(u.key);
        const nkey = `${p.short}:${p.x + v.x}:${p.y + v.y}:${p.z + v.z}`;
        const nb = nodes.get(nkey);
        if (!nb) continue;
        const kindV = nb.ports[OPPOSITE[dir]];
        if (!kindV) continue;
        const edgeFactor = (kindU === "mesh" || kindV === "mesh") ? -1 : 1;
        // Symmetric across traversal direction: both endpoints' port polarity contribute.
        const nextSign = signs.get(u.key) * edgeFactor *
          gearshiftPolarity(u, dir) * gearshiftPolarity(nb, OPPOSITE[dir]);
        if (!signs.has(nb.key)) {
          signs.set(nb.key, nextSign);
          visited.add(nb.key);
          queue.push(nb);
        }
      }
    }

    if (comp.length === 0) continue;

    const activeSources = comp.filter((n) => n.source && Math.abs(n.source.speed) > 0);
    if (activeSources.length === 0) {
      for (const n of comp) {
        results.set(n.key, {
          key: n.key, rpm: 0, speed: 0, capacity: 0, demand: 0, overstressed: false,
          running: false, isSource: n.isSource, isConsumer: n.isConsumer, networkId: -1,
        });
        setRunning(n.block, false);
      }
      continue;
    }

    // strongest source defines speed and direction
    let winner = activeSources[0];
    for (const s of activeSources) {
      if (Math.abs(s.source.speed) > Math.abs(winner.source.speed)) winner = s;
    }
    const absSpeed = Math.abs(winner.source.speed);
    // Normalise so the winning source always reports its own signed speed,
    // no matter which node the BFS happened to start from.
    const dirSign = (winner.source.speed < 0 ? -1 : 1) * (signs.get(winner.key) || 1);

    let capacity = 0;
    for (const s of activeSources) capacity += s.source.capacity;
    let demandPerRpm = 0;
    for (const n of comp) demandPerRpm += n.impact;
    const demand = demandPerRpm * absSpeed;
    const overstressed = demand > capacity + 1e-9;
    const running = absSpeed > 0 && !overstressed;

    let cx = 0, cy = 0, cz = 0;
    const sources = [];
    for (const n of comp) {
      const sign = signs.get(n.key) || 1;
      const rpm = dirSign * sign * absSpeed;
      results.set(n.key, {
        key: n.key, rpm, speed: absSpeed, capacity, demand, overstressed, running,
        isSource: n.isSource, isConsumer: n.isConsumer, networkId,
      });
      setRunning(n.block, running);
      cx += n.entry.x;
      cy += n.entry.y;
      cz += n.entry.z;
      if (n.isSource && n.source) sources.push({ label: n.source.label, speed: n.source.speed, capacity: n.source.capacity });
    }
    networks.push({
      id: networkId,
      dimId: start.entry.dimId,
      center: { x: cx / comp.length, y: cy / comp.length, z: cz / comp.length },
      speed: absSpeed,
      capacity,
      demand,
      overstressed,
      running,
      nodeCount: comp.length,
      sources,
    });
    networkId++;
  }

  lastResults = results;
  lastNetworks = networks;
  netDirty = false;
  return { results, networks };
}

// Test helpers
export function _resetNetworkCache() {
  lastResults = new Map();
  lastNetworks = [];
  netDirty = true;
}
