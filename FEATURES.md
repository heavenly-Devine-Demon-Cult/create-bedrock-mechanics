# Features

This is the complete feature and tuning reference for **Create: Bedrock
Mechanics 1.0.0**. All numeric values below match the constants in
`behavior_pack/scripts/config.js` and the tables in `recipes.js`.

> Reminder: mechanics are exercised by the Node mock test harness and the
> static validator, not yet by an in-game session. See
> [KNOWN_LIMITATIONS.md](KNOWN_LIMITATIONS.md).

---

## 1. Blocks (34)

### Kinetic network blocks (21)

| Block | Role | Behaviour |
| --- | --- | --- |
| **Shaft** | Transmitter | Connects only along its axis. |
| **Cogwheel** | Transmitter | Connects along its axis (straight) and meshes on its four perpendicular faces. Every mesh connection flips rotation direction. |
| **Large Cogwheel** | Transmitter | Same connection rules as the Cogwheel. |
| **Gearbox** | Transmitter | Connects axially on all six faces; passes rotation with the same direction to every face. |
| **Clutch** | Switch | Axially transmits rotation; when powered by redstone it disconnects completely (no ports). |
| **Gearshift** | Switch | Axially transmits rotation; when powered by redstone it reverses the rotation direction on the network. |
| **Encased Chain Drive** | Transmitter | Connects only along its axis; no direction flip. |
| **Creative Motor** | Source | Default 16 RPM, capacity 16,384 SU. Tap to open a slider (−256…256 RPM, step 8); set to 0 to stop. Speed can be negative for reversed rotation. |
| **Hand Crank** | Source | 8 RPM / 64 SU. Tapping adds 40 ticks (2 s) of running time, stacking up to 120 ticks (6 s) ahead of the current tick. Works with an empty or full hand without consuming the held item. |
| **Water Wheel** | Source | 8 RPM / 128 SU while water (or flowing water) is in any of the six adjacent blocks. |
| **Large Water Wheel** | Source | 4 RPM / 256 SU with adjacent water. |
| **Windmill Bearing** | Source | Needs at least 4 **Sails** connected in a face-connected cluster next to the bearing (up to 256 sails are counted). Speed = `4 + 2 × floor(sails / 8)` capped at 16 RPM; capacity = `128 + sails × 8` capped at 1024 SU. |
| **Sail** | Structural | Counts toward a nearby Windmill Bearing's sail cluster. |
| **Mechanical Press** | Consumer + processor | Stress impact 8 SU/RPM. Connects on top and bottom only. Processes a Depot or Basin below (see §2). |
| **Mechanical Mixer** | Consumer + processor | Stress impact 4 SU/RPM. Connects on top and bottom only. Mixes a Basin below (see §2). |
| **Crushing Wheels** | Consumer + processor | Stress impact 8 SU/RPM. Connects only along its axis. Processes items inserted into it. |
| **Mechanical Drill** | Consumer | Stress impact 4 SU/RPM. Directional: connects on its five non-front faces. (Currently a stress load only; it does not break blocks.) |
| **Mechanical Saw** | Consumer + processor | Stress impact 4 SU/RPM. Directional. Strips logs in front / cuts buffered wood. |
| **Encased Fan** | Consumer + processor | Stress impact 2 SU/RPM. Directional. Processes buffered items according to the medium in front (water = washing, soul fire blocks = haunting). |
| **Deployer** | Consumer + processor | Stress impact 4 SU/RPM. Directional. Applies casings to stripped logs/wood in front. |
| **Mechanical Pump** | Consumer + fluid handler | Stress impact 4 SU/RPM. Directional. Pumps water/lava from the block in front and manages an internal tank (see §3). |

**Rotation rules (BFS network solver)**

- All connected kinetic blocks form one network. Rotation sign propagates
  through the graph; any connection that uses a cogwheel's meshing face flips
  the sign.
- Networks re-solve when a kinetic block is placed/broken/rotated, a source or
  redstone state changes, and in any case at least every 20 ticks (1 s).
- Network speed = the largest absolute speed among active sources; the sign of
  that winning source sets the network direction. Network capacity = sum of
  the capacities of all active sources in the network.
- Stress demand = `(sum of consumer stress impacts in the network) × network
  speed`. If demand **exceeds** capacity, the whole network is overstressed:
  every machine stops processing and all kinetic blocks get
  `create:running = 0`.
- A network with no active source idles at 0 RPM.
- Blocks that are passive transmitters (shaft, cogwheel, large cogwheel,
  gearbox, clutch, gearshift, chain drive) do not cancel block interactions
  unless you hold the wrench, so you can build against them normally.
- **Orientation on placement**: axis blocks take their axis from the clicked
  face (vertical faces → Y, east/west faces → X, north/south faces → Z);
  directional blocks face away from the clicked face. A wrench rotates the
  facing through all 6 directions, or cycles axis X → Y → Z.

**Source summary**

| Source | Speed | Capacity | Condition |
| --- | --- | --- | --- |
| Creative Motor | −256…256 RPM (default 16) | 16,384 SU | Speed ≠ 0 |
| Hand Crank | 8 RPM | 64 SU | Within the stacked 40–120 tick window |
| Water Wheel | 8 RPM | 128 SU | Water adjacent to any face |
| Large Water Wheel | 4 RPM | 256 SU | Water adjacent to any face |
| Windmill Bearing | 4–16 RPM | 160–1024 SU | ≥ 4 connected sails |

**Consumer stress impact (SU per RPM)**

| 8 | 4 | 2 |
| --- | --- | --- |
| Press, Crushing Wheels | Mixer, Drill, Saw, Millstone, Deployer, Pump | Encased Fan |

### Storage, heat and logistics blocks (8)

| Block | Behaviour |
| --- | --- |
| **Depot** | Holds 64 items of a single type. Tap with items to insert the whole held stack (up to the cap); tap empty-handed to take up to 64 out. Pressable by a Mechanical Press above. |
| **Basin** | Holds up to 64 of each item type and 256 items total. Same tap-to-insert/extract controls as the Depot. Used by Press (directly below or with one air gap) and Mixer (directly below or with one air gap). |
| **Chute** | Holds 64 items of one type. Every logistics tick pulls 1 item from the block/container above and pushes 1 item down below. Stores items when there is nothing below. Supports vanilla containers and Create storage/machine blocks. |
| **Andesite Funnel** | Directional (default faces north). Every logistics tick pulls 1 item from the block behind and inserts it in the block in front (into depots, basins, machine buffers, chutes or vanilla containers). If the target refuses the item, it is returned to the source; if even that fails it is dropped in front of the funnel. Tap with an item to insert the held stack directly into the block in front; empty-hand tap shows the facing. |
| **Blaze Burner** | Fuel capacity 9,600 ticks. Coal/Charcoal add 1,600 ticks, Blaze Rod adds 2,400 ticks (one item per tap). Lit while fuel remains, emits light level 13 and swaps to its lit texture. A lit burner directly below a Basin enables heated mixing. |
| **Andesite Casing**, **Brass Casing**, **Copper Casing** | Decorative/building blocks and crafting ingredients; also made by a Deployer from stripped logs/wood. |
| **Block of Zinc / Block of Brass** | Storage blocks (9 ingots ↔ block crafting recipes). |
| **Zinc Ore / Deepslate Zinc Ore** | Overworld ore and its deepslate variant; smelt or crush for zinc. |

### Detailed machine behaviour

- **Progress**: each 5-tick loop adds `delta = networkSpeed × (elapsed / 20)`
  to the machine's progress. A recipe completes when progress reaches its
  cost. At 16 RPM: cost 40 → 50 ticks (2.5 s), cost 60 → 75 ticks,
  cost 30 → 40 ticks, cost 80 → 100 ticks. Progress decays (by at least
  `max(2, delta)`) when the machine is unpowered, has no valid recipe, or is
  missing its target.
- **Mechanical Press** (cost 40): looks at the block directly below, or one air
  block further down if the first block is air. Target must be a Depot or a
  Basin. A Depot converts its whole held stack of one item in one cycle (count
  of outputs = count × output count, capped at 64). A Basin processes one
  recipe per cycle.
- **Mechanical Mixer** (cost 60): target Basin directly below or with one air
  gap. Heated recipes (`brass`: copper ingot + zinc ingot → 2 brass ingots)
  require a **lit Blaze Burner directly under the Basin**.
- **Millstone** (cost 30): connected on all six faces. Accepts only items in
  the milling table; input buffer cap 32 items; output buffer cap 64 per item
  type and 128 total. Processes one input per cycle.
- **Crushing Wheels** (cost 40): accepts only crushing-table items; same buffer
  capacities and one item per cycle. Connects only along its axis.
- **Mechanical Saw** (cost 40):
  - If the block directly in front is a log, wood, stem, hyphae or bamboo
    block with a stripping result, the Saw strips it in place after a cycle,
    preserving the block's `pillar_axis`.
  - Otherwise it pulls from its own buffer: logs/stems/etc → 6 matching
    planks; any planks → 6 sticks. Buffer caps as above.
- **Encased Fan** (cost 30): only works when the front block is a valid medium.
  Water (and bubble columns) = washing; soul fire, soul campfire, soul torch,
  soul wall torch and soul lantern = haunting. It processes buffered items one
  per cycle. Inputs are accepted into the buffer regardless of the current
  medium.
- **Deployer** (cost 40): buffer accepts only andesite alloy, brass ingot or
  copper ingot. If the front block is a stripped log/wood/stem/hyphae/bamboo
  block it transforms it into Andesite, Brass or Copper Casing respectively
  and consumes one buffered item per cycle.
- **Mechanical Pump** (cost 80 per bucket): pumps the block directly in front
  if it is water (incl. flowing water) or lava (incl. flowing lava), removing
  it and adding 1 bucket to the tank. Tank capacity 8 buckets and holds only
  one fluid type at a time. Stops when the tank is full or the fluid type does
  not match.
- **Mechanical Drill**: no world action yet; it receives rotation and adds
  4 SU/RPM of stress demand.

---

## 2. Processing recipes

### Mechanical Press (Depot or Basin)

| Input | Output |
| --- | --- |
| Iron Ingot | Iron Sheet |
| Gold Ingot | Golden Sheet |
| Copper Ingot | Copper Sheet |
| Brass Ingot | Brass Sheet |
| Sugar Cane | Paper |
| Dirt, Coarse Dirt, Rooted Dirt, Mycelium, Podzol, Grass Block | Dirt Path |

### Mechanical Mixer (Basin)

| Inputs | Outputs | Heat |
| --- | --- | --- |
| Andesite + Iron Nugget | Andesite Alloy | no |
| Andesite + Zinc Nugget | Andesite Alloy | no |
| Copper Ingot + Zinc Ingot | 2 Brass Ingots | **yes** (lit Blaze Burner under Basin) |
| Wheat Flour + Water Bucket | Dough + Bucket | no |
| Dirt + Water Bucket | Mud + Bucket | no |
| Red Sand + Water Bucket | Clay + Bucket | no |

### Millstone

| Input | Output |
| --- | --- |
| Andesite | Cobblestone |
| Cobblestone | Gravel |
| Gravel | Flint |
| Wheat | Wheat Flour + Wheat Seeds |
| Bone | 3 Bone Meal |
| Blaze Rod | 3 Blaze Powder |
| Glowstone | 3 Glowstone Dust |
| Raw Zinc | Crushed Raw Zinc |

### Crushing Wheels

| Input | Output |
| --- | --- |
| Stone | Cobblestone |
| Cobblestone | Gravel |
| Gravel | Sand + Flint |
| Deepslate | Cobbled Deepslate |
| Andesite | Cobblestone |
| Zinc Ore / Deepslate Zinc Ore | Crushed Raw Zinc + Zinc Nugget |
| Raw Zinc | 2 Crushed Raw Zinc |
| Glowstone | 3 Glowstone Dust |
| Prismarine Crystals | 2 Prismarine Shards |

### Mechanical Saw

| Input | Output |
| --- | --- |
| Any overworld log/wood, stripped or not (oak, spruce, birch, jungle, acacia, dark oak, mangrove, cherry, pale oak) | 6 matching planks |
| Crimson/warped stem or hyphae, stripped or not | 6 matching planks |
| Bamboo block or stripped bamboo block | 6 Bamboo Planks |
| Any of the planks above | 6 Sticks |
| Logs/wood placed in front of the Saw | Stripped in place (preserves pillar axis) |

### Encased Fan

| Mode | Medium in front | Input | Output |
| --- | --- | --- | --- |
| Washing | Water / bubble column | Gravel | Iron Nugget + Flint |
| Washing | Water / bubble column | Soul Sand | Quartz + Gold Nugget |
| Washing | Water / bubble column | Red Sand | 3 Gold Nuggets |
| Haunting | Soul Fire, Soul Campfire, Soul Torch, Soul Wall Torch, Soul Lantern | Sand | Soul Sand |

### Deployer

| Item in Deployer | Block in front | Result |
| --- | --- | --- |
| Andesite Alloy | Any stripped overworld log/wood, crimson/warped stem/hyphae, or stripped bamboo block | Andesite Casing |
| Brass Ingot | same | Brass Casing |
| Copper Ingot | same | Copper Casing |

### Mechanical Pump

- Water → Water bucket; Lava → Lava bucket. Tank holds up to 8 buckets of one
  fluid type.

---

## 3. Controls and interactions

- **Tap with items on Depot / Basin**: inserts the whole held stack up to the
  relevant cap; any remainder stays in your hand. Empty-hand tap extracts up to
  64 items (basin extraction takes one item type at a time).
- **Tap buffer machines (Millstone, Crushing Wheels, Saw, Fan, Deployer)**:
  inserts the held stack if the item is a valid input for that machine (up to
  32 total inputs, 64 per type); empty-hand tap extracts up to 64 of the first
  available output. Invalid items are rejected with a message and not consumed.
- **Tap Chute empty-handed**: takes up to 64 stored items. Tap with items:
  inserts the held stack (single type, cap 64).
- **Tap Andesite Funnel**: inserts the held stack into the block in front (if
  it accepts it). Empty-handed shows facing/status.
- **Tap Blaze Burner with Coal/Charcoal/Blaze Rod**: adds fuel (1 item per
  tap). Empty hand shows lit state and remaining seconds; other items show a
  hint and are not consumed.
- **Tap Mechanical Pump**:
  - Empty hand: shows status; **while sneaking** places one bucket from the
    tank into the empty block directly in front.
  - Water/Lava Bucket: pours one bucket into the tank (tank must be empty or
    hold the same fluid) and returns an empty Bucket.
  - Empty Bucket: fills it from the tank (up to one bucket per tap).
  - Other items: shows status, item is not consumed.
- **Tap Hand Crank**: any held item; starts/extends rotation for the network.
- **Tap Creative Motor**: opens the speed slider form (any held item).
- **Wrench**:
  - Sneak + tap any Create block with `create:facing` or `create:axis`:
    rotates it immediately (facing cycles through all 6; axis cycles X→Y→Z),
    no form opens.
  - Tap any Create block: opens the **Engineer's Wrench** form showing block
    name, axis (for kinetic blocks), rotation/stress/status and contents or
    machine details. Buttons: **Rotate Block**, **Network Details**, **Close**.
  - **Network Details** shows the nearest network within 24 blocks (or 32
    blocks fallback): network number and speed, stress vs. capacity, state,
    block count and active sources, plus redstone state for Clutch/Gearshift.
  - Tapping a simple block (e.g. casing) with the wrench still opens the form;
    choosing Rotate Block reports that it cannot be rotated.
  - Non-Create blocks are not intercepted.
- **Engineer's Goggles**: tap with the item (or tap any Create block while
  holding them) toggles the overlay on/off. Toggle events within 1 tick are
  debounced. While on, an action-bar HUD updates every 10 ticks showing the
  nearest network within 12 blocks: `RPM | Stress demand / capacity SU |
  Running/Idle/OVERSTRESSED` (red text when overstressed), or a "no kinetic
  network within 12 blocks" message.
- **Empty-hand taps on machines**: show status/help text (rotation, stress,
  progress/facing/contents as applicable).
- **Sneak placement near a block that has a GUI**: taps are captured for the
  custom controls above; they do not place the held block.

---

## 4. Items (19)

| Item | Use |
| --- | --- |
| **Wrench** | Inspect/rotate Create blocks; see Controls. Stack size 1. |
| **Engineer's Goggles** | Toggle the network HUD. |
| Andesite Alloy | Crafting material; Deployer casing material. |
| Zinc Ingot / Zinc Nugget / Raw Zinc / Crushed Raw Zinc | Crafting, smelting, pressing/crushing/milling chain. |
| Brass Ingot / Brass Nugget / Brass Sheet | Crafting, pressing, casing material. |
| Copper Sheet / Iron Sheet / Golden Sheet | Crafting components (press ingots). |
| Wheat Flour | Milling wheat; mixer dough. |
| Dough | Food/crafting item (no additional behaviour in this version). |
| Whisk, Electron Tube, Propeller, Brass Hand | Crafting ingredients. |

Item crafting and all 114 recipes (31 shaped, 79 shapeless, 4 furnace) are in
`behavior_pack/recipes/`. Highlights: shafts, cogwheels, gearboxes, casings,
motors, wheels, windmill, press, mixer, saw, drill, fan, pump, millstone,
crushing wheels, deployer, depot, basin, chute, funnel, burner, sail, wrench,
goggles, andesite alloy and all casing conversions from each stripped
log/wood type.

---

## 5. Persistence and world behaviour

- Placed Create blocks that have state or data (all kinetic blocks, machines,
  burners, depots, basins, chutes, funnels) are stored in world dynamic
  properties, so contents, motor settings, crank timers and burner fuel survive
  world reloads.
- Breaking a tracked block drops its stored items at the block position and
  removes it from the network. Breaking a machine drops both buffered inputs
  and outputs. Replaced blocks (e.g. via commands) are detected by a cleanup
  sweep every 60 ticks and their contents are dropped.
- Chunks that are merely unloaded are left untouched until they load again.
- All simulation runs from a single 5-tick interval (`system.runInterval`) with
  network solves throttled to at most once per second (and only when dirty),
  so idle servers do minimal work. Only loaded/tracked blocks are evaluated.
- Placement, breaking and interactions are wired through four custom block
  components (`create:kinetic`, `create:machine`, `create:storage`,
  `create:burner`) plus global interaction handlers; no per-tick entity
  scanners or ticking-area entities are used.
- Sound and particle feedback is played for processing completions, wrench
  actions, cranking, fuel and fluid handling using vanilla sound/particle
  identifiers; failures in these cosmetic calls are caught and never interrupt
  gameplay.
