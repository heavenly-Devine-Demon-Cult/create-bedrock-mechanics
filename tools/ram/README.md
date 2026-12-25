# RAM repository audits

This directory contains repository tooling written in **RAM**, the
Sanskrit-rooted, English-friendly programming language created by the owner of
this project:

- RAM language repository: <https://github.com/heavenly-Devine-Demon-Cult/Ram>
- RAM is MIT-licensed beta software (tested here against RAM **0.29.0**).
- The `.ram` programs are original code written for this add-on's repository.
  The RAM compiler itself is **not bundled** in this repo or in the `.mcaddon`.

RAM is used here for **development-time audits** of the add-on's own data. It
does not run inside Minecraft: the shipped Behavior Pack still uses the
Bedrock JavaScript script API, and `python3 tools/validate.py` + `tools/build.py`
continue to work without the RAM compiler installed.

## What the RAM tools check

| File | Purpose |
|---|---|
| `lib/pack.ram` | Shared named module (`pub` helpers) for reading `config.js` identifiers and values. |
| `verify_tuning.ram` | Re-checks every kinetic/processing tuning constant, fuel value and consumer stress impact in `behavior_pack/scripts/config.js`; checks balance invariants (`TICKS <= MAX_TICKS`, press stress at 16 RPM, etc.) and mirrors `windmillStats()` sail speed/capacity math for 4–256 sails. |
| `lang_audit.ram` | Cross-checks the 34 block IDs and 19 item IDs in `config.js` against `resource_pack/texts/en_US.lang` (tile/item names, short keys, 108 key total, no duplicates or empty values) and `languages.json`. |
| `recipe_audit.ram` | Audits all 114 recipe JSON files: unique `create:` identifiers, shaped/shapeless/furnace tallies (31/79/4), and every custom item reference resolved against block/item IDs in `config.js`. |
| `run_checks.sh` | Runs all three audits with one command. |

The programs deliberately exercise a spread of RAM features: named modules and
`pub` visibility, typed functions and arrays, string slicing/searching, loops,
boolean conditions and early `return`. RAM accepts English, Romanized Sanskrit
and Devanagari keywords for the same syntax; these files use the English
aliases for contributor readability.

## Building the RAM compiler

The compiler is written in Rust. From a checkout of the RAM repo:

```sh
cargo build --release
export RAM_BIN="$PWD/target/release/ram"
"$RAM_BIN" version    # expects: ram 0.29.0 (or newer)
```

`cargo` is only needed to build the compiler; the resulting binary is
standalone. If you prefer, copy it to `tools/ram/bin/ram` (ignored by git) or
pass `RAM_BIN=...`.

## Running the audits

```sh
# All three programs
RAM_BIN=/path/to/ram tools/ram/run_checks.sh

# Or individual programs from the repo root
ram run tools/ram/verify_tuning.ram .
ram run tools/ram/lang_audit.ram .
ram run tools/ram/recipe_audit.ram . behavior_pack/recipes/*.json
```

### Integration with validation

`tools/validate.py` discovers the compiler from, in order:

1. the `RAM_BIN` environment variable,
2. `tools/ram/bin/ram`,
3. `ram` on `PATH`.

If a compiler is found, all three RAM audits run as part of validation (and
therefore `python3 tools/build.py`, which validates first) and any mismatch
fails the build. If no compiler is found, the RAM audits are skipped with a
notice and validation still succeeds.

Example successful tail of validation with RAM enabled:

```
RAM audits:           3 program(s) passed

OK: all validation checks passed.
```

## Adding a check

Add exports to `lib/pack.ram` for reusable helpers, keep each audit
read-only, print a short `FAIL ...` line for every mismatch, and exit non-zero
when anything fails. Verify with `ram check <file>` (type-check without
running) and `ram run <file> ...`.
