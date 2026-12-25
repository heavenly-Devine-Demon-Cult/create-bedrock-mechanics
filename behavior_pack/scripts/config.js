// Shared constants and registries for Create: Bedrock Mechanics.
// Pure data module: no engine imports so it can be unit-tested anywhere.

export const NS = "create";

// ------------------------------------------------------------------ directions
// Facing state values: 0=down, 1=up, 2=north, 3=south, 4=west, 5=east
export const DIRS = ["down", "up", "north", "south", "west", "east"];
export const OPPOSITE = { down: "up", up: "down", north: "south", south: "north", west: "east", east: "west" };
export const DIR_VEC = {
  down: { x: 0, y: -1, z: 0 },
  up: { x: 0, y: 1, z: 0 },
  north: { x: 0, y: 0, z: -1 },
  south: { x: 0, y: 0, z: 1 },
  west: { x: -1, y: 0, z: 0 },
  east: { x: 1, y: 0, z: 0 },
};
// Bedrock Direction enum values (string form) -> internal facing index
export const BEDROCK_DIR_TO_FACING = {
  Down: 0, Up: 1, North: 2, South: 3, West: 4, East: 5,
};
export const AXIS_DIRS = { 0: ["east", "west"], 1: ["up", "down"], 2: ["north", "south"] };
export const AXIS_NAMES = ["x", "y", "z"];
export const ALL_DIRS = ["down", "up", "north", "south", "west", "east"];

export function facingToDir(facing) {
  return DIRS[facing] || "north";
}

export function offsetLoc(loc, dir) {
  const v = DIR_VEC[dir];
  return { x: loc.x + v.x, y: loc.y + v.y, z: loc.z + v.z };
}

export function facingFromBedrock(dir) {
  if (typeof dir === "number") return dir;
  return BEDROCK_DIR_TO_FACING[dir] ?? 2;
}

// ------------------------------------------------------------------ identifiers
export const B = {
  // kinetics
  SHAFT: "create:shaft",
  COGWHEEL: "create:cogwheel",
  LARGE_COGWHEEL: "create:large_cogwheel",
  GEARBOX: "create:gearbox",
  CLUTCH: "create:clutch",
  GEARSHIFT: "create:gearshift",
  CHAIN_DRIVE: "create:encased_chain_drive",
  CREATIVE_MOTOR: "create:creative_motor",
  HAND_CRANK: "create:hand_crank",
  WATER_WHEEL: "create:water_wheel",
  LARGE_WATER_WHEEL: "create:large_water_wheel",
  WINDMILL_BEARING: "create:windmill_bearing",
  SAIL: "create:sail",
  // machines
  PRESS: "create:mechanical_press",
  MIXER: "create:mechanical_mixer",
  CRUSHER: "create:crushing_wheels",
  DRILL: "create:mechanical_drill",
  SAW: "create:mechanical_saw",
  FAN: "create:encased_fan",
  DEPLOYER: "create:deployer",
  PUMP: "create:mechanical_pump",
  MILLSTONE: "create:millstone",
  // storage / heat / logistics
  BLAZE_BURNER: "create:blaze_burner",
  DEPOT: "create:depot",
  BASIN: "create:basin",
  CHUTE: "create:chute",
  FUNNEL: "create:andesite_funnel",
  // simple blocks
  ANDESITE_CASING: "create:andesite_casing",
  BRASS_CASING: "create:brass_casing",
  COPPER_CASING: "create:copper_casing",
  ZINC_BLOCK: "create:zinc_block",
  BRASS_BLOCK: "create:brass_block",
  ZINC_ORE: "create:zinc_ore",
  DEEPSLATE_ZINC_ORE: "create:deepslate_zinc_ore",
};

export const I = {
  ANDESITE_ALLOY: "create:andesite_alloy",
  ZINC_INGOT: "create:zinc_ingot",
  ZINC_NUGGET: "create:zinc_nugget",
  RAW_ZINC: "create:raw_zinc",
  CRUSHED_RAW_ZINC: "create:crushed_raw_zinc",
  BRASS_INGOT: "create:brass_ingot",
  BRASS_NUGGET: "create:brass_nugget",
  BRASS_SHEET: "create:brass_sheet",
  COPPER_SHEET: "create:copper_sheet",
  IRON_SHEET: "create:iron_sheet",
  GOLDEN_SHEET: "create:golden_sheet",
  WHEAT_FLOUR: "create:wheat_flour",
  DOUGH: "create:dough",
  WHISK: "create:whisk",
  ELECTRON_TUBE: "create:electron_tube",
  PROPELLER: "create:propeller",
  BRASS_HAND: "create:brass_hand",
  WRENCH: "create:wrench",
  GOGGLES: "create:goggles",
};

// ------------------------------------------------------------------ block tables
export const KINETIC_TRANSMITTERS = new Set([
  B.SHAFT, B.COGWHEEL, B.LARGE_COGWHEEL, B.GEARBOX, B.CLUTCH, B.GEARSHIFT, B.CHAIN_DRIVE,
]);
export const KINETIC_SOURCES = new Set([
  B.CREATIVE_MOTOR, B.HAND_CRANK, B.WATER_WHEEL, B.LARGE_WATER_WHEEL, B.WINDMILL_BEARING,
]);
// Stress impact in SU per RPM (based on Create's published stress values).
export const CONSUMER_IMPACT = {
  [B.PRESS]: 8,
  [B.MIXER]: 4,
  [B.DRILL]: 4,
  [B.SAW]: 4,
  [B.FAN]: 2,
  [B.MILLSTONE]: 4,
  [B.CRUSHER]: 8,
  [B.DEPLOYER]: 4,
  [B.PUMP]: 4,
};

export const KINETIC_TYPES = new Set([
  ...KINETIC_TRANSMITTERS, ...KINETIC_SOURCES, ...Object.keys(CONSUMER_IMPACT),
]);

export const MACHINE_TYPES = new Set(Object.keys(CONSUMER_IMPACT));

// machines with a virtual item buffer (in/out)
export const BUFFER_MACHINES = new Set([
  B.MILLSTONE, B.CRUSHER, B.SAW, B.FAN, B.DEPLOYER,
]);

export const DATA_BLOCKS = new Set([B.CHUTE, B.FUNNEL]);

export const STORAGE_TYPES = new Set([B.DEPOT, B.BASIN, ...DATA_BLOCKS]);

// Blocks whose interaction is captured and cancelled so items are not placed by accident.
export const INTERACTIVE_BLOCKS = new Set([
  ...KINETIC_TYPES, ...MACHINE_TYPES, ...STORAGE_TYPES, B.BLAZE_BURNER,
]);

// All blocks that must be registered in the persistent position registry.
export const TRACKED_BLOCKS = new Set([...INTERACTIVE_BLOCKS]);

export const SIMPLE_BLOCKS = new Set([
  B.SAIL, B.ANDESITE_CASING, B.BRASS_CASING, B.COPPER_CASING,
  B.ZINC_BLOCK, B.BRASS_BLOCK, B.ZINC_ORE, B.DEEPSLATE_ZINC_ORE,
]);

export const ALL_CUSTOM_BLOCKS = new Set([...TRACKED_BLOCKS, ...SIMPLE_BLOCKS]);

// ------------------------------------------------------------------ tuning
export const TUNING = {
  // kinetic generation
  HAND_CRANK_SPEED: 8,
  HAND_CRANK_CAPACITY: 64,
  HAND_CRANK_TICKS: 40,      // added per interaction
  HAND_CRANK_MAX_TICKS: 120, // cannot be stacked beyond 6 seconds
  WATER_WHEEL_SPEED: 8,
  WATER_WHEEL_CAPACITY: 128,
  LARGE_WATER_WHEEL_SPEED: 4,
  LARGE_WATER_WHEEL_CAPACITY: 256,
  WINDMILL_MIN_SAILS: 4,
  WINDMILL_MAX_SAILS: 256,
  CREATIVE_MOTOR_CAPACITY: 16384,
  CREATIVE_MOTOR_DEFAULT_SPEED: 16,
  // processing costs, expressed in RPM*ticks (at 16 RPM: 40 cost = 50 ticks = 2.5 s)
  PRESS_COST: 40,
  MIXER_COST: 60,
  MILL_COST: 30,
  CRUSH_COST: 40,
  DRILL_COST: 40,
  SAW_COST: 40,
  FAN_COST: 30,
  DEPLOY_COST: 40,
  PUMP_COST: 80,
  // buffers
  DEPOT_CAP: 64,
  BASIN_PER_ITEM_CAP: 64,
  BASIN_TOTAL_CAP: 256,
  MACHINE_IN_CAP: 32,
  MACHINE_OUT_CAP: 128,
  MACHINE_OUT_PER_ITEM_CAP: 64,
  TANK_CAP: 8, // pump, in buckets
  BURNER_FUEL_CAP: 9600,
  // timing
  LOOP_TICKS: 5,
  SOLVE_INTERVAL: 20,
  MACHINE_INTERVAL: 10,
  LOGISTICS_INTERVAL: 8,
  GOGGLE_RANGE: 12,
};

export const FUELS = {
  "minecraft:coal": 1600,
  "minecraft:charcoal": 1600,
  "minecraft:blaze_rod": 2400,
};

export const WATER_IDS = new Set(["minecraft:water", "minecraft:flowing_water"]);
export const LAVA_IDS = new Set(["minecraft:lava", "minecraft:flowing_lava"]);
export const HAUNTING_MEDIUM = new Set([
  "minecraft:soul_fire", "minecraft:soul_campfire", "minecraft:soul_torch", "minecraft:soul_wall_torch",
  "minecraft:soul_lantern",
]);
