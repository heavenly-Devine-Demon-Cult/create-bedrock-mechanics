// Block callbacks, right-click handling, goggles HUD and component registration.
import { world, system } from "@minecraft/server";
import {
  B, I, TUNING, DIRS, ALL_DIRS, DIR_VEC, KINETIC_TYPES, MACHINE_TYPES, TRACKED_BLOCKS,
  INTERACTIVE_BLOCKS, SIMPLE_BLOCKS, ALL_CUSTOM_BLOCKS, FUELS, WATER_IDS, LAVA_IDS,
  BEDROCK_DIR_TO_FACING,
} from "./config.js";
import {
  tracked, entryKey, registerBlock, unregisterKey, getBlockAt, getDim, readStore, writeStore,
  getParam, setParam, dropStoreContents, getHeldItem, consumeHeld, giveItem, actionBar,
  playSound, particle, safeCall,
} from "./registry.js";
import {
  markNetDirty, rotateBlock, getLit, nearestNetwork, getNetResult, getFacing, getAxis,
} from "./kinetics.js";
import {
  insertIntoBlock, extractFromBlock, machineAccepts, tickChute, tickFunnel,
} from "./logistics.js";
import { getBurnerFuel, addBurnerFuel } from "./machines.js";
import {
  describeBlock, openMotorForm, openWrenchForm, prettyId,
} from "./ui.js";
import { clock } from "./clock.js";

// Kinetic blocks that only do something when a wrench is used on them.
// All other interactions pass through so blocks can be placed against them.
export const PASSIVE_KINETIC = new Set([
  B.SHAFT, B.COGWHEEL, B.LARGE_COGWHEEL, B.GEARBOX, B.CLUTCH, B.GEARSHIFT, B.CHAIN_DRIVE,
]);

// ------------------------------------------------------------------ placement
/** Map a clicked face (Direction string or 0..5) to a kinetic axis. */
export function axisForFacing(facingIdx) {
  if (facingIdx === 0 || facingIdx === 1) return 1; // down/up -> vertical
  if (facingIdx === 4 || facingIdx === 5) return 0; // west/east -> x
  return 2;                                         // north/south -> z
}

export function placementPermutation(perm, face) {
  let next = perm;
  const f = typeof face === "number" ? face : (BEDROCK_DIR_TO_FACING[face] ?? 2);
  try {
    if (next.getState("create:axis") !== undefined) {
      next = next.withState("create:axis", axisForFacing(f));
    }
  } catch { /* state not present */ }
  try {
    if (next.getState("create:facing") !== undefined) {
      next = next.withState("create:facing", f);
    }
  } catch { /* state not present */ }
  return next;
}

export function handleBeforePlace(event) {
  try {
    event.permutationToPlace = placementPermutation(event.permutationToPlace, event.face);
  } catch (e) {
    console.warn("[create] failed to orient placed block", e);
  }
}

export function handlePlaced(event) {
  try {
    const block = event && event.block;
    if (!block) return;
    if (TRACKED_BLOCKS.has(block.typeId)) {
      registerBlock(block);
      markNetDirty();
    }
  } catch (e) {
    console.warn("[create] onPlace failed", e);
  }
}

export function handleBroken(event) {
  try {
    const block = event && event.block;
    if (!block) return;
    const dim = block.dimension;
    const dimId = dim.id;
    const key = entryKey(dim, block.location);
    const loc = {
      x: Math.floor(block.location.x),
      y: Math.floor(block.location.y),
      z: Math.floor(block.location.z),
    };
    const store = readStore(key);
    unregisterKey(key);
    markNetDirty();
    if (store) {
      // Dropping items is deferred one tick so it never runs inside a read-only callback.
      system.run(() => {
        try {
          dropStoreContents(getDim(dimId), loc.x, loc.y, loc.z, store);
        } catch { /* ignore */ }
      });
    }
  } catch (e) {
    console.warn("[create] onPlayerBreak failed", e);
  }
}

const componentCallbacks = {
  beforeOnPlayerPlace: (event) => handleBeforePlace(event),
  onPlace: (event) => handlePlaced(event),
  onPlayerBreak: (event) => handleBroken(event),
};

export function registerComponents(registry) {
  registry.registerCustomComponent("create:kinetic", { ...componentCallbacks });
  registry.registerCustomComponent("create:machine", { ...componentCallbacks });
  registry.registerCustomComponent("create:storage", { ...componentCallbacks });
  registry.registerCustomComponent("create:burner", { ...componentCallbacks });
}

// ------------------------------------------------------------------ interaction helpers
function liveHeldStack(player, hintId) {
  const st = getHeldItem(player);
  if (st && (!hintId || st.typeId === hintId)) return st;
  if (hintId) return { typeId: hintId, amount: 1 };
  return undefined;
}

function statusLine(block) {
  return describeBlock(block).split("\n").slice(0, 3).join(" | ");
}

function useBurner(player, block, key, heldId) {
  const fuel = heldId ? FUELS[heldId] : undefined;
  if (fuel) {
    const taken = consumeHeld(player, heldId, 1);
    if (taken > 0) {
      const total = addBurnerFuel(block, key, fuel);
      playSound(block.dimension, "fire.ignite", block.location, { volume: 0.6, pitch: 1.0 });
      particle(block.dimension, "minecraft:basic_flame_particle", block.location);
      actionBar(player, `Fuel added (+${Math.round(fuel / 20)}s). Total: ${Math.round(total / 20)}s`);
      return;
    }
  }
  if (!heldId) {
    const left = getBurnerFuel(key);
    actionBar(player, left > 0
      ? `Blaze Burner lit - ${Math.ceil(left / 20)}s of fuel remaining`
      : "Blaze Burner unlit - use coal, charcoal or a blaze rod");
    return;
  }
  actionBar(player, "Blaze Burner accepts coal, charcoal or blaze rods");
}

function useDepotLike(player, block, key, heldId, heldStack, label) {
  if (!heldId) {
    const got = extractFromBlock(block, 64);
    if (got) {
      giveItem(player, got.id, got.count);
      playSound(block.dimension, "random.pop", block.location, { volume: 0.5, pitch: 1.2 });
      actionBar(player, `Took ${got.count}x ${prettyId(got.id)} from ${label}`);
    } else {
      actionBar(player, `${label} is empty`);
    }
    return;
  }
  const amount = heldStack ? heldStack.amount : 1;
  const moved = insertIntoBlock(block, heldId, amount, 64);
  if (moved > 0) {
    consumeHeld(player, heldId, moved);
    playSound(block.dimension, "random.pop", block.location, { volume: 0.4, pitch: 1.5 });
    actionBar(player, `Stored ${moved}x ${prettyId(heldId)} in ${label}`);
  } else {
    actionBar(player, `${label} is full or already holds a different item`);
  }
}

function useBasin(player, block, heldId, heldStack) {
  if (!heldId) {
    const got = extractFromBlock(block, 64);
    if (got) {
      giveItem(player, got.id, got.count);
      actionBar(player, `Took ${got.count}x ${prettyId(got.id)} from Basin`);
    } else {
      actionBar(player, "Basin is empty");
    }
    return;
  }
  const amount = heldStack ? heldStack.amount : 1;
  const moved = insertIntoBlock(block, heldId, amount, 64);
  if (moved > 0) {
    consumeHeld(player, heldId, moved);
    playSound(block.dimension, "random.pop", block.location, { volume: 0.4, pitch: 1.4 });
    actionBar(player, `Stored ${moved}x ${prettyId(heldId)} in Basin`);
  } else {
    actionBar(player, "Basin is full");
  }
}

function useFunnel(player, block, heldId, heldStack) {
  if (!heldId) {
    actionBar(player, statusLine(block));
    return;
  }
  let facing = 2;
  try { facing = getFacing(block); } catch { facing = 2; }
  const v = DIR_VEC[DIRS[facing]];
  const front = getBlockAt(block.dimension, block.location.x + v.x, block.location.y + v.y, block.location.z + v.z);
  if (!front) {
    actionBar(player, "Funnel has nothing in front to insert into");
    return;
  }
  const amount = heldStack ? heldStack.amount : 1;
  const moved = insertIntoBlock(front, heldId, amount, 64);
  if (moved > 0) {
    consumeHeld(player, heldId, moved);
    actionBar(player, `Inserted ${moved}x ${prettyId(heldId)} into ${prettyId(front.typeId)}`);
  } else {
    actionBar(player, `Cannot insert ${prettyId(heldId)} into ${prettyId(front.typeId)}`);
  }
}

function useBufferMachine(player, block, key, heldId, heldStack) {
  if (!heldId) {
    const got = extractFromBlock(block, 64);
    if (got) {
      giveItem(player, got.id, got.count);
      playSound(block.dimension, "random.pop", block.location, { volume: 0.5, pitch: 1.2 });
      actionBar(player, `Took ${got.count}x ${prettyId(got.id)}`);
    } else {
      actionBar(player, describeBlock(block).split("\n").join(" | ") || `${prettyId(block.typeId)} is empty`);
    }
    return;
  }
  const amount = heldStack ? heldStack.amount : 1;
  const moved = insertIntoBlock(block, heldId, amount, 64);
  if (moved > 0) {
    consumeHeld(player, heldId, moved);
    actionBar(player, `Inserted ${moved}x ${prettyId(heldId)} into ${prettyId(block.typeId)}`);
  } else if (machineAccepts(block.typeId, heldId)) {
    actionBar(player, `${prettyId(block.typeId)} input buffer is full`);
  } else {
    actionBar(player, `${prettyId(block.typeId)} does not accept ${prettyId(heldId)}`);
  }
}

function usePump(player, block, key, heldId, heldStack, sneaking) {
  const store = readStore(key) || { fluid: null, amount: 0 };
  if (!heldId) {
    if (sneaking) {
      let facing = 2;
      try { facing = getFacing(block); } catch { facing = 2; }
      const v = DIR_VEC[DIRS[facing]];
      const front = getBlockAt(block.dimension, block.location.x + v.x, block.location.y + v.y, block.location.z + v.z);
      if (!front) {
        actionBar(player, "No block in front of the pump");
        return;
      }
      if (!store.fluid || !(store.amount > 0)) {
        actionBar(player, "Pump tank is empty");
        return;
      }
      if (front.typeId !== "minecraft:air") {
        actionBar(player, `Cannot place ${prettyId(store.fluid)} here: front block is ${prettyId(front.typeId)}`);
        return;
      }
      const fluidId = store.fluid === "lava" ? "minecraft:lava" : "minecraft:water";
      try {
        front.setType(fluidId);
      } catch {
        actionBar(player, "Could not place fluid");
        return;
      }
      store.amount -= 1;
      if (store.amount <= 0) {
        store.fluid = null;
        store.amount = 0;
        writeStore(key, null);
      } else {
        writeStore(key, store);
      }
      playSound(block.dimension, "bucket.empty_water", block.location, { volume: 0.5, pitch: 1.0 });
      actionBar(player, `Placed ${prettyId(fluidId)} (${store.amount} buckets left)`);
      return;
    }
    actionBar(player, statusLine(block));
    return;
  }
  if (heldId === "minecraft:water_bucket" || heldId === "minecraft:lava_bucket") {
    const kind = heldId === "minecraft:lava_bucket" ? "lava" : "water";
    if (store.amount >= TUNING.TANK_CAP) {
      actionBar(player, "Pump tank is full");
      return;
    }
    if (store.fluid && store.fluid !== kind) {
      actionBar(player, `Pump tank already contains ${prettyId(store.fluid)}`);
      return;
    }
    const taken = consumeHeld(player, heldId, 1);
    if (taken <= 0) {
      actionBar(player, "Could not take the bucket");
      return;
    }
    giveItem(player, "minecraft:bucket", 1);
    store.fluid = kind;
    store.amount += 1;
    writeStore(key, store);
    playSound(block.dimension, "bucket.fill_water", block.location, { volume: 0.5, pitch: 1.0 });
    actionBar(player, `Tank: ${store.amount}/${TUNING.TANK_CAP} buckets of ${prettyId(kind)}`);
    return;
  }
  if (heldId === "minecraft:bucket") {
    if (!store.fluid || !(store.amount > 0)) {
      actionBar(player, "Pump tank is empty");
      return;
    }
    const taken = consumeHeld(player, "minecraft:bucket", 1);
    if (taken <= 0) {
      actionBar(player, "Could not take the bucket");
      return;
    }
    const fluidId = store.fluid === "lava" ? "minecraft:lava_bucket" : "minecraft:water_bucket";
    giveItem(player, fluidId, 1);
    store.amount -= 1;
    if (store.amount <= 0) {
      store.fluid = null;
      store.amount = 0;
      writeStore(key, null);
    } else {
      writeStore(key, store);
    }
    playSound(block.dimension, "bucket.fill_water", block.location, { volume: 0.5, pitch: 1.0 });
    actionBar(player, `Filled ${prettyId(fluidId)} (${store.amount} buckets left in tank)`);
    return;
  }
  actionBar(player, statusLine(block));
}

function useHandCrank(player, block, key) {
  const now = clock.tick;
  const cur = Number(getParam(key, "cr", 0)) || 0;
  const base = Math.max(cur, now);
  const next = Math.min(base + TUNING.HAND_CRANK_TICKS, now + TUNING.HAND_CRANK_MAX_TICKS);
  setParam(key, "cr", next);
  registerBlock(block);
  markNetDirty();
  particle(block.dimension, "minecraft:basic_crit_particle", block.location);
  playSound(block.dimension, "random.click", block.location, { volume: 0.5, pitch: 0.9 });
  actionBar(player, `Cranking... network runs for ${Math.ceil((next - now) / 20)}s`);
}

/**
 * Apply the right-click action for an interactive Create block.
 * Called from system.run after the interaction event was cancelled.
 */
export function handleInteractNow(player, block, face, hintItemId, sneakingHint) {
  if (!player || !block || typeof block.typeId !== "string") return;
  const typeId = block.typeId;
  const key = entryKey(block.dimension, block.location);
  let sneaking = !!sneakingHint;
  try {
    if (typeof player.isSneaking === "boolean") sneaking = player.isSneaking;
  } catch { /* keep hint */ }
  const heldStack = liveHeldStack(player, hintItemId);
  const heldId = heldStack ? heldStack.typeId : (hintItemId || null);

  // ---- wrench on any Create block
  if (heldId === I.WRENCH) {
    if (sneaking) {
      if (rotateBlock(block)) {
        markNetDirty();
        playSound(block.dimension, "random.click", block.location, { volume: 0.5, pitch: 1.1 });
        actionBar(player, `${prettyId(typeId)} rotated`);
      } else {
        actionBar(player, `${prettyId(typeId)} cannot be rotated`);
      }
    } else {
      openWrenchForm(player, block);
    }
    return;
  }
  if (SIMPLE_BLOCKS.has(typeId)) return;
  if (!INTERACTIVE_BLOCKS.has(typeId)) return;

  // Keep the registry in sync for blocks that were placed by commands or older sessions.
  registerBlock(block);

  switch (typeId) {
    case B.CREATIVE_MOTOR:
      openMotorForm(player, block);
      return;
    case B.HAND_CRANK:
      useHandCrank(player, block, key);
      return;
    case B.WATER_WHEEL:
    case B.LARGE_WATER_WHEEL:
    case B.WINDMILL_BEARING:
      actionBar(player, describeBlock(block).split("\n").slice(0, 5).join(" | "));
      return;
    case B.BLAZE_BURNER:
      useBurner(player, block, key, heldId);
      return;
    case B.DEPOT:
      useDepotLike(player, block, key, heldId, heldStack, "Depot");
      return;
    case B.BASIN:
      useBasin(player, block, heldId, heldStack);
      return;
    case B.CHUTE:
      useDepotLike(player, block, key, heldId, heldStack, "Chute");
      return;
    case B.FUNNEL:
      useFunnel(player, block, heldId, heldStack);
      return;
    case B.PUMP:
      usePump(player, block, key, heldId, heldStack, sneaking);
      return;
    case B.MILLSTONE:
    case B.CRUSHER:
    case B.SAW:
    case B.FAN:
    case B.DEPLOYER:
      useBufferMachine(player, block, key, heldId, heldStack);
      return;
    case B.PRESS:
    case B.MIXER:
      if (!heldId) actionBar(player, `${prettyId(typeId)} | ${describeBlock(block).split("\n").join(" | ")}`);
      else actionBar(player, typeId === B.PRESS
        ? "Mechanical Press processes items placed on a Depot or Basin below it"
        : "Mechanical Mixer mixes items placed in a Basin below it");
      return;
    default:
      if (MACHINE_TYPES.has(typeId)) {
        actionBar(player, `${prettyId(typeId)} | ${describeBlock(block).split("\n").join(" | ")}`);
      } else if (KINETIC_TYPES.has(typeId)) {
        actionBar(player, describeBlock(block).split("\n").slice(0, 5).join(" | "));
      }
      return;
  }
}

// ------------------------------------------------------------------ goggles
const lastGoggleToggle = new Map();

export function gogglesEnabled(player) {
  if (!player) return false;
  try {
    return !!getParam(player.id, "gg", false);
  } catch {
    return false;
  }
}

export function toggleGoggles(player) {
  if (!player || !player.id) return;
  const now = clock.tick;
  const prev = lastGoggleToggle.get(player.id);
  // itemUse + block interaction can both fire for one tap; debounce them into one toggle.
  if (prev !== undefined && Math.abs(now - prev) <= 1) return;
  lastGoggleToggle.set(player.id, now);
  const on = !gogglesEnabled(player);
  setParam(player.id, "gg", on ? true : undefined);
  actionBar(player, on ? "Engineer's Goggles: ON (network overlay)" : "Engineer's Goggles: OFF");
}

export function updateGogglesHud() {
  let players = [];
  try {
    players = world.getAllPlayers() || [];
  } catch {
    return;
  }
  for (const player of players) {
    if (!gogglesEnabled(player)) continue;
    let net = null;
    try {
      net = nearestNetwork(player.dimension.id, player.location, TUNING.GOGGLE_RANGE);
    } catch {
      net = null;
    }
    if (!net) {
      actionBar(player, "Goggles: no kinetic network within 12 blocks");
    } else {
      const state = net.overstressed ? "OVERSTRESSED" : (net.running ? "Running" : "Idle");
      const base = `${net.speed} RPM | Stress ${Math.round(net.demand)} / ${Math.round(net.capacity)} SU | `;
      if (net.overstressed) {
        // Red warning text; fall back to a plain action bar if formatting fails.
        try {
          player.onScreenDisplay.setActionBar(`§c${base}OVERSTRESSED§r`);
        } catch {
          actionBar(player, base + state);
        }
      } else {
        actionBar(player, base + state);
      }
    }
  }
}

// ------------------------------------------------------------------ event registration
export function registerInteractHandler() {
  world.beforeEvents.playerInteractWithBlock.subscribe((ev) => {
    try {
      const block = ev.block;
      if (!block) return;
      const typeId = block.typeId;
      const itemId = ev.itemStack ? ev.itemStack.typeId : undefined;

      // Goggles toggling when tapping any Create block
      if (itemId === I.GOGGLES && ALL_CUSTOM_BLOCKS.has(typeId)) {
        ev.cancel = true;
        const player = ev.player;
        system.run(() => toggleGoggles(player));
        return;
      }

      const isWrench = itemId === I.WRENCH;
      const interactive = INTERACTIVE_BLOCKS.has(typeId);
      if (!interactive && !(isWrench && ALL_CUSTOM_BLOCKS.has(typeId))) return;
      if (interactive && PASSIVE_KINETIC.has(typeId) && !isWrench) return;

      if (!ev.isFirstEvent) {
        ev.cancel = true;
        return;
      }
      ev.cancel = true;

      const player = ev.player;
      const dimId = block.dimension.id;
      const loc = { x: block.location.x, y: block.location.y, z: block.location.z };
      const face = typeof ev.blockFace === "number" ? ev.blockFace : (BEDROCK_DIR_TO_FACING[ev.blockFace] ?? 2);
      let sneaking = false;
      try { sneaking = !!player.isSneaking; } catch { sneaking = false; }
      system.run(() => {
        try {
          const live = getBlockAt(getDim(dimId), loc.x, loc.y, loc.z);
          if (!live || live.typeId !== typeId) return;
          handleInteractNow(player, live, face, itemId, sneaking);
        } catch (e) {
          console.warn("[create] interaction failed", e);
        }
      });
    } catch (e) {
      console.warn("[create] playerInteractWithBlock handler error", e);
    }
  });
}

export function registerItemUseHandler() {
  world.afterEvents.itemUse.subscribe((ev) => {
    try {
      const item = ev.itemStack;
      const player = ev.source;
      if (!item || !player) return;
      if (item.typeId === I.GOGGLES) {
        toggleGoggles(player);
      } else if (item.typeId === I.WRENCH) {
        actionBar(player, "Wrench: tap a Create block for status/network options, sneak + tap to rotate");
      }
    } catch (e) {
      console.warn("[create] itemUse handler error", e);
    }
  });
}

export function tickLogistics() {
  for (const entry of tracked.values()) {
    const block = getBlockAt(entry.dim, entry.x, entry.y, entry.z);
    if (!block) continue;
    if (block.typeId === B.CHUTE) tickChute(entry, block);
    else if (block.typeId === B.FUNNEL) tickFunnel(entry, block);
  }
}
