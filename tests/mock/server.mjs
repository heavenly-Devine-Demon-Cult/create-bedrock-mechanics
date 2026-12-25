// In-memory test double for the subset of @minecraft/server 2.0.0 used by the add-on.
// It is ONLY used by the Node test-suite; it is never shipped inside the .mcaddon.

// ------------------------------------------------------------------ signals
class Signal {
  constructor() {
    this.handlers = [];
  }
  subscribe(cb) {
    this.handlers.push(cb);
    return cb;
  }
  unsubscribe(cb) {
    this.handlers = this.handlers.filter((h) => h !== cb);
  }
  emit(ev) {
    for (const h of [...this.handlers]) h(ev);
  }
}

// ------------------------------------------------------------------ item stacks
export class ItemStack {
  constructor(typeId, amount = 1) {
    if (typeId && typeof typeId === "object") {
      this.typeId = typeId.typeId;
      this.amount = typeId.amount;
    } else {
      this.typeId = String(typeId);
      this.amount = Math.floor(amount);
    }
  }
  clone() {
    return new ItemStack(this.typeId, this.amount);
  }
}

// ------------------------------------------------------------------ containers
export function createContainer(size, initial = []) {
  const items = new Array(size).fill(undefined);
  for (let i = 0; i < initial.length && i < size; i++) {
    const v = initial[i];
    if (v) items[i] = typeof v === "string" ? new ItemStack(v, 1) : v;
  }
  return {
    size,
    getItem(i) {
      return items[i];
    },
    setItem(i, stack) {
      if (i < 0 || i >= size) throw new Error("slot out of range");
      items[i] = stack === null || stack === undefined ? undefined : stack;
    },
    addItem(stack) {
      let left = stack.amount;
      for (const it of items) {
        if (left <= 0) break;
        if (it && it.typeId === stack.typeId && it.amount < 64) {
          const add = Math.min(64 - it.amount, left);
          it.amount += add;
          left -= add;
        }
      }
      for (let i = 0; i < size && left > 0; i++) {
        if (!items[i]) {
          const n = Math.min(64, left);
          items[i] = new ItemStack(stack.typeId, n);
          left -= n;
        }
      }
      return left > 0 ? new ItemStack(stack.typeId, left) : undefined;
    },
    get emptySlotsCount() {
      return items.filter((x) => !x).length;
    },
    _items: items,
  };
}

// ------------------------------------------------------------------ block states
const AXIS_BLOCKS = new Set([
  "shaft", "cogwheel", "large_cogwheel", "clutch", "gearshift", "encased_chain_drive",
  "creative_motor", "hand_crank", "water_wheel", "large_water_wheel", "windmill_bearing",
  "crushing_wheels",
].map((n) => `create:${n}`));
const FACING_BLOCKS = new Set([
  "mechanical_drill", "mechanical_saw", "encased_fan", "deployer", "mechanical_pump", "andesite_funnel",
].map((n) => `create:${n}`));
const RUNNING_BLOCKS = new Set([
  ...AXIS_BLOCKS, "create:gearbox",
  "create:mechanical_press", "create:mechanical_mixer", "create:mechanical_drill", "create:mechanical_saw",
  "create:encased_fan", "create:deployer", "create:mechanical_pump", "create:millstone",
]);
const PILLAR_BLOCKS = /^minecraft:(stripped_)?[a-z_]+(log|wood|stem|hyphae)$/;

const STATE_DEFS = {
  "create:axis": { values: [0, 1, 2], dflt: 1 },
  "create:facing": { values: [0, 1, 2, 3, 4, 5], dflt: 2 },
  "create:running": { values: [0, 1], dflt: 0 },
  "create:lit": { values: [0, 1], dflt: 0 },
  pillar_axis: { values: ["x", "y", "z"], dflt: "y" },
};

function allowedStates(typeId) {
  const out = {};
  if (AXIS_BLOCKS.has(typeId)) out["create:axis"] = true;
  if (FACING_BLOCKS.has(typeId)) out["create:facing"] = true;
  if (RUNNING_BLOCKS.has(typeId)) out["create:running"] = true;
  if (typeId === "create:blaze_burner") out["create:lit"] = true;
  if (PILLAR_BLOCKS.test(typeId) || typeId === "minecraft:bamboo_block" || typeId === "minecraft:stripped_bamboo_block") {
    out.pillar_axis = true;
  }
  return out;
}

class BlockType {
  constructor(id) {
    this.id = id;
  }
}

export class BlockPermutation {
  constructor(typeId, states) {
    this.typeId = typeId;
    this.type = new BlockType(typeId);
    this._states = states;
  }
  static resolve(typeId, states) {
    const allowed = allowedStates(typeId);
    const merged = {};
    for (const name of Object.keys(allowed)) merged[name] = STATE_DEFS[name].dflt;
    if (states) {
      for (const [name, value] of Object.entries(states)) {
        if (!allowed[name]) throw new Error(`Block ${typeId} has no state ${name}`);
        if (!STATE_DEFS[name].values.includes(value)) throw new Error(`Invalid value ${value} for ${name}`);
        merged[name] = value;
      }
    }
    return new BlockPermutation(typeId, merged);
  }
  getState(name) {
    return this._states[name];
  }
  getAllStates() {
    return { ...this._states };
  }
  withState(name, value) {
    const allowed = allowedStates(this.typeId);
    if (!allowed[name]) throw new Error(`Block ${this.typeId} has no state ${name}`);
    if (!STATE_DEFS[name].values.includes(value)) throw new Error(`Invalid value ${value} for state ${name}`);
    return new BlockPermutation(this.typeId, { ...this._states, [name]: value });
  }
  matches(type, states) {
    if (type && type.id !== this.typeId) return false;
    if (states) {
      for (const [k, v] of Object.entries(states)) if (this._states[k] !== v) return false;
    }
    return true;
  }
}

// ------------------------------------------------------------------ block
class MockBlock {
  constructor(dimension, x, y, z, permutation) {
    this.dimension = dimension;
    this.location = { x, y, z };
    this.permutation = permutation;
    this._power = 0;
  }
  get typeId() {
    return this.permutation.typeId;
  }
  get type() {
    return this.permutation.type;
  }
  get x() { return this.location.x; }
  get y() { return this.location.y; }
  get z() { return this.location.z; }
  get isValid() {
    return this.dimension._blocks.get(`${this.x},${this.y},${this.z}`) === this;
  }
  setPermutation(perm) {
    if (!perm || typeof perm.typeId !== "string") throw new Error("invalid permutation");
    this.permutation = perm;
  }
  setType(typeId) {
    this.permutation = BlockPermutation.resolve(typeof typeId === "string" ? typeId : typeId.id);
  }
  getComponent(name) {
    if (name === "minecraft:inventory") {
      const c = this.dimension._containers.get(`${this.x},${this.y},${this.z}`);
      return c ? { container: c } : undefined;
    }
    return undefined;
  }
  getRedstonePower() {
    return this._power || 0;
  }
}

// ------------------------------------------------------------------ dimension
class MockDimension {
  constructor(id) {
    this.id = id;
    this._blocks = new Map();
    this._containers = new Map();
    this.spawnedItems = [];
    this.sounds = [];
    this.particles = [];
    this.commands = [];
  }
  _key(loc) {
    return `${Math.floor(loc.x)},${Math.floor(loc.y)},${Math.floor(loc.z)}`;
  }
  getBlock(loc) {
    return this._blocks.get(this._key(loc));
  }
  setBlock(x, y, z, typeId, states) {
    const perm = typeId instanceof BlockPermutation ? typeId : BlockPermutation.resolve(typeId, states);
    const b = new MockBlock(this, Math.floor(x), Math.floor(y), Math.floor(z), perm);
    this._blocks.set(`${Math.floor(x)},${Math.floor(y)},${Math.floor(z)}`, b);
    return b;
  }
  setAir(x, y, z) {
    return this.setBlock(x, y, z, "minecraft:air");
  }
  attachContainer(x, y, z, size, initial) {
    const c = createContainer(size, initial);
    this._containers.set(`${x},${y},${z}`, c);
    if (!this._blocks.has(`${x},${y},${z}`)) this.setBlock(x, y, z, "minecraft:chest");
    return c;
  }
  spawnItem(itemStack, location) {
    this.spawnedItems.push({ itemStack: itemStack.clone ? itemStack.clone() : itemStack, location: { ...location } });
  }
  playSound(soundId, location, options) {
    this.sounds.push({ soundId, location, options });
  }
  spawnParticle(particleId, location, molang) {
    this.particles.push({ particleId, location, molang });
  }
  runCommand(cmd) {
    this.commands.push(cmd);
    return { successCount: 1 };
  }
  getPlayers() {
    return worldObj.getAllPlayers().filter((p) => p.dimension.id === this.id);
  }
}

// ------------------------------------------------------------------ player
class MockPlayer {
  constructor(id, name, dimension, location = { x: 0, y: 0, z: 0 }) {
    this.id = id;
    this.name = name;
    this.dimension = dimension;
    this.location = { ...location };
    this.selectedSlotIndex = 0;
    this.isSneaking = false;
    this.actionBars = [];
    this.messages = [];
    this._container = createContainer(36);
    this.onScreenDisplay = {
      setActionBar: (text) => {
        this.actionBars.push(String(text));
      },
      getActionBar: () => this.actionBars[this.actionBars.length - 1],
      setTitle: () => {},
    };
  }
  getComponent(name) {
    if (name === "minecraft:inventory") return { container: this._container };
    return undefined;
  }
  setHeld(itemId, amount = 1) {
    this._container.setItem(this.selectedSlotIndex, itemId ? new ItemStack(itemId, amount) : undefined);
  }
  getHeld() {
    return this._container.getItem(this.selectedSlotIndex);
  }
  lastActionBar() {
    return this.actionBars[this.actionBars.length - 1];
  }
  clearActionBars() {
    this.actionBars.length = 0;
  }
}

// ------------------------------------------------------------------ state singletons
let tick = 0;
let runQueue = [];
let intervals = [];
let nextPlayerId = 1;

const dynamicProps = new Map();
const dimensions = new Map();
const players = [];
const runningItems = []; // spawnItem calls emitted outside a dimension (unused)

const worldEvents = {
  afterEvents: {
    itemUse: new Signal(),
    worldLoad: new Signal(),
    playerSpawn: new Signal(),
  },
  beforeEvents: {
    playerInteractWithBlock: new Signal(),
    itemUse: new Signal(),
  },
};

const systemEvents = {
  beforeEvents: {
    startup: new Signal(),
    watchdogTerminate: new Signal(),
  },
  afterEvents: {},
};

const registry = {
  components: new Map(),
  startupFired: false,
};

const worldObj = {
  beforeEvents: worldEvents.beforeEvents,
  afterEvents: worldEvents.afterEvents,
  getDynamicProperty(id) {
    return dynamicProps.get(id);
  },
  setDynamicProperty(id, value) {
    if (value === undefined) dynamicProps.delete(id);
    else dynamicProps.set(id, value);
  },
  getDynamicPropertyIds() {
    return [...dynamicProps.keys()];
  },
  getDimension(id) {
    let d = dimensions.get(id);
    if (!d) {
      d = new MockDimension(id);
      dimensions.set(id, d);
    }
    return d;
  },
  getAllPlayers() {
    return [...players];
  },
  getPlayers() {
    return [...players];
  },
  sendMessage() {},
};

const systemObj = {
  beforeEvents: systemEvents.beforeEvents,
  afterEvents: systemEvents.afterEvents,
  get currentTick() {
    return tick;
  },
  run(fn) {
    runQueue.push(fn);
    return runQueue.length;
  },
  runInterval(fn, ticks) {
    intervals.push({ fn, ticks });
    return intervals.length;
  },
  clearRun(fn) {
    runQueue = runQueue.filter((f) => f !== fn);
  },
  runTimeout(fn, ticks) {
    intervals.push({ fn, ticks, timeout: true });
    return intervals.length;
  },
  clearInterval() {},
  waitTicks() {
    return Promise.resolve();
  },
};

export const world = worldObj;
export const system = systemObj;
export const Dimension = {};
export const Direction = { Down: "Down", Up: "Up", North: "North", South: "South", West: "West", East: "East" };

// ------------------------------------------------------------------ test hooks
function flushRuns() {
  let guard = 0;
  while (runQueue.length > 0) {
    if (++guard > 1000) throw new Error("system.run queue did not drain (infinite loop?)");
    const q = runQueue;
    runQueue = [];
    for (const fn of q) fn();
  }
}

function advanceTicks(n = 1) {
  for (let i = 0; i < n; i++) {
    tick++;
    for (const it of [...intervals]) {
      if (it.timeout) {
        if (tick >= it.ticks) {
          intervals = intervals.filter((x) => x !== it);
          it.fn();
        }
      } else if (tick % it.ticks === 0) {
        it.fn();
      }
    }
    flushRuns();
  }
}

function fireStartup() {
  if (registry.startupFired) return;
  registry.startupFired = true;
  systemEvents.beforeEvents.startup.emit({
    blockComponentRegistry: {
      registerCustomComponent(name, comp) {
        if (registry.components.has(name)) throw new Error(`component ${name} already registered`);
        registry.components.set(name, comp);
      },
    },
    itemComponentRegistry: { registerCustomComponent() {} },
  });
}

function triggerWorldLoad() {
  worldEvents.afterEvents.worldLoad.emit({});
  flushRuns();
}

export const __mock = {
  SIGNAL_EVENT: null,
  get tick() {
    return tick;
  },
  set tick(v) {
    tick = v;
  },
  dynamicProps,
  dimensions,
  players,
  registry,
  get runQueueLength() {
    return runQueue.length;
  },
  get intervalCount() {
    return intervals.length;
  },
  flushRuns,
  advanceTicks,
  fireStartup,
  triggerWorldLoad,
  dim(id = "minecraft:overworld") {
    return worldObj.getDimension(id);
  },
  /** Clear world state between tests while keeping add-on event subscriptions. */
  reset() {
    tick = 0;
    runQueue = [];
    dynamicProps.clear();
    dimensions.clear();
    players.length = 0;
    nextPlayerId = 1;
  },
  addPlayer(opts = {}) {
    const id = opts.id || `player-${nextPlayerId++}`;
    const dim = worldObj.getDimension(opts.dimension || "minecraft:overworld");
    const p = new MockPlayer(id, opts.name || id, dim, opts.location || { x: 0, y: 64, z: 0 });
    players.push(p);
    return p;
  },
  removePlayer(player) {
    const i = players.indexOf(player);
    if (i >= 0) players.splice(i, 1);
  },
  runningItems,
};

// ------------------------------------------------------------------ event helpers
/**
 * Simulate a player right-clicking a block. Returns the event object after handlers ran,
 * with system.run callbacks flushed.
 */
export function simulateInteract(block, player, opts = {}) {
  const ev = {
    block,
    blockFace: opts.blockFace ?? "Up",
    cancel: false,
    faceLocation: opts.faceLocation ?? { x: 0.5, y: 1, z: 0.5 },
    isFirstEvent: opts.isFirstEvent ?? true,
    itemStack: opts.itemStack !== undefined ? opts.itemStack : (player.getHeld() ? player.getHeld().clone() : undefined),
    player,
  };
  if (opts.sneaking !== undefined) player.isSneaking = opts.sneaking;
  worldEvents.beforeEvents.playerInteractWithBlock.emit(ev);
  flushRuns();
  return ev;
}

export function simulateItemUse(player, itemStack) {
  const ev = { itemStack: itemStack || player.getHeld().clone(), source: player };
  worldEvents.afterEvents.itemUse.emit(ev);
  flushRuns();
  return ev;
}
