"""
Boards for special days that aren't in the normal game:

  - Easter Island (Rapa Nui, part of Chile) on Easter Sunday
  - Wadiya, the made-up country from Sacha Baron Cohen's film The Dictator,
    on April Fools' Day

Writes public/svgs/special/*.svg and country-shape/special_places.json, which
make_manifest.py adds to the manifest with "special": true. Special places are
never in the normal daily or Practice, and can only be guessed on their day.

Run after main.py (needs cities.json, the 10m Natural Earth maps and the Eritrea
entry of public/svgs/manifest.json):

  python3 make_special_boards.py
"""
import json
from pathlib import Path

import geopandas as gpd
from shapely.geometry import Point

import main as M

SIZE = 512
OUT_DIR = Path("public/svgs/special")
PLACES_FILE = Path("country-shape/special_places.json")
NE_COUNTRIES = "country-shape/ne_10m_admin_0_countries.shp"


def country_geom(iso2):
    g = gpd.read_file(NE_COUNTRIES)
    return g[g["ISO_A2_EH"] == iso2].geometry.iloc[0]


def easter_island():
    # The Easter Island piece of Chile's outline
    chile = country_geom("CL")
    hanga_roa = Point(-109.42438, -27.15253)
    island = min(getattr(chile, "geoms", [chile]), key=lambda p: p.distance(hanga_roa))
    cities = [{
        "name": "Hanga Roa", "population": 7322, "dem": 41,
        "lat": -27.15253, "lon": -109.42438, "capital": True,
    }]
    min_lon, min_lat, max_lon, max_lat = island.bounds
    return {
        "id": "EASTER",
        "answer": "Easter Island",
        "aliases": ["Rapa Nui", "Isla de Pascua"],
        "file": "special/Easter_Island.svg",
        "flagUrl": None,
        "topCities": cities,
        "centre": {"lat": round(island.centroid.y, 4), "lon": round(island.centroid.x, 4)},
    }, island, (min_lon, max_lon, min_lat, max_lat)


def wadiya(manifest):
    # In the film Wadiya sits on the Horn of Africa, on Eritrea's spot, so the
    # board borrows Eritrea's shape and cities. The capital is Aladeenia, as in the
    # film; the other city names are Aladeen jokes.
    er = next(m for m in manifest if m["id"] == "ER")
    joke_names = ["Aladeenia", "New Aladeen", "Port Aladeen", "Aladeen-on-Sea",
                  "Aladeenville", "Little Aladeen", "Aladeen Heights", "East Aladeen",
                  "West Aladeen", "Aladeen Springs"]
    cities = [dict(c, name=joke_names[i]) for i, c in enumerate(er["topCities"])]
    eritrea = country_geom("ER")
    main_part = max(getattr(eritrea, "geoms", [eritrea]), key=lambda p: p.area)
    min_lon, min_lat, max_lon, max_lat = main_part.bounds
    return {
        "id": "WADIYA",
        "answer": "Wadiya",
        "aliases": ["Republic of Wadiya"],
        "file": "special/Wadiya.svg",
        "flagUrl": "/flags/wadiya.png",
        # Shown in place of the guess list once the round ends
        "endImage": "/special/aladeen.jpg",
        # Guessing the real country behind the joke pops this up (costs no guess)
        "trick": {
            "guess": "ER",
            "image": "/special/aladeen-trick.jpg",
            "text": "Hahaha, you're going to have to be a little more creative than that...",
        },
        "topCities": cities,
        "centre": er["centre"],
    }, eritrea, (min_lon, max_lon, min_lat, max_lat)


def draw(entry, geom, bbox):
    M.make_country_svg(
        entry["id"], entry["topCities"], Path("public/svgs") / entry["file"], SIZE,
        padding_frac=0.10, r_min=2.0, r_max=26.0, use_log=False,
        bbox_override=bbox, outline_geom=geom, outline_opacity=0.0,
        bg="transparent", frame=True,
    )


def run():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    manifest = json.loads(Path("public/svgs/manifest.json").read_text(encoding="utf-8"))
    places = []
    for entry, geom, bbox in (easter_island(), wadiya(manifest)):
        draw(entry, geom, bbox)
        entry["special"] = True
        entry["territory"] = False
        places.append(entry)
    PLACES_FILE.write_text(json.dumps(places, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Wrote {len(places)} special boards")


if __name__ == "__main__":
    run()
