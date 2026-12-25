import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import {
  setupWorld, components, overworld, place, fireOnPlace, breakBlock, state, __mock, B, BlockPermutation,
  tracked,
} from "./helpers.mjs";
import { placementPermutation, axisForFacing } from "../behavior_pack/scripts/handlers.js";
import { entryKey, readStore, writeStore, setParam, getParam, loadRegistry, registerBlock } from "../behavior_pack/scripts/registry.js";

beforeEach(() => setupWorld());

test("startup registers the four custom components with lifecycle callbacks", () => {
  const comps = components();
  assert.deepEqual([...comps.keys()].sort(), ["create:burner", "create:kinetic", "create:machine", "create:storage"]);
  for (const name of comps.keys()) {
    const c = comps.get(name);
    assert.equal(typeof c.beforeOnPlayerPlace, "function", name);
    assert.equal(typeof c.onPlace, "function", name);
    assert.equal(typeof c.onPlayerBreak, "function", name);
  }
  assert.equal(__mock.intervalCount, 1, "exactly one global runInterval loop");
});

test("shaft axis is chosen from the clicked face (axis along the face normal)", () => {
  const perm = BlockPermutation.resolve("create:shaft");
  const expect = { Up: 1, Down: 1, East: 0, West: 0, North: 2, South: 2 };
  for (const [face, axis] of Object.entries(expect)) {
    const out = placementPermutation(perm, face);
    assert.equal(out.getState("create:axis"), axis, face);
  }
  assert.equal(axisForFacing(0), 1);
  assert.equal(axisForFacing(5), 0);
  assert.equal(axisForFacing(2), 2);
});

test("directional machines face away from the clicked face", () => {
  const perm = BlockPermutation.resolve("create:mechanical_drill");
  const expect = { Down: 0, Up: 1, North: 2, South: 3, West: 4, East: 5 };
  for (const [face, facing] of Object.entries(expect)) {
    assert.equal(placementPermutation(perm, face).getState("create:facing"), facing, face);
  }
});

test("beforeOnPlayerPlace component rewrites permutationToPlace", () => {
  const kinetic = components().get("create:kinetic");
  const ev = {
    permutationToPlace: BlockPermutation.resolve("create:cogwheel"),
    face: "East",
    cancel: false,
  };
  kinetic.beforeOnPlayerPlace(ev, {});
  assert.equal(ev.cancel, false);
  assert.equal(ev.permutationToPlace.getState("create:axis"), 0);
  assert.equal(ev.permutationToPlace.typeId, "create:cogwheel");

  const storage = components().get("create:storage");
  const ev2 = { permutationToPlace: BlockPermutation.resolve("create:andesite_funnel"), face: "South", cancel: false };
  storage.beforeOnPlayerPlace(ev2, {});
  assert.equal(ev2.permutationToPlace.getState("create:facing"), 3);

  // Blaze burner has no directional state: permutation is left untouched.
  const burner = components().get("create:burner");
  const p3 = BlockPermutation.resolve("create:blaze_burner");
  const ev3 = { permutationToPlace: p3, face: "Up", cancel: false };
  burner.beforeOnPlayerPlace(ev3, {});
  assert.equal(ev3.permutationToPlace, p3);
});

test("placing tracked blocks registers position markers; simple blocks are not tracked", () => {
  const dim = overworld();
  const shaft = place(dim, 3, 64, 5, B.SHAFT, { "create:axis": 0 });
  const key = entryKey(dim, { x: 3, y: 64, z: 5 });
  assert.equal(key, "o:3:64:5");
  assert.equal(tracked.has(key), true);
  assert.equal(__mock.dynamicProps.get("cm:o:3:64:5"), true);
  assert.equal(shaft.typeId, B.SHAFT);

  place(dim, 4, 64, 5, B.ANDESITE_CASING);
  assert.equal(tracked.has("o:4:64:5"), false);
  assert.equal(__mock.dynamicProps.has("cm:o:4:64:5"), false);

  place(dim, 5, 64, 5, B.CREATIVE_MOTOR);
  assert.equal(tracked.has("o:5:64:5"), true);

  // Nether positions use the short "n" prefix and stay distinct from the overworld.
  const nether = __mock.dim("minecraft:nether");
  place(nether, 3, 64, 5, B.SHAFT);
  assert.equal(tracked.has("n:3:64:5"), true);
  assert.equal(tracked.get("n:3:64:5").dimId, "minecraft:nether");
  assert.equal(tracked.get("o:3:64:5").dimId, "minecraft:overworld");
});

test("registry survives a reload from dynamic properties", () => {
  const dim = overworld();
  place(dim, 1, 70, 2, B.DEPOT);
  place(dim, 2, 70, 2, B.PRESS);
  writeStore("o:1:70:2", { i: "minecraft:iron_ingot", n: 5 });
  const nether = __mock.dim("minecraft:nether");
  place(nether, 7, 40, 9, B.BLAZE_BURNER);

  tracked.clear();
  loadRegistry();
  assert.deepEqual([...tracked.keys()].sort(), ["n:7:40:9", "o:1:70:2", "o:2:70:2"]);
  assert.equal(tracked.get("o:1:70:2").x, 1);
  assert.equal(tracked.get("o:1:70:2").y, 70);
  assert.equal(tracked.get("o:1:70:2").z, 2);
  assert.equal(tracked.get("n:7:40:9").dimId, "minecraft:nether");
  assert.deepEqual(readStore("o:1:70:2"), { i: "minecraft:iron_ingot", n: 5 });
});

test("breaking a storage block drops virtual contents and clears all state", () => {
  const dim = overworld();
  const depot = place(dim, 1, 64, 1, B.DEPOT);
  writeStore("o:1:64:1", { i: "create:brass_ingot", n: 3 });
  setParam("o:1:64:1", "ms", 64);
  assert.equal(getParam("o:1:64:1", "ms"), 64);

  breakBlock(depot);

  assert.equal(tracked.has("o:1:64:1"), false);
  assert.equal(__mock.dynamicProps.has("cm:o:1:64:1"), false);
  assert.equal(__mock.dynamicProps.has("cs:o:1:64:1"), false);
  assert.equal(__mock.dynamicProps.has("cp:ms:o:1:64:1"), false);
  assert.equal(dim.spawnedItems.length, 1);
  assert.equal(dim.spawnedItems[0].itemStack.typeId, "create:brass_ingot");
  assert.equal(dim.spawnedItems[0].itemStack.amount, 3);
  assert.ok(Math.abs(dim.spawnedItems[0].location.x - 1.5) < 1e-9);
});

test("breaking a depot containing no items drops nothing", () => {
  const dim = overworld();
  const depot = place(dim, 1, 64, 1, B.DEPOT);
  breakBlock(depot);
  assert.equal(dim.spawnedItems.length, 0);
  assert.equal(tracked.has("o:1:64:1"), false);
});

test("worldLoad event reloads the registry", () => {
  const dim = overworld();
  place(dim, 9, 64, 9, B.CHUTE);
  assert.equal(tracked.has("o:9:64:9"), true);
  tracked.clear();
  __mock.triggerWorldLoad();
  assert.equal(tracked.has("o:9:64:9"), true);
});

test("fires onPlace through components for every registered block JSON", () => {
  const dim = overworld();
  // Mechanical press JSON points at create:machine, funnel at create:storage, burner at create:burner.
  place(dim, 0, 64, 0, B.PRESS);
  place(dim, 1, 64, 0, B.FUNNEL);
  place(dim, 2, 64, 0, B.BLAZE_BURNER);
  assert.equal(state(dim.getBlock({ x: 0, y: 64, z: 0 }), "create:running"), 0);
  assert.equal(state(dim.getBlock({ x: 1, y: 64, z: 0 }), "create:facing"), 2);
  assert.equal(state(dim.getBlock({ x: 2, y: 64, z: 0 }), "create:lit"), 0);
  assert.equal(tracked.has("o:0:64:0"), true);
  assert.equal(tracked.has("o:1:64:0"), true);
  assert.equal(tracked.has("o:2:64:0"), true);
});
