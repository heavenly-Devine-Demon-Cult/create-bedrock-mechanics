// Shared helpers for the node:test suites. Drives the real add-on scripts through the mock API.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  __mock, simulateInteract, simulateItemUse, ItemStack, BlockPermutation,
} from "@minecraft/server";
import { __uiMock } from "@minecraft/server-ui";
import { resetDimCache, loadRegistry, tracked, entryKey } from "../behavior_pack/scripts/registry.js";
import { _resetNetworkCache, markNetDirty, solveNetworks } from "../behavior_pack/scripts/kinetics.js";
import { _resetProgress } from "../behavior_pack/scripts/machines.js";
import { _resetLoopState } from "../behavior_pack/scripts/main.js";
import { clock } from "../behavior_pack/scripts/clock.js";
import { B } from "../behavior_pack/scripts/config.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(__dirname, "..");

// Map block identifier -> custom component name, read from the real behavior pack JSON.
const BLOCK_COMPONENT = {};
for (const file of fs.readdirSync(path.join(ROOT, "behavior_pack", "blocks"))) {
  if (!file.endsWith(".json")) continue;
  const doc = JSON.parse(fs.readFileSync(path.join(ROOT, "behavior_pack", "blocks", file), "utf8"));
  const blk = doc["minecraft:block"];
  const comps = blk.components["minecraft:custom_components"];
  if (comps && comps.length) BLOCK_COMPONENT[blk.description.identifier] = comps[0];
}

// Fire the startup event once so the add-on registers its custom components.
__mock.fireStartup();

export function setupWorld() {
  __mock.reset();
  __uiMock.reset();
  _resetNetworkCache();
  _resetLoopState();
  _resetProgress();
  clock.tick = 0;
  resetDimCache();
  loadRegistry();
}

/** Register the startup event and return the registered component map. */
export function components() {
  return __mock.registry.components;
}

export function overworld() {
  return __mock.dim("minecraft:overworld");
}

export function nether() {
  return __mock.dim("minecraft:nether");
}

/** Place a block and fire its custom component onPlace callback (if it has one). */
export function place(dim, x, y, z, typeId, states) {
  const block = dim.setBlock(x, y, z, typeId, states);
  fireOnPlace(block);
  return block;
}

export function fireOnPlace(block) {
  const compName = BLOCK_COMPONENT[block.typeId];
  if (!compName) return;
  const comp = components().get(compName);
  if (comp && comp.onPlace) comp.onPlace({ block, dimension: block.dimension }, {});
  __mock.flushRuns();
}

/** Fire onPlayerBreak on a block, then remove it from the world. */
export function breakBlock(block) {
  const compName = BLOCK_COMPONENT[block.typeId];
  if (compName) {
    const comp = components().get(compName);
    if (comp && comp.onPlayerBreak) {
      comp.onPlayerBreak({ block, brokenBlockPermutation: block.permutation, player: undefined }, {});
    }
  }
  block.dimension.setAir(block.x, block.y, block.z);
  __mock.flushRuns();
}

export function advance(ticks) {
  __mock.advanceTicks(ticks);
}

export function interact(block, player, opts = {}) {
  return simulateInteract(block, player, opts);
}

export function itemUse(player, itemStack) {
  return simulateItemUse(player, itemStack);
}

export function makePlayer(loc = { x: 0, y: 64, z: 0 }, opts = {}) {
  return __mock.addPlayer({ ...opts, location: loc });
}

export function setHeld(player, itemId, amount = 1) {
  player.setHeld(itemId, amount);
}

export function held(player) {
  return player.getHeld();
}

export function heldCount(player, itemId) {
  let n = 0;
  for (const it of player._container._items) if (it && it.typeId === itemId) n += it.amount;
  return n;
}

export function inventorySnapshot(player) {
  const out = {};
  for (const it of player._container._items) {
    if (!it) continue;
    out[it.typeId] = (out[it.typeId] || 0) + it.amount;
  }
  return out;
}

export function state(block, name) {
  return block.permutation.getState(name);
}

export function net(block) {
  const key = entryKey(block.dimension, block.location);
  return tracked.has(key);
}

export function solve(now = 0) {
  return solveNetworks(now);
}

export function dirty() {
  markNetDirty();
}

export { __mock, __uiMock, ItemStack, BlockPermutation, tracked, clock, B };
