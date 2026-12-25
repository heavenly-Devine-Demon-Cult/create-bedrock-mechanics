import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import {
  setupWorld, overworld, place, state, advance, interact, makePlayer, setHeld, held,
  heldCount, B, __mock,
} from "./helpers.mjs";
import { readStore, entryKey, writeStore, setParam } from "../behavior_pack/scripts/registry.js";

beforeEach(() => setupWorld());

const key = (x, y, z) => `o:${x}:${y}:${z}`;

function collect(player) {
  const out = {};
  player._container._items.forEach((it, i) => {
    if (it) {
      out[it.typeId] = (out[it.typeId] || 0) + it.amount;
      player._container._items[i] = undefined;
    }
  });
  return out;
}

function insert(player, block, itemId, count = 1) {
  setHeld(player, itemId, count);
  return interact(block, player);
}

function take(player, block) {
  setHeld(player, null);
  return interact(block, player);
}

/** Take everything one interaction yields and merge it into a bag (clears the held slot afterwards). */
function bagTake(player, block, bag) {
  take(player, block);
  const got = collect(player);
  for (const [id, n] of Object.entries(got)) bag[id] = (bag[id] || 0) + n;
  return bag;
}

// depot(70) <- press(71) <- shaft(72) <- motor(73)
function pressRig(dim, x = 0, z = 0, base = 70) {
  const depot = place(dim, x, base, z, B.DEPOT);
  const press = place(dim, x, base + 1, z, B.PRESS);
  const shaft = place(dim, x, base + 2, z, B.SHAFT, { "create:axis": 1 });
  const motor = place(dim, x, base + 3, z, B.CREATIVE_MOTOR, { "create:axis": 1 });
  return { depot, press, shaft, motor };
}

// basin(70) <- mixer(71) <- shaft(72) <- motor(73); optional burner at 69
function mixerRig(dim, x = 0, z = 0, withBurner = false) {
  if (withBurner) place(dim, x, 69, z, B.BLAZE_BURNER);
  const basin = place(dim, x, 70, z, B.BASIN);
  const mixer = place(dim, x, 71, z, B.MIXER);
  const shaft = place(dim, x, 72, z, B.SHAFT, { "create:axis": 1 });
  const motor = place(dim, x, 73, z, B.CREATIVE_MOTOR, { "create:axis": 1 });
  return { basin, mixer, shaft, motor, burner: dim.getBlock({ x, y: 69, z }) };
}

function bufferRig(dim, type, facing = 2, x = 0, base = 64) {
  const motor = place(dim, x, base, 0, B.CREATIVE_MOTOR, { "create:axis": 1 });
  const machine = place(dim, x, base + 1, 0, type, facing === undefined ? undefined : { "create:facing": facing });
  return { motor, machine };
}

async function flushUi() {
  const { __uiMock } = await import("@minecraft/server-ui");
  await __uiMock.flush();
}

// ------------------------------------------------------------------ press
test("press: ingot -> sheet after 50 ticks at 16 RPM", async () => {
  const dim = overworld();
  const player = makePlayer();
  const { depot, motor } = pressRig(dim);

  insert(player, depot, "minecraft:iron_ingot", 1);
  assert.deepEqual(readStore(key(0, 70, 0)), { i: "minecraft:iron_ingot", n: 1 });
  assert.equal(heldCount(player, "minecraft:iron_ingot"), 0, "held ingot was consumed");

  advance(45);
  assert.deepEqual(readStore(key(0, 70, 0)), { i: "minecraft:iron_ingot", n: 1 }, "not done before cost is reached");
  advance(5);
  assert.deepEqual(readStore(key(0, 70, 0)), { i: "create:iron_sheet", n: 1 });
  assert.equal(state(motor, "create:running"), 1);
  assert.equal(dim.sounds.some((s) => s.soundId === "random.anvil_use"), true);

  advance(50);
  assert.deepEqual(readStore(key(0, 70, 0)), { i: "create:iron_sheet", n: 1 }, "output is not re-pressed");

  take(player, depot);
  assert.deepEqual(collect(player), { "create:iron_sheet": 1 });
  take(player, depot);
  assert.match(player.lastActionBar(), /empty/i);
});

test("press: all pressing recipes", () => {
  const cases = [
    ["minecraft:gold_ingot", "create:golden_sheet"],
    ["minecraft:copper_ingot", "create:copper_sheet"],
    ["create:brass_ingot", "create:brass_sheet"],
    ["minecraft:sugar_cane", "minecraft:paper"],
    ["minecraft:dirt", "minecraft:dirt_path"],
    ["minecraft:coarse_dirt", "minecraft:dirt_path"],
    ["minecraft:rooted_dirt", "minecraft:dirt_path"],
    ["minecraft:mycelium", "minecraft:dirt_path"],
    ["minecraft:podzol", "minecraft:dirt_path"],
    ["minecraft:grass_block", "minecraft:dirt_path"],
  ];
  for (const [input, output] of cases) {
    setupWorld();
    const d = overworld();
    const p = makePlayer();
    const { depot } = pressRig(d);
    insert(p, depot, input, 1);
    advance(50);
    assert.deepEqual(readStore(key(0, 70, 0)), { i: output, n: 1 }, `${input} -> ${output}`);
  }
});

test("press: a whole stack on a Depot is converted in one cycle", () => {
  const dim = overworld();
  const player = makePlayer();
  const { depot } = pressRig(dim);
  insert(player, depot, "minecraft:iron_ingot", 16);
  assert.equal(heldCount(player, "minecraft:iron_ingot"), 0);
  assert.deepEqual(readStore(key(0, 70, 0)), { i: "minecraft:iron_ingot", n: 16 });
  advance(45);
  assert.deepEqual(readStore(key(0, 70, 0)), { i: "minecraft:iron_ingot", n: 16 });
  advance(5);
  assert.deepEqual(readStore(key(0, 70, 0)), { i: "create:iron_sheet", n: 16 });
});

test("press: unpowered press does nothing", () => {
  const dim = overworld();
  const player = makePlayer();
  const { depot, motor } = pressRig(dim);
  setParam(key(0, 73, 0), "ms", 0);
  insert(player, depot, "minecraft:iron_ingot", 1);
  advance(200);
  assert.deepEqual(readStore(key(0, 70, 0)), { i: "minecraft:iron_ingot", n: 1 });
  assert.equal(state(motor, "create:running"), 0);
});

test("press: basin below processes one item per cycle and caps at 64", () => {
  const dim = overworld();
  const player = makePlayer();
  const basin = place(dim, 0, 70, 0, B.BASIN);
  place(dim, 0, 71, 0, B.PRESS);
  place(dim, 0, 72, 0, B.SHAFT, { "create:axis": 1 });
  place(dim, 0, 73, 0, B.CREATIVE_MOTOR, { "create:axis": 1 });

  insert(player, basin, "minecraft:iron_ingot", 3);
  advance(50);
  assert.deepEqual(readStore(key(0, 70, 0)).items, { "minecraft:iron_ingot": 2, "create:iron_sheet": 1 });
  advance(100);
  assert.deepEqual(readStore(key(0, 70, 0)).items, { "create:iron_sheet": 3 });
  advance(100);
  assert.deepEqual(readStore(key(0, 70, 0)).items, { "create:iron_sheet": 3 }, "sheets are not valid press inputs");
});

test("press: target may be directly below or one air gap below, not two", () => {
  const dim = overworld();
  const player = makePlayer();
  // one air gap: depot(70), air(71), press(72), shaft(73), motor(74)
  const depotA = place(dim, 0, 70, 0, B.DEPOT);
  dim.setAir(0, 71, 0);
  place(dim, 0, 72, 0, B.PRESS);
  place(dim, 0, 73, 0, B.SHAFT, { "create:axis": 1 });
  place(dim, 0, 74, 0, B.CREATIVE_MOTOR, { "create:axis": 1 });
  insert(player, depotA, "minecraft:copper_ingot", 1);
  advance(50);
  assert.deepEqual(readStore(key(0, 70, 0)), { i: "create:copper_sheet", n: 1 });

  // two air gaps: depot(70), air(71), air(72), press(73), shaft(74), motor(75)
  const depotB = place(dim, 5, 70, 0, B.DEPOT);
  dim.setAir(5, 71, 0);
  dim.setAir(5, 72, 0);
  place(dim, 5, 73, 0, B.PRESS);
  place(dim, 5, 74, 0, B.SHAFT, { "create:axis": 1 });
  place(dim, 5, 75, 0, B.CREATIVE_MOTOR, { "create:axis": 1 });
  insert(player, depotB, "minecraft:copper_ingot", 1);
  advance(100);
  assert.deepEqual(readStore(key(5, 70, 0)), { i: "minecraft:copper_ingot", n: 1 });
});

// ------------------------------------------------------------------ mixer
test("mixer: andesite + iron nugget -> andesite alloy after 75 ticks", () => {
  const dim = overworld();
  const player = makePlayer();
  const { basin } = mixerRig(dim);
  insert(player, basin, "minecraft:andesite", 1);
  insert(player, basin, "minecraft:iron_nugget", 1);
  assert.deepEqual(readStore(key(0, 70, 0)).items, { "minecraft:andesite": 1, "minecraft:iron_nugget": 1 });

  advance(70);
  assert.deepEqual(readStore(key(0, 70, 0)).items, { "minecraft:andesite": 1, "minecraft:iron_nugget": 1 });
  advance(5);
  assert.deepEqual(readStore(key(0, 70, 0)).items, { "create:andesite_alloy": 1 });

  // zinc nugget variant
  insert(player, basin, "minecraft:andesite", 1);
  insert(player, basin, "create:zinc_nugget", 1);
  advance(75);
  assert.deepEqual(readStore(key(0, 70, 0)).items, { "create:andesite_alloy": 2 });
});

test("mixer: brass needs a lit blaze burner directly below the basin", () => {
  const dim = overworld();
  const player = makePlayer();
  const { basin, burner } = mixerRig(dim, 0, 0, true);
  insert(player, basin, "minecraft:copper_ingot", 1);
  insert(player, basin, "create:zinc_ingot", 1);
  assert.equal(burner.typeId, B.BLAZE_BURNER);

  // burner is unlit: nothing happens even after a long time
  advance(200);
  assert.deepEqual(readStore(key(0, 70, 0)).items, { "minecraft:copper_ingot": 1, "create:zinc_ingot": 1 });
  assert.equal(state(burner, "create:lit"), 0);

  // fuel with coal: 1600 ticks, lit state flips immediately
  setHeld(player, "minecraft:coal", 1);
  interact(burner, player);
  assert.equal(heldCount(player, "minecraft:coal"), 0);
  assert.equal(state(burner, "create:lit"), 1);
  assert.equal(__mock.dynamicProps.get("cp:bf:o:0:69:0"), 1600);

  advance(75);
  assert.deepEqual(readStore(key(0, 70, 0)).items, { "create:brass_ingot": 2 });
  assert.equal(state(burner, "create:lit"), 1);

  // fuel expires after 1600 ticks of burning (already burned 75)
  advance(1520); // 1595 total: 5 ticks of fuel remain
  assert.equal(state(burner, "create:lit"), 1);
  advance(5); // 1600 total
  assert.equal(state(burner, "create:lit"), 0);
  assert.equal(__mock.dynamicProps.get("cp:bf:o:0:69:0"), undefined);

  // unlit again: no brass
  insert(player, basin, "minecraft:copper_ingot", 1);
  insert(player, basin, "create:zinc_ingot", 1);
  advance(150);
  assert.equal(readStore(key(0, 70, 0)).items["create:brass_ingot"], 2);
  assert.equal(readStore(key(0, 70, 0)).items["minecraft:copper_ingot"], 1);
});

test("mixer: flour + water bucket -> dough + bucket; dirt + water bucket -> mud + bucket", () => {
  const dim = overworld();
  const player = makePlayer();
  const { basin } = mixerRig(dim);
  insert(player, basin, "create:wheat_flour", 1);
  insert(player, basin, "minecraft:water_bucket", 1);
  advance(75);
  assert.deepEqual(readStore(key(0, 70, 0)).items, { "create:dough": 1, "minecraft:bucket": 1 });

  take(player, basin);
  assert.deepEqual(collect(player), { "create:dough": 1 });
  take(player, basin);
  assert.deepEqual(collect(player), { "minecraft:bucket": 1 });

  insert(player, basin, "minecraft:dirt", 1);
  insert(player, basin, "minecraft:water_bucket", 1);
  advance(75);
  assert.deepEqual(readStore(key(0, 70, 0)).items, { "minecraft:mud": 1, "minecraft:bucket": 1 });
});

test("mixer bowl caps: 64 per item type and 256 total", () => {
  const dim = overworld();
  const player = makePlayer();
  const basin = place(dim, 0, 70, 0, B.BASIN);
  setHeld(player, "minecraft:andesite", 64);
  interact(basin, player);
  assert.equal(heldCount(player, "minecraft:andesite"), 0);
  setHeld(player, "minecraft:andesite", 10);
  interact(basin, player);
  assert.equal(heldCount(player, "minecraft:andesite"), 10, "basin refuses items beyond 64 per type");
  assert.match(player.lastActionBar(), /full/i);

  // total cap 256 across 4 types
  writeStore(key(0, 70, 0), {
    items: {
      "minecraft:dirt": 64, "minecraft:cobblestone": 64, "minecraft:gravel": 64, "minecraft:sand": 64,
    },
  });
  setHeld(player, "minecraft:stick", 5);
  interact(basin, player);
  assert.equal(heldCount(player, "minecraft:stick"), 5);
  assert.equal(Object.prototype.hasOwnProperty.call(readStore(key(0, 70, 0)).items, "minecraft:stick"), false);
});

// ------------------------------------------------------------------ millstone / crusher
test("millstone: wheat -> flour + seeds after 40 ticks; outputs are retrievable", () => {
  const dim = overworld();
  const player = makePlayer();
  place(dim, 0, 64, 0, B.CREATIVE_MOTOR, { "create:axis": 1 });
  const mill = place(dim, 0, 65, 0, B.MILLSTONE);

  insert(player, mill, "minecraft:wheat", 1);
  assert.deepEqual(readStore(key(0, 65, 0)).in, { "minecraft:wheat": 1 });
  advance(35);
  assert.deepEqual(readStore(key(0, 65, 0)).out, {});
  advance(5);
  const store = readStore(key(0, 65, 0));
  assert.deepEqual(store.in, {});
  assert.deepEqual(store.out, { "create:wheat_flour": 1, "minecraft:wheat_seeds": 1 });

  take(player, mill);
  assert.deepEqual(collect(player), { "create:wheat_flour": 1 });
  take(player, mill);
  assert.deepEqual(collect(player), { "minecraft:wheat_seeds": 1 });
  take(player, mill);
  assert.match(player.lastActionBar(), /empty|contents/i);
  assert.equal(readStore(key(0, 65, 0)), null);
});

test("millstone: recipe table spot checks", () => {
  const cases = [
    ["minecraft:andesite", { "minecraft:cobblestone": 1 }],
    ["minecraft:cobblestone", { "minecraft:gravel": 1 }],
    ["minecraft:gravel", { "minecraft:flint": 1 }],
    ["create:raw_zinc", { "create:crushed_raw_zinc": 1 }],
    ["minecraft:bone", { "minecraft:bone_meal": 3 }],
    ["minecraft:blaze_rod", { "minecraft:blaze_powder": 3 }],
    ["minecraft:glowstone", { "minecraft:glowstone_dust": 3 }],
  ];
  for (const [input, out] of cases) {
    setupWorld();
    const d = overworld();
    const p = makePlayer();
    place(d, 0, 64, 0, B.CREATIVE_MOTOR, { "create:axis": 1 });
    const mill = place(d, 0, 65, 0, B.MILLSTONE);
    insert(p, mill, input, 1);
    advance(40);
    assert.deepEqual(readStore(key(0, 65, 0)).out, out, input);
  }
});

test("millstone: rejects non-recipe items and leaves held stack untouched", () => {
  const dim = overworld();
  const player = makePlayer();
  place(dim, 0, 64, 0, B.CREATIVE_MOTOR, { "create:axis": 1 });
  const mill = place(dim, 0, 65, 0, B.MILLSTONE);
  insert(player, mill, "minecraft:stick", 4);
  assert.equal(heldCount(player, "minecraft:stick"), 4);
  assert.match(player.lastActionBar(), /does not accept/i);
  assert.equal(readStore(key(0, 65, 0)), null);
  advance(100);
  assert.equal(readStore(key(0, 65, 0)), null);
});

test("crusher: zinc ore -> crushed zinc + nugget; raw zinc -> 2 crushed; gravel -> sand + flint", () => {
  const dim = overworld();
  const player = makePlayer();
  place(dim, 0, 64, 0, B.CREATIVE_MOTOR, { "create:axis": 1 });
  const crusher = place(dim, 0, 65, 0, B.CRUSHER, { "create:axis": 1 });

  insert(player, crusher, "create:zinc_ore", 1);
  advance(45);
  assert.deepEqual(readStore(key(0, 65, 0)).out, {});
  advance(5);
  assert.deepEqual(readStore(key(0, 65, 0)).out, { "create:crushed_raw_zinc": 1, "create:zinc_nugget": 1 });
  const bag = {};
  bagTake(player, crusher, bag); bagTake(player, crusher, bag);
  assert.deepEqual(bag, { "create:crushed_raw_zinc": 1, "create:zinc_nugget": 1 });

  insert(player, crusher, "create:raw_zinc", 1);
  advance(50);
  assert.deepEqual(readStore(key(0, 65, 0)).out, { "create:crushed_raw_zinc": 2 });
  const bag2 = {};
  bagTake(player, crusher, bag2); bagTake(player, crusher, bag2);
  assert.deepEqual(bag2, { "create:crushed_raw_zinc": 2 });

  insert(player, crusher, "minecraft:gravel", 1);
  advance(50);
  assert.deepEqual(readStore(key(0, 65, 0)).out, { "minecraft:sand": 1, "minecraft:flint": 1 });
  const bag3 = {};
  bagTake(player, crusher, bag3); bagTake(player, crusher, bag3);
  assert.deepEqual(bag3, { "minecraft:sand": 1, "minecraft:flint": 1 });

  insert(player, crusher, "create:deepslate_zinc_ore", 1);
  advance(50);
  assert.deepEqual(readStore(key(0, 65, 0)).out, { "create:crushed_raw_zinc": 1, "create:zinc_nugget": 1 });
});

// ------------------------------------------------------------------ saw
test("saw: strips a log placed in front and keeps its pillar axis", () => {
  const dim = overworld();
  place(dim, 0, 64, 0, B.CREATIVE_MOTOR, { "create:axis": 1 });
  place(dim, 0, 65, 0, B.SAW, { "create:facing": 2 }); // faces north (-z)
  const log = dim.setBlock(0, 65, -1, "minecraft:oak_log", { pillar_axis: "x" });
  assert.equal(log.permutation.getState("pillar_axis"), "x");

  advance(45);
  assert.equal(dim.getBlock({ x: 0, y: 65, z: -1 }).typeId, "minecraft:oak_log");
  advance(5);
  const stripped = dim.getBlock({ x: 0, y: 65, z: -1 });
  assert.equal(stripped.typeId, "minecraft:stripped_oak_log");
  assert.equal(state(stripped, "pillar_axis"), "x");
});

test("saw: buffered logs become 6 planks, planks become 6 sticks", () => {
  const dim = overworld();
  const player = makePlayer();
  place(dim, 0, 64, 0, B.CREATIVE_MOTOR, { "create:axis": 1 });
  const saw = place(dim, 0, 65, 0, B.SAW, { "create:facing": 2 });
  dim.setAir(0, 65, -1);

  insert(player, saw, "minecraft:oak_log", 1);
  advance(50);
  assert.deepEqual(readStore(key(0, 65, 0)).out, { "minecraft:oak_planks": 6 });
  take(player, saw);
  assert.deepEqual(collect(player), { "minecraft:oak_planks": 6 });

  insert(player, saw, "minecraft:oak_planks", 1);
  advance(50);
  assert.deepEqual(readStore(key(0, 65, 0)).out, { "minecraft:stick": 6 });
  take(player, saw);
  assert.deepEqual(collect(player), { "minecraft:stick": 6 });

  insert(player, saw, "minecraft:stripped_birch_log", 1);
  advance(50);
  assert.deepEqual(readStore(key(0, 65, 0)).out, { "minecraft:birch_planks": 6 });
  take(player, saw);
  assert.deepEqual(collect(player), { "minecraft:birch_planks": 6 });

  insert(player, saw, "minecraft:crimson_stem", 1);
  advance(50);
  assert.deepEqual(readStore(key(0, 65, 0)).out, { "minecraft:crimson_planks": 6 });
});

test("saw: unpowered saw does not strip or cut", () => {
  const dim = overworld();
  const player = makePlayer();
  place(dim, 0, 64, 0, B.CREATIVE_MOTOR, { "create:axis": 1 });
  const saw = place(dim, 0, 65, 0, B.SAW, { "create:facing": 2 });
  dim.setBlock(0, 65, -1, "minecraft:oak_log", { pillar_axis: "y" });
  setParam(key(0, 64, 0), "ms", 0);
  insert(player, saw, "minecraft:oak_log", 1);
  advance(150);
  assert.equal(dim.getBlock({ x: 0, y: 65, z: -1 }).typeId, "minecraft:oak_log");
  assert.deepEqual(readStore(key(0, 65, 0)).in, { "minecraft:oak_log": 1 });
});

// ------------------------------------------------------------------ fan
test("fan: washing needs water in front; gravel -> iron nugget + flint", () => {
  const dim = overworld();
  const player = makePlayer();
  place(dim, 0, 64, 0, B.CREATIVE_MOTOR, { "create:axis": 1 });
  const fan = place(dim, 0, 65, 0, B.FAN, { "create:facing": 2 });
  dim.setAir(0, 65, -1);

  insert(player, fan, "minecraft:gravel", 1);
  advance(100);
  assert.deepEqual(readStore(key(0, 65, 0)).in, { "minecraft:gravel": 1 }, "no medium -> idle");
  assert.deepEqual(readStore(key(0, 65, 0)).out, {});

  dim.setBlock(0, 65, -1, "minecraft:water");
  advance(35);
  assert.deepEqual(readStore(key(0, 65, 0)).out, {});
  advance(5);
  assert.deepEqual(readStore(key(0, 65, 0)).out, { "minecraft:iron_nugget": 1, "minecraft:flint": 1 });
  const bag = {};
  bagTake(player, fan, bag); bagTake(player, fan, bag);
  assert.deepEqual(bag, { "minecraft:iron_nugget": 1, "minecraft:flint": 1 });

  // washing other recipes
  insert(player, fan, "minecraft:red_sand", 1);
  advance(40);
  assert.deepEqual(readStore(key(0, 65, 0)).out, { "minecraft:gold_nugget": 3 });
  take(player, fan);
  assert.deepEqual(collect(player), { "minecraft:gold_nugget": 3 });

  insert(player, fan, "minecraft:soul_sand", 1);
  advance(40);
  assert.deepEqual(readStore(key(0, 65, 0)).out, { "minecraft:quartz": 1, "minecraft:gold_nugget": 1 });
});

test("fan: haunting needs soul fire/campfire/torch/lantern in front; sand -> soul sand", () => {
  const dim = overworld();
  const player = makePlayer();
  place(dim, 0, 64, 0, B.CREATIVE_MOTOR, { "create:axis": 1 });
  const fan = place(dim, 0, 65, 0, B.FAN, { "create:facing": 2 });
  insert(player, fan, "minecraft:sand", 1);
  // plain water is a washing medium, not a haunting medium
  dim.setBlock(0, 65, -1, "minecraft:water");
  advance(60);
  assert.deepEqual(readStore(key(0, 65, 0)).out, {});

  for (const medium of ["minecraft:soul_fire", "minecraft:soul_campfire", "minecraft:soul_torch", "minecraft:soul_lantern"]) {
    setupWorld();
    const d = overworld();
    const p = makePlayer();
    place(d, 0, 64, 0, B.CREATIVE_MOTOR, { "create:axis": 1 });
    const f = place(d, 0, 65, 0, B.FAN, { "create:facing": 2 });
    d.setBlock(0, 65, -1, medium);
    insert(p, f, "minecraft:sand", 1);
    advance(40);
    assert.deepEqual(readStore(key(0, 65, 0)).out, { "minecraft:soul_sand": 1 }, medium);
  }
});

// ------------------------------------------------------------------ deployer
test("deployer: applies alloy, brass and copper to stripped logs in front", () => {
  const dim = overworld();
  const player = makePlayer();
  place(dim, 0, 64, 0, B.CREATIVE_MOTOR, { "create:axis": 1 });
  const deployer = place(dim, 0, 65, 0, B.DEPLOYER, { "create:facing": 2 });

  // wrong input item is rejected outright
  dim.setBlock(0, 65, -1, "minecraft:stripped_oak_log");
  insert(player, deployer, "minecraft:iron_ingot", 1);
  assert.equal(heldCount(player, "minecraft:iron_ingot"), 1);
  assert.match(player.lastActionBar(), /does not accept/i);

  insert(player, deployer, "create:andesite_alloy", 1);
  advance(50);
  assert.equal(dim.getBlock({ x: 0, y: 65, z: -1 }).typeId, "create:andesite_casing");
  assert.equal(readStore(key(0, 65, 0)), null, "alloy consumed, buffer empty");

  dim.setBlock(0, 65, -1, "minecraft:stripped_spruce_log");
  insert(player, deployer, "create:brass_ingot", 1);
  advance(50);
  assert.equal(dim.getBlock({ x: 0, y: 65, z: -1 }).typeId, "create:brass_casing");

  dim.setBlock(0, 65, -1, "minecraft:stripped_birch_log");
  insert(player, deployer, "minecraft:copper_ingot", 1);
  advance(50);
  assert.equal(dim.getBlock({ x: 0, y: 65, z: -1 }).typeId, "create:copper_casing");
});

test("deployer: waits for a valid target and keeps the item buffered until then", () => {
  const dim = overworld();
  const player = makePlayer();
  place(dim, 0, 64, 0, B.CREATIVE_MOTOR, { "create:axis": 1 });
  const deployer = place(dim, 0, 65, 0, B.DEPLOYER, { "create:facing": 2 });
  dim.setBlock(0, 65, -1, "minecraft:oak_log");
  insert(player, deployer, "create:andesite_alloy", 2);
  advance(120);
  assert.equal(dim.getBlock({ x: 0, y: 65, z: -1 }).typeId, "minecraft:oak_log");
  assert.deepEqual(readStore(key(0, 65, 0)).in, { "create:andesite_alloy": 2 });

  dim.setBlock(0, 65, -1, "minecraft:stripped_dark_oak_log");
  advance(50);
  assert.equal(dim.getBlock({ x: 0, y: 65, z: -1 }).typeId, "create:andesite_casing");
  assert.deepEqual(readStore(key(0, 65, 0)).in, { "create:andesite_alloy": 1 });
});

// ------------------------------------------------------------------ pump
test("pump: extracts water in front into its tank after 100 ticks at 16 RPM", () => {
  const dim = overworld();
  place(dim, 0, 64, 0, B.CREATIVE_MOTOR, { "create:axis": 1 });
  const pump = place(dim, 0, 65, 0, B.PUMP, { "create:facing": 2 });
  dim.setBlock(0, 65, -1, "minecraft:water");

  advance(95);
  assert.equal(dim.getBlock({ x: 0, y: 65, z: -1 }).typeId, "minecraft:water");
  assert.equal(readStore(key(0, 65, 0)), null);
  advance(5);
  assert.equal(dim.getBlock({ x: 0, y: 65, z: -1 }).typeId, "minecraft:air");
  assert.deepEqual(readStore(key(0, 65, 0)), { fluid: "water", amount: 1 });

  // a second water source
  dim.setBlock(0, 65, -1, "minecraft:water");
  advance(100);
  assert.deepEqual(readStore(key(0, 65, 0)), { fluid: "water", amount: 2 });
  assert.equal(dim.getBlock({ x: 0, y: 65, z: -1 }).typeId, "minecraft:air");
});

test("pump: bucket interactions fill, empty and place fluid", () => {
  const dim = overworld();
  const player = makePlayer();
  place(dim, 0, 64, 0, B.CREATIVE_MOTOR, { "create:axis": 1 });
  const pump = place(dim, 0, 65, 0, B.PUMP, { "create:facing": 2 });
  dim.setAir(0, 65, -1);

  // water bucket -> tank
  setHeld(player, "minecraft:water_bucket", 1);
  interact(pump, player);
  assert.deepEqual(readStore(key(0, 65, 0)), { fluid: "water", amount: 1 });
  assert.deepEqual(collect(player), { "minecraft:bucket": 1 });
  insert(player, pump, "minecraft:coal", 1);
  assert.equal(heldCount(player, "minecraft:coal"), 1, "other items are not consumed");
  assert.match(player.lastActionBar(), /RPM|Stress|Tank/i);

  // lava bucket is refused while the tank holds water
  setHeld(player, "minecraft:lava_bucket", 1);
  interact(pump, player);
  assert.equal(heldCount(player, "minecraft:lava_bucket"), 1);
  assert.match(player.lastActionBar(), /already contains/i);
  collect(player);

  // empty bucket -> tank to bucket
  setHeld(player, "minecraft:bucket", 1);
  interact(pump, player);
  assert.deepEqual(collect(player), { "minecraft:water_bucket": 1 });
  assert.equal(readStore(key(0, 65, 0)), null);

  // empty hand + sneak places fluid in front of the pump
  setHeld(player, "minecraft:water_bucket", 1);
  interact(pump, player);
  collect(player);
  assert.deepEqual(readStore(key(0, 65, 0)), { fluid: "water", amount: 1 });
  setHeld(player, null);
  player.isSneaking = true;
  interact(pump, player);
  assert.equal(dim.getBlock({ x: 0, y: 65, z: -1 }).typeId, "minecraft:water");
  assert.equal(readStore(key(0, 65, 0)), null);
  assert.match(player.lastActionBar(), /Placed Water/i);

  // lava fills too and can be placed
  dim.setAir(0, 65, -1);
  setHeld(player, "minecraft:lava_bucket", 1);
  interact(pump, player);
  assert.deepEqual(readStore(key(0, 65, 0)), { fluid: "lava", amount: 1 });
  collect(player);
  setHeld(player, null);
  player.isSneaking = true;
  interact(pump, player);
  assert.equal(dim.getBlock({ x: 0, y: 65, z: -1 }).typeId, "minecraft:lava");
  assert.equal(readStore(key(0, 65, 0)), null);
});

test("pump: tank cap is 8 buckets and pumping stops when full or unpowered", () => {
  const dim = overworld();
  place(dim, 0, 64, 0, B.CREATIVE_MOTOR, { "create:axis": 1 });
  const pump = place(dim, 0, 65, 0, B.PUMP, { "create:facing": 2 });
  writeStore(key(0, 65, 0), { fluid: "water", amount: 8 });
  dim.setBlock(0, 65, -1, "minecraft:water");
  advance(200);
  assert.equal(dim.getBlock({ x: 0, y: 65, z: -1 }).typeId, "minecraft:water", "tank full -> front untouched");
  assert.deepEqual(readStore(key(0, 65, 0)), { fluid: "water", amount: 8 });

  setupWorld();
  const d = overworld();
  place(d, 0, 64, 0, B.CREATIVE_MOTOR, { "create:axis": 1 });
  const p2 = place(d, 0, 65, 0, B.PUMP, { "create:facing": 2 });
  setParam(key(0, 64, 0), "ms", 0);
  d.setBlock(0, 65, -1, "minecraft:water");
  advance(300);
  assert.equal(d.getBlock({ x: 0, y: 65, z: -1 }).typeId, "minecraft:water");
  assert.equal(readStore(key(0, 65, 0)), null);
  assert.equal(p2.typeId, B.PUMP);
});

// ------------------------------------------------------------------ blaze burner
test("blaze burner: fuel types, consumption, cap of 9600 ticks and status", () => {
  const dim = overworld();
  const player = makePlayer();
  const burner = place(dim, 3, 64, 3, B.BLAZE_BURNER);
  const bkey = key(3, 64, 3);

  setHeld(player, null);
  interact(burner, player);
  assert.match(player.lastActionBar(), /unlit/i);

  // blaze rod = 2400 ticks
  setHeld(player, "minecraft:blaze_rod", 1);
  interact(burner, player);
  assert.equal(heldCount(player, "minecraft:blaze_rod"), 0);
  assert.equal(__mock.dynamicProps.get(`cp:bf:${bkey}`), 2400);
  assert.equal(state(burner, "create:lit"), 1);

  // charcoal = 1600 ticks each; cap at 9600 total
  for (let i = 0; i < 6; i++) {
    setHeld(player, "minecraft:charcoal", 1);
    interact(burner, player);
    assert.equal(heldCount(player, "minecraft:charcoal"), 0);
  }
  assert.equal(__mock.dynamicProps.get(`cp:bf:${bkey}`), 9600, "2400 + 5*1600 capped at 9600 after extra");

  // empty-hand status shows lit + seconds
  setHeld(player, null);
  interact(burner, player);
  assert.match(player.lastActionBar(), /lit/i);

  // non-fuel is not consumed
  setHeld(player, "minecraft:stick", 2);
  interact(burner, player);
  assert.equal(heldCount(player, "minecraft:stick"), 2);
  assert.match(player.lastActionBar(), /coal|charcoal|blaze/i);
});
