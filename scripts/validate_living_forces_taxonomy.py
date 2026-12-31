#!/usr/bin/env python3
"""Validate the Living Forces 500-society canonical taxonomy.

Run from the repository root:
    python scripts/validate_living_forces_taxonomy.py
"""
from pathlib import Path
import re
import sys

ROOT = Path(__file__).resolve().parents[1]
BASE = ROOT / "docs" / "projects" / "living-forces"
MASTER = BASE / "500_SOCIETIES_MASTER_DIRECTORY.md"
REALM_FILES = [
    "REALM_01_COSMIC_EXISTENCE_CHARTER_PACK.md",
    "REALM_02_STARS_AND_STELLAR_LIFE_CYCLES_CHARTER_PACK.md",
    "REALM_03_EARTH_AND_PLANETARY_SYSTEMS_CHARTER_PACK.md",
    "REALM_04_ATMOSPHERE_AND_WEATHER_CHARTER_PACK.md",
    "REALM_05_WATER_AND_HYDROLOGICAL_CYCLE_CHARTER_PACK.md",
    "REALM_06_OCEANS_AND_MARINE_EXISTENCE_CHARTER_PACK.md",
    "REALM_07_GEOLOGICAL_AND_MINERAL_EXISTENCE_CHARTER_PACK.md",
    "REALM_08_ELEMENTS_AND_NATURAL_CHEMISTRY_CHARTER_PACK.md",
    "REALM_09_CELLS_AND_BIOLOGICAL_FOUNDATIONS_CHARTER_PACK.md",
    "REALM_10_GENETICS_AND_INHERITANCE_CHARTER_PACK.md",
    "REALM_11_EVOLUTION_AND_ADAPTATION_CHARTER_PACK.md",
    "REALM_12_MICROORGANISMS_AND_INVISIBLE_LIFE_CHARTER_PACK.md",
    "REALM_13_FUNGI_AND_DECOMPOSITION_CHARTER_PACK.md",
    "REALM_14_PLANTS_AND_BOTANICAL_LIFE_CHARTER_PACK.md",
    "REALM_15_ANIMALS_AND_LIVING_CREATURES_CHARTER_PACK.md",
    "REALM_16_ECOSYSTEMS_AND_INTERDEPENDENCE_CHARTER_PACK.md",
    "REALM_17_HUMAN_BIOLOGICAL_EXISTENCE_CHARTER_PACK.md",
    "REALM_18_MIND_PERCEPTION_AND_CONSCIOUSNESS_CHARTER_PACK.md",
    "REALM_19_NATURAL_CYCLES_AND_PLANETARY_RENEWAL_CHARTER_PACK.md",
    "REALM_20_LIFES_DEEPEST_PRINCIPLES_CHARTER_PACK.md",
]
HEADING = re.compile(r"^###\s+(\d{3})\s+—\s+(Society of .+?)\s*$", re.M)


def read_entries(path: Path):
    text = path.read_text(encoding="utf-8")
    return [(int(number), title.strip()) for number, title in HEADING.findall(text)]


def main() -> int:
    errors = []
    master_entries = read_entries(MASTER)
    master_ids = [number for number, _ in master_entries]
    if len(master_entries) != 500:
        errors.append(f"Master directory has {len(master_entries)} society headings; expected 500.")
    if len(set(master_ids)) != 500:
        errors.append("Master directory does not contain 500 unique society numbers.")
    master = dict(master_entries)
    expected = set(range(1, 501))
    if set(master) != expected:
        missing = sorted(expected - set(master))
        extra = sorted(set(master) - expected)
        errors.append(f"Master directory number set invalid; missing={missing}, extra={extra}.")

    pack_entries = []
    realm_counts = []
    for filename in REALM_FILES:
        path = BASE / filename
        if not path.exists():
            errors.append(f"Missing realm charter pack: {filename}")
            continue
        entries = read_entries(path)
        pack_entries.extend(entries)
        realm_counts.append((filename, len(entries)))
        if len(entries) != 25:
            errors.append(f"{filename} contains {len(entries)} society headings; expected 25.")

    pack_ids = [number for number, _ in pack_entries]
    if len(pack_entries) != 500:
        errors.append(f"Realm packs contain {len(pack_entries)} society headings; expected 500.")
    if len(set(pack_ids)) != 500:
        errors.append("Realm packs do not contain 500 unique society numbers.")
    if set(pack_ids) != expected:
        missing = sorted(expected - set(pack_ids))
        extra = sorted(set(pack_ids) - expected)
        errors.append(f"Realm pack number set invalid; missing={missing}, extra={extra}.")

    pack = dict(pack_entries)
    mismatches = [
        (number, master.get(number), pack.get(number))
        for number in sorted(expected)
        if master.get(number) != pack.get(number)
    ]
    if mismatches:
        errors.append(f"{len(mismatches)} society title mismatch(es) remain.")
        for number, canonical, charter in mismatches:
            errors.append(f"{number:03d}: directory={canonical!r}; charter={charter!r}")

    print("Living Forces taxonomy validation")
    print(f"Master entries: {len(master_entries)}")
    print(f"Realm charter entries: {len(pack_entries)}")
    print(f"Unique society IDs: {len(set(pack_ids))}")
    print(f"Realm packs: {len(realm_counts)}")
    print(f"Title mismatches: {len(mismatches)}")
    for filename, count in realm_counts:
        print(f"  {filename}: {count}")
    if errors:
        print("RESULT: FAIL")
        for error in errors:
            print(f"ERROR: {error}")
        return 1
    print("RESULT: PASS — 001–500 appear exactly once and all titles match the master directory.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
