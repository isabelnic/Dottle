import json
import argparse
from pathlib import Path

from city_filter import pick_cities
from country_names import DISPLAY_NAMES, ALIASES, TERRITORIES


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


# Where the map's "largest piece of land" is the wrong place to point at
CENTRE_OVERRIDES = {
    "KI": (1.33, 172.98),  # Kiribati: Tarawa, not Kiritimati 3,300 km away
}


def load_country_centres(countries_files, iso2_field="ISO_A2_EH"):
    """
    { "FR": (lat, lon), ... }: the middle of each country's largest piece of land
    (so France's centre is in France, not pulled towards French Guiana). Used to
    tell players how far and which way their guess is. Earlier files win.
    """
    import geopandas as gpd

    centres = {}
    for f in countries_files:
        gdf = gpd.read_file(f).to_crs("EPSG:4326")
        gdf_area = gdf.to_crs("EPSG:6933")
        for idx, row in gdf.iterrows():
            iso2 = str(row[iso2_field] or "")
            if len(iso2) != 2 or iso2 in centres or row.geometry is None:
                continue
            polys = list(row.geometry.geoms) if hasattr(row.geometry, "geoms") else [row.geometry]
            areas = [p.area for p in (list(gdf_area.loc[idx].geometry.geoms)
                                      if hasattr(gdf_area.loc[idx].geometry, "geoms")
                                      else [gdf_area.loc[idx].geometry])]
            main = polys[max(range(len(areas)), key=lambda i: areas[i])]
            point = main.representative_point() if not main.contains(main.centroid) else main.centroid
            centres[iso2] = (round(point.y, 4), round(point.x, 4))
    return centres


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
        dem = safe_int(row.get("dem"))
        if dem is not None and dem <= -1000:  # -9999 means "no data"
            dem = None

        countries.setdefault(iso2, {"answer": country_name, "cities": []})
        countries[iso2]["cities"].append(
            {"name": name, "population": pop, "dem": dem, "lat": lat, "lon": lon,
             "feature_code": row.get("feature_code")}
        )

    manifest = []
    for iso2, block in countries.items():
        cities = block["cities"]
        cities.sort(key=lambda c: c["population"], reverse=True)

        # If you want to exclude pop<=0 here, do it:
        cities = [c for c in cities if c["population"] and c["population"] > 0]

        # Same rule as main.py: top N real cities plus the capital
        chosen = [{k: v for k, v in c.items() if k != "feature_code"}
                  for c in pick_cities(iso2, cities, top_n)]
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
                # Territories (Bermuda, Greenland...) only come up in Hard mode
                "territory": iso2 in TERRITORIES,
                "file": file_name,
                # Flags are from the flag-icons package (MIT), copied into public/flags
                "flagUrl": f"/flags/{iso2.lower()}.svg" if (flags_dir / f"{iso2.lower()}.svg").exists() else None,
                "topCities": chosen,
                # Where the country is, for distance/direction feedback.
                # Filled from the map in main(); the cities' average is the fallback.
                "centre": {
                    "lat": round(sum(c["lat"] for c in chosen) / len(chosen), 4),
                    "lon": round(sum(c["lon"] for c in chosen) / len(chosen), 4),
                },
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
    parser.add_argument("--countries-file", nargs="*", default=[
        "country-shape/ne_10m_admin_0_countries.shp", "country-shape/ne_10m_admin_0_map_units.shp"],
        help="Natural Earth maps used to find each country's centre (needs geopandas)")
    parser.add_argument("--top-n", type=int, default=10, help="Top N cities per country")
    parser.add_argument("--only-with-svg", action="store_true", help="Only include countries that have an SVG file")
    args = parser.parse_args()

    rows = json.loads(Path(args.cities).read_text(encoding="utf-8"))
    if not isinstance(rows, list):
        raise ValueError("Expected cities.json top level to be a list")

    manifest = build_manifest(rows, top_n=args.top_n, flags_dir=Path(args.flags))

    files = [f for f in args.countries_file if Path(f).exists()]
    if files:
        centres = load_country_centres(files)
        centres.update(CENTRE_OVERRIDES)
        for m in manifest:
            if m["id"] in centres:
                lat, lon = centres[m["id"]]
                m["centre"] = {"lat": lat, "lon": lon}
    else:
        print("No country maps found, so country centres use the cities' average")

    if args.only_with_svg:
        svg_dir = Path(args.svgs)
        existing = {p.name for p in svg_dir.glob("*.svg")}
        manifest = [m for m in manifest if m["file"] in existing]

    # Boards for special days (Easter Island, Wadiya), made by make_special_boards.py
    special_file = Path("country-shape/special_places.json")
    if special_file.exists():
        manifest += json.loads(special_file.read_text(encoding="utf-8"))

    out_path = Path(args.out)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")

    print(f"Wrote {len(manifest)} entries to {out_path}")


if __name__ == "__main__":
    main()