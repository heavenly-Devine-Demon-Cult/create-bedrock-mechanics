#!/usr/bin/env python3
"""Static validator for the Create: Bedrock Mechanics add-on.

Checks JSON syntax, manifests, identifiers, texture/geometry/model references,
flipbook dimensions, recipe ingredients, lang coverage, script syntax and
cross-references between the behavior pack, resource pack and scripts.

Run:  python3 tools/validate.py
Exit code 0 = all checks passed.
"""
from __future__ import annotations

import json
import os
import re
import shutil
import struct
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BP = ROOT / "behavior_pack"
RP = ROOT / "resource_pack"
SCRIPTS = BP / "scripts"

UUID_RE = re.compile(r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$")
ID_RE = re.compile(r"^create:[a-z0-9_]+$")
FILE_ID_RE = re.compile(r"^[a-z0-9_]+$")

VALID_COMPONENTS = {"create:kinetic", "create:machine", "create:storage", "create:burner"}
SCRIPT_MODULES = {"@minecraft/server", "@minecraft/server-ui"}

errors: list[str] = []
warnings: list[str] = []
stats: dict[str, int] = {}


def err(msg: str) -> None:
    errors.append(msg)


def warn(msg: str) -> None:
    warnings.append(msg)


def rel(p: Path) -> str:
    return str(p.relative_to(ROOT))


def load_json(path: Path):
    try:
        text = path.read_text(encoding="utf-8")
    except Exception as e:  # pragma: no cover
        err(f"{rel(path)}: cannot read ({e})")
        return None
    try:
        return json.loads(text)
    except Exception as e:
        err(f"{rel(path)}: invalid JSON ({e})")
        return None


def png_size(path: Path):
    try:
        with path.open("rb") as f:
            head = f.read(24)
    except Exception:
        return None
    if len(head) < 24 or head[:8] != b"\x89PNG\r\n\x1a\n" or head[12:16] != b"IHDR":
        return None
    w, h = struct.unpack(">II", head[16:24])
    return w, h


def check_png(path: Path, expect=None, label: str = "") -> None:
    if not path.exists():
        err(f"missing PNG {rel(path)} {label}")
        return
    size = png_size(path)
    if size is None:
        err(f"{rel(path)}: not a valid PNG")
        return
    if expect is not None and size != expect:
        err(f"{rel(path)}: expected {expect[0]}x{expect[1]} PNG, got {size[0]}x{size[1]} {label}")


# --------------------------------------------------------------------- passes
def check_json_tree() -> dict[Path, object]:
    docs: dict[Path, object] = {}
    for base in (BP, RP):
        for p in sorted(base.rglob("*.json")):
            doc = load_json(p)
            if doc is not None:
                docs[p] = doc
    stats["json_files"] = len(docs)
    return docs


def check_manifests(docs) -> None:
    bp_manifest = docs.get(BP / "manifest.json")
    rp_manifest = docs.get(RP / "manifest.json")
    if not isinstance(bp_manifest, dict):
        err("behavior_pack/manifest.json missing or not an object")
        return
    if not isinstance(rp_manifest, dict):
        err("resource_pack/manifest.json missing or not an object")
        return

    all_uuids: dict[str, str] = {}
    for name, m, mod_type in (
        ("BP", bp_manifest, "data"),
        ("RP", rp_manifest, "resources"),
    ):
        if m.get("format_version") != 2:
            err(f"{name} manifest: format_version must be 2")
        header = m.get("header", {})
        uid = header.get("uuid", "")
        if not UUID_RE.match(uid):
            err(f"{name} manifest: invalid header uuid '{uid}'")
        all_uuids[uid] = f"{name} header"
        ver = header.get("version")
        if not (isinstance(ver, list) and len(ver) == 3 and all(isinstance(v, int) for v in ver)):
            err(f"{name} manifest: header.version must be [int,int,int]")
        mev = header.get("min_engine_version")
        if not (isinstance(mev, list) and len(mev) == 3 and tuple(mev) >= (1, 21, 90)):
            err(f"{name} manifest: min_engine_version must be >= [1,21,90]")
        if not header.get("name") or not header.get("description"):
            err(f"{name} manifest: header name/description required")
        modules = m.get("modules", [])
        if not isinstance(modules, list) or not modules:
            err(f"{name} manifest: modules missing")
            continue
        types = []
        for mod in modules:
            types.append(mod.get("type"))
            muid = mod.get("uuid", "")
            if not UUID_RE.match(muid):
                err(f"{name} manifest: invalid module uuid '{muid}'")
            if muid in all_uuids:
                err(f"duplicate UUID {muid} ({all_uuids[muid]} / {name})")
            all_uuids[muid] = f"{name} module"
            if mod.get("version") != ver:
                err(f"{name} manifest: module version {mod.get('version')} != header version {ver}")
        if mod_type not in types:
            err(f"{name} manifest: missing module of type '{mod_type}'")
        stats[f"{name}_uuid_count"] = len(modules) + 1

    # BP specifics
    header_ver = bp_manifest["header"]["version"]
    modules = bp_manifest.get("modules", [])
    script_mods = [m for m in modules if m.get("type") == "script"]
    if len(script_mods) != 1:
        err("BP manifest: exactly one script module required")
    else:
        sm = script_mods[0]
        if sm.get("language") != "javascript":
            err("BP manifest: script module language must be javascript")
        entry = sm.get("entry", "")
        if entry != "scripts/main.js":
            err(f"BP manifest: script entry should be scripts/main.js, got '{entry}'")
        if not (BP / entry).exists():
            err(f"BP manifest: script entry file {entry} not found")
    deps = bp_manifest.get("dependencies", [])
    if not isinstance(deps, list):
        err("BP manifest: dependencies must be a list")
        deps = []
    found = {}
    for dep in deps:
        if "module_name" in dep:
            found[dep["module_name"]] = dep.get("version")
        elif "uuid" in dep:
            if dep["uuid"] != rp_manifest["header"]["uuid"]:
                err("BP manifest: UUID dependency does not point at the resource pack header")
            if dep.get("version") != rp_manifest["header"]["version"]:
                err("BP manifest: resource pack dependency version mismatch")
    for mod in ("@minecraft/server", "@minecraft/server-ui"):
        if found.get(mod) != "2.0.0":
            err(f"BP manifest: dependency {mod} @ 2.0.0 required, found {found.get(mod)}")
    for name, base in (("BP", BP), ("RP", RP)):
        check_png(base / "pack_icon.png", label=f"({name} pack icon)")


def check_scripts() -> None:
    js_files = sorted(SCRIPTS.glob("*.js"))
    if not js_files:
        err("no behavior_pack/scripts/*.js files")
        return
    stats["script_files"] = len(js_files)
    for js in js_files:
        # syntax check with node
        r = subprocess.run(["node", "--check", str(js)], capture_output=True, text=True)
        if r.returncode != 0:
            err(f"{rel(js)}: syntax error: {r.stderr.strip()[:300]}")
        src = js.read_text(encoding="utf-8")
        for m in re.finditer(r'''from\s+["']([^"']+)["']''', src):
            spec = m.group(1)
            if spec.startswith("."):
                target = (js.parent / spec).resolve()
                if not target.exists():
                    err(f"{rel(js)}: import '{spec}' does not resolve")
            elif spec not in SCRIPT_MODULES:
                err(f"{rel(js)}: unsupported import '{spec}' (only {sorted(SCRIPT_MODULES)})")

    handlers = (SCRIPTS / "handlers.js").read_text(encoding="utf-8")
    for comp in VALID_COMPONENTS:
        if f'registerCustomComponent("{comp}"' not in handlers:
            err(f"handlers.js does not register custom component {comp}")

    # config.js block/item maps vs generated files
    cfg = (SCRIPTS / "config.js").read_text(encoding="utf-8")
    b_start = cfg.find("export const B = {")
    i_start = cfg.find("export const I = {")
    if b_start < 0 or i_start < 0:
        err("config.js: cannot locate exported B/I identifier maps")
        return
    b_section = cfg[b_start:i_start]
    dep_start = cfg.find("export const KINETIC_TRANSMITTERS")
    i_section = cfg[i_start:dep_start] if dep_start > 0 else cfg[i_start:]
    cfg_blocks = set(re.findall(r'"(create:[a-z0-9_]+)"', b_section))
    cfg_items = set(re.findall(r'"(create:[a-z0-9_]+)"', i_section))
    stats["config_blocks"] = len(cfg_blocks)
    stats["config_items"] = len(cfg_items)
    stats["_cfg_blocks"] = cfg_blocks  # consumed by check_items
    return cfg_blocks, cfg_items


def check_blocks(docs, geo_ids: set[str], terrain_keys: set[str], loot_ids: set[str]):
    block_files = sorted((BP / "blocks").glob("*.json"))
    block_ids: set[str] = set()
    stats["blocks"] = len(block_files)
    for p in block_files:
        doc = docs.get(p)
        if not isinstance(doc, dict):
            err(f"{rel(p)}: block JSON missing or invalid")
            continue
        if doc.get("format_version") not in ("1.21.80", "1.21.90", "1.21.100"):
            warn(f"{rel(p)}: unusual block format_version {doc.get('format_version')}")
        blk = doc.get("minecraft:block")
        if not isinstance(blk, dict):
            err(f"{rel(p)}: missing minecraft:block")
            continue
        desc = blk.get("description", {})
        ident = desc.get("identifier", "")
        if not ID_RE.match(ident):
            err(f"{rel(p)}: invalid identifier '{ident}'")
        if p.stem != ident.split(":", 1)[-1]:
            err(f"{rel(p)}: file name does not match identifier '{ident}'")
        if ident in block_ids:
            err(f"duplicate block identifier {ident}")
        block_ids.add(ident)
        states = desc.get("states", {})
        for sname, sdef in states.items():
            if not sname.startswith("create:"):
                err(f"{rel(p)}: state '{sname}' should be namespaced under create:")
            vals = sdef.get("values") if isinstance(sdef, dict) else None
            if not (isinstance(vals, list) and vals):
                err(f"{rel(p)}: state '{sname}' must have a non-empty values list")
                continue
            if len(set(map(str, vals))) != len(vals):
                err(f"{rel(p)}: state '{sname}' has duplicate values")
        default_states = {s: (d["values"][0] if isinstance(d, dict) and d.get("values") else None)
                          for s, d in states.items()}
        _check_block_components(p, blk.get("components", {}), geo_ids, terrain_keys, loot_ids,
                                block_ids, default_states, ident, top=True)
        perms = blk.get("permutations", [])
        if not isinstance(perms, list):
            err(f"{rel(p)}: permutations must be a list")
            perms = []
        for i, perm in enumerate(perms):
            if not isinstance(perm, dict):
                err(f"{rel(p)}: permutation {i} is not an object")
                continue
            cond = perm.get("condition", "")
            if not isinstance(cond, str) or "q.block_state(" not in cond:
                err(f"{rel(p)}: permutation {i} condition should query a block state")
            for sname in re.findall(r"q\.block_state\('([^']+)'\)", cond):
                if sname not in states:
                    err(f"{rel(p)}: permutation {i} condition references undefined state '{sname}'")
            comps = perm.get("components", {})
            if not isinstance(comps, dict) or not comps:
                err(f"{rel(p)}: permutation {i} has no components")
            _check_block_components(p, comps, geo_ids, terrain_keys, loot_ids,
                                    block_ids, default_states, ident, top=False)
    return block_ids


def _check_block_components(p, comps, geo_ids, terrain_keys, loot_ids, block_ids,
                            default_states, ident, top):
    if not isinstance(comps, dict):
        err(f"{rel(p)}: components must be an object")
        return
    geo = comps.get("minecraft:geometry")
    if geo is not None:
        gid = geo if isinstance(geo, str) else geo.get("identifier") if isinstance(geo, dict) else None
        if gid not in geo_ids:
            err(f"{rel(p)}: unknown geometry reference '{geo}'")
    mats = comps.get("minecraft:material_instances")
    if mats is not None:
        if not isinstance(mats, dict) or not mats:
            err(f"{rel(p)}: material_instances must be a non-empty object")
        else:
            if "*" not in mats:
                warn(f"{rel(p)}: material_instances has no '*' fallback")
            for face, mat in mats.items():
                tex = mat.get("texture") if isinstance(mat, dict) else None
                if not isinstance(tex, str) or not tex:
                    err(f"{rel(p)}: material '{face}' has no texture")
                    continue
                if tex not in terrain_keys:
                    err(f"{rel(p)}: material '{face}' texture '{tex}' missing from terrain_texture.json")
                if isinstance(mat, dict) and mat.get("render_method") not in (
                        "opaque", "double_sided", "blend", "alpha_test", "alpha_test_single_sided"):
                    err(f"{rel(p)}: material '{face}' has invalid render_method '{mat.get('render_method')}'")
    if top:
        lname = comps.get("minecraft:loot")
        if lname is not None:
            if not isinstance(lname, str) or not lname.startswith("loot_tables/"):
                err(f"{rel(p)}: invalid minecraft:loot '{lname}'")
            elif lname.removeprefix("loot_tables/") not in loot_ids:
                err(f"{rel(p)}: loot table '{lname}' not found")
        ccs = comps.get("minecraft:custom_components")
        if ccs is not None:
            if not isinstance(ccs, list) or not ccs:
                err(f"{rel(p)}: custom_components must be a non-empty list")
            else:
                for c in ccs:
                    if c not in VALID_COMPONENTS:
                        err(f"{rel(p)}: custom component '{c}' is not registered in scripts")
        if "minecraft:destructible_by_mining" not in comps:
            warn(f"{rel(p)}: no destructible_by_mining component")
    for key in comps:
        if not (key.startswith("minecraft:") or key.startswith("create:")):
            warn(f"{rel(p)}: non-namespaced component key '{key}'")
        if key == "minecraft:collision_box":
            box = comps[key]
            if not (isinstance(box, dict) and len(box.get("origin", [])) == 3 and len(box.get("size", [])) == 3):
                err(f"{rel(p)}: collision_box needs origin/size of 3 numbers")
        if key == "minecraft:light_emission":
            v = comps[key]
            if not isinstance(v, int) or not 0 <= v <= 15:
                err(f"{rel(p)}: light_emission must be 0..15")


def check_items(docs, item_tex_keys: set[str], cfg_items: set[str]):
    item_files = sorted((BP / "items").glob("*.json"))
    item_ids: set[str] = set()
    stats["items"] = len(item_files)
    for p in item_files:
        doc = docs.get(p)
        if not isinstance(doc, dict):
            err(f"{rel(p)}: item JSON missing or invalid")
            continue
        item = doc.get("minecraft:item")
        if not isinstance(item, dict):
            err(f"{rel(p)}: missing minecraft:item")
            continue
        desc = item.get("description", {})
        ident = desc.get("identifier", "")
        if not ID_RE.match(ident):
            err(f"{rel(p)}: invalid identifier '{ident}'")
        if p.stem != ident.split(":", 1)[-1]:
            err(f"{rel(p)}: file name does not match identifier '{ident}'")
        if ident in item_ids:
            err(f"duplicate item identifier {ident}")
        item_ids.add(ident)
        comps = item.get("components", {})
        icon = comps.get("minecraft:icon")
        if icon is None:
            err(f"{rel(p)}: missing minecraft:icon")
        else:
            if isinstance(icon, str):
                keys = [icon]
            elif isinstance(icon, dict) and isinstance(icon.get("textures"), dict):
                keys = list(icon["textures"].values())
            elif isinstance(icon, dict) and isinstance(icon.get("texture"), str):
                keys = [icon["texture"]]
            else:
                keys = []
                err(f"{rel(p)}: unrecognized minecraft:icon shape")
            for k in keys:
                if k not in item_tex_keys:
                    err(f"{rel(p)}: icon texture key '{k}' missing from item_texture.json")
        if "minecraft:max_stack_size" in comps:
            v = comps["minecraft:max_stack_size"]
            if not isinstance(v, int) or not 1 <= v <= 64:
                err(f"{rel(p)}: invalid max_stack_size {v}")
        if "minecraft:display_name" not in comps:
            warn(f"{rel(p)}: no minecraft:display_name (lang key is still required)")
    missing = cfg_items - item_ids
    extra = item_ids - cfg_items
    if missing:
        err(f"config.js I ids without item JSON: {sorted(missing)}")
    if extra:
        err(f"item JSON ids missing from config.js I map: {sorted(extra)}")
    return item_ids


def ing_ref(ing) -> str | None:
    """Normalise a recipe ingredient (string, {item}, or {tag}) to a reference string."""
    if isinstance(ing, str):
        return ing
    if isinstance(ing, dict):
        if isinstance(ing.get("item"), str):
            return ing["item"]
        if isinstance(ing.get("tag"), str):
            return "#" + ing["tag"]
    return None


def known_ref(ref: str, block_ids: set[str], item_ids: set[str]) -> bool:
    if not isinstance(ref, str) or not ref:
        return False
    if ref.startswith("#"):
        return bool(re.match(r"^#[a-z0-9_]+:[a-z0-9_/]+$", ref))
    if ref.startswith("create:"):
        return ref in block_ids or ref in item_ids
    return bool(re.match(r"^[a-z0-9_]+:[a-z0-9_/]+$", ref))


def check_recipes(docs, block_ids, item_ids):
    files = sorted((BP / "recipes").glob("*.json"))
    stats["recipes"] = len(files)
    recipe_ids: set[str] = set()
    kinds: dict[str, int] = {}
    for p in files:
        doc = docs.get(p)
        if not isinstance(doc, dict):
            continue
        kind = next((k for k in doc if k.startswith("minecraft:recipe_")), None)
        if kind is None:
            err(f"{rel(p)}: no minecraft:recipe_* key")
            continue
        kinds[kind] = kinds.get(kind, 0) + 1
        body = doc[kind]
        if not isinstance(body, dict):
            err(f"{rel(p)}: recipe body must be an object")
            continue
        rid = body.get("description", {}).get("identifier", "")
        if not ID_RE.match(rid):
            err(f"{rel(p)}: invalid recipe identifier '{rid}'")
        if rid in recipe_ids:
            err(f"{rel(p)}: duplicate recipe identifier {rid}")
        recipe_ids.add(rid)
        if p.stem.split(".")[0] and not FILE_ID_RE.match(p.stem):
            err(f"{rel(p)}: recipe file name must be snake_case")
        tags = body.get("tags")
        if not isinstance(tags, list) or not tags:
            err(f"{rel(p)}: recipe tags missing")
        if kind == "minecraft:recipe_shaped":
            pattern = body.get("pattern", [])
            keys = body.get("key", {})
            if not isinstance(pattern, list) or not pattern or not all(isinstance(r, str) for r in pattern):
                err(f"{rel(p)}: shaped recipe pattern invalid")
            else:
                widths = {len(r) for r in pattern}
                if len(widths) != 1:
                    err(f"{rel(p)}: shaped pattern rows have different widths {sorted(widths)}")
                if not 1 <= len(pattern) <= 3 or not 1 <= max(widths) <= 3:
                    err(f"{rel(p)}: shaped pattern exceeds 3x3")
                used = set("".join(pattern)) - {" "}
                for ch in used:
                    if ch not in keys:
                        err(f"{rel(p)}: pattern symbol '{ch}' missing from key")
                for ch, ing in keys.items():
                    if ch not in used:
                        warn(f"{rel(p)}: key symbol '{ch}' unused in pattern")
                    item = ing_ref(ing)
                    if not known_ref(item, block_ids, item_ids):
                        err(f"{rel(p)}: key '{ch}' ingredient '{item}' is not a known item/tag")
        elif kind == "minecraft:recipe_shapeless":
            ings = body.get("ingredients", [])
            if not isinstance(ings, list) or not 1 <= len(ings) <= 9:
                err(f"{rel(p)}: shapeless recipe needs 1..9 ingredients")
            else:
                for ing in ings:
                    item = ing_ref(ing)
                    if not known_ref(item, block_ids, item_ids):
                        err(f"{rel(p)}: ingredient '{item}' is not a known item/tag")
        elif kind == "minecraft:recipe_furnace":
            inp = body.get("input")
            item = ing_ref(inp)
            if not isinstance(inp, (str, dict)):
                err(f"{rel(p)}: furnace recipe input missing")
            elif not known_ref(item, block_ids, item_ids):
                err(f"{rel(p)}: furnace input '{item}' is not a known item/tag")
        if kind == "minecraft:recipe_furnace":
            res_item = body.get("output")
            res_count = 1
            if not isinstance(res_item, str):
                err(f"{rel(p)}: furnace recipe output must be an item string")
        else:
            result = body.get("result")
            if isinstance(result, str):
                res_item, res_count = result, 1
            elif isinstance(result, dict):
                res_item = result.get("item")
                res_count = result.get("count", 1)
            else:
                res_item, res_count = None, 0
        if not known_ref(res_item, block_ids, item_ids):
            err(f"{rel(p)}: result '{res_item}' is not a known item")
        if not isinstance(res_count, int) or not 1 <= res_count <= 64:
            err(f"{rel(p)}: result count '{res_count}' out of range")
        unlock = body.get("unlock")
        if isinstance(unlock, dict) and unlock.get("context") and unlock.get("context") not in (
                "AlwaysUnlocked", "PlayerInWater", "PlayerHasManyItems"):
            err(f"{rel(p)}: invalid unlock context '{unlock.get('context')}'")
    stats["recipe_kinds"] = kinds
    return recipe_ids


def check_docs_refs(docs, block_ids, item_ids):
    """Check loot table, feature and feature rule references."""
    loot_ids = set()
    for p in sorted((BP / "loot_tables").rglob("*.json")):
        doc = docs.get(p)
        if not isinstance(doc, dict):
            continue
        relpath = str(p.relative_to(BP / "loot_tables"))
        loot_ids.add(relpath)
        pools = doc.get("pools")
        if not isinstance(pools, list) or not pools:
            err(f"{rel(p)}: loot table needs pools")
            continue
        for pool in pools:
            for entry in pool.get("entries", []):
                name = entry.get("name")
                if entry.get("type") == "item" and not known_ref(name, block_ids, item_ids):
                    err(f"{rel(p)}: loot entry '{name}' is not a known item")
                if not isinstance(entry.get("weight", 1), (int, float)):
                    err(f"{rel(p)}: invalid loot weight")
    stats["loot_tables"] = len(loot_ids)

    feature_ids = set()
    for p in sorted((BP / "features").glob("*.json")):
        doc = docs.get(p)
        if not isinstance(doc, dict):
            continue
        feat = doc.get("minecraft:ore_feature")
        if not isinstance(feat, dict):
            err(f"{rel(p)}: expected minecraft:ore_feature")
            continue
        fid = feat.get("description", {}).get("identifier", "")
        if not ID_RE.match(fid):
            err(f"{rel(p)}: invalid feature identifier '{fid}'")
        feature_ids.add(fid)
        for rule in feat.get("replace_rules", []):
            pb = rule.get("places_block")
            if pb not in block_ids:
                err(f"{rel(p)}: places_block '{pb}' is not a known custom block")
            if not rule.get("may_replace"):
                err(f"{rel(p)}: replace rule is missing may_replace")
        if not isinstance(feat.get("count"), int):
            err(f"{rel(p)}: ore feature count must be an integer")
    stats["features"] = len(feature_ids)

    rule_ids = set()
    for p in sorted((BP / "feature_rules").glob("*.json")):
        doc = docs.get(p)
        if not isinstance(doc, dict):
            continue
        rule = doc.get("minecraft:feature_rules")
        if not isinstance(rule, dict):
            err(f"{rel(p)}: expected minecraft:feature_rules")
            continue
        rid = rule.get("description", {}).get("identifier", "")
        if not ID_RE.match(rid):
            err(f"{rel(p)}: invalid feature rule identifier '{rid}'")
        rule_ids.add(rid)
        pf = rule.get("description", {}).get("places_feature")
        if pf not in feature_ids:
            err(f"{rel(p)}: places_feature '{pf}' does not reference a defined feature")
        cond = rule.get("conditions", {})
        if not cond.get("placement_pass"):
            err(f"{rel(p)}: missing placement_pass")
        dist = rule.get("distribution", {})
        for axis in ("x", "y", "z"):
            d = dist.get(axis, {})
            if d.get("distribution") != "uniform" or not (isinstance(d.get("extent"), list) and len(d["extent"]) == 2):
                err(f"{rel(p)}: invalid {axis} distribution")
    stats["feature_rules"] = len(rule_ids)
    return loot_ids


def check_resources(docs):
    # ---- geometries
    geo_path = RP / "models" / "blocks" / "create_blocks.geo.json"
    geo_ids: set[str] = set()
    gdoc = docs.get(geo_path)
    if not isinstance(gdoc, dict):
        err("missing resource_pack/models/blocks/create_blocks.geo.json")
    else:
        if gdoc.get("format_version") != "1.21.0":
            warn(f"geometry format_version is {gdoc.get('format_version')}")
        for g in gdoc.get("minecraft:geometry", []):
            gid = g.get("description", {}).get("identifier", "")
            if not gid.startswith("geometry.create."):
                err(f"unexpected geometry identifier '{gid}'")
            if gid in geo_ids:
                err(f"duplicate geometry identifier {gid}")
            geo_ids.add(gid)
            for bone in g.get("bones", []):
                if not bone.get("name"):
                    err(f"geometry {gid}: bone without name")
                for cube in bone.get("cubes", []):
                    if len(cube.get("origin", [])) != 3 or len(cube.get("size", [])) != 3:
                        err(f"geometry {gid}: cube origin/size must have 3 numbers")
                    if "uv" not in cube:
                        err(f"geometry {gid}: cube missing uv")
    stats["geometries"] = len(geo_ids)

    # ---- terrain texture atlas
    terrain_doc = docs.get(RP / "textures" / "terrain_texture.json")
    terrain: dict[str, dict] = {}
    if not isinstance(terrain_doc, dict):
        err("missing terrain_texture.json")
    else:
        if terrain_doc.get("texture_name") != "atlas.terrain":
            err("terrain_texture.json: texture_name must be atlas.terrain")
        terrain = terrain_doc.get("texture_data", {})
        for key, entry in terrain.items():
            if not FILE_ID_RE.match(key):
                err(f"terrain_texture key '{key}' must be snake_case")
            tex = entry.get("textures") if isinstance(entry, dict) else None
            if isinstance(tex, list):
                tex = tex[0] if tex else None
            if not isinstance(tex, str):
                err(f"terrain_texture '{key}': textures must be a path string")
                continue
            check_png(RP / f"{tex}.png", label=f"(terrain '{key}')")
    stats["terrain_textures"] = len(terrain)

    # ---- item texture atlas
    item_doc = docs.get(RP / "textures" / "item_texture.json")
    item_tex: dict[str, dict] = {}
    if not isinstance(item_doc, dict):
        err("missing item_texture.json")
    else:
        if item_doc.get("texture_name") != "atlas.items":
            err("item_texture.json: texture_name must be atlas.items")
        item_tex = item_doc.get("texture_data", {})
        for key, entry in item_tex.items():
            if not FILE_ID_RE.match(key):
                err(f"item_texture key '{key}' must be snake_case")
            tex = entry.get("textures") if isinstance(entry, dict) else None
            if not isinstance(tex, str):
                err(f"item_texture '{key}': textures must be a path string")
                continue
            check_png(RP / f"{tex}.png", expect=(16, 16), label=f"(item '{key}')")
    stats["item_textures"] = len(item_tex)

    # ---- flipbooks
    fb_doc = docs.get(RP / "textures" / "flipbook_textures.json")
    fb_count = 0
    if not isinstance(fb_doc, list):
        err("flipbook_textures.json must be a list")
        fb_doc = []
    seen_atlas = set()
    for i, fb in enumerate(fb_doc):
        fb_count += 1
        if not isinstance(fb, dict):
            err(f"flipbook {i}: not an object")
            continue
        ftex = fb.get("flipbook_texture", "")
        atlas = fb.get("atlas_tile", "")
        frames = fb.get("frames", [])
        tpf = fb.get("ticks_per_frame", 0)
        if not ftex.startswith("textures/"):
            err(f"flipbook {i}: flipbook_texture must start with textures/")
        if atlas not in terrain:
            err(f"flipbook {i}: atlas_tile '{atlas}' not in terrain_texture.json")
        if atlas in seen_atlas:
            err(f"flipbook {i}: duplicate atlas_tile '{atlas}'")
        seen_atlas.add(atlas)
        if isinstance(terrain.get(atlas), dict):
            atlas_tex = terrain[atlas].get("textures")
            if atlas_tex != ftex:
                err(f"flipbook {i}: flipbook_texture '{ftex}' != terrain entry '{atlas_tex}'")
        if not isinstance(frames, list) or len(frames) < 2:
            err(f"flipbook {i}: frames must be a list with at least 2 entries")
            n_frames = len(frames) if isinstance(frames, list) else 0
        else:
            n_frames = len(frames)
            if frames != list(range(n_frames)):
                warn(f"flipbook {i} ('{atlas}'): frames are not sequential 0..{n_frames - 1}")
        if not isinstance(tpf, int) or tpf <= 0:
            err(f"flipbook {i}: ticks_per_frame must be a positive integer")
        # dimensions: width 16, height = 16 * frame count; allow vertical or horizontal strips
        png = RP / f"{ftex}.png"
        if not png.exists():
            err(f"flipbook {i}: texture {ftex}.png missing")
            continue
        size = png_size(png)
        if size is None:
            err(f"{rel(png)}: not a valid PNG")
            continue
        w, h = size
        vertical = (w, h) == (16, 16 * n_frames)
        horizontal = (w, h) == (16 * n_frames, 16)
        if not (vertical or horizontal):
            err(f"{rel(png)}: flipbook '{atlas}' is {w}x{h}, expected 16x{16 * n_frames} "
                f"for {n_frames} frames")
    stats["flipbooks"] = fb_count
    # every "_running" terrain entry must be animated
    for key in terrain:
        if key.endswith("_running") and key not in seen_atlas:
            err(f"terrain texture '{key}' ends in _running but has no flipbook entry")
    # ensure all PNGs in textures/blocks are reachable from the atlas (or reported)
    atlas_files = set()
    for entry in terrain.values():
        tex = entry.get("textures") if isinstance(entry, dict) else None
        if isinstance(tex, str):
            atlas_files.add(RP / f"{tex}.png")
    for png in sorted((RP / "textures" / "blocks").glob("*.png")):
        if png not in atlas_files:
            warn(f"{rel(png)}: PNG not referenced by terrain_texture.json")

    # ---- lang
    lang_path = RP / "texts" / "en_US.lang"
    lang: dict[str, str] = {}
    if not lang_path.exists():
        err("missing resource_pack/texts/en_US.lang")
    else:
        for lineno, line in enumerate(lang_path.read_text(encoding="utf-8").splitlines(), 1):
            if not line.strip() or line.startswith("#"):
                continue
            if "=" not in line:
                err(f"en_US.lang:{lineno}: invalid line (no '=')")
                continue
            k, v = line.split("=", 1)
            if k in lang:
                err(f"en_US.lang:{lineno}: duplicate key '{k}'")
            lang[k] = v
            if not v.strip():
                err(f"en_US.lang:{lineno}: empty value for '{k}'")
    stats["lang_keys"] = len(lang)
    lang_manifest = docs.get(RP / "texts" / "languages.json")
    if not isinstance(lang_manifest, list) or "en_US" not in lang_manifest:
        err("resource_pack/texts/languages.json must list 'en_US'")
    if "pack.name" not in lang or "pack.description" not in lang:
        err("en_US.lang: pack.name / pack.description required")
    return geo_ids, terrain, item_tex, lang


def check_lang_coverage(lang, block_ids, item_ids):
    for bid in sorted(block_ids):
        if f"tile.{bid}.name" not in lang:
            err(f"lang missing tile.{bid}.name")
        if f"tile.{bid}" not in lang:
            warn(f"lang missing short key tile.{bid}")
    for iid in sorted(item_ids):
        if f"item.{iid}.name" not in lang:
            err(f"lang missing item.{iid}.name")
        if f"item.{iid}" not in lang:
            warn(f"lang missing short key item.{iid}")


def find_ram_binary():
    env = os.environ.get("RAM_BIN")
    if env and Path(env).is_file() and os.access(env, os.X_OK):
        return env
    local = ROOT / "tools" / "ram" / "bin" / "ram"
    if local.is_file() and os.access(local, os.X_OK):
        return str(local)
    return shutil.which("ram")


def check_ram_tools() -> None:
    """Run the optional RAM-language audits when the RAM compiler is present.

    The scripts under tools/ram/ are part of the repository tooling written in
    the author's RAM language. They need the external `ram` binary (not
    bundled); if it is missing, validation skips them with a notice instead of
    failing. Set RAM_BIN or put `ram` on PATH to enable them.
    """
    ram = find_ram_binary()
    if not ram:
        stats["ram_audits_skipped"] = 1
        return
    recipes = sorted(p.relative_to(ROOT).as_posix() for p in (BP / "recipes").glob("*.json"))
    commands = [
        [ram, "run", "tools/ram/verify_tuning.ram", "."],
        [ram, "run", "tools/ram/lang_audit.ram", "."],
        [ram, "run", "tools/ram/recipe_audit.ram", ".", *recipes],
    ]
    passed = 0
    for cmd in commands:
        try:
            r = subprocess.run(cmd, cwd=ROOT, capture_output=True, text=True, timeout=60)
        except Exception as e:  # pragma: no cover
            err(f"RAM audit could not run ({' '.join(cmd)}): {e}")
            continue
        if r.returncode != 0:
            detail = (r.stdout + r.stderr).strip().splitlines()
            tail = " | ".join(detail[-4:]) if detail else f"exit {r.returncode}"
            err(f"RAM audit failed ({cmd[2]}): {tail}")
        else:
            passed += 1
    stats["ram_audits"] = passed


def main() -> int:
    errors.clear()
    warnings.clear()
    stats.clear()
    docs = check_json_tree()
    check_manifests(docs)
    cfg = check_scripts()
    cfg_blocks = set()
    cfg_items = set()
    if cfg:
        cfg_blocks, cfg_items = cfg
    geo_ids, terrain, item_tex, lang = check_resources(docs)

    # two-pass: blocks need loot ids, loot needs block ids. Loot ids are discoverable from paths.
    loot_ids = {str(p.relative_to(BP / "loot_tables"))
                for p in (BP / "loot_tables").rglob("*.json")}
    block_ids = check_blocks(docs, geo_ids, set(terrain.keys()), loot_ids)
    item_ids = check_items(docs, set(item_tex.keys()), cfg_items)
    check_recipes(docs, block_ids, item_ids)
    check_docs_refs(docs, block_ids, item_ids)
    check_lang_coverage(lang, block_ids, item_ids)
    check_ram_tools()

    if cfg_blocks:
        missing = cfg_blocks - block_ids
        extra = block_ids - cfg_blocks
        if missing:
            err(f"config.js B ids without block JSON: {sorted(missing)}")
        if extra:
            err(f"block JSON ids missing from config.js B map: {sorted(extra)}")
        stats["config_blocks"] = len(cfg_blocks)
    stats["config_items"] = len(cfg_items)

    print("Create: Bedrock Mechanics - static validation")
    print("=" * 48)
    print(f"JSON files parsed:    {stats.get('json_files', 0)}")
    print(f"Blocks:               {stats.get('blocks', 0)}")
    print(f"Items:                {stats.get('items', 0)}")
    print(f"Recipes:              {stats.get('recipes', 0)} {stats.get('recipe_kinds', '')}")
    print(f"Loot tables:          {stats.get('loot_tables', 0)}")
    print(f"Features / rules:     {stats.get('features', 0)} / {stats.get('feature_rules', 0)}")
    print(f"Geometries:           {stats.get('geometries', 0)}")
    print(f"Terrain textures:     {stats.get('terrain_textures', 0)} ({stats.get('flipbooks', 0)} flipbooks)")
    print(f"Item textures:        {stats.get('item_textures', 0)}")
    print(f"Lang keys:            {stats.get('lang_keys', 0)}")
    print(f"Script files:         {stats.get('script_files', 0)}")
    if "ram_audits" in stats:
        print(f"RAM audits:           {stats['ram_audits']} program(s) passed")
    else:
        print("RAM audits:           skipped (RAM compiler not found; see tools/ram/README.md)")
    print()
    if warnings:
        print(f"Warnings ({len(warnings)}):")
        for w in warnings[:40]:
            print(f"  ! {w}")
        if len(warnings) > 40:
            print(f"  ... and {len(warnings) - 40} more")
        print()
    if errors:
        print(f"FAILED: {len(errors)} error(s)")
        for e in errors[:80]:
            print(f"  x {e}")
        if len(errors) > 80:
            print(f"  ... and {len(errors) - 80} more")
        return 1
    print("OK: all validation checks passed.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
