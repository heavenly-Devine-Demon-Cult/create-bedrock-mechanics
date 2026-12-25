import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import {
  setupWorld, overworld, place, advance, interact, makePlayer, setHeld, held, heldCount,
  breakBlock, B, ItemStack, __mock, tracked, inventorySnapshot,
} from "./helpers.mjs";
import { readStore, writeStore, entryKey, getBlockAt, registerBlock } from "../behavior_pack/scripts/registry.js";
import {
  insertIntoBlock, extractFromBlock, countItems, machineAccepts, getVanillaContainer,
} from "../behavior_pack/scripts/logistics.js";
import { cleanupRegistry } from "../behavior_pack/scripts/main.js";

beforeEach(() => setupWorld());

const key = (x, y, z) => `o:${x}:${y}:${z}`;
const stack = (id, n = 1) => new ItemStack(id, n);

function take(player, block) {
  setHeld(player, null);
  return interact(block, player);
}

test("chute pulls one item per logistics tick from the container above and pushes below", () => {
  const dim = overworld();
  const chest = dim.attachContainer(0, 66, 0, 27, [stack("minecraft:cobblestone", 3)]);
  const chute = place(dim, 0, 65, 0, B.CHUTE);
  const depot = place(dim, 0, 64, 0, B.DEPOT);

  advance(5);
  assert.equal(chest.getItem(0).amount, 3, "first logistics tick happens at tick 10");
  advance(5);
  assert.equal(chest.getItem(0).amount, 2);
  assert.deepEqual(readStore(key(0, 64, 0)), { i: "minecraft:cobblestone", n: 1 });
  assert.equal(readStore(key(0, 65, 0)), null, "chute passes the item straight through");
  assert.equal(chute.typeId, B.CHUTE);

  advance(10);
  assert.equal(chest.getItem(0).amount, 1);
  assert.equal(readStore(key(0, 64, 0)).n, 2);
  advance(10);
  assert.equal(chest.getItem(0), undefined);
  assert.deepEqual(readStore(key(0, 64, 0)), { i: "minecraft:cobblestone", n: 3 });
  assert.equal(depot.typeId, B.DEPOT);

  advance(20);
  assert.deepEqual(readStore(key(0, 64, 0)), { i: "minecraft:cobblestone", n: 3 }, "nothing left to move");
});

test("chute stores items when there is no block below and can be emptied by hand", () => {
  const dim = overworld();
  const chest = dim.attachContainer(0, 66, 0, 27, [stack("minecraft:iron_ingot", 3)]);
  place(dim, 0, 65, 0, B.CHUTE);
  const player = makePlayer();

  advance(30);
  assert.deepEqual(readStore(key(0, 65, 0)), { i: "minecraft:iron_ingot", n: 3 });
  assert.equal(chest.getItem(0), undefined);

  take(player, dim.getBlock({ x: 0, y: 65, z: 0 }));
  assert.equal(held(player).typeId, "minecraft:iron_ingot");
  assert.equal(held(player).amount, 3);
  assert.equal(readStore(key(0, 65, 0)), null);
  assert.match(player.lastActionBar(), /Took 3x Iron Ingot from Chute/);

  // manual insertion into an empty chute
  setHeld(player, "create:brass_ingot", 5);
  interact(dim.getBlock({ x: 0, y: 65, z: 0 }), player);
  assert.deepEqual(readStore(key(0, 65, 0)), { i: "create:brass_ingot", n: 5 });
  assert.equal(heldCount(player, "create:brass_ingot"), 0);
});

test("chute holds at most 64 items and leaves the rest in the container above", () => {
  const dim = overworld();
  const chest = dim.attachContainer(0, 66, 0, 27, [stack("minecraft:dirt", 64), stack("minecraft:dirt", 6)]);
  place(dim, 0, 65, 0, B.CHUTE);
  advance(700);
  assert.deepEqual(readStore(key(0, 65, 0)), { i: "minecraft:dirt", n: 64 });
  assert.equal(chest.getItem(0), undefined);
  assert.equal(chest.getItem(1).amount, 6);
});

test("chute pushes into a vanilla container below and respects a full container", () => {
  const dim = overworld();
  const below = dim.attachContainer(0, 64, 0, 27);
  place(dim, 0, 65, 0, B.CHUTE);
  writeStore(key(0, 65, 0), { i: "create:brass_ingot", n: 3 });
  advance(10);
  assert.equal(below.getItem(0).typeId, "create:brass_ingot");
  assert.equal(below.getItem(0).amount, 1);
  assert.deepEqual(readStore(key(0, 65, 0)), { i: "create:brass_ingot", n: 2 });
  advance(20);
  assert.equal(below.getItem(0).amount, 3);
  assert.equal(readStore(key(0, 65, 0)), null);

  // full container: items stay in the chute
  const full = [];
  for (let i = 0; i < 27; i++) full.push(stack("minecraft:cobblestone", 64));
  const fullChest = dim.attachContainer(5, 64, 0, 27, full);
  place(dim, 5, 65, 0, B.CHUTE);
  writeStore(key(5, 65, 0), { i: "minecraft:dirt", n: 2 });
  advance(30);
  assert.deepEqual(readStore(key(5, 65, 0)), { i: "minecraft:dirt", n: 2 });
  assert.equal(fullChest.emptySlotsCount, 0);
});

test("chute chain moves items down two chutes into a depot", () => {
  const dim = overworld();
  const chest = dim.attachContainer(0, 67, 0, 27, [stack("minecraft:gold_ingot", 3)]);
  place(dim, 0, 66, 0, B.CHUTE);
  place(dim, 0, 65, 0, B.CHUTE);
  place(dim, 0, 64, 0, B.DEPOT);
  advance(40);
  assert.equal(chest.getItem(0), undefined);
  assert.deepEqual(readStore(key(0, 64, 0)), { i: "minecraft:gold_ingot", n: 3 });
  assert.equal(readStore(key(0, 65, 0)), null);
  assert.equal(readStore(key(0, 66, 0)), null);
});

test("funnel pulls from the block behind and pushes to the block in front (east)", () => {
  const dim = overworld();
  const behind = dim.attachContainer(0, 65, 0, 27, [stack("minecraft:iron_ingot", 3)]);
  place(dim, 1, 65, 0, B.FUNNEL, { "create:facing": 5 }); // faces east
  place(dim, 2, 65, 0, B.DEPOT);

  advance(10);
  assert.equal(behind.getItem(0).amount, 2);
  assert.deepEqual(readStore(key(2, 65, 0)), { i: "minecraft:iron_ingot", n: 1 });
  advance(20);
  assert.equal(behind.getItem(0), undefined);
  assert.deepEqual(readStore(key(2, 65, 0)), { i: "minecraft:iron_ingot", n: 3 });
});

test("funnel facing up pulls from below and pushes above", () => {
  const dim = overworld();
  const below = dim.attachContainer(5, 63, 0, 27, [stack("minecraft:sand", 2)]);
  place(dim, 5, 64, 0, B.FUNNEL, { "create:facing": 1 }); // faces up
  place(dim, 5, 65, 0, B.DEPOT);
  advance(20);
  assert.equal(below.getItem(0), undefined);
  assert.deepEqual(readStore(key(5, 65, 0)), { i: "minecraft:sand", n: 2 });
});

test("funnel moves items from a depot into a vanilla chest in front", () => {
  const dim = overworld();
  const depot = place(dim, 5, 65, 6, B.DEPOT);
  writeStore(key(5, 65, 6), { i: "minecraft:copper_ingot", n: 2 });
  place(dim, 5, 65, 5, B.FUNNEL, { "create:facing": 2 }); // faces north (-z)
  const chest = dim.attachContainer(5, 65, 4, 27);
  advance(20);
  assert.equal(readStore(key(5, 65, 6)), null);
  assert.equal(chest.getItem(0).typeId, "minecraft:copper_ingot");
  assert.equal(chest.getItem(0).amount, 2);
  assert.equal(depot.typeId, B.DEPOT);
});

test("funnel re-inserts the item into its source when the front cannot accept it", () => {
  const dim = overworld();
  const behind = dim.attachContainer(0, 65, 0, 27, [stack("minecraft:cobblestone", 1)]);
  place(dim, 1, 65, 0, B.FUNNEL, { "create:facing": 5 });
  dim.setBlock(2, 65, 0, "minecraft:stone");
  advance(30);
  assert.equal(behind.getItem(0).typeId, "minecraft:cobblestone");
  assert.equal(behind.getItem(0).amount, 1, "item returned to source, not lost");
});

test("funnel with a full target keeps items in the source", () => {
  const dim = overworld();
  const behind = dim.attachContainer(0, 65, 0, 27, [stack("minecraft:cobblestone", 2)]);
  place(dim, 1, 65, 0, B.FUNNEL, { "create:facing": 5 });
  const depot = place(dim, 2, 65, 0, B.DEPOT);
  writeStore(key(2, 65, 0), { i: "minecraft:dirt", n: 10 }); // different item -> depot refuses cobble
  advance(20);
  assert.equal(behind.getItem(0).amount, 2);
  assert.deepEqual(readStore(key(2, 65, 0)), { i: "minecraft:dirt", n: 10 });
  assert.equal(depot.typeId, B.DEPOT);
});

test("funnel empty-hand shows status and held item is inserted into the block in front", () => {
  const dim = overworld();
  const player = makePlayer();
  place(dim, 1, 65, 0, B.FUNNEL, { "create:facing": 5 });
  const depot = place(dim, 2, 65, 0, B.DEPOT);
  const funnel = dim.getBlock({ x: 1, y: 65, z: 0 });

  take(player, funnel);
  assert.match(player.lastActionBar(), /Facing: East/);

  setHeld(player, "minecraft:emerald", 4);
  interact(funnel, player);
  assert.deepEqual(readStore(key(2, 65, 0)), { i: "minecraft:emerald", n: 4 });
  assert.equal(heldCount(player, "minecraft:emerald"), 0);
  assert.match(player.lastActionBar(), /Inserted 4x Emerald into Depot/);

  // no block in front
  setupWorld();
  const d = overworld();
  const p = makePlayer();
  place(d, 1, 65, 0, B.FUNNEL, { "create:facing": 5 });
  setHeld(p, "minecraft:stick", 1);
  interact(d.getBlock({ x: 1, y: 65, z: 0 }), p);
  assert.equal(heldCount(p, "minecraft:stick"), 1);
  assert.match(p.lastActionBar(), /nothing in front/i);
});

// ------------------------------------------------------------------ virtual storage API
test("depot storage caps at 64 of one item type", () => {
  const dim = overworld();
  const depot = place(dim, 0, 64, 0, B.DEPOT);
  assert.equal(insertIntoBlock(depot, "minecraft:dirt", 100, 64), 64);
  assert.equal(insertIntoBlock(depot, "minecraft:dirt", 1, 64), 0);
  assert.equal(insertIntoBlock(depot, "minecraft:cobblestone", 1, 64), 0, "single item type only");
  assert.equal(countItems(depot), 64);
  assert.deepEqual(extractFromBlock(depot, 10), { id: "minecraft:dirt", count: 10 });
  assert.equal(countItems(depot), 54);
  assert.deepEqual(extractFromBlock(depot, 64), { id: "minecraft:dirt", count: 54 });
  assert.equal(extractFromBlock(depot, 1), null);
  assert.equal(readStore(key(0, 64, 0)), null);
});

test("basin respects 64 per type and 256 total, extracts in insertion order", () => {
  const dim = overworld();
  const basin = place(dim, 0, 64, 0, B.BASIN);
  assert.equal(insertIntoBlock(basin, "minecraft:dirt", 100, 64), 64);
  assert.equal(insertIntoBlock(basin, "minecraft:dirt", 1, 64), 0);
  assert.equal(insertIntoBlock(basin, "minecraft:cobblestone", 100, 64), 64);
  assert.equal(insertIntoBlock(basin, "minecraft:gravel", 100, 64), 64);
  assert.equal(insertIntoBlock(basin, "minecraft:sand", 100, 64), 64);
  assert.equal(insertIntoBlock(basin, "minecraft:stick", 1, 64), 0, "total cap of 256 reached");
  assert.equal(countItems(basin), 256);
  assert.deepEqual(extractFromBlock(basin, 64), { id: "minecraft:dirt", count: 64 });
  assert.equal(insertIntoBlock(basin, "minecraft:stick", 1, 64), 1);
  assert.equal(countItems(basin), 193);
});

test("machine buffers accept only valid inputs, cap at 32 input items, and expose only outputs", () => {
  const dim = overworld();
  const mill = place(dim, 0, 65, 0, B.MILLSTONE);
  assert.equal(machineAccepts(B.MILLSTONE, "minecraft:stick"), false);
  assert.equal(machineAccepts(B.MILLSTONE, "minecraft:wheat"), true);
  assert.equal(machineAccepts(B.CRUSHER, "minecraft:wheat"), false);
  assert.equal(machineAccepts(B.SAW, "minecraft:oak_planks"), true);
  assert.equal(machineAccepts(B.FAN, "minecraft:gravel"), true);
  assert.equal(machineAccepts(B.DEPLOYER, "create:brass_ingot"), true);
  assert.equal(machineAccepts(B.DEPLOYER, "minecraft:iron_ingot"), false);
  assert.equal(insertIntoBlock(mill, "minecraft:stick", 1, 64), 0);
  assert.equal(insertIntoBlock(mill, "minecraft:wheat", 100, 64), 32);
  assert.equal(insertIntoBlock(mill, "minecraft:wheat", 1, 64), 0);
  assert.equal(countItems(mill), 32);
  assert.equal(extractFromBlock(mill, 64), null, "inputs cannot be pulled out like outputs");
  writeStore(key(0, 65, 0), null);
});

test("vanilla containers can be used as item sources and sinks", () => {
  const dim = overworld();
  const chest = place(dim, 3, 64, 3, "minecraft:chest");
  const container = dim.attachContainer(3, 64, 3, 27);
  assert.equal(getVanillaContainer(chest), container);
  assert.equal(insertIntoBlock(chest, "minecraft:cobblestone", 10, 64), 10);
  assert.equal(countItems(chest), 10);
  assert.deepEqual(extractFromBlock(chest, 4), { id: "minecraft:cobblestone", count: 4 });
  assert.equal(countItems(chest), 6);
  assert.deepEqual(extractFromBlock(chest, 64), { id: "minecraft:cobblestone", count: 6 });
  assert.equal(extractFromBlock(chest, 1), null);

  // air or non-container blocks refuse both operations
  const air = dim.getBlock({ x: 50, y: 64, z: 50 });
  assert.equal(air, undefined);
  dim.setBlock(6, 64, 6, "minecraft:stone");
  const stone = dim.getBlock({ x: 6, y: 64, z: 6 });
  assert.equal(insertIntoBlock(stone, "minecraft:dirt", 1, 64), 0);
  assert.equal(extractFromBlock(stone, 1), null);
  assert.equal(countItems(stone), 0);
});

test("breaking a machine or basin drops buffered inputs, outputs and stored items", () => {
  const dim = overworld();
  const mill = place(dim, 0, 64, 0, B.MILLSTONE);
  writeStore(key(0, 64, 0), {
    in: { "minecraft:wheat": 2 },
    out: { "create:wheat_flour": 3, "minecraft:wheat_seeds": 1 },
  });
  breakBlock(mill);
  const dropped = {};
  for (const d of dim.spawnedItems) dropped[d.itemStack.typeId] = (dropped[d.itemStack.typeId] || 0) + d.itemStack.amount;
  assert.deepEqual(dropped, { "minecraft:wheat": 2, "create:wheat_flour": 3, "minecraft:wheat_seeds": 1 });
  assert.equal(tracked.has(key(0, 64, 0)), false);
  assert.equal(readStore(key(0, 64, 0)), null);

  setupWorld();
  const d = overworld();
  const basin = place(d, 0, 64, 0, B.BASIN);
  writeStore(key(0, 64, 0), { items: { "minecraft:andesite": 4, "create:andesite_alloy": 2 } });
  breakBlock(basin);
  const dropped2 = {};
  for (const it of d.spawnedItems) dropped2[it.itemStack.typeId] = (dropped2[it.itemStack.typeId] || 0) + it.itemStack.amount;
  assert.deepEqual(dropped2, { "minecraft:andesite": 4, "create:andesite_alloy": 2 });
});

test("cleanupRegistry drops contents and removes entries for replaced blocks, keeps unloaded ones", () => {
  const dim = overworld();
  const depot = place(dim, 1, 64, 1, B.DEPOT);
  writeStore(key(1, 64, 1), { i: "minecraft:diamond", n: 2 });
  const shaft = place(dim, 2, 64, 1, B.SHAFT);
  assert.equal(insertIntoBlock(depot, "minecraft:apple", 1, 64), 0);

  // simulate replacement without firing the custom component (e.g. /setblock)
  dim.setBlock(1, 64, 1, "minecraft:stone");
  dim.setBlock(2, 64, 1, "minecraft:stone");

  // entry for a position with no loaded block (mimics an unloaded chunk)
  const ghost = dim.setBlock(3, 64, 1, B.DEPOT);
  registerBlock(ghost);
  dim._blocks.delete("3,64,1");

  cleanupRegistry();
  assert.equal(tracked.has(key(1, 64, 1)), false);
  assert.equal(tracked.has(key(2, 64, 1)), false);
  assert.equal(tracked.has(key(3, 64, 1)), true, "missing/unloaded blocks are kept until the chunk loads");
  const dropped = dim.spawnedItems.map((s) => `${s.itemStack.typeId}x${s.itemStack.amount}`);
  assert.deepEqual(dropped, ["minecraft:diamondx2"]);
  assert.equal(shaft.typeId, B.SHAFT);
});
