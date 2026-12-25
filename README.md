# Create: Bedrock Mechanics

An original, from-scratch recreation of **Create**-style kinetic engineering for
**Minecraft Bedrock Edition** (Android and other Bedrock platforms), packaged as
a Behavior Pack + Resource Pack that install as a single `.mcaddon`.

It adds a working kinetic network (rotation, speed, stress and overstress),
water wheels, windmill sails, a hand crank and a creative motor, processing
machines (press, mixer, millstone, crushing wheels, saw, fan, deployer, pump),
a lit Blaze Burner, depots, basins, chutes and andesite funnels, plus a wrench
UI and Engineer's Goggles HUD — all driven by the stable `@minecraft/server`
2.0.0 script API.

> **Project status — read this first**
>
> - The add-on is complete as a project: 34 blocks, 19 items, 114 recipes,
>   original textures/models/animations, 10 script modules, an importable
>   `.mcaddon`, tooling, and documentation.
> - It has been **validated statically** (all JSON, manifests, references,
>   flipbook dimensions, recipe ingredients, language keys, script syntax) and
>   **exercised with an automated Node test harness that drives the real
>   add-on scripts through a mock Bedrock API** (89 tests, all passing).
> - It has **not been run inside an actual Minecraft Bedrock client**. This
>   environment had no Minecraft runtime or emulator, so in-game loading,
>   rendering, sounds and touch controls have not been verified by hand.
>   Engine-side issues may still exist; see [KNOWN_LIMITATIONS.md](KNOWN_LIMITATIONS.md).
> - This is a fan recreation. It is **not affiliated with, endorsed by, or
>   published by** the Create team or Mojang/Microsoft. See
>   [ATTRIBUTION.md](ATTRIBUTION.md).

---

## Download / install on Android

The ready-to-import package is built at `dist/Create-Bedrock-1.0.0.mcaddon`
and published on GitHub Releases:

- **Release page:** <https://github.com/heavenly-Devine-Demon-Cult/create-bedrock-mechanics/releases/latest>
- **Direct download:** <https://github.com/heavenly-Devine-Demon-Cult/create-bedrock-mechanics/releases/download/v1.0.0/Create-Bedrock-1.0.0.mcaddon>

If a release download does not start, open the release page in a normal
browser (not an in-app previewer), or use the copy committed directly in the
repository at `dist/Create-Bedrock-1.0.0.mcaddon`.

```
dist/Create-Bedrock-1.0.0.mcaddon
```

### Steps

1. Copy `Create-Bedrock-1.0.0.mcaddon` to your Android device (Downloads folder
   is fine).
2. Open the file with a file manager (e.g. Files by Google, Samsung My Files)
   and choose **Open with → Minecraft**. Alternatively, rename it to `.zip`,
   extract it, and import the two packs manually if your launcher supports it.
3. Minecraft should open, import both packs and report success (usually
   *Import started…* followed by *Successfully imported* for the behavior pack
   and the resource pack).
4. Create a new world (or edit an existing one) → **Add-Ons** (or **Behavior
   Packs** / **Resource Packs** in the world settings) → activate
   **Create: Bedrock Mechanics (Behavior)** and **Create: Bedrock Mechanics
   (Resources)**. The behavior pack depends on the resource pack, so keep both
   enabled. Both packs can also be applied to existing worlds.
5. Create/enter the world. In the creative inventory, the blocks appear in the
   **Construction** category and the new items in the **Items** category (the
   wrench and goggles are under **Equipment**); in survival they are obtained
   through the included recipes.

**Requirements:** Minecraft Bedrock Edition **1.21.90 or newer** on Android
(or Windows/iOS, which use the same packs). The behavior pack requires the
script API modules `@minecraft/server` 2.0.0 and `@minecraft/server-ui` 2.0.0
(bundled dependency declarations; no download needed). If your particular
1.21.90+ build refuses to run scripts, enable the world's **Beta APIs**
experimental toggle or update Minecraft — that is a common cause of scripts
being skipped on older builds.

**Manual folder import (optional, for older Android versions or emulators):**
rename the `.mcaddon` to `.zip`, extract it, and copy the `behavior_pack`
folder into
`.../games/com.mojang/behavior_packs/` and the `resource_pack` folder into
`.../games/com.mojang/resource_packs/`, then enable them in world settings.
On recent Android versions `Android/data` is restricted, so opening the
`.mcaddon` directly is strongly preferred.

**First launch tips:** use a new creative world. All blocks are craftable in
survival (see recipes below); for quick testing use `/give` for the custom
items, e.g. `/give @s create:wrench 1`, `/give @s create:goggles 1`,
`/give @s create:andesite_alloy 64`. Zinc ore is added to overworld
underground generation through a custom ore feature; world generation behavior
can vary by build, so the creative inventory is the reliable way to get one.

---

## Quick tour

| Goal | What to do |
| --- | --- |
| Spin a shaft | Place a **Creative Motor**, put a **Shaft** next to it. Tap the motor to open a slider (default 16 RPM, −256…256 RPM). |
| Change rotation | **Cogwheels** mesh side-to-side and reverse spin; **Gearboxes** split rotation to all six faces; **Gearshifts** reverse spin when powered by redstone; **Clutches** disconnect when powered. |
| Make power from water | Place a **Water Wheel** next to water (8 RPM, 128 SU) or a **Large Water Wheel** next to water (4 RPM, 256 SU). |
| Make power from wind | Place a **Windmill Bearing** and attach at least 4 **Sails** in a connected cluster; more sails = more RPM/capacity. |
| Make power by hand | Tap a **Hand Crank** to run its network at 8 RPM for 2 seconds; repeated taps stack up to 6 seconds. |
| Check a network | Equip **Engineer's Goggles** (tap to toggle). A HUD shows RPM, stress and status for the nearest network within 12 blocks. |
| Inspect / rotate | Hold the **Wrench**: tap a Create block for a status form (with **Rotate Block**, **Network Details** and **Close**), or sneak + tap to rotate it without opening a form. |
| Press ingots into sheets | **Mechanical Press** above a **Depot** (or **Basin**) with a spinning **Shaft** on top. Insert an iron/gold/copper/brass ingot or sugar cane/dirt into the Depot. |
| Mix alloys and dough | **Mechanical Mixer** above a **Basin** with a spinning shaft. Add ingredients (e.g. andesite + iron nugget). For brass, put a **lit Blaze Burner** directly under the Basin. |
| Grind and crush | **Millstone** or **Crushing Wheels** with a shaft/gear connection; insert items by hand. Outputs appear in the machine. |
| Strip and cut wood | **Mechanical Saw** facing a log strips it in place; put logs/planks into the Saw to cut them into planks/sticks. |
| Wash and haunt | **Encased Fan** facing water (washing) or soul fire/campfire/torch/lantern (haunting); insert items into the Fan. |
| Make casings | **Deployer** facing a stripped log with alloy/brass/copper ingot inserted. |
| Move fluids | **Mechanical Pump** facing a water/lava source; it fills its internal tank (max 8 buckets) so buckets can be filled from it, or empty it by sneaking with an empty hand. |
| Move items | **Chutes** pull from the container above and push down; **Andesite Funnels** pull from behind and push in front (e.g. chest → funnel → depot or depot → funnel → chest). |
| Heat things | Feed **Coal/Charcoal** (1600 ticks) or a **Blaze Rod** (2400 ticks) to a **Blaze Burner**; capacity is 9600 ticks. A lit burner is needed for heated mixing. |

The exact speeds, stress numbers, processing times and recipe tables are listed
in [FEATURES.md](FEATURES.md).

---

## Content summary

- **34 blocks** (all with original models and pixel-art textures, including
  33 animated 8-frame flipbook textures when machines run): shaft, cogwheel,
  large cogwheel, gearbox, clutch, gearshift, encased chain drive, creative
  motor, hand crank, water wheel, large water wheel, windmill bearing, sail,
  mechanical press, mechanical mixer, crushing wheels, mechanical drill,
  mechanical saw, encased fan, deployer, mechanical pump, millstone, blaze
  burner, depot, basin, chute, andesite funnel, andesite/brass/copper casing,
  block of zinc, block of brass, zinc ore, deepslate zinc ore.
- **19 items**: andesite alloy, zinc ingot/nugget/raw/crushed, brass
  ingot/nugget/sheet, copper sheet, iron sheet, golden sheet, wheat flour,
  dough, whisk, electron tube, propeller, brass hand, wrench, goggles.
- **114 crafting/smelting recipes** (31 shaped, 79 shapeless, 4 furnace):
  machines, kinetics, casings, materials, storage blocks, and early-game
  crafting of the new items.
- **Gameplay systems**: kinetic BFS network solver with RPM/SU/overstress;
  machine processing with progress; virtual item buffers and tanks; chute and
  funnel item logistics including vanilla chests/barrels; Blaze Burner fuel;
  wrench dialogue forms; goggles HUD; placement orientation; break handling
  with item drops; persistent registry across reloads.

---

## Project layout

```
behavior_pack/            Behavior Pack (34 block JSONs, 19 item JSONs,
                          114 recipes, worldgen, loot, 10 script modules)
resource_pack/            Resource Pack (models, 81 terrain + 19 item textures,
                          33 flipbooks, language, pack icon)
dist/                     Built importable add-on (Create-Bedrock-1.0.0.mcaddon)
docs/texture_preview/     Contact-sheet previews of generated textures
tools/art.py              Procedural pixel-art generator (Pillow)
tools/generate_assets.py  Generates blocks/items/recipes/textures/models/lang/manifests
tools/validate.py         Static validator (stdlib Python only; runs RAM audits if available)
tools/build.py            Validation + .mcaddon packaging + archive verification
tools/ram/                Repository audits written in RAM (author's own language;
                          optional at build time, see tools/ram/README.md)
tests/                    Node test harness: mock Bedrock API + 5 test suites (89 tests)
node_modules/@minecraft/  Tiny local shims that route tests to the mock API
```

### Development commands

```bash
# Static validation (Python 3, no dependencies)
python3 tools/validate.py

# Optional RAM-language audits (needs the separate RAM compiler; see tools/ram/README.md)
RAM_BIN=/path/to/ram tools/ram/run_checks.sh

# Automated tests (Node.js 22+; no npm install needed)
npm test            # or: node --test tests/*.test.mjs

# Rebuild the importable .mcaddon (runs validation first)
python3 tools/build.py

# Regenerate all assets procedurally (needs Python 3 + Pillow)
python3 -m venv /tmp/venv && /tmp/venv/bin/pip install pillow
/tmp/venv/bin/python tools/generate_assets.py
```

The tests import the add-on's own `behavior_pack/scripts/*.js` through
`@minecraft/server` / `@minecraft/server-ui` shims mapped to
`tests/mock/*.mjs`. They install the real custom components via
`system.beforeEvents.startup`, place blocks (firing `onPlace`), advance ticks
and assert on block states, stored contents, items, messages and UI forms.
This covers logic, not the rendering or input layer of the game.

---

## Documentation

- [FEATURES.md](FEATURES.md) — complete feature, tuning and recipe reference.
- [KNOWN_LIMITATIONS.md](KNOWN_LIMITATIONS.md) — what is simplified, missing or
  untested, including the in-game testing gap.
- [ATTRIBUTION.md](ATTRIBUTION.md) — credit to the Create team, license notes
  and how assets were produced.
- [tools/ram/README.md](tools/ram/README.md) — RAM-language repository audits
  and how to run them with the author's own RAM compiler.
- [LICENSE](LICENSE) — MIT license for this project's code and generated assets.
