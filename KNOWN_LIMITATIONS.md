# Known Limitations

This document lists everything that is missing, simplified, or **not yet
verified** in Create: Bedrock Mechanics 1.0.0. It is intentionally blunt: the
project aims to be a working, honest first version, not a claim of a complete
Create port.

## 1. Not yet tested inside Minecraft Bedrock (most important)

No Minecraft Bedrock client, Android device, or emulator was available while
building this project. What **has** been done instead:

- **Static validation** (`python3 tools/validate.py`): every JSON file parses;
  manifests/UUIDs/versions/dependencies are consistent; block and item
  identifiers match `config.js`; all geometry, texture, flipbook and loot
  references resolve; each flipbook PNG is 16 × (16 × frames); all 114 recipes
  have valid, known ingredients/results; language keys cover every block and
  item; all 10 scripts pass `node --check` and only import
  `@minecraft/server`, `@minecraft/server-ui` or local files.
- **Automated logic tests** (`npm test`): 89 tests drive the add-on's real
  script modules through a mock of the Bedrock script API (`tests/mock/`).
  They install the real custom components via `startup`, place blocks, advance
  ticks, and assert on states, stored items, outputs, messages and forms.
- **Archive verification** (`python3 tools/build.py`): the `.mcaddon` contains
  both packs, valid manifests, and passes JSON/PNG/entry checks.

What that does **not** prove and still needs an in-game check on a real device:

- That Minecraft's block/item/recipe/geometry/flipbook JSON schemas accept
  every generated file exactly as written (minor format changes between game
  builds are possible).
- That custom components, `world.beforeEvents.playerInteractWithBlock`,
  `world.afterEvents.itemUse` and `world.afterEvents.worldLoad` behave as
  expected in the real engine and with touch controls.
- That textures, models, UV mapping, flipbook animation timing and light
  emission render correctly, and that models align with collision/selection
  boxes visually.
- That vanilla sound identifiers used for feedback exist and play at sensible
  volumes on current builds (sound/particle failures are caught and ignored).
- That world generation (zinc ore feature/rule) actually places ore in
  generated chunks, and that ore generation does not require extra experiments.
- That the wrench and creative motor forms display and return values smoothly
  on phones, and that action-bar texts fit small screens.
- That state stored in world dynamic properties survives real world
  saves/reloads, chunk unload/reload, and multiplayer sessions.
- Performance on low-end Android devices.

If something fails in game, the first things to check are: Minecraft version
(≥ 1.21.90), whether both packs are enabled, whether script errors appear in
the content log (Settings → Creator → Content Log GUI), and whether the world
has script experiments enabled if your build needs them.

## 2. Scope of the recreation

This add-on covers the early-game kinetic/processing/logistics loop of Create
in a simplified, block-based form. It is **not** a 1:1 port. Missing or
simplified content includes:

- **No moving contraptions**: no Mechanical Bearings, Clockwork Bearings,
  Rope Pulleys, gantries, pistons, linear chassis, or any block/entity
  movement. All Create blocks are stationary; rotation is shown only by
  swapping to animated flipbook textures while a block is running.
- **No trains**, tracks, seats, or minecart contraptions.
- **No item/fluid pipes, item drains, spouts, faucets, or fluid tanks** beyond
  the pump's internal 8-bucket tank and chutes/funnels.
- **No belts or chain conveyors.** Encased Chain Drive is only a straight
  along-axis kinetic transmitter; it does not move items. Large Cogwheel has
  the same connectivity as a normal Cogwheel.
- **No gears/ratio mechanics.** Rotation is a signed speed; all connected
  blocks share the network speed. Speed comes from the single fastest source;
  stress capacities of all active sources add up. This differs from Create's
  more nuanced kinetics.
- **No stress display item** (no Engineer's Goggles overlay in 3D); goggles and
  the wrench use action-bar text and forms only. The HUD can be overwritten by
  other action-bar messages (fuel, item insert messages, etc.).
- **Windmill** is simplified to counting face-connected Sail blocks adjacent
  to the bearing; there is no requirement for a proper sail layout, bearing
  facing or clearance. More than 256 sails are ignored, and the search is
  capped at 600 explored blocks.
- **Mechanical Drill** is implemented only as a rotating consumer with stress
  demand. It does not break blocks or attack entities.
- **Crushing Wheels** do not damage entities and do not process loose item
  entities; they only process items in their virtual input buffer.
- **Deployer** only applies casing materials (alloy, brass, copper) to
  stripped logs/wood/stems/hyphae/bamboo blocks. It cannot use items on
  entities, place blocks in the world, or perform other Create deployer
  recipes.
- **Encased Fan** only processes items in its virtual buffer using the block
  directly in front. It does not push entities, items, or players, does not
  have a range/airflow path, and supports only the small washing/haunting
  recipe set listed in FEATURES.md (no smoking, blasting, splashing,
  enchanting, or bulk processing).
- **Mechanical Press / Mixer** process virtual Depot/Basin contents, not
  physical item entities. Dropped items on a Depot are not picked up.
  Mechanical Press on a Basin consumes one recipe per cycle; on a Depot it
  converts the whole stack in one cycle (a deliberate simplification because a
  Depot holds only one item type).
- **No Basin recipe for compacting, splashing, or emptying** beyond the table
  in FEATURES.md.
- **Chute/Funnel logistics are basic**: one item per logistics pass (the loop
  is 5 ticks and logistics runs every 8 accumulated ticks, so effectively every
  10 ticks / 0.5 s), directly above/below for chutes and directly
  behind/front for funnels. No funnel filters, brass funnels, smart chutes, or
  direction variants. Chutes do not pick up dropped item entities or pull from
  the side. Vanilla container access relies on the block exposing the
  `minecraft:inventory` component; some vanilla container types (or custom
  blocks) may not support it the same way.
- **Pump** removes one water/lava block directly in front per bucket and
  stores up to 8 buckets internally. It does not connect to pipes or
  automatically output to tanks/containers; fluid is placed only by sneaking
  with an empty hand into an empty block in front (placing a water source
  block, not a flowing stream). No infinite-water logic.
- **Blaze Burner** has no super-heated (blaze cake) mode, no creative mode
  toggle and no blaze mob interaction. It is simply a fuel timer + lit state.
- **Zinc ore world generation** uses one custom `minecraft:ore_feature` and
  one `minecraft:feature_rules` entry. Depending on the world type/build this
  may generate differently than expected or may require generation settings
  not covered by the test harness. Ore is not added to existing chunks; use
  the creative inventory or `/give` if you do not find any.
- **Recipes** are a curated subset (114 recipes), not Create's full recipe
  list. Some items exist only as crafting materials: Whisk, Propeller, Brass
  Hand, Electron Tube, Dough and the sheets do not have extra held/consumable
  behaviour beyond what is listed in FEATURES.md.
- **No ponder/index, tooltips, advancements, statistics, custom sounds, or
  recipe viewer.** Only English (`en_US`) localization is included; other
  languages show the English names or raw keys depending on Bedrock's fallback.
- **No custom block entities, inventories, or entity components**: everything
  is stored in world dynamic properties with coordinate-based keys, which is
  why there are practical limits below.

## 3. Technical limits and edge cases

- **Requires Minecraft Bedrock 1.21.90+** (manifest `min_engine_version`
  `[1, 21, 90]`; script modules `@minecraft/server` 2.0.0 and
  `@minecraft/server-ui` 2.0.0). It will not load on older Bedrock versions.
- **Data is stored per block position** in world dynamic properties. If a
  tracked block is moved by external means (pistons, commands, structure
  blocks, other add-ons) without firing the normal place/break component
  callbacks, its stored contents may be lost or stay associated with the old
  position until the 60-tick cleanup sweep notices the replacement and drops
  them. Structures pasted with Create blocks via commands may need a tap to
  register them for interaction, and purely placed kinetic blocks may not
  join the network until registered by `onPlace`, interaction, or reload.
- **Redstone state** for Clutch/Gearshift is read with
  `block.getRedstonePower()` when networks are solved. It is re-evaluated when
  the network is marked dirty (placement/rotation/break/etc.) and at least
  every 20 ticks. If a given Bedrock build returns 0 for `getRedstonePower()`
  on these custom blocks, the clutch/gearshift will not respond to redstone;
  this could not be verified in-game.
- **Component callbacks are registered in `startup`** and assume the 2.0.0
  signature (`registerCustomComponent(name, callbacks)`); `onPlace` events do
  not provide the player, so orientation uses `beforeOnPlayerPlace` and
  `ev.face`.
- **Interaction cancellation**: machine/storage blocks cancel
  `playerInteractWithBlock` and re-run the action on the next tick via
  `system.run`, verifying the block type is unchanged first. Rapid double-taps
  in the same tick are debounced only for goggles; other blocks will process
  each first event. `isFirstEvent === false` hold events are cancelled without
  re-running the action.
- **Action-bar text is plain/text with §-formatting for the overstressed
  state**. Long status lines may truncate on narrow phone screens; detailed
  information is in the wrench form instead.
- **Performance limits**: every kinetic solve walks all tracked kinetic blocks
  in loaded chunks and runs at most once per second (plus on dirty events).
  The 5-tick loop iterates tracked blocks for machines, burners and logistics.
  Very large networks (thousands of tracked blocks) or huge numbers of
  machines/chutes may cost noticeable server tick time on low-end devices; this
  has not been benchmarked on Android.
- **Multiplayer**: goggles toggles and timers are keyed by player id, and all
  data lives in world properties; multiplayer was not explicitly tested.
  Debounce maps and machine progress are in-memory and reset on reload (stored
  inventories/settings persist).
- **Persistence caveat**: machine processing progress and any in-flight press/
  mixer state are intentionally not persisted; buffered items, stored items,
  pump tank contents, burner fuel and motor/crank settings are persisted.
- **Custom components in block JSON** are referenced as `create:kinetic`,
  `create:machine`, `create:storage`, `create:burner`. They only need to exist
  in the behavior pack script registry; if the script module fails to load on
  a device (wrong game version, disabled scripts), blocks will still place but
  won't track or operate correctly.
- **The `.mcaddon` is unsigned**; Android may show a generic "unknown source"
  prompt when opening it with Minecraft, which is normal for locally built
  files.
- **No GitHub repository, releases, or publishing** have been created for this
  project; the `.mcaddon` in `dist/` is a local deliverable only.
