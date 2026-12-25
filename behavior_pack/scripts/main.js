// Entry point for Create: Bedrock Mechanics.
// Wires events once at load and drives all simulation from a single interval.
import { world, system } from "@minecraft/server";
import { B, TUNING, TRACKED_BLOCKS } from "./config.js";
import {
  tracked, loadRegistry, unregisterKey, getBlockAt, readStore, getParam, setParam,
  dropStoreContents,
} from "./registry.js";
import {
  solveNetworks, markNetDirty, isNetDirty,
} from "./kinetics.js";
import { tickMachines, tickBurners } from "./machines.js";
import {
  registerComponents, registerInteractHandler, registerItemUseHandler, tickLogistics,
  updateGogglesHud,
} from "./handlers.js";
import { clock } from "./clock.js";

let lastTick = -1;
let lastSolve = -1e9;
let logisticsAcc = 0;
let goggleAcc = 0;
let cleanupAcc = 0;
let loopCount = 0;

/** Remove registry entries whose block is gone or replaced, dropping any virtual contents. */
export function cleanupRegistry() {
  for (const [key, entry] of [...tracked.entries()]) {
    const block = getBlockAt(entry.dim, entry.x, entry.y, entry.z);
    if (!block) continue; // unloaded chunk: keep state
    if (TRACKED_BLOCKS.has(block.typeId)) continue;
    const store = readStore(key);
    if (store) {
      try {
        dropStoreContents(entry.dim, entry.x, entry.y, entry.z, store);
      } catch { /* ignore */ }
    }
    unregisterKey(key);
    markNetDirty();
  }
}

/** Turn off cranks whose momentum expired so the network re-solves. */
function checkCrankExpiry(now) {
  for (const [key, entry] of tracked) {
    const expiry = Number(getParam(key, "cr", 0)) || 0;
    if (!(expiry > 0) || now < expiry) continue;
    const block = getBlockAt(entry.dim, entry.x, entry.y, entry.z);
    if (block && block.typeId === B.HAND_CRANK) {
      setParam(key, "cr", undefined);
      markNetDirty();
    } else if (!block || block.typeId !== B.HAND_CRANK) {
      setParam(key, "cr", undefined);
    }
  }
}

/** One simulation step. Runs every TUNING.LOOP_TICKS ticks on Bedrock. */
export function runLoop() {
  let now;
  try {
    now = typeof system.currentTick === "number" && system.currentTick > 0 ? system.currentTick : clock.tick + TUNING.LOOP_TICKS;
  } catch {
    now = clock.tick + TUNING.LOOP_TICKS;
  }
  if (now < clock.tick) now = clock.tick; // guard against non-monotonic clocks
  const elapsed = lastTick < 0 ? TUNING.LOOP_TICKS : Math.max(1, Math.min(40, now - lastTick));
  lastTick = now;
  clock.tick = now;
  loopCount++;

  cleanupAcc += elapsed;
  if (cleanupAcc >= 60) {
    cleanupAcc = 0;
    cleanupRegistry();
  }

  checkCrankExpiry(now);

  if (isNetDirty() || now - lastSolve >= TUNING.SOLVE_INTERVAL) {
    solveNetworks(now);
    lastSolve = now;
  }

  tickBurners(elapsed);
  tickMachines(elapsed);

  logisticsAcc += elapsed;
  if (logisticsAcc >= TUNING.LOGISTICS_INTERVAL) {
    logisticsAcc = 0;
    tickLogistics();
  }

  goggleAcc += elapsed;
  if (goggleAcc >= 10) {
    goggleAcc = 0;
    updateGogglesHud();
  }
}

/** Reset loop bookkeeping (used by tests). */
export function _resetLoopState() {
  lastTick = -1;
  lastSolve = -1e9;
  logisticsAcc = 0;
  goggleAcc = 0;
  cleanupAcc = 0;
  loopCount = 0;
}

export function getLoopStats() {
  return { lastTick, lastSolve, loopCount, clockTick: clock.tick };
}

// ------------------------------------------------------------------ boot
system.beforeEvents.startup.subscribe((event) => {
  try {
    registerComponents(event.blockComponentRegistry);
  } catch (e) {
    console.warn("[create] component registration failed", e);
  }
});

world.afterEvents.worldLoad.subscribe(() => {
  try {
    loadRegistry();
    markNetDirty();
  } catch (e) {
    console.warn("[create] worldLoad initialisation failed", e);
  }
});

registerInteractHandler();
registerItemUseHandler();

try {
  loadRegistry();
  markNetDirty();
} catch (e) {
  console.warn("[create] early registry load failed", e);
}

system.runInterval(runLoop, TUNING.LOOP_TICKS);
