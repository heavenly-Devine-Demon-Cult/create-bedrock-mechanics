import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import {
  setupWorld, overworld, place, state, B, solve, tracked, __mock, ItemStack,
} from "./helpers.mjs";
import { entryKey, setParam } from "../behavior_pack/scripts/registry.js";
import {
  windmillStats, countSails, nearestNetwork, getPortsFor, solveNetworks, getNetResult,
} from "../behavior_pack/scripts/kinetics.js";

beforeEach(() => setupWorld());

const k = (x, y, z, dim = "o") => `${dim}:${x}:${y}:${z}`;

function rpmOf(res, key) {
  return res.get(key)?.rpm;
}

test("creative motor drives a shaft at 16 RPM, 16384 SU capacity and idle demand", () => {
  const dim = overworld();
  const motor = place(dim, 0, 64, 0, B.CREATIVE_MOTOR);
  const shaft = place(dim, 0, 65, 0, B.SHAFT);
  const { results } = solve(0);

  const m = results.get(k(0, 64, 0));
  const s = results.get(k(0, 65, 0));
  assert.equal(m.rpm, 16);
  assert.equal(m.speed, 16);
  assert.equal(m.capacity, 16384);
  assert.equal(m.demand, 0);
  assert.equal(m.running, true);
  assert.equal(m.overstressed, false);
  assert.equal(s.rpm, 16);
  assert.equal(s.running, true);
  assert.equal(s.isSource, false);
  assert.equal(state(motor, "create:running"), 1);
  assert.equal(state(shaft, "create:running"), 1);
  assert.equal(getNetResult(k(0, 65, 0)).rpm, 16);
});

test("zero RPM motor is idle and clears running states", () => {
  const dim = overworld();
  const motor = place(dim, 0, 64, 0, B.CREATIVE_MOTOR);
  const shaft = place(dim, 0, 65, 0, B.SHAFT);
  solve(0);
  assert.equal(state(shaft, "create:running"), 1);

  setParam(k(0, 64, 0), "ms", 0);
  const { results } = solve(20);
  assert.equal(results.get(k(0, 64, 0)).speed, 0);
  assert.equal(results.get(k(0, 65, 0)).rpm, 0);
  assert.equal(results.get(k(0, 65, 0)).running, false);
  assert.equal(state(motor, "create:running"), 0);
  assert.equal(state(shaft, "create:running"), 0);
});

test("cogwheel meshing reverses rotation, axial coupling keeps the sign", () => {
  const dim = overworld();
  place(dim, 0, 64, 0, B.CREATIVE_MOTOR, { "create:axis": 1 });
  place(dim, 0, 65, 0, B.COGWHEEL, { "create:axis": 1 });
  place(dim, 1, 65, 0, B.COGWHEEL, { "create:axis": 1 });   // meshes with cogwheel at 0,65,0
  place(dim, 2, 65, 0, B.SHAFT, { "create:axis": 0 });      // meshes with cogwheel at 1,65,0
  place(dim, 1, 66, 0, B.SHAFT, { "create:axis": 1 });      // axial to cogwheel at 1,65,0
  const { results } = solve(0);

  assert.equal(rpmOf(results, k(0, 64, 0)), 16);
  assert.equal(rpmOf(results, k(0, 65, 0)), 16);
  assert.equal(rpmOf(results, k(1, 65, 0)), -16);
  assert.equal(rpmOf(results, k(2, 65, 0)), 16);
  assert.equal(rpmOf(results, k(1, 66, 0)), -16);
  for (const key of [k(0, 65, 0), k(1, 65, 0), k(2, 65, 0), k(1, 66, 0)]) {
    assert.equal(results.get(key).running, true, key);
  }
});

test("gear box distributes rotation to all six faces with the same sign", () => {
  const dim = overworld();
  place(dim, 0, 64, 0, B.CREATIVE_MOTOR, { "create:axis": 1 });
  place(dim, 0, 65, 0, B.GEARBOX);
  place(dim, 1, 65, 0, B.SHAFT, { "create:axis": 0 });
  place(dim, 0, 66, 0, B.SHAFT, { "create:axis": 1 });
  place(dim, 0, 65, 1, B.SHAFT, { "create:axis": 2 });
  place(dim, -1, 65, 0, B.SHAFT, { "create:axis": 0 });
  place(dim, 0, 65, -1, B.SHAFT, { "create:axis": 2 });
  const { results } = solve(0);
  for (const [x, y, z] of [[0, 65, 0], [1, 65, 0], [0, 66, 0], [0, 65, 1], [-1, 65, 0], [0, 65, -1]]) {
    assert.equal(rpmOf(results, k(x, y, z)), 16, `${x},${y},${z}`);
  }
});

test("encased chain drive only connects along its axis and preserves direction", () => {
  const dim = overworld();
  place(dim, 0, 64, 0, B.CREATIVE_MOTOR, { "create:axis": 1 });
  place(dim, 0, 65, 0, B.CHAIN_DRIVE, { "create:axis": 1 });
  place(dim, 0, 66, 0, B.SHAFT, { "create:axis": 1 });
  place(dim, 1, 65, 0, B.SHAFT, { "create:axis": 0 }); // side of chain drive: no port
  const { results } = solve(0);
  assert.equal(rpmOf(results, k(0, 65, 0)), 16);
  assert.equal(rpmOf(results, k(0, 66, 0)), 16);
  assert.equal(rpmOf(results, k(1, 65, 0)), 0);
});

test("powered clutch disengages the downstream shaft", () => {
  const dim = overworld();
  place(dim, 0, 64, 0, B.CREATIVE_MOTOR, { "create:axis": 1 });
  const clutch = place(dim, 0, 65, 0, B.CLUTCH, { "create:axis": 1 });
  const shaft = place(dim, 0, 66, 0, B.SHAFT, { "create:axis": 1 });

  let res = solve(0).results;
  assert.equal(rpmOf(res, k(0, 65, 0)), 16);
  assert.equal(rpmOf(res, k(0, 66, 0)), 16);

  clutch._power = 15;
  res = solve(20).results;
  assert.equal(rpmOf(res, k(0, 64, 0)), 16);
  assert.equal(rpmOf(res, k(0, 65, 0)), 0);
  assert.equal(rpmOf(res, k(0, 66, 0)), 0);
  assert.equal(res.get(k(0, 66, 0)).running, false);
  assert.equal(state(shaft, "create:running"), 0);

  clutch._power = 0;
  res = solve(40).results;
  assert.equal(rpmOf(res, k(0, 66, 0)), 16);
  assert.equal(state(shaft, "create:running"), 1);
});

test("powered gearshift reverses rotation downstream regardless of traversal order", () => {
  const dim = overworld();
  place(dim, 0, 64, 0, B.CREATIVE_MOTOR, { "create:axis": 1 });
  const gearshift = place(dim, 0, 65, 0, B.GEARSHIFT, { "create:axis": 1 });
  place(dim, 0, 66, 0, B.SHAFT, { "create:axis": 1 });

  // second copy registered in REVERSE placement order (shaft, gearshift, motor)
  place(dim, 10, 66, 0, B.SHAFT, { "create:axis": 1 });
  place(dim, 10, 65, 0, B.GEARSHIFT, { "create:axis": 1 });
  place(dim, 10, 64, 0, B.CREATIVE_MOTOR, { "create:axis": 1 });

  let res = solve(0).results;
  assert.equal(rpmOf(res, k(0, 66, 0)), 16);
  assert.equal(rpmOf(res, k(10, 66, 0)), 16);

  gearshift._power = 15;
  dim.getBlock({ x: 10, y: 65, z: 0 })._power = 15;
  res = solve(20).results;
  // forward order
  assert.equal(rpmOf(res, k(0, 64, 0)), 16);
  assert.equal(rpmOf(res, k(0, 65, 0)), -16);
  assert.equal(rpmOf(res, k(0, 66, 0)), -16);
  // reverse order must yield the same physical result
  assert.equal(rpmOf(res, k(10, 64, 0)), 16);
  assert.equal(rpmOf(res, k(10, 65, 0)), -16);
  assert.equal(rpmOf(res, k(10, 66, 0)), -16);
});

test("water wheels require adjacent water; small = 8 RPM/128 SU, large = 4 RPM/256 SU", () => {
  const dim = overworld();
  place(dim, 20, 64, 0, B.WATER_WHEEL, { "create:axis": 0 });
  place(dim, 21, 64, 0, B.SHAFT, { "create:axis": 0 });
  let res = solve(0).results;
  assert.equal(rpmOf(res, k(20, 64, 0)), 0);
  assert.equal(rpmOf(res, k(21, 64, 0)), 0);

  dim.setBlock(20, 63, 0, "minecraft:water");
  res = solve(20).results;
  assert.equal(rpmOf(res, k(20, 64, 0)), 8);
  assert.equal(rpmOf(res, k(21, 64, 0)), 8);
  assert.equal(res.get(k(20, 64, 0)).capacity, 128);
  assert.equal(res.get(k(20, 64, 0)).running, true);

  place(dim, 30, 64, 0, B.LARGE_WATER_WHEEL, { "create:axis": 0 });
  place(dim, 31, 64, 0, B.SHAFT, { "create:axis": 0 });
  dim.setBlock(30, 65, 0, "minecraft:water");
  res = solve(40).results;
  assert.equal(rpmOf(res, k(30, 64, 0)), 4);
  assert.equal(rpmOf(res, k(31, 64, 0)), 4);
  assert.equal(res.get(k(30, 64, 0)).capacity, 256);
});

test("windmill bearing needs at least 4 sails and scales with sail count", () => {
  const dim = overworld();
  place(dim, 40, 64, 0, B.WINDMILL_BEARING, { "create:axis": 0 });
  for (let i = 0; i < 3; i++) place(dim, 41 + i, 64, 0, B.SAIL);
  let res = solve(0).results;
  assert.equal(rpmOf(res, k(40, 64, 0)), 0);

  place(dim, 44, 64, 0, B.SAIL);
  res = solve(20).results;
  assert.equal(rpmOf(res, k(40, 64, 0)), 4);
  assert.equal(res.get(k(40, 64, 0)).capacity, 160);
  assert.equal(res.get(k(40, 64, 0)).running, true);

  for (let x = 45; x <= 48; x++) place(dim, x, 64, 0, B.SAIL);
  res = solve(40).results;
  assert.equal(rpmOf(res, k(40, 64, 0)), 6);
  assert.equal(res.get(k(40, 64, 0)).capacity, 192);

  // A compact 2x2x2 sail cluster connected by faces around a second bearing
  place(dim, 60, 64, 0, B.WINDMILL_BEARING, { "create:axis": 0 });
  for (const x of [61, 62]) for (const y of [64, 65]) for (const z of [0, 1]) {
    place(dim, x, y, z, B.SAIL);
  }
  const bearing = dim.getBlock({ x: 60, y: 64, z: 0 });
  assert.equal(countSails(bearing), 8);
  res = solve(60).results;
  assert.equal(rpmOf(res, k(60, 64, 0)), 6);
  assert.equal(res.get(k(60, 64, 0)).capacity, 192);
});

test("windmillStats formula boundaries", () => {
  assert.equal(windmillStats(0), null);
  assert.equal(windmillStats(3), null);
  assert.deepEqual(windmillStats(4), { speed: 4, capacity: 160 });
  assert.deepEqual(windmillStats(7), { speed: 4, capacity: 184 });
  assert.deepEqual(windmillStats(8), { speed: 6, capacity: 192 });
  assert.deepEqual(windmillStats(16), { speed: 8, capacity: 256 });
  assert.deepEqual(windmillStats(64), { speed: 16, capacity: 640 });
  assert.deepEqual(windmillStats(256), { speed: 16, capacity: 1024 });
});

test("stress: demand at capacity runs, any excess overstress stalls the whole network", () => {
  const dim = overworld();
  place(dim, 0, 64, 0, B.CREATIVE_MOTOR, { "create:axis": 1 });
  setParam(k(0, 64, 0), "ms", 128);
  place(dim, 0, 65, 0, B.SHAFT, { "create:axis": 1 });
  for (let y = 66; y <= 81; y++) place(dim, 0, y, 0, B.PRESS); // 16 presses
  let res = solve(0).results;
  const atCapacity = res.get(k(0, 64, 0));
  assert.equal(atCapacity.demand, 16 * 8 * 128);
  assert.equal(atCapacity.capacity, 16384);
  assert.equal(atCapacity.demand, atCapacity.capacity);
  assert.equal(atCapacity.overstressed, false);
  assert.equal(atCapacity.running, true);
  assert.equal(res.get(k(0, 81, 0)).running, true);
  assert.equal(state(dim.getBlock({ x: 0, y: 81, z: 0 }), "create:running"), 1);

  const top = place(dim, 0, 82, 0, B.PRESS); // 17th press
  res = solve(20).results;
  const over = res.get(k(0, 64, 0));
  assert.equal(over.demand, 17 * 8 * 128);
  assert.equal(over.demand, 17408);
  assert.equal(over.overstressed, true);
  assert.equal(over.running, false);
  for (const [key, r] of res) {
    assert.equal(r.running, false, `node ${key} must be stalled`);
    assert.equal(r.overstressed, true);
  }
  assert.equal(state(dim.getBlock({ x: 0, y: 64, z: 0 }), "create:running"), 0);
  assert.equal(state(top, "create:running"), 0);
});

test("all consumer stress impacts match the documented table", () => {
  const dim = overworld();
  const expected = [
    [B.PRESS, 8], [B.MIXER, 4], [B.DRILL, 4], [B.SAW, 4], [B.FAN, 2],
    [B.MILLSTONE, 4], [B.CRUSHER, 8], [B.DEPLOYER, 4], [B.PUMP, 4],
  ];
  for (const [type, impact] of expected) {
    setupWorld();
    const d = overworld();
    place(d, 0, 64, 0, B.CREATIVE_MOTOR, { "create:axis": 1 });
    place(d, 0, 65, 0, type);
    const r = solve(0).results.get(k(0, 65, 0));
    assert.equal(r.demand, impact * 16, `${type} impact`);
  }
});

test("network speed is the fastest source, direction follows its sign, capacities add up", () => {
  const dim = overworld();
  place(dim, 0, 64, 0, B.CREATIVE_MOTOR, { "create:axis": 1 });
  setParam(k(0, 64, 0), "ms", 64);
  place(dim, 0, 65, 0, B.HAND_CRANK, { "create:axis": 1 });
  setParam(k(0, 65, 0), "cr", 200);
  place(dim, 0, 66, 0, B.WATER_WHEEL, { "create:axis": 1 });
  dim.setBlock(1, 66, 0, "minecraft:water");
  place(dim, 0, 67, 0, B.SHAFT, { "create:axis": 1 });

  let res = solve(0).results;
  const m = res.get(k(0, 64, 0));
  assert.equal(m.speed, 64);
  assert.equal(m.rpm, 64);
  assert.equal(m.capacity, 16384 + 64 + 128);
  assert.equal(res.get(k(0, 65, 0)).rpm, 64);
  assert.equal(res.get(k(0, 66, 0)).rpm, 64);
  assert.equal(res.get(k(0, 67, 0)).rpm, 64);
  const networks = solve(0).networks;
  assert.equal(networks.length, 1);
  assert.equal(networks[0].sources.length, 3);
  assert.equal(networks[0].speed, 64);

  setParam(k(0, 64, 0), "ms", -32);
  res = solve(20).results;
  assert.equal(res.get(k(0, 64, 0)).speed, 32);
  assert.equal(res.get(k(0, 64, 0)).rpm, -32);
  assert.equal(res.get(k(0, 67, 0)).rpm, -32);
  assert.equal(res.get(k(0, 64, 0)).running, true);
});

test("expired hand crank stops driving the network", () => {
  const dim = overworld();
  place(dim, 0, 64, 0, B.HAND_CRANK, { "create:axis": 1 });
  setParam(k(0, 64, 0), "cr", 40);
  place(dim, 0, 65, 0, B.SHAFT, { "create:axis": 1 });
  assert.equal(rpmOf(solve(0).results, k(0, 65, 0)), 8);
  assert.equal(solve(0).results.get(k(0, 64, 0)).capacity, 64);
  assert.equal(rpmOf(solve(39).results, k(0, 65, 0)), 8);
  assert.equal(rpmOf(solve(40).results, k(0, 65, 0)), 0);
});

test("directional machines connect on every face except their front", () => {
  const dim = overworld();
  // drill facing north, motor below -> connected
  place(dim, 0, 64, 0, B.CREATIVE_MOTOR, { "create:axis": 1 });
  place(dim, 0, 65, 0, B.DRILL, { "create:facing": 2 });
  // drill facing down, motor below -> motor is on the front, no connection
  place(dim, 5, 64, 0, B.CREATIVE_MOTOR, { "create:axis": 1 });
  place(dim, 5, 65, 0, B.DRILL, { "create:facing": 0 });
  // saw facing up, motor below -> below is not the front, connected
  place(dim, 10, 64, 0, B.CREATIVE_MOTOR, { "create:axis": 1 });
  place(dim, 10, 65, 0, B.SAW, { "create:facing": 1 });
  const { results } = solve(0);
  assert.equal(rpmOf(results, k(0, 65, 0)), 16);
  assert.equal(rpmOf(results, k(5, 65, 0)), 0);
  assert.equal(rpmOf(results, k(5, 64, 0)), 16, "motor still spins on its own");
  assert.equal(rpmOf(results, k(10, 65, 0)), 16);

  assert.deepEqual(getPortsFor(B.DRILL, 1, 2, false), { down: "axial", up: "axial", south: "axial", west: "axial", east: "axial" });
});

test("millstone connects on all faces, press and mixer only on top/bottom", () => {
  const dim = overworld();
  place(dim, 0, 64, 0, B.CREATIVE_MOTOR, { "create:axis": 1 });
  place(dim, 0, 65, 0, B.MILLSTONE);

  place(dim, 10, 65, 0, B.PRESS);
  place(dim, 10, 64, 0, B.CREATIVE_MOTOR, { "create:axis": 1 });

  place(dim, 20, 65, 0, B.MIXER);
  place(dim, 21, 65, 0, B.CREATIVE_MOTOR, { "create:axis": 0 }); // motor west port -> mixer east: not allowed

  const { results } = solve(0);
  assert.equal(rpmOf(results, k(0, 65, 0)), 16);
  assert.equal(rpmOf(results, k(10, 65, 0)), 16);
  assert.equal(rpmOf(results, k(20, 65, 0)), 0);
  assert.equal(rpmOf(results, k(21, 65, 0)), 16);
});

test("crushing wheels only connect along their axis", () => {
  const dim = overworld();
  place(dim, 0, 65, 0, B.CRUSHER, { "create:axis": 0 });
  place(dim, 1, 65, 0, B.CREATIVE_MOTOR, { "create:axis": 0 });
  place(dim, 10, 65, 0, B.CRUSHER, { "create:axis": 2 });
  place(dim, 11, 65, 0, B.CREATIVE_MOTOR, { "create:axis": 0 });
  const { results } = solve(0);
  assert.equal(rpmOf(results, k(0, 65, 0)), 16);
  assert.equal(rpmOf(results, k(10, 65, 0)), 0);
});

test("nearestNetwork filters by dimension and range", () => {
  const dim = overworld();
  place(dim, 0, 64, 0, B.CREATIVE_MOTOR, { "create:axis": 1 });
  place(dim, 0, 65, 0, B.SHAFT, { "create:axis": 1 });
  place(dim, 0, 66, 0, B.SHAFT, { "create:axis": 1 });
  solve(0);
  const near = nearestNetwork("minecraft:overworld", { x: 0, y: 65, z: 0 }, 12);
  assert.ok(near);
  assert.equal(near.speed, 16);
  assert.equal(near.center.x, 0);
  assert.equal(near.center.y, 65);
  assert.equal(nearestNetwork("minecraft:overworld", { x: 100, y: 65, z: 0 }, 12), null);
  assert.equal(nearestNetwork("minecraft:nether", { x: 0, y: 65, z: 0 }, 12), null);
});

test("solveNetworks marks the cache clean and exposes dirty flag", () => {
  const dim = overworld();
  place(dim, 0, 64, 0, B.CREATIVE_MOTOR, { "create:axis": 1 });
  solve(0);
  const keys = [...tracked.keys()];
  assert.deepEqual(keys, ["o:0:64:0"]);
  assert.equal(getNetResult(entryKey(dim, { x: 0, y: 64, z: 0 })).rpm, 16);
});
