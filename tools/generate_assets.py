#!/usr/bin/env python3
"""Generate all static Create Bedrock add-on assets (textures, models, JSON, manifests).

Usage: python3 tools/generate_assets.py
Requires Pillow (PIL). Outputs into behavior_pack/ and resource_pack/.
Gameplay scripts in behavior_pack/scripts are authored separately.
"""
from __future__ import annotations

import json
import os
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(Path(__file__).resolve().parent))
import art  # noqa: E402

BP = ROOT / "behavior_pack"
RP = ROOT / "resource_pack"
VERSION = [1, 0, 0]
MIN_ENGINE = [1, 21, 90]
UUID_BP_HEADER = "f7036a23-41ff-48ea-8e34-8f25e44db69f"
UUID_BP_DATA = "22577dcd-e937-4ed9-8c02-c515cfc3cba8"
UUID_BP_SCRIPT = "f0d72747-6685-42b5-9c67-66792406a5a1"
UUID_RP_HEADER = "74d3d1c4-a10e-48cf-bdd9-8ea101ef3d9b"
UUID_RP_RESOURCES = "76ace8f6-40c9-4776-ae01-9f9807db42f0"

FACES = ["north", "south", "east", "west", "up", "down"]
FACING_NAMES = {0: "down", 1: "up", 2: "north", 3: "south", 4: "west", 5: "east"}


def write_json(path: Path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=2)
        f.write("\n")


def save_png(img, path: Path):
    path.parent.mkdir(parents=True, exist_ok=True)
    img.save(path)


# --------------------------------------------------------------------------- items
ITEMS = [
    # id, display name, category, stack
    ("andesite_alloy", "Andesite Alloy", "items", 64),
    ("zinc_ingot", "Zinc Ingot", "items", 64),
    ("zinc_nugget", "Zinc Nugget", "items", 64),
    ("raw_zinc", "Raw Zinc", "items", 64),
    ("crushed_raw_zinc", "Crushed Raw Zinc", "items", 64),
    ("brass_ingot", "Brass Ingot", "items", 64),
    ("brass_nugget", "Brass Nugget", "items", 64),
    ("brass_sheet", "Brass Sheet", "items", 64),
    ("copper_sheet", "Copper Sheet", "items", 64),
    ("iron_sheet", "Iron Sheet", "items", 64),
    ("golden_sheet", "Golden Sheet", "items", 64),
    ("wheat_flour", "Wheat Flour", "items", 64),
    ("dough", "Dough", "items", 64),
    ("whisk", "Whisk", "items", 64),
    ("electron_tube", "Electron Tube", "items", 64),
    ("propeller", "Propeller", "items", 64),
    ("brass_hand", "Brass Hand", "items", 64),
    ("wrench", "Wrench", "equipment", 1),
    ("goggles", "Engineer's Goggles", "equipment", 1),
]


def gen_items():
    items = []
    for item_id, name, category, stack in ITEMS:
        items.append((item_id, name))
        doc = {
            "format_version": "1.21.80",
            "minecraft:item": {
                "description": {
                    "identifier": f"create:{item_id}",
                    "menu_category": {"category": category},
                },
                "components": {
                    "minecraft:display_name": {"value": name},
                    "minecraft:icon": {"textures": {"default": f"create_{item_id}"}},
                    "minecraft:max_stack_size": stack,
                },
            },
        }
        write_json(BP / "items" / f"{item_id}.json", doc)
    return items


# -------------------------------------------------------------------------- blocks
class Blk:
    def __init__(self, ident, name, *, geom="cube_all", tex=None, end=None, side=None, front=None,
                 running=False, axis_geo=False, directional=False, axis=False, facing=False,
                 component=None, collide=None, destroy=2.0, explode=3.0, color="#8b8b8b",
                 loot=None, lit=False, states=None):
        self.id = ident
        self.name = name
        self.geom = geom
        self.tex = tex
        self.end = end
        self.side = side
        self.front = front
        self.running = running
        self.axis_geo = axis_geo
        self.directional = directional
        self.axis = axis
        self.facing = facing
        self.component = component
        self.collide = collide
        self.destroy = destroy
        self.explode = explode
        self.color = color
        self.loot = loot
        self.lit = lit


BLOCKS = [
    # --- kinetics -----------------------------------------------------------
    Blk("shaft", "Shaft", geom="axis", end="create_shaft_end", side="create_shaft_side",
        running=True, axis_geo=True, axis=True, component="create:kinetic",
        destroy=1.5, explode=3.0, color="#8b7a66"),
    Blk("cogwheel", "Cogwheel", tex="create_cogwheel", running=True, axis=True,
        component="create:kinetic", destroy=1.5, color="#8b7a66"),
    Blk("large_cogwheel", "Large Cogwheel", tex="create_large_cogwheel", running=True, axis=True,
        component="create:kinetic", destroy=1.8, color="#6d5a44"),
    Blk("gearbox", "Gearbox", tex="create_gearbox", running=True,
        component="create:kinetic", destroy=2.0, color="#8d8f8f"),
    Blk("clutch", "Clutch", tex="create_clutch", running=True, axis=True,
        component="create:kinetic", destroy=2.0, color="#8d8f8f"),
    Blk("gearshift", "Gearshift", tex="create_gearshift", running=True, axis=True,
        component="create:kinetic", destroy=2.0, color="#8d8f8f"),
    Blk("encased_chain_drive", "Encased Chain Drive", tex="create_encased_chain_drive",
        running=True, axis=True, component="create:kinetic", destroy=2.0, color="#70747c"),
    Blk("creative_motor", "Creative Motor", geom="axis", end="create_creative_motor_end",
        side="create_creative_motor_side", running=True, axis_geo=True, axis=True,
        component="create:kinetic", destroy=2.0, color="#c9a04e"),
    Blk("hand_crank", "Hand Crank", geom="axis", end="create_hand_crank_end",
        side="create_hand_crank_side", running=True, axis_geo=True, axis=True,
        component="create:kinetic", destroy=1.5, color="#9a7a54"),
    Blk("water_wheel", "Water Wheel", geom="axis", end="create_water_wheel_end",
        side="create_water_wheel_side", running=True, axis_geo=True, axis=True,
        component="create:kinetic", destroy=2.0, color="#96764c"),
    Blk("large_water_wheel", "Large Water Wheel", geom="axis", end="create_large_water_wheel_end",
        side="create_large_water_wheel_side", running=True, axis_geo=True, axis=True,
        component="create:kinetic", destroy=2.5, color="#7a5c3c"),
    Blk("windmill_bearing", "Windmill Bearing", geom="axis", end="create_windmill_bearing_end",
        side="create_windmill_bearing_side", running=True, axis_geo=True, axis=True,
        component="create:kinetic", destroy=2.0, color="#94764e"),
    Blk("sail", "Sail", tex="create_sail", destroy=1.0, explode=1.5, color="#e6e0cc"),
    # --- processing machines ------------------------------------------------
    Blk("mechanical_press", "Mechanical Press", tex="create_mechanical_press", running=True,
        component="create:machine", destroy=2.5, explode=4.0, color="#8b8b8b"),
    Blk("mechanical_mixer", "Mechanical Mixer", tex="create_mechanical_mixer", running=True,
        component="create:machine", destroy=2.5, explode=4.0, color="#8b8b8b"),
    Blk("crushing_wheels", "Crushing Wheels", geom="axis", end="create_crushing_wheels_end",
        side="create_crushing_wheels_side", running=True, axis_geo=True, axis=True,
        component="create:machine", destroy=2.5, explode=4.0, color="#6c7078"),
    Blk("mechanical_drill", "Mechanical Drill", geom="directional", front="create_mechanical_drill_front",
        side="create_mechanical_drill_side", running=True, directional=True, facing=True,
        component="create:machine", destroy=2.5, explode=4.0, color="#8b8b8b"),
    Blk("mechanical_saw", "Mechanical Saw", geom="directional", front="create_mechanical_saw_front",
        side="create_mechanical_saw_side", running=True, directional=True, facing=True,
        component="create:machine", destroy=2.5, explode=4.0, color="#8b8b8b"),
    Blk("encased_fan", "Encased Fan", geom="directional", front="create_encased_fan_front",
        side="create_encased_fan_side", running=True, directional=True, facing=True,
        component="create:machine", destroy=2.5, explode=4.0, color="#767a80"),
    Blk("deployer", "Deployer", geom="directional", front="create_deployer_front",
        side="create_deployer_side", running=True, directional=True, facing=True,
        component="create:machine", destroy=2.5, explode=4.0, color="#9b8758"),
    Blk("mechanical_pump", "Mechanical Pump", geom="directional", front="create_mechanical_pump_front",
        side="create_mechanical_pump_side", running=True, directional=True, facing=True,
        component="create:machine", destroy=2.5, explode=4.0, color="#a5765a"),
    Blk("millstone", "Millstone", tex="create_millstone", running=True,
        component="create:machine", destroy=2.5, explode=4.0, color="#8a8a8e"),
    # --- heat / storage / logistics -----------------------------------------
    Blk("blaze_burner", "Blaze Burner", tex="create_blaze_burner", lit=True,
        component="create:burner", destroy=2.0, explode=3.0, color="#4a464a"),
    Blk("depot", "Depot", geom="depot", tex="create_depot", component="create:storage",
        collide=([-8, 0, -8], [16, 8, 16]), destroy=1.5, color="#8d8f8f"),
    Blk("basin", "Basin", geom="basin", tex="create_basin", component="create:storage",
        collide=([-8, 0, -8], [16, 10, 16]), destroy=2.0, color="#8d8f8f"),
    Blk("chute", "Chute", tex="create_chute", component="create:storage",
        destroy=2.0, explode=3.0, color="#b0b4ba"),
    Blk("andesite_funnel", "Andesite Funnel", geom="directional", front="create_andesite_funnel_front",
        side="create_andesite_funnel", directional=True, facing=True, component="create:storage",
        destroy=1.5, explode=3.0, color="#8b8d8d"),
    # --- decorative / world ------------------------------------------------
    Blk("andesite_casing", "Andesite Casing", tex="create_andesite_casing", destroy=2.0, color="#888a8c"),
    Blk("brass_casing", "Brass Casing", tex="create_brass_casing", destroy=2.0, color="#c9a04e"),
    Blk("copper_casing", "Copper Casing", tex="create_copper_casing", destroy=2.0, color="#b9704c"),
    Blk("zinc_block", "Block of Zinc", tex="create_zinc_block", destroy=3.0, explode=6.0, color="#a8bab2"),
    Blk("brass_block", "Block of Brass", tex="create_brass_block", destroy=3.0, explode=6.0, color="#d4a244"),
    Blk("zinc_ore", "Zinc Ore", tex="create_zinc_ore", destroy=3.0, explode=3.0, color="#8a9a98",
        loot="loot_tables/blocks/zinc_ore.json"),
    Blk("deepslate_zinc_ore", "Deepslate Zinc Ore", tex="create_deepslate_zinc_ore", destroy=4.0,
        explode=3.0, color="#6a7278", loot="loot_tables/blocks/deepslate_zinc_ore.json"),
]


def mat_instances(mats):
    out = {}
    for key, tex in mats.items():
        out[key] = {"texture": tex, "render_method": "opaque", "ambient_occlusion": True}
    return out


def block_json(b: Blk):
    states = {}
    perms = []
    desc = {
        "identifier": f"create:{b.id}",
        "menu_category": {"category": "construction"},
    }
    comps = {
        "minecraft:display_name": b.name,
        "minecraft:destructible_by_mining": {"seconds_to_destroy": b.destroy},
        "minecraft:destructible_by_explosion": {"explosion_resistance": b.explode},
        "minecraft:map_color": b.color,
    }
    if b.collide:
        origin, size = b.collide
        comps["minecraft:collision_box"] = {"origin": origin, "size": size}
        comps["minecraft:selection_box"] = {"origin": origin, "size": size}
    if b.loot:
        comps["minecraft:loot"] = b.loot
    if b.component:
        comps["minecraft:custom_components"] = [b.component]

    # ---- geometry + materials
    if b.geom == "cube_all":
        comps["minecraft:geometry"] = "geometry.create.cube_all"
        base_mats = {"*": b.tex}
        run_mats = {"*": b.tex + "_running"} if b.running else None
    elif b.geom == "axis":
        comps["minecraft:geometry"] = "geometry.create.cube_axis_y"
        base_mats = {"end": b.end, "side": b.side, "*": b.side}
        run_mats = {"end": b.end + "_running", "side": b.side + "_running",
                    "*": b.side + "_running"} if b.running else None
        if b.axis_geo:
            perms.append({"condition": "q.block_state('create:axis') == 0",
                          "components": {"minecraft:geometry": "geometry.create.cube_axis_x"}})
            perms.append({"condition": "q.block_state('create:axis') == 2",
                          "components": {"minecraft:geometry": "geometry.create.cube_axis_z"}})
    elif b.geom == "directional":
        comps["minecraft:geometry"] = "geometry.create.cube_facing_north"
        base_mats = {"front": b.front, "side": b.side, "*": b.side}
        run_mats = ({"front": b.front + "_running", "side": b.side + "_running",
                     "*": b.side + "_running"} if b.running else None)
        for idx, nm in FACING_NAMES.items():
            if idx == 2:
                continue
            perms.append({"condition": f"q.block_state('create:facing') == {idx}",
                          "components": {"minecraft:geometry": f"geometry.create.cube_facing_{nm}"}})
    elif b.geom == "depot":
        comps["minecraft:geometry"] = "geometry.create.depot"
        base_mats = {"*": b.tex}
        run_mats = None
    elif b.geom == "basin":
        comps["minecraft:geometry"] = "geometry.create.basin"
        base_mats = {"*": b.tex}
        run_mats = None
    else:
        raise ValueError(b.geom)

    comps["minecraft:material_instances"] = mat_instances(base_mats)

    if b.axis:
        states["create:axis"] = {"values": [0, 1, 2]}
    if b.facing:
        states["create:facing"] = {"values": [0, 1, 2, 3, 4, 5]}
    if b.axis or b.facing:
        # first value should be the default geometry orientation: axis y (1), facing north (2)
        pass
    if b.running or b.axis:  # all axis blocks currently also animate; keep state explicit
        if b.running:
            states["create:running"] = {"values": [0, 1]}
    if b.lit:
        states["create:lit"] = {"values": [0, 1]}

    if run_mats:
        perms.append({"condition": "q.block_state('create:running') == 1",
                      "components": {"minecraft:material_instances": mat_instances(run_mats)}})
    if b.lit:
        perms.append({"condition": "q.block_state('create:lit') == 1",
                      "components": {
                          "minecraft:material_instances": mat_instances({"*": b.tex + "_lit"}),
                          "minecraft:light_emission": 13,
                      }})

    # NOTE: Bedrock uses the FIRST listed value as the default state. We want
    # axis default = 1 (y) and facing default = 2 (north) so un-oriented blocks
    # (e.g. /setblock) still look sensible; permutations cover non-defaults.
    if b.axis:
        states["create:axis"] = {"values": [1, 0, 2]}
    if b.facing:
        states["create:facing"] = {"values": [2, 0, 1, 3, 4, 5]}

    if states:
        desc["states"] = states
    doc = {
        "format_version": "1.21.80",
        "minecraft:block": {
            "description": desc,
            "components": comps,
        },
    }
    if perms:
        doc["minecraft:block"]["permutations"] = perms
    return doc


# ----------------------------------------------------------------------- geometry
def face_uv(mats_for_face):
    return {
        face: {"uv": [0, 0], "uv_size": [16, 16], "material_instance": mats_for_face[face]}
        for face in FACES
    }


def box(origin, size, material="*", face_mats=None):
    fmt = face_mats or {f: material for f in FACES}
    return {"origin": origin, "size": size, "uv": face_uv(fmt)}


def geometry(ident, cubes, bones=None, tw=16, th=16):
    if bones is None:
        bones = [{"name": "root", "pivot": [0, 0, 0], "cubes": cubes}]
    return {
        "description": {
            "identifier": ident,
            "texture_width": tw,
            "texture_height": th,
        },
        "bones": bones,
    }


def gen_geometries():
    geos = []
    geos.append(geometry("geometry.create.cube_all", [box([-8, 0, -8], [16, 16, 16], "*")]))
    for idx, nm in FACING_NAMES.items():
        fm = {f: ("front" if f == nm else "side") for f in FACES}
        geos.append(geometry(f"geometry.create.cube_facing_{nm}", [box([-8, 0, -8], [16, 16, 16], face_mats=fm)]))
    for axis in ("x", "y", "z"):
        end_faces = {"x": ["east", "west"], "y": ["up", "down"], "z": ["north", "south"]}[axis]
        fm = {f: ("end" if f in end_faces else "side") for f in FACES}
        geos.append(geometry(f"geometry.create.cube_axis_{axis}", [box([-8, 0, -8], [16, 16, 16], face_mats=fm)]))
    # depot: low platform on 4 feet
    depot_cubes = [
        box([-8, 4, -8], [16, 3, 16], "*"),
        box([-7, 0, -7], [2, 4, 2], "*"),
        box([5, 0, -7], [2, 4, 2], "*"),
        box([-7, 0, 5], [2, 4, 2], "*"),
        box([5, 0, 5], [2, 4, 2], "*"),
    ]
    geos.append(geometry("geometry.create.depot", depot_cubes))
    # basin: hollow tub
    basin_cubes = [
        box([-8, 0, -8], [16, 3, 16], "*"),   # floor
        box([-8, 0, -8], [16, 8, 1], "*"),    # north wall
        box([-8, 0, 7], [16, 8, 1], "*"),     # south wall
        box([-8, 0, -7], [1, 8, 14], "*"),    # west wall
        box([7, 0, -7], [1, 8, 14], "*"),     # east wall
    ]
    geos.append(geometry("geometry.create.basin", basin_cubes))
    write_json(RP / "models" / "blocks" / "create_blocks.geo.json", {
        "format_version": "1.21.0",
        "minecraft:geometry": geos,
    })
    return [g["description"]["identifier"] for g in geos]


# -------------------------------------------------------------------- textures
def gen_textures():
    block_tex = art.build_block_textures()
    item_tex = art.build_item_textures()
    expected_block = set()
    for b in BLOCKS:
        if b.geom == "cube_all":
            expected_block.add(b.tex)
            if b.running:
                expected_block.add(b.tex + "_running")
            if b.lit:
                expected_block.add(b.tex + "_lit")
        elif b.geom == "axis":
            for base in (b.end, b.side):
                expected_block.add(base)
                if b.running:
                    expected_block.add(base + "_running")
        elif b.geom == "directional":
            for base in (b.front, b.side):
                expected_block.add(base)
                if b.running:
                    expected_block.add(base + "_running")
        elif b.geom in ("depot", "basin"):
            expected_block.add(b.tex)
    missing = expected_block - set(block_tex)
    if missing:
        raise RuntimeError(f"missing block textures: {sorted(missing)}")
    extra_ok = {"create_andesite_funnel_front"}
    unused = set(block_tex) - expected_block - extra_ok
    if unused:
        print("note: unused generated block textures:", sorted(unused))

    terrain = {}
    flipbook = []
    for name, img in sorted(block_tex.items()):
        save_png(img, RP / "textures" / "blocks" / f"{name}.png")
        terrain[name] = {"textures": f"textures/blocks/{name}"}
        if name.endswith("_running"):
            flipbook.append({
                "flipbook_texture": f"textures/blocks/{name}",
                "atlas_tile": name,
                "ticks_per_frame": 2,
                "frames": list(range(art.FRAMES)),
            })
    write_json(RP / "textures" / "terrain_texture.json", {
        "resource_pack_name": "create_bedrock",
        "texture_name": "atlas.terrain",
        "padding": 8,
        "num_mip_levels": 4,
        "texture_data": terrain,
    })
    write_json(RP / "textures" / "flipbook_textures.json", flipbook)

    item_data = {}
    for name, img in sorted(item_tex.items()):
        save_png(img, RP / "textures" / "items" / f"{name}.png")
        item_data[name] = {"textures": f"textures/items/{name}"}
    write_json(RP / "textures" / "item_texture.json", {
        "resource_pack_name": "create_bedrock",
        "texture_name": "atlas.items",
        "texture_data": item_data,
    })
    return len(block_tex), len(item_tex), len(flipbook)


# --------------------------------------------------------------------- recipes
SHAPED_ID = 0
SHAPELESS_ID = 0


def shaped(rid, pattern, key, result, count=1):
    doc = {
        "format_version": "1.20.10",
        "minecraft:recipe_shaped": {
            "description": {"identifier": f"create:{rid}"},
            "tags": ["crafting_table"],
            "pattern": pattern,
            "key": {k: ({"tag": v[1:]} if v.startswith("#") else {"item": v}) for k, v in key.items()},
            "unlock": {"context": "AlwaysUnlocked"},
            "result": {"item": result, "count": count},
        },
    }
    write_json(BP / "recipes" / f"{rid}.json", doc)


def shapeless(rid, ingredients, result, count=1):
    doc = {
        "format_version": "1.20.10",
        "minecraft:recipe_shapeless": {
            "description": {"identifier": f"create:{rid}"},
            "tags": ["crafting_table"],
            "ingredients": [({"tag": v[1:]} if v.startswith("#") else {"item": v}) for v in ingredients],
            "unlock": {"context": "AlwaysUnlocked"},
            "result": {"item": result, "count": count},
        },
    }
    write_json(BP / "recipes" / f"{rid}.json", doc)


def furnace(rid, tags, inp, out):
    doc = {
        "format_version": "1.20.10",
        "minecraft:recipe_furnace": {
            "description": {"identifier": f"create:{rid}"},
            "tags": tags,
            "unlock": [{"item": inp}],
            "input": inp,
            "output": out,
        },
    }
    write_json(BP / "recipes" / f"{rid}.json", doc)


STRIPPED_LOGS = [
    "stripped_oak_log", "stripped_spruce_log", "stripped_birch_log", "stripped_jungle_log",
    "stripped_acacia_log", "stripped_dark_oak_log", "stripped_mangrove_log", "stripped_cherry_log",
    "stripped_pale_oak_log", "stripped_crimson_stem", "stripped_warped_stem",
    "stripped_oak_wood", "stripped_spruce_wood", "stripped_birch_wood", "stripped_jungle_wood",
    "stripped_acacia_wood", "stripped_dark_oak_wood", "stripped_mangrove_wood",
    "stripped_cherry_wood", "stripped_pale_oak_wood", "stripped_crimson_hyphae",
    "stripped_warped_hyphae",
]


def gen_recipes():
    P = "#minecraft:planks"
    A = "create:andesite_alloy"
    # --- materials
    shaped("crafting_andesite_alloy", ["BA", "AB"], {"A": "minecraft:andesite", "B": "minecraft:iron_nugget"}, A)
    shaped("crafting_andesite_alloy_zinc", ["BA", "AB"], {"A": "minecraft:andesite", "B": "create:zinc_nugget"}, A)
    # --- kinetics
    shaped("crafting_shaft", ["A", "A"], {"A": A}, "create:shaft", 8)
    shapeless("crafting_cogwheel", ["create:shaft", P], "create:cogwheel")
    shapeless("crafting_large_cogwheel", ["create:shaft", P, P], "create:large_cogwheel")
    shapeless("crafting_large_cogwheel_from_cog", ["create:cogwheel", P], "create:large_cogwheel")
    shaped("crafting_water_wheel", ["SSS", "SCS", "SSS"], {"S": P, "C": "create:shaft"}, "create:water_wheel")
    shaped("crafting_large_water_wheel", ["SSS", "SCS", "SSS"], {"S": P, "C": "create:water_wheel"}, "create:large_water_wheel")
    shaped("crafting_gearbox", [" C ", "CBC", " C "], {"C": "create:cogwheel", "B": "create:andesite_casing"}, "create:gearbox")
    shapeless("crafting_clutch", ["create:andesite_casing", "create:shaft", "minecraft:redstone"], "create:clutch")
    shapeless("crafting_gearshift", ["create:andesite_casing", "create:cogwheel", "minecraft:redstone"], "create:gearshift")
    shapeless("crafting_encased_chain_drive", ["create:andesite_casing", "minecraft:iron_nugget", "minecraft:iron_nugget", "minecraft:iron_nugget"], "create:encased_chain_drive")
    shaped("crafting_hand_crank", ["CCC", "  A"], {"C": P, "A": A}, "create:hand_crank")
    shaped("crafting_creative_motor", [" R ", "SBS", " E "], {"R": "minecraft:redstone", "S": "create:brass_sheet", "B": "create:andesite_casing", "E": "create:electron_tube"}, "create:creative_motor")
    shaped("crafting_windmill_bearing", ["W", "C", "S"], {"W": P, "C": "create:andesite_casing", "S": "create:shaft"}, "create:windmill_bearing")
    shaped("crafting_sail", ["WS", "SA"], {"W": "#minecraft:wool", "S": "minecraft:stick", "A": A}, "create:sail", 2)
    # --- machine parts
    shaped("crafting_whisk", [" C ", "SCS", "SSS"], {"C": A, "S": "create:iron_sheet"}, "create:whisk")
    shaped("crafting_propeller", [" S ", "SCS", " S "], {"C": A, "S": "create:iron_sheet"}, "create:propeller")
    shaped("crafting_brass_hand", [" A ", "BBB", " B "], {"A": A, "B": "create:brass_sheet"}, "create:brass_hand")
    shaped("crafting_electron_tube", [" R ", "SIS"], {"R": "minecraft:redstone", "S": "create:iron_sheet", "I": "minecraft:glass"}, "create:electron_tube", 2)
    # --- processing machines
    shaped("crafting_mechanical_press", ["S", "C", "I"], {"S": "create:shaft", "C": "create:andesite_casing", "I": "minecraft:iron_block"}, "create:mechanical_press")
    shaped("crafting_mechanical_mixer", ["S", "C", "I"], {"S": "create:cogwheel", "C": "create:andesite_casing", "I": "create:whisk"}, "create:mechanical_mixer")
    shaped("crafting_mechanical_drill", [" A ", "AIA", " C "], {"A": A, "I": "minecraft:iron_ingot", "C": "create:andesite_casing"}, "create:mechanical_drill")
    shaped("crafting_mechanical_saw", [" A ", "AIA", " C "], {"A": "create:iron_sheet", "I": "minecraft:iron_ingot", "C": "create:andesite_casing"}, "create:mechanical_saw")
    shaped("crafting_encased_fan", ["S", "A", "P"], {"S": "create:shaft", "A": "create:andesite_casing", "P": "create:propeller"}, "create:encased_fan")
    shaped("crafting_millstone", ["C", "S", "I"], {"C": "create:cogwheel", "S": "create:andesite_casing", "I": "minecraft:stone"}, "create:millstone")
    shapeless("crafting_crushing_wheels", ["create:andesite_casing", "create:shaft", A, "minecraft:iron_ingot", "minecraft:iron_ingot"], "create:crushing_wheels")
    shaped("crafting_deployer", ["E", "C", "H"], {"E": "create:electron_tube", "C": "create:andesite_casing", "H": "create:brass_hand"}, "create:deployer")
    shapeless("crafting_mechanical_pump", ["create:cogwheel", "create:iron_sheet", "minecraft:iron_ingot"], "create:mechanical_pump")
    # --- logistics / heat
    shapeless("crafting_depot", [A, "create:andesite_casing"], "create:depot")
    shaped("crafting_basin", ["A A", "AAA"], {"A": A}, "create:basin")
    shaped("crafting_chute", ["S", "I", "S"], {"S": "create:iron_sheet", "I": "minecraft:iron_ingot"}, "create:chute", 2)
    shaped("crafting_andesite_funnel", ["A", "K"], {"A": A, "K": "minecraft:dried_kelp"}, "create:andesite_funnel", 2)
    shaped("crafting_blaze_burner", [" S ", "SNS", " S "], {"S": "create:iron_sheet", "N": "minecraft:netherrack"}, "create:blaze_burner")
    # --- tools
    shaped("crafting_wrench", ["SS", "SC", " T"], {"S": "create:golden_sheet", "C": "create:cogwheel", "T": "minecraft:stick"}, "create:wrench")
    shaped("crafting_goggles", [" T ", "GSG"], {"T": "minecraft:string", "G": "minecraft:glass", "S": "create:golden_sheet"}, "create:goggles")
    # --- storage blocks
    shaped("crafting_zinc_block", ["ZZZ", "ZZZ", "ZZZ"], {"Z": "create:zinc_ingot"}, "create:zinc_block")
    shapeless("crafting_zinc_ingot_from_block", ["create:zinc_block"], "create:zinc_ingot", 9)
    shapeless("crafting_zinc_nuggets_from_ingot", ["create:zinc_ingot"], "create:zinc_nugget", 9)
    shaped("crafting_zinc_ingot_from_nuggets", ["ZZZ", "ZZZ", "ZZZ"], {"Z": "create:zinc_nugget"}, "create:zinc_ingot")
    shaped("crafting_brass_block", ["BBB", "BBB", "BBB"], {"B": "create:brass_ingot"}, "create:brass_block")
    shapeless("crafting_brass_ingot_from_block", ["create:brass_block"], "create:brass_ingot", 9)
    shapeless("crafting_brass_nuggets_from_ingot", ["create:brass_ingot"], "create:brass_nugget", 9)
    shaped("crafting_brass_ingot_from_nuggets", ["BBB", "BBB", "BBB"], {"B": "create:brass_nugget"}, "create:brass_ingot")
    # --- casings from stripped logs / wood (deployer does the same in-world)
    for log in STRIPPED_LOGS:
        base = f"crafting_{log}_to_"
        shapeless(base + "andesite_casing", [f"minecraft:{log}", A], "create:andesite_casing")
        shapeless(base + "brass_casing", [f"minecraft:{log}", "create:brass_ingot"], "create:brass_casing")
        shapeless(base + "copper_casing", [f"minecraft:{log}", "minecraft:copper_ingot"], "create:copper_casing")

    # remove the accidental plain-press recipe file if it was generated
    bad = BP / "recipes" / "crafting_iron_sheet_press.json"
    if bad.exists():
        bad.unlink()

    # --- furnace recipes
    furnace("smelting_zinc_ingot_from_raw", ["furnace", "blast_furnace"], "create:raw_zinc", "create:zinc_ingot")
    furnace("smelting_zinc_ingot_from_crushed", ["furnace", "blast_furnace"], "create:crushed_raw_zinc", "create:zinc_ingot")
    furnace("smelting_zinc_ingot_from_ore", ["furnace", "blast_furnace"], "create:zinc_ore", "create:zinc_ingot")
    furnace("smelting_zinc_ingot_from_deepslate_ore", ["furnace", "blast_furnace"], "create:deepslate_zinc_ore", "create:zinc_ingot")


# ------------------------------------------------------------------ worldgen/loot
def gen_worldgen_and_loot():
    for ore in ("zinc_ore", "deepslate_zinc_ore"):
        write_json(BP / "loot_tables" / "blocks" / f"{ore}.json", {
            "pools": [{
                "rolls": 1,
                "entries": [{"type": "item", "name": "create:raw_zinc", "weight": 1}],
            }],
        })
    write_json(BP / "features" / "create_zinc_ore_feature.json", {
        "format_version": "1.13.0",
        "minecraft:ore_feature": {
            "description": {"identifier": "create:zinc_ore_feature"},
            "count": 7,
            "replace_rules": [
                {"places_block": "create:zinc_ore", "may_replace": ["minecraft:stone"]},
                {"places_block": "create:deepslate_zinc_ore", "may_replace": ["minecraft:deepslate"]},
            ],
        },
    })
    write_json(BP / "feature_rules" / "create_overworld_underground_zinc_ore.json", {
        "format_version": "1.13.0",
        "minecraft:feature_rules": {
            "description": {
                "identifier": "create:overworld_underground_zinc_ore",
                "places_feature": "create:zinc_ore_feature",
            },
            "conditions": {
                "placement_pass": "underground_pass",
                "minecraft:biome_filter": [
                    {"test": "has_biome_tag", "operator": "==", "value": "overworld"},
                ],
            },
            "distribution": {
                "iterations": 1,
                "x": {"distribution": "uniform", "extent": [0, 16]},
                "y": {"distribution": "uniform", "extent": [0, 72]},
                "z": {"distribution": "uniform", "extent": [0, 16]},
                "chance": {"numerator": 1, "denominator": 4},
            },
        },
    })


# ------------------------------------------------------------------- lang/manifest
def gen_lang():
    lines = ["## Create: Bedrock Mechanics - English (US)", ""]
    lines.append("pack.name=Create: Bedrock Mechanics")
    lines.append("pack.description=Original kinetic engineering add-on for Minecraft Bedrock. Not affiliated with the Create team.")
    for b in BLOCKS:
        lines.append(f"tile.create:{b.id}.name={b.name}")
        lines.append(f"tile.create:{b.id}={b.name}")
    for item_id, name, _cat, _stack in ITEMS:
        lines.append(f"item.create:{item_id}.name={name}")
        lines.append(f"item.create:{item_id}={name}")
    (RP / "texts").mkdir(parents=True, exist_ok=True)
    (RP / "texts" / "en_US.lang").write_text("\n".join(lines) + "\n", encoding="utf-8")
    write_json(RP / "texts" / "languages.json", ["en_US"])


def gen_manifests():
    write_json(BP / "manifest.json", {
        "format_version": 2,
        "header": {
            "name": "Create: Bedrock Mechanics (Behavior)",
            "description": "Kinetic networks, stress, processing machines and logistics in an original Bedrock Edition recreation. Not affiliated with the Create team.",
            "uuid": UUID_BP_HEADER,
            "version": VERSION,
            "min_engine_version": MIN_ENGINE,
        },
        "modules": [
            {
                "type": "data",
                "description": "Blocks, items, recipes, worldgen and loot",
                "uuid": UUID_BP_DATA,
                "version": VERSION,
            },
            {
                "type": "script",
                "language": "javascript",
                "description": "Kinetic engine and machine logic",
                "uuid": UUID_BP_SCRIPT,
                "version": VERSION,
                "entry": "scripts/main.js",
            },
        ],
        "dependencies": [
            {"module_name": "@minecraft/server", "version": "2.0.0"},
            {"module_name": "@minecraft/server-ui", "version": "2.0.0"},
            {"uuid": UUID_RP_HEADER, "version": VERSION},
        ],
        "metadata": {
            "authors": ["Create: Bedrock Mechanics contributors"],
            "license": "MIT",
            "product_type": "addon",
        },
    })
    write_json(RP / "manifest.json", {
        "format_version": 2,
        "header": {
            "name": "Create: Bedrock Mechanics (Resources)",
            "description": "Original procedural textures, flipbook animations, block models and UI text.",
            "uuid": UUID_RP_HEADER,
            "version": VERSION,
            "min_engine_version": MIN_ENGINE,
        },
        "modules": [
            {
                "type": "resources",
                "description": "Textures, models and flipbooks",
                "uuid": UUID_RP_RESOURCES,
                "version": VERSION,
            },
        ],
        "metadata": {
            "authors": ["Create: Bedrock Mechanics contributors"],
            "license": "MIT",
            "product_type": "addon",
        },
    })


def gen_icons():
    save_png(art.build_pack_icon("C", (212, 162, 68)), BP / "pack_icon.png")
    save_png(art.build_pack_icon("C", (168, 186, 178)), RP / "pack_icon.png")


def clean_generated():
    for d in [BP / "blocks", BP / "items", BP / "recipes", BP / "loot_tables",
              BP / "features", BP / "feature_rules", RP / "models", RP / "textures"]:
        if d.exists():
            shutil.rmtree(d)


def main():
    (BP / "scripts").mkdir(parents=True, exist_ok=True)
    clean_generated()
    gen_manifests()
    gen_icons()
    items = gen_items()
    for b in BLOCKS:
        write_json(BP / "blocks" / f"{b.id}.json", block_json(b))
    geos = gen_geometries()
    nbt, nit, nfb = gen_textures()
    gen_recipes()
    gen_worldgen_and_loot()
    gen_lang()
    # preview copied to an unzipped project dir for easy viewing
    prev = ROOT / "docs" / "texture_preview"
    if prev.exists():
        shutil.rmtree(prev)
    prev.mkdir(parents=True, exist_ok=True)
    for p in (RP / "textures" / "items").glob("*.png"):
        shutil.copy2(p, prev / p.name)
    for p in (RP / "textures" / "blocks").glob("*.png"):
        if not p.name.endswith("_running.png"):
            shutil.copy2(p, prev / p.name)
    print(f"Generated: {len(BLOCKS)} blocks, {len(ITEMS)} items, {len(list((BP / 'recipes').glob('*.json')))} recipes, "
          f"{len(geos)} geometries, {nbt} block textures ({nfb} flipbooks), {nit} item textures")


if __name__ == "__main__":
    main()
