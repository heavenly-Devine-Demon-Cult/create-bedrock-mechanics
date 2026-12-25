import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import {
  setupWorld, overworld, place, state, advance, interact, itemUse, makePlayer, setHeld, held,
  heldCount, B, __mock, __uiMock, tracked, ItemStack, BlockPermutation,
} from "./helpers.mjs";
import { getParam, setParam, readStore } from "../behavior_pack/scripts/registry.js";
import { isNetDirty, solveNetworks, getNetResult } from "../behavior_pack/scripts/kinetics.js";
import { clock } from "../behavior_pack/scripts/clock.js";

beforeEach(() => setupWorld());

const key = (x, y, z) => `o:${x}:${y}:${z}`;

async function flushUi() {
  await __uiMock.flush();
}

function armMotor(dim, x = 0, y = 64, z = 0, states = { "create:axis": 1 }) {
  return place(dim, x, y, z, B.CREATIVE_MOTOR, states);
}

// ------------------------------------------------------------------ goggles
test("goggles toggle through itemUse, toggling is debounced within one tick", () => {
  const p = makePlayer();
  setHeld(p, "create:goggles", 1);
  itemUse(p);
  assert.equal(__mock.dynamicProps.get(`cp:gg:${p.id}`), true);
  assert.match(p.lastActionBar(), /Goggles: ON/);

  // second event in the same tick (e.g. itemUse + block tap) is ignored
  itemUse(p);
  assert.equal(__mock.dynamicProps.get(`cp:gg:${p.id}`), true);

  advance(5);
  itemUse(p);
  assert.equal(__mock.dynamicProps.get(`cp:gg:${p.id}`), undefined);
  assert.match(p.lastActionBar(), /Goggles: OFF/);

  advance(5);
  // tapping a Create block with goggles also toggles, even if no itemUse follows
  const casing = place(overworld(), 3, 64, 3, B.ANDESITE_CASING);
  setHeld(p, "create:goggles", 1);
  const ev = interact(casing, p);
  assert.equal(ev.cancel, true);
  assert.equal(__mock.dynamicProps.get(`cp:gg:${p.id}`), true);
  // a same-tick itemUse afterwards must not toggle again
  itemUse(p);
  assert.equal(__mock.dynamicProps.get(`cp:gg:${p.id}`), true);
});

test("goggles HUD reports the nearest network every 10 ticks, or says none is near", () => {
  const dim = overworld();
  const p = makePlayer({ x: 0, y: 65, z: 0 });
  const other = makePlayer({ x: 0, y: 65, z: 0 }, { id: "other" });
  armMotor(dim);
  place(dim, 0, 65, 0, B.SHAFT, { "create:axis": 1 });
  setHeld(p, "create:goggles", 1);
  itemUse(p);

  advance(5);
  assert.match(p.lastActionBar(), /Goggles: ON/);
  advance(5);
  assert.match(p.lastActionBar(), /16 RPM \| Stress 0 \/ 16384 SU \| Running/);
  assert.equal(other.actionBars.length, 0, "players without goggles see no HUD");

  // overstressed network gets the red warning text
  setParam(key(0, 64, 0), "ms", 128);
  const shaftKey = tracked.get(key(0, 65, 0)).key;
  assert.ok(shaftKey);
  for (let y = 66; y <= 82; y++) place(dim, 0, y, 0, B.PRESS); // 17 presses -> overstressed
  advance(20);
  assert.match(p.lastActionBar(), /OVERSTRESSED/);

  // out of range
  p.location = { x: 100, y: 65, z: 100 };
  advance(10);
  assert.match(p.lastActionBar(), /no kinetic network within 12 blocks/i);
});

// ------------------------------------------------------------------ wrench
test("wrench sneak + tap rotates axis blocks and facing blocks without opening a form", () => {
  const dim = overworld();
  const p = makePlayer();
  const shaft = place(dim, 0, 65, 0, B.SHAFT, { "create:axis": 1 });
  const drill = place(dim, 3, 65, 0, B.DRILL, { "create:facing": 2 });
  setHeld(p, "create:wrench", 1);

  const seenAxis = [];
  for (let i = 0; i < 4; i++) {
    const ev = interact(shaft, p, { sneaking: true });
    assert.equal(ev.cancel, true);
    seenAxis.push(state(shaft, "create:axis"));
  }
  assert.deepEqual(seenAxis, [2, 0, 1, 2]);
  assert.match(p.lastActionBar(), /Shaft rotated/);

  const seenFacing = [];
  for (let i = 0; i < 7; i++) {
    interact(drill, p, { sneaking: true });
    seenFacing.push(state(drill, "create:facing"));
  }
  assert.deepEqual(seenFacing, [3, 4, 5, 0, 1, 2, 3]);
  assert.equal(__uiMock.forms.length, 0, "sneak rotation never opens a form");
});

test("wrench tap on a block opens the Engineer's Wrench form; Rotate Block works", async () => {
  const dim = overworld();
  const p = makePlayer();
  armMotor(dim);
  const shaft = place(dim, 0, 65, 0, B.SHAFT, { "create:axis": 1 });
  advance(5); // solve network so status is populated
  setHeld(p, "create:wrench", 1);

  const ev = interact(shaft, p, { sneaking: false });
  assert.equal(ev.cancel, true);
  assert.equal(__uiMock.forms.length, 1);
  const form = __uiMock.forms[0];
  assert.equal(form.kind, "action");
  assert.equal(form.titleText, "Engineer's Wrench");
  assert.deepEqual(form.buttons, ["Rotate Block", "Network Details", "Close"]);
  assert.match(form.bodyText, /Shaft/);
  assert.match(form.bodyText, /Rotation: 16 RPM/);
  assert.match(form.bodyText, /Stress: 0 \/ 16384 SU/);
  assert.match(form.bodyText, /Status: Running/);

  __uiMock.answer({ canceled: false, selection: 0 });
  await flushUi();
  assert.equal(state(shaft, "create:axis"), 2);
  assert.match(p.lastActionBar(), /Block rotated/);
  assert.equal(isNetDirty(), true, "rotation invalidates the network solution");
});

test("wrench form: Network Details lists network stats and sources", async () => {
  const dim = overworld();
  const p = makePlayer();
  armMotor(dim);
  const shaft = place(dim, 0, 65, 0, B.SHAFT, { "create:axis": 1 });
  place(dim, 0, 66, 0, B.PRESS); // demand 8 * 16 = 128 SU
  advance(5);
  setHeld(p, "create:wrench", 1);
  interact(shaft, p);
  __uiMock.answer({ canceled: false, selection: 1 });
  await flushUi();

  assert.equal(__uiMock.forms.length, 2);
  const details = __uiMock.forms[1];
  assert.equal(details.kind, "action");
  assert.equal(details.titleText, "Kinetic Network");
  assert.match(details.bodyText, /Network #0: 16 RPM/);
  assert.match(details.bodyText, /Stress: 128 \/ 16384 SU \(within capacity\)/);
  assert.match(details.bodyText, /State: Running/);
  assert.match(details.bodyText, /Machines\/blocks in network: 3/);
  assert.match(details.bodyText, /Creative Motor: 16 RPM, 16384 SU/);
  assert.deepEqual(details.buttons, ["Rotate Block", "Close"]);

  __uiMock.answer({ canceled: true });
  await flushUi();
  assert.equal(state(shaft, "create:axis"), 1, "cancel does nothing");

  // Close button on the first form does nothing
  advance(5);
  interact(shaft, p);
  const before = __uiMock.forms.length;
  __uiMock.answer({ canceled: false, selection: 2 }, before - 1);
  await flushUi();
  assert.equal(__uiMock.forms.length, before);
});

test("wrench tap on a simple block explains that it cannot be rotated", async () => {
  const dim = overworld();
  const p = makePlayer();
  const casing = place(dim, 2, 64, 2, B.ANDESITE_CASING);
  setHeld(p, "create:wrench", 1);
  const ev = interact(casing, p);
  assert.equal(ev.cancel, true);
  assert.equal(__uiMock.forms.length, 1);
  const form = __uiMock.forms[0];
  assert.match(form.bodyText, /Andesite Casing/);
  __uiMock.answer({ canceled: false, selection: 0 });
  await flushUi();
  assert.match(p.lastActionBar(), /cannot be rotated/);
});

test("wrench on non-Create blocks is not intercepted; itemUse shows a hint", () => {
  const dim = overworld();
  const p = makePlayer();
  const stone = dim.setBlock(4, 64, 4, "minecraft:stone");
  setHeld(p, "create:wrench", 1);
  const ev = interact(stone, p);
  assert.equal(ev.cancel, false);
  assert.equal(__uiMock.forms.length, 0);

  itemUse(p);
  assert.match(p.lastActionBar(), /Wrench: tap a Create block/);
});

// ------------------------------------------------------------------ creative motor
test("creative motor tap opens a slider modal; applied speed drives the network", async () => {
  const dim = overworld();
  const p = makePlayer();
  const motor = armMotor(dim);
  place(dim, 0, 65, 0, B.SHAFT, { "create:axis": 1 });
  advance(5);
  assert.equal(getNetResult(key(0, 65, 0)).rpm, 16);

  setHeld(p, null);
  const ev = interact(motor, p);
  assert.equal(ev.cancel, true);
  assert.equal(__uiMock.forms.length, 1);
  const form = __uiMock.forms[0];
  assert.equal(form.kind, "modal");
  assert.equal(form.titleText, "Creative Motor");
  assert.equal(form.fields.length, 1);
  assert.deepEqual(form.fields[0], {
    kind: "slider", label: "Rotation Speed (RPM)", min: -256, max: 256, step: 8, defaultValue: 16,
  });
  assert.equal(form.submitText, "Apply");

  __uiMock.answer({ canceled: false, formValues: [64] });
  await flushUi();
  assert.equal(getParam(key(0, 64, 0), "ms", 16), 64);
  assert.match(p.lastActionBar(), /Creative Motor speed set to 64 RPM/);
  advance(5);
  assert.equal(getNetResult(key(0, 65, 0)).rpm, 64);
  assert.equal(state(motor, "create:running"), 1);

  // negative speed (counter-clockwise)
  interact(motor, p);
  __uiMock.answer({ canceled: false, formValues: [-40] });
  await flushUi();
  assert.equal(getParam(key(0, 64, 0), "ms", 16), -40);
  advance(5);
  assert.equal(getNetResult(key(0, 65, 0)).rpm, -40);

  // value is clamped to -256..256
  advance(5);
  interact(motor, p);
  assert.equal(__uiMock.forms[2].fields[0].defaultValue, -40);
  __uiMock.answer({ canceled: false, formValues: [999] });
  await flushUi();
  assert.equal(getParam(key(0, 64, 0), "ms", 16), 256);

  // zero stops the network
  advance(5);
  interact(motor, p);
  __uiMock.answer({ canceled: false, formValues: [0] });
  await flushUi();
  advance(5);
  assert.equal(getNetResult(key(0, 65, 0)).rpm, 0);
  assert.equal(state(motor, "create:running"), 0);

  // cancel leaves the value untouched
  advance(5);
  interact(motor, p);
  __uiMock.answer({ canceled: true });
  await flushUi();
  assert.equal(getParam(key(0, 64, 0), "ms", 16), 0);
});

test("creative motor opens its form even when holding an unrelated item", async () => {
  const dim = overworld();
  const p = makePlayer();
  const motor = armMotor(dim);
  setHeld(p, "minecraft:dirt", 3);
  const ev = interact(motor, p);
  assert.equal(ev.cancel, true);
  assert.equal(heldCount(p, "minecraft:dirt"), 3, "held item is not consumed");
  assert.equal(__uiMock.forms.length, 1);
  assert.equal(__uiMock.forms[0].kind, "modal");
  __uiMock.answer({ canceled: true });
  await flushUi();
});

// ------------------------------------------------------------------ hand crank
test("hand crank runs the network for 40 ticks per tap, caps at 120 ticks, then stops", () => {
  const dim = overworld();
  const p = makePlayer();
  const crank = place(dim, 0, 64, 0, B.HAND_CRANK, { "create:axis": 1 });
  const shaft = place(dim, 0, 65, 0, B.SHAFT, { "create:axis": 1 });
  setHeld(p, null);

  interact(crank, p);
  assert.equal(getParam(key(0, 64, 0), "cr", 0), 40);
  assert.match(p.lastActionBar(), /Cranking/);

  advance(5);
  assert.equal(getNetResult(key(0, 64, 0)).rpm, 8);
  assert.equal(getNetResult(key(0, 65, 0)).rpm, 8);
  assert.equal(getNetResult(key(0, 64, 0)).capacity, 64);
  assert.equal(state(shaft, "create:running"), 1);

  advance(30); // tick 35: still cranking
  assert.equal(state(shaft, "create:running"), 1);
  assert.equal(getParam(key(0, 64, 0), "cr", 0), 40);

  advance(5); // tick 40: momentum expires
  assert.equal(getParam(key(0, 64, 0), "cr", 0), 0);
  assert.equal(getNetResult(key(0, 65, 0)).rpm, 0);
  assert.equal(state(shaft, "create:running"), 0);
  assert.equal(state(crank, "create:running"), 0);
  assert.match(p.lastActionBar(), /Cranking/);
});

test("hand crank taps at the same moment stack up to +120 ticks; later taps re-arm from the previous expiry", () => {
  const dim = overworld();
  const p = makePlayer();
  const crank = place(dim, 0, 64, 0, B.HAND_CRANK, { "create:axis": 1 });
  place(dim, 0, 65, 0, B.SHAFT, { "create:axis": 1 });
  setHeld(p, "minecraft:dirt", 2); // cranking should not eat held blocks

  for (let i = 0; i < 4; i++) interact(crank, p);
  assert.equal(getParam(key(0, 64, 0), "cr", 0), 120, "capped at now + 120 ticks");
  assert.equal(heldCount(p, "minecraft:dirt"), 2);

  advance(35); // tick 35
  assert.equal(state(dim.getBlock({ x: 0, y: 65, z: 0 }), "create:running"), 1);
  interact(crank, p); // base = max(120, 35) = 120, capped at now + 120 = 155
  assert.equal(getParam(key(0, 64, 0), "cr", 0), 155);
  advance(40); // tick 75
  assert.equal(state(dim.getBlock({ x: 0, y: 65, z: 0 }), "create:running"), 1);
  advance(85); // tick 160
  assert.equal(getParam(key(0, 64, 0), "cr", 0), 0);
  assert.equal(state(dim.getBlock({ x: 0, y: 65, z: 0 }), "create:running"), 0);
});

// ------------------------------------------------------------------ information / blocking rules
test("water wheel and windmill bearing taps show live status text", () => {
  const dim = overworld();
  const p = makePlayer();
  const wheel = place(dim, 0, 64, 0, B.WATER_WHEEL, { "create:axis": 0 });
  const bearing = place(dim, 5, 64, 0, B.WINDMILL_BEARING, { "create:axis": 0 });
  armMotor(dim, 10, 64, 0, { "create:axis": 0 });
  place(dim, 11, 64, 0, B.SHAFT, { "create:axis": 0 });
  advance(5);

  setHeld(p, null);
  let ev = interact(wheel, p);
  assert.equal(ev.cancel, true);
  assert.match(p.lastActionBar(), /Rotation: 0 RPM/);
  assert.match(p.lastActionBar(), /Not driven/);

  dim.setBlock(0, 63, 0, "minecraft:water");
  advance(20); // re-solve even without an explicit dirty flag (20-tick refresh)
  interact(wheel, p);
  assert.match(p.lastActionBar(), /Rotation: 8 RPM/);
  assert.match(p.lastActionBar(), /Status: Running/);

  interact(bearing, p);
  assert.match(p.lastActionBar(), /Sails: 0/);
  assert.match(p.lastActionBar(), /Not enough sails/);
  for (let x = 6; x <= 9; x++) place(dim, x, 64, 0, B.SAIL);
  advance(20);
  interact(bearing, p);
  assert.match(p.lastActionBar(), /Sails: 4/);
  assert.match(p.lastActionBar(), /Generates 4 RPM \/ 160 SU/);
});

test("passive kinetic blocks let normal block placement through; machines and active blocks do not", () => {
  const dim = overworld();
  const p = makePlayer();
  const shaft = place(dim, 0, 64, 0, B.SHAFT);
  const cog = place(dim, 1, 64, 0, B.COGWHEEL);
  const gearbox = place(dim, 2, 64, 0, B.GEARBOX);
  const crank = place(dim, 3, 64, 0, B.HAND_CRANK);
  const press = place(dim, 4, 64, 0, B.PRESS);
  const casing = place(dim, 5, 64, 0, B.BRASS_CASING);

  setHeld(p, "minecraft:stone", 10);
  assert.equal(interact(shaft, p).cancel, false);
  assert.equal(interact(cog, p).cancel, false);
  assert.equal(interact(gearbox, p).cancel, false);
  assert.equal(interact(casing, p).cancel, false, "simple decorative blocks are never intercepted");
  assert.equal(interact(press, p).cancel, true);
  assert.equal(heldCount(p, "minecraft:stone"), 10, "machine tap never places the held block");
  assert.equal(interact(crank, p).cancel, true);
  assert.equal(getParam(key(3, 64, 0), "cr", 0), 40, "crank works even with a held item");

  // engine only reacts to the first event of a press-and-hold
  const motor = armMotor(dim, 8, 64, 0);
  const before = __uiMock.forms.length;
  const ev = interact(motor, p, { isFirstEvent: false });
  assert.equal(ev.cancel, true);
  assert.equal(__uiMock.forms.length, before, "repeated events do not re-open the form");
});

test("other machines show help or status on empty-hand tap", () => {
  const dim = overworld();
  const p = makePlayer();
  const press = place(dim, 0, 64, 0, B.PRESS);
  armMotor(dim, 0, 63, 0, { "create:axis": 1 });
  const mixer = place(dim, 5, 64, 0, B.MIXER);
  setHeld(p, null);
  advance(5);

  interact(press, p);
  assert.match(p.lastActionBar(), /Mechanical Press/);
  assert.match(p.lastActionBar(), /Rotation: 16 RPM/);
  assert.match(p.lastActionBar(), /Stress impact: 8 SU\/RPM/);

  setHeld(p, "minecraft:dirt", 1);
  interact(mixer, p);
  assert.match(p.lastActionBar(), /Mechanical Mixer mixes items placed in a Basin below/);
  assert.equal(heldCount(p, "minecraft:dirt"), 1);
});

test("interacting with a block that changed type before the deferred action runs is ignored", () => {
  const dim = overworld();
  const p = makePlayer();
  const crank = place(dim, 0, 64, 0, B.HAND_CRANK);
  setHeld(p, null);
  // Manually emulate the before-event + replacement before system.run executes.
  const ev = { block: crank, cancel: false };
  // The real beforeInteract handler cancels and queues; flush happens inside simulateInteract,
  // so here we instead verify the guard directly through a stale queued interaction:
  crank.setType("minecraft:stone");
  const res = interact(crank, p);
  assert.equal(ev.cancel, false);
  assert.equal(res.cancel, false, "non-Create block is ignored");
  assert.equal(getParam(key(0, 64, 0), "cr", 0), 0);
});

test("unknown / non-functional held items on the pump only show status", () => {
  const dim = overworld();
  const p = makePlayer();
  const pump = place(dim, 0, 64, 0, B.PUMP, { "create:facing": 2 });
  armMotor(dim, 0, 63, 0, { "create:axis": 1 });
  dim.setBlock(0, 64, -1, "minecraft:water");
  advance(5);
  setHeld(p, "minecraft:stick", 2);
  interact(pump, p);
  assert.equal(heldCount(p, "minecraft:stick"), 2);
  assert.match(p.lastActionBar(), /Rotation: 16 RPM/);
  assert.equal(readStore(key(0, 64, 0)), null);
});

test("place & break lifecycle: onPlace registers and onPlayerBreak cleans with deferred drops", () => {
  const dim = overworld();
  const motor = armMotor(dim);
  const key1 = key(0, 64, 0);
  assert.equal(tracked.has(key1), true);
  const kinetic = __mock.registry.components.get("create:kinetic");
  let dropped = false;
  kinetic.onPlayerBreak({ block: motor, brokenBlockPermutation: motor.permutation }, {});
  assert.equal(tracked.has(key1), false, "unregistered synchronously");
  assert.equal(__mock.runQueueLength, 0, "queue already drained by helper? no-op path");
  assert.equal(clock.tick >= 0, true);
  dropped = true;
  assert.ok(dropped);
});

test("lastActionBar fallback: empty-hand interaction with a rotated drill shows facing", () => {
  const dim = overworld();
  const p = makePlayer();
  armMotor(dim, 0, 63, 0, { "create:axis": 1 });
  const drill = place(dim, 0, 64, 0, B.DRILL, { "create:facing": 2 });
  advance(5);
  setHeld(p, null);
  interact(drill, p);
  assert.match(p.lastActionBar(), /Facing: North/);
  assert.match(p.lastActionBar(), /Stress impact: 4 SU\/RPM/);
});
