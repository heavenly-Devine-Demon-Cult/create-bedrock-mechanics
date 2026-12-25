#!/usr/bin/env python3
"""Build the importable .mcaddon from behavior_pack/ and resource_pack/.

Runs tools/validate.py first, then writes dist/Create-Bedrock-<version>.mcaddon
with both packs at the archive root (the layout Minecraft Bedrock expects),
verifies the archive, and prints a summary.

Run:  python3 tools/build.py
"""
from __future__ import annotations

import hashlib
import json
import subprocess
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DIST = ROOT / "dist"
PACKS = ("behavior_pack", "resource_pack")
FIXED_TIME = (2026, 1, 1, 0, 0, 0)
EXCLUDE_NAMES = {".DS_Store", "Thumbs.db", "desktop.ini"}
EXCLUDE_SUFFIXES = {".pyc", ".pyo"}
EXCLUDE_DIRS = {"__pycache__", ".git"}


def read_version() -> str:
    manifest = json.loads((ROOT / "behavior_pack" / "manifest.json").read_text(encoding="utf-8"))
    v = manifest["header"]["version"]
    return ".".join(str(int(x)) for x in v)


def should_skip(rel: Path) -> bool:
    if any(part in EXCLUDE_DIRS for part in rel.parts):
        return True
    if rel.name in EXCLUDE_NAMES:
        return True
    if rel.suffix in EXCLUDE_SUFFIXES:
        return True
    if rel.name.endswith("~"):
        return True
    return False


def collect_files() -> list[tuple[Path, str]]:
    files: list[tuple[Path, str]] = []
    for pack in PACKS:
        base = ROOT / pack
        if not (base / "manifest.json").exists():
            raise SystemExit(f"error: {pack}/manifest.json is missing")
        for p in sorted(base.rglob("*")):
            if not p.is_file():
                continue
            rel = p.relative_to(ROOT)
            if should_skip(rel):
                continue
            files.append((p, rel.as_posix()))
    return files


def run_validation() -> None:
    r = subprocess.run([sys.executable, str(ROOT / "tools" / "validate.py")], cwd=ROOT)
    if r.returncode != 0:
        raise SystemExit("error: validation failed; refusing to build")


def build() -> Path:
    version = read_version()
    DIST.mkdir(parents=True, exist_ok=True)
    out = DIST / f"Create-Bedrock-{version}.mcaddon"
    files = collect_files()

    with zipfile.ZipFile(out, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=9) as zf:
        for src, arc in files:
            info = zipfile.ZipInfo(arc, date_time=FIXED_TIME)
            info.compress_type = zipfile.ZIP_DEFLATED
            info.external_attr = (0o644 & 0xFFFF) << 16
            info.create_system = 3  # unix
            zf.writestr(info, src.read_bytes())

    verify(out, files)
    return out


def verify(out: Path, files: list[tuple[Path, str]]) -> None:
    with zipfile.ZipFile(out) as zf:
        bad = zf.testzip()
        if bad is not None:
            raise SystemExit(f"error: corrupt zip entry {bad}")
        names = zf.namelist()
        if len(names) != len(set(names)):
            raise SystemExit("error: duplicate entries in archive")
        if set(names) != {arc for _, arc in files}:
            raise SystemExit("error: archive entries do not match source tree")
        for pack in PACKS:
            mname = f"{pack}/manifest.json"
            if mname not in names:
                raise SystemExit(f"error: {mname} missing from archive")
        # every JSON entry in the archive must parse
        json_count = 0
        for name in names:
            if name.endswith(".json"):
                try:
                    json.loads(zf.read(name).decode("utf-8"))
                except Exception as e:
                    raise SystemExit(f"error: invalid JSON in archive entry {name}: {e}")
                json_count += 1
        # every PNG entry must have the PNG signature
        png_count = 0
        for name in names:
            if name.endswith(".png"):
                head = zf.read(name)[:8]
                if head != b"\x89PNG\r\n\x1a\n":
                    raise SystemExit(f"error: bad PNG signature in archive entry {name}")
                png_count += 1
        # manifests must reference the expected UUID pairs
        bp = json.loads(zf.read("behavior_pack/manifest.json"))
        rp = json.loads(zf.read("resource_pack/manifest.json"))
        rp_uuid = rp["header"]["uuid"]
        if not any(d.get("uuid") == rp_uuid for d in bp.get("dependencies", [])):
            raise SystemExit("error: behavior pack does not depend on the bundled resource pack")
        script_modules = [m for m in bp.get("modules", []) if m.get("type") == "script"]
        if not script_modules:
            raise SystemExit("error: behavior pack has no script module")
        entry = "behavior_pack/" + script_modules[0]["entry"]
        if entry not in names:
            raise SystemExit(f"error: script entry {entry} missing from archive")
        # scripts must not import node/relative files that are not packaged
        for name in names:
            if name.startswith("behavior_pack/scripts/") and name.endswith(".js"):
                text = zf.read(name).decode("utf-8")
                for needle in ('from "node:', "from 'node:", 'require("', "require('"):
                    if needle in text:
                        raise SystemExit(f"error: {name} contains a forbidden import ({needle})")

    size = out.stat().st_size
    print()
    print("Archive verification")
    print("=" * 48)
    print(f"File:        {out.relative_to(ROOT)}")
    print(f"Size:        {size:,} bytes ({size / 1024:.1f} KiB)")
    print(f"Entries:     {len(names)} ({json_count} JSON, {png_count} PNG, {len(names) - json_count - png_count} other)")
    for pack in PACKS:
        n = sum(1 for x in names if x.startswith(pack + "/"))
        print(f"  {pack + '/':<16} {n} files")
    print("SHA-256:    " + hashlib.sha256(out.read_bytes()).hexdigest())
    print("OK: archive contains both packs, valid manifests, all JSON/PNG entries verified.")


def main() -> int:
    run_validation()
    print()
    out = build()
    print(f"\nBuilt {out.relative_to(ROOT)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
