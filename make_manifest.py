import json
import argparse
from pathlib import Path

from country_names import DISPLAY_NAMES, ALIASES


def safe_int(x):
    try:
        return int(x)
    except Exception:
        return None


def safe_float(x):
    try:
        return float(x)
    except Exception:
        return None


def sanitize_filename(country_name: str) -> str:
    safe_name = "".join(
        ch if ch.isalnum() or ch in (" ", "_") else "_"
        for ch in (country_name or "")
    ).strip().replace(" ", "_")
    return safe_name


def build_manifest(rows, top_n: int, flags_dir: Path = Path("public/flags")):
    countries = {}

    for row in rows:
        iso2 = row.get("country_code")
        if not iso2:
            continue

        coords = row.get("coordinates") or {}
        lon = safe_float(coords.get("lon"))
        lat = safe_float(coords.get("lat"))
        pop = safe_int(row.get("population"))

        if lon is None or lat is None:
            continue
        if pop is None:
            continue

        name = row.get("name") or row.get("ascii_name") or str(row.get("geoname_id") or "unknown")
        country_name = row.get("cou_name_en") or iso2
        dem = safe_int(row.get("dem"))  # can be -9999 in your data

        countries.setdefault(iso2, {"answer": country_name, "cities": []})
        countries[iso2]["cities"].append(
            {"name": name, "population": pop, "dem": dem, "lat": lat, "lon": lon,
             "capital": row.get("feature_code") == "PPLC"}
        )

    manifest = []
    for iso2, block in countries.items():
        cities = block["cities"]
        cities.sort(key=lambda c: c["population"], reverse=True)

        # If you want to exclude pop<=0 here, do it:
        cities = [c for c in cities if c["population"] and c["population"] > 0]

        # Same rule as main.py: top N plus the capital if it isn't already in
        chosen = [dict(c) for c in cities[:top_n]]
        capital = next((c for c in cities if c["capital"]), None)
        for c in chosen:
            c["capital"] = capital is not None and c["name"] == capital["name"] and c["lon"] == capital["lon"]
        if capital is not None and not any(c["capital"] for c in chosen):
            chosen.append(dict(capital))
        if not chosen:
            continue

        # The SVG file name comes from the raw name in cities.json (that is what
        # main.py uses), while the answer shown to players can be overridden.
        raw_name = block["answer"]
        file_name = f"{sanitize_filename(raw_name)}.svg"
        answer = DISPLAY_NAMES.get(iso2, raw_name)

        aliases = list(ALIASES.get(iso2, []))
        if raw_name != answer and raw_name != iso2 and raw_name not in aliases:
            aliases.append(raw_name)

        manifest.append(
            {
                "id": iso2,
                "answer": answer,
                "aliases": aliases,
                "file": file_name,
                # Flags are from the flag-icons package (MIT), copied into public/flags
                "flagUrl": f"/flags/{iso2.lower()}.svg" if (flags_dir / f"{iso2.lower()}.svg").exists() else None,
                "topCities": chosen,
            }
        )

    # stable order
    manifest.sort(key=lambda m: m["answer"].lower())
    return manifest


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--cities", "-c", required=True, help="Path to cities.json")
    parser.add_argument("--svgs", "-s", required=True, help="Path to SVG folder (where country SVGs are)")
    parser.add_argument("--out", "-o", required=True, help="Output manifest.json path")
    parser.add_argument("--flags", default="public/flags", help="Folder of flag SVGs named by ISO2 code (e.g. fr.svg)")
    parser.add_argument("--top-n", type=int, default=10, help="Top N cities per country")
    parser.add_argument("--only-with-svg", action="store_true", help="Only include countries that have an SVG file")
    args = parser.parse_args()

    rows = json.loads(Path(args.cities).read_text(encoding="utf-8"))
    if not isinstance(rows, list):
        raise ValueError("Expected cities.json top level to be a list")

    manifest = build_manifest(rows, top_n=args.top_n, flags_dir=Path(args.flags))

    if args.only_with_svg:
        svg_dir = Path(args.svgs)
        existing = {p.name for p in svg_dir.glob("*.svg")}
        manifest = [m for m in manifest if m["file"] in existing]

    out_path = Path(args.out)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")

    print(f"Wrote {len(manifest)} entries to {out_path}")


if __name__ == "__main__":
    main()