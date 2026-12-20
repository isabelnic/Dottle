"""
Build more accurate outlines for tiny places from OpenStreetMap.

Natural Earth's outlines are fine for big countries but rough for tiny ones
(Vatican City is a ~100 m hexagon there). This takes the OpenStreetMap-based
country outlines from the geo-maps project and keeps only the small places,
so main.py can use them first and fall back to Natural Earth for the rest.

Get the source data (about 170 MB, not committed):
    npm pack @geo-maps/countries-land-10m && tar xzf geo-maps-countries-land-10m-*.tgz
Then:
    python3 country-shape/build_osm_small.py package/map.geo.json

Writes country-shape/osm_small_outlines.geojson (committed, small).
Data © OpenStreetMap contributors, ODbL 1.0.
"""
import json
import os
import sys
from pathlib import Path

os.environ.setdefault("OGR_GEOJSON_MAX_OBJ_SIZE", "0")  # the source file has very large features

import geopandas as gpd
from shapely.validation import make_valid

HERE = Path(__file__).parent
NE_FILES = [HERE / "ne_10m_admin_0_countries.shp", HERE / "ne_10m_admin_0_map_units.shp"]
OUT = HERE / "osm_small_outlines.geojson"

# Known mistakes in the source data: points to drop from a place's outline.
# Saint Barthélemy has a 2 km wedge cut into the island west of Gustavia that
# isn't there in reality (it showed up as a triangle inside the land).
DROP_POINTS = {
    "BL": [(-62.8418, 17.9023), (-62.8418, 17.8827)],
}

# Places smaller than this (by their Natural Earth outline) get the OSM outline
MAX_AREA_KM2 = 1000


def natural_earth_codes():
    """ISO3 -> ISO2 and ISO2 -> area in km², from Natural Earth."""
    a3_to_a2, area = {}, {}
    for f in NE_FILES:
        gdf = gpd.read_file(f)
        km2 = gdf.to_crs("EPSG:6933").area / 1e6
        for (_, row), a in zip(gdf.iterrows(), km2):
            a2 = str(row["ISO_A2_EH"])
            if len(a2) != 2:
                continue
            for col in ("ISO_A3_EH", "ISO_A3", "ADM0_A3", "GU_A3", "SU_A3"):
                a3 = str(row.get(col, ""))
                if len(a3) == 3 and a3 != "-99":
                    a3_to_a2.setdefault(a3, a2)
            area.setdefault(a2, a)
    return a3_to_a2, area


def drop_points(geom, points, tol=1e-4):
    """Remove the given vertices from every ring of a (Multi)Polygon."""
    from shapely.geometry import MultiPolygon, Polygon

    def keep(c):
        return not any(abs(c[0] - x) < tol and abs(c[1] - y) < tol for x, y in points)

    def fix(poly):
        shell = [c for c in poly.exterior.coords if keep(c)]
        holes = [[c for c in r.coords if keep(c)] for r in poly.interiors]
        return Polygon(shell, [h for h in holes if len(h) >= 4])

    if geom.geom_type == "Polygon":
        return fix(geom)
    return MultiPolygon([fix(p) for p in geom.geoms])


def main(src):
    a3_to_a2, area = natural_earth_codes()
    osm = gpd.read_file(src)
    rows = []
    for _, row in osm.iterrows():
        a2 = a3_to_a2.get(row["A3"])
        if not a2 or area.get(a2, 1e9) >= MAX_AREA_KM2:
            continue
        geom = row.geometry
        if a2 in DROP_POINTS:
            geom = drop_points(geom, DROP_POINTS[a2])
        geom = make_valid(geom)  # a few source shapes cross themselves
        geom = geom.buffer(0) if geom.geom_type == "GeometryCollection" else geom
        # Smooth away piers, harbour walls and thin slivers (about 20 m) that
        # show up as spikes on a board zoomed in on a 2 km² country like Monaco
        d = 0.0002
        geom = geom.buffer(d).buffer(-2 * d).buffer(d)
        if geom.is_empty:
            continue
        rows.append({"ISO_A2_EH": a2, "geometry": geom})
    out = gpd.GeoDataFrame(rows, crs="EPSG:4326").dissolve(by="ISO_A2_EH", as_index=False)
    out.to_file(OUT, driver="GeoJSON", COORDINATE_PRECISION=5)
    print(f"Wrote {len(out)} outlines to {OUT}: {', '.join(sorted(out['ISO_A2_EH']))}")


if __name__ == "__main__":
    main(sys.argv[1])
