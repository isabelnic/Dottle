'''
        --countries-file path to a GeoJSON/Shapefile of country polygons
	•	--countries-iso2-field (defaults to common ISO_A2)
	•	--use-polygons to turn Mode B on
	•	--bg (transparent or white)
	•	--frame to draw a border rectangle stroke (useful if bg is transparent)

 ##Run without polygons (your current behaviour)
 python main.py -d cities.json -o images --bg white

 ##Run with Mode B polygons (this is how public/svgs is built)
  ./country-shape/download_10m.sh        # once: fetches the detailed Natural Earth maps
  python main.py -d cities.json -o public/svgs \
  --use-polygons \
  --countries-file country-shape/ne_10m_admin_0_countries.shp country-shape/ne_10m_admin_0_map_units.shp \
  --bg transparent --frame
  python check_outlines.py public/svgs    # lists any country still missing an outline

    Notes:
  --bg transparent keeps the SVG clean for React.
  --frame draws a subtle border so players still see the “board” boundary.
  where the geojson file comes from: https://www.naturalearthdata.com/downloads/110m-cultural-vectors/
  “Admin 0 – Countries” (110m resolution)"

'''


import json

from city_filter import pick_cities
import argparse
import math
from pathlib import Path

# New imports for polygons
try:
    import geopandas as gpd
except ImportError:
    gpd = None

try:
    from shapely.geometry import box
except ImportError:
    box = None


def clamp(x, lo, hi):
    return max(lo, min(hi, x))


def safe_float(x):
    try:
        return float(x)
    except Exception:
        return None


def safe_int(x):
    try:
        return int(x)
    except Exception:
        return None


def lonlat_to_xy(lon, lat, bbox, size):
    min_lon, max_lon, min_lat, max_lat = bbox
    x = (lon - min_lon) / (max_lon - min_lon) * size
    y = (max_lat - lat) / (max_lat - min_lat) * size
    return x, y


# How much each board used to be stretched (filled in by make_country_svg,
# handy for checking which countries were most distorted)
STRETCH = {}


def keep_true_proportions(bbox):
    """
    Grow the shorter side of the frame so the board keeps the country's real
    shape instead of being stretched to fill the square.

    A degree of longitude gets shorter away from the equator (by cos(latitude)),
    so widths are measured in "equator degrees" before comparing them to heights.
    """
    min_lon, max_lon, min_lat, max_lat = bbox
    k = max(math.cos(math.radians((min_lat + max_lat) / 2)), 0.05)
    width = (max_lon - min_lon) * k
    height = max_lat - min_lat
    if width > height:
        mid = (min_lat + max_lat) / 2
        min_lat, max_lat = mid - width / 2, mid + width / 2
    else:
        mid = (min_lon + max_lon) / 2
        min_lon, max_lon = mid - height / k / 2, mid + height / k / 2
    return (min_lon, max_lon, min_lat, max_lat)


def compute_bbox(lons, lats, padding_frac):
    min_lon = min(lons)
    max_lon = max(lons)
    min_lat = min(lats)
    max_lat = max(lats)

    lon_span = max(max_lon - min_lon, 1e-9)
    lat_span = max(max_lat - min_lat, 1e-9)

    pad_lon = lon_span * padding_frac
    pad_lat = lat_span * padding_frac

    return (min_lon - pad_lon, max_lon + pad_lon, min_lat - pad_lat, max_lat + pad_lat)


def normalize_pops(pops, use_log=False, log_eps=1.0):
    if not pops:
        return []
    if use_log:
        vals = [math.log(p + log_eps) for p in pops]
    else:
        vals = pops[:]
    m = max(vals)
    if m <= 0:
        return [0.0 for _ in vals]
    return [v / m for v in vals]


def radius_from_norm(norm, r_min, r_max):
    norm = clamp(norm, 0.0, 1.0)
    return r_min + (r_max - r_min) * math.sqrt(norm)


def svg_header(size, bg="transparent", frame=False, frame_color="#DDDDDD", frame_width=2):
    parts = [
        f'<svg xmlns="http://www.w3.org/2000/svg" '
        f'width="{size}" height="{size}" viewBox="0 0 {size} {size}">\n'
    ]

    if bg == "white":
        parts.append('  <rect width="100%" height="100%" fill="white"/>\n')

    if frame:
        # Draw a border rectangle to show the "boarder" even if bg is transparent
        inset = frame_width / 2
        parts.append(
            f'  <rect x="{inset}" y="{inset}" width="{size-frame_width}" height="{size-frame_width}" '
            f'fill="none" stroke="{frame_color}" stroke-width="{frame_width}"/>\n'
        )

    return "".join(parts)


def svg_scale_bar(bbox, size):
    """
    A scale bar in the bottom-left corner (hidden until the game reveals it).
    It measures left-to-right distance across the middle of the board.
    """
    min_lon, max_lon, min_lat, max_lat = bbox
    mid_lat = math.radians((min_lat + max_lat) / 2)
    km_per_px = (max_lon - min_lon) * 111.32 * max(math.cos(mid_lat), 0.01) / size

    # Pick a round length (1, 2 or 5 x 10^n km) about a fifth of the board wide
    target_km = km_per_px * size / 5
    magnitude = 10 ** math.floor(math.log10(target_km))
    length_km = min((m * magnitude for m in (1, 2, 5, 10)), key=lambda v: abs(v - target_km))
    length_px = length_km / km_per_px
    label = f"{length_km:,.0f} km" if length_km >= 1 else f"{length_km * 1000:,.0f} m"

    x0, y0 = 16, size - 18
    x1 = x0 + length_px
    return (
        f'  <g id="scalebar" font-family="system-ui, sans-serif" font-size="16" fill="#333333">\n'
        f'    <rect x="{x0 - 6}" y="{y0 - 26}" width="{length_px + 12:.1f}" height="36" rx="4" fill="white" fill-opacity="0.8"/>\n'
        f'    <path d="M {x0} {y0 - 6} V {y0} H {x1:.1f} V {y0 - 6}" fill="none" stroke="#333333" stroke-width="2"/>\n'
        f'    <text x="{x0}" y="{y0 - 10}">{label}</text>\n'
        f'  </g>\n'
    )


def svg_circle(x, y, r, fill="#111111", opacity=0.6):
    # Semi-transparent so overlapping cities stay visible
    return f'  <circle cx="{x:.2f}" cy="{y:.2f}" r="{r:.2f}" fill="{fill}" fill-opacity="{opacity}"/>\n'


def svg_crown(x, y, r):
    # The capital is drawn as a crown emoji, about as wide as its dot would be
    font_size = max(2.2 * r, 22)
    return (f'  <text x="{x:.2f}" y="{y:.2f}" font-size="{font_size:.1f}" '
            f'text-anchor="middle" dominant-baseline="central">\U0001F451</text>\n')


def svg_footer():
    return "</svg>\n"


def group_top_cities(rows, top_n, require_positive_population=True):
    countries = {}
    for row in rows:
        cc = row.get("country_code")
        if not cc:
            continue

        coords = row.get("coordinates") or {}
        lon = safe_float(coords.get("lon"))
        lat = safe_float(coords.get("lat"))
        pop = safe_int(row.get("population"))

        if lon is None or lat is None:
            continue
        if pop is None:
            continue
        if require_positive_population and pop <= 0:
            continue

        name = row.get("name") or row.get("ascii_name") or row.get("geoname_id") or "unknown"
        country_name = row.get("cou_name_en") or cc

        countries.setdefault(cc, {"country_name": country_name, "cities": []})
        countries[cc]["cities"].append(
            {"name": name, "lon": lon, "lat": lat, "population": pop,
             "feature_code": row.get("feature_code")}
        )

    top = {}
    insufficient = {}
    for cc, block in countries.items():
        cities = block["cities"]
        cities.sort(key=lambda d: d["population"], reverse=True)
        chosen = pick_cities(cc, cities, top_n)
        top[cc] = {"country_name": block["country_name"], "cities": chosen}
        if len(chosen) < top_n:
            insufficient[cc] = len(chosen)

    return top, insufficient



def load_mainland_bboxes(countries_files, iso2_field: str):
    """
    countries_files: one or more polygon files. If a code appears in several,
    the first file wins, so later files only fill in places the first one lacks
    (e.g. ne_10m_admin_0_map_units adds Réunion, Martinique, Svalbard...).

    Returns:
      bboxes: { "FI": (min_lon, max_lon, min_lat, max_lat), ... }  (mainland only)
      geoms:  { "FI": shapely (Multi)Polygon, the whole country, ... }
    Mode B: the board is framed on the largest polygon by area (the mainland).
    """
    if gpd is None:
        raise ImportError(
            "geopandas is not installed. Install with: pip install geopandas shapely pyproj"
        )

    bboxes = {}
    geoms = {}
    for countries_file in countries_files:
        _load_one_polygon_file(Path(countries_file), iso2_field, bboxes, geoms)
    return bboxes, geoms


def _load_one_polygon_file(countries_file: Path, iso2_field: str, bboxes: dict, geoms: dict):
    gdf = gpd.read_file(countries_file)

    if iso2_field not in gdf.columns:
        raise ValueError(
            f"iso2 field '{iso2_field}' not found in countries file. "
            f"Available columns include: {list(gdf.columns)[:30]}"
        )

    # Ensure in WGS84 lon/lat for bounds extraction
    if gdf.crs is None:
        gdf = gdf.set_crs("EPSG:4326")
    else:
        gdf = gdf.to_crs("EPSG:4326")

    # For choosing largest polygon by area, compute area in equal-area CRS
    gdf_area = gdf.to_crs("EPSG:6933")

    for idx, row in gdf.iterrows():
        iso2 = row[iso2_field]
        # Natural Earth uses "-99" (and codes like "CN-TW") when there is no plain ISO2 code
        if not iso2 or len(str(iso2)) != 2 or str(iso2) in bboxes:
            continue

        geom = row.geometry
        geom_area = gdf_area.loc[idx].geometry

        if geom is None:
            continue

        if geom.geom_type == "MultiPolygon":
            polys = list(geom.geoms)
            polys_area = list(geom_area.geoms)
            if not polys:
                continue
            areas = [p.area for p in polys_area]
            k = max(range(len(areas)), key=lambda i: areas[i])
            geom_mainland = polys[k]
        elif geom.geom_type == "Polygon":
            geom_mainland = geom
        else:
            try:
                geom_mainland = geom.convex_hull
            except Exception:
                continue

        minx, miny, maxx, maxy = geom_mainland.bounds
        iso2 = str(iso2)

        bboxes[iso2] = (minx, maxx, miny, maxy)
        geoms[iso2] = geom


def _ring_to_path_lonlat(coords):
    if not coords:
        return ""
    parts = [f"M {coords[0][0]} {coords[0][1]}"]
    for x, y in coords[1:]:
        parts.append(f"L {x} {y}")
    parts.append("Z")
    return " ".join(parts)


def polygon_to_lonlat_paths(geom):
    # Exterior rings only. (Holes can be added later if you want.)
    polys = list(geom.geoms) if hasattr(geom, "geoms") else [geom]
    return [
        _ring_to_path_lonlat(list(p.exterior.coords))
        for p in polys
        if p.geom_type == "Polygon" and not p.is_empty
    ]


def lonlat_path_to_pixel_path(path_lonlat, bbox, size):
    toks = path_lonlat.split()
    out = []
    i = 0
    while i < len(toks):
        cmd = toks[i]
        if cmd in ("M", "L"):
            lon = float(toks[i + 1])
            lat = float(toks[i + 2])
            x, y = lonlat_to_xy(lon, lat, bbox, size)
            out.extend([cmd, f"{x:.2f}", f"{y:.2f}"])
            i += 3
        else:
            # e.g. Z
            out.append(cmd)
            i += 1
    return " ".join(out)




def shift_west_hemisphere_east(geom):
    """Move every polygon that lies west of 0° longitude east by 360°."""
    from shapely.affinity import translate
    from shapely.geometry import MultiPolygon

    polys = list(geom.geoms) if hasattr(geom, "geoms") else [geom]
    moved = [translate(p, xoff=360) if p.bounds[2] < 0 else p for p in polys]
    return MultiPolygon(moved)


def snap_cities_onto_land(cities, geom, max_snap_deg=0.005):
    """
    Natural Earth's shapes for tiny places are rough: Vatican City's city point is
    14 m outside its outline and Gibraltar's is 400 m out. Move any city that is
    less than about 500 m outside the outline onto its nearest edge, so no dot or
    crown looks like it is outside the country or in the sea.
    """
    from shapely.geometry import Point
    from shapely.ops import nearest_points

    snapped = []
    for c in cities:
        p = Point(c["lon"], c["lat"])
        if not geom.contains(p) and geom.distance(p) < max_snap_deg:
            # Land on the nearest edge, then step a little way inland (at most
            # ~300 m, or a quarter of the way to the middle for tiny places)
            q = nearest_points(geom, p)[0]
            mid = geom.representative_point()
            step = min(0.25, 0.003 / max(q.distance(mid), 1e-12))
            c = dict(c, lon=q.x + (mid.x - q.x) * step, lat=q.y + (mid.y - q.y) * step)
        snapped.append(c)
    return snapped


def widen_frame_for_cities(mainland_bbox, cities, far_factor=5.0):
    """
    The board is framed on the country's largest island, but some top cities are
    on other islands (Copenhagen, Jakarta, Davao, Gaza...). Those used to be pushed
    to the edge of the board. Widen the frame so every city sits where it really is.

    For scattered island nations (Kiribati, Maldives, Tuvalu...) the cities can be
    hundreds of "mainlands" away; there the mainland is meaningless, so frame on the
    cities alone, as before.
    """
    min_lon, max_lon, min_lat, max_lat = mainland_bbox
    lon_span = max(max_lon - min_lon, 1e-9)
    lat_span = max(max_lat - min_lat, 1e-9)

    def distance_in_spans(c):
        dx = max(min_lon - c["lon"], c["lon"] - max_lon, 0) / lon_span
        dy = max(min_lat - c["lat"], c["lat"] - max_lat, 0) / lat_span
        return max(dx, dy)

    lons = [c["lon"] for c in cities]
    lats = [c["lat"] for c in cities]
    if any(distance_in_spans(c) > far_factor for c in cities):
        return None  # frame on the cities only

    return (min(min_lon, *lons), max(max_lon, *lons), min(min_lat, *lats), max(max_lat, *lats))


def ensure_min_span(bbox, min_span_deg):
    """
    Used when a board is framed on its cities alone: never zoom in further than
    min_span_deg (about 3 km at 0.03°), so a one-city board (Pitcairn) shows the
    island around it instead of a zero-size frame.
    """
    min_lon, max_lon, min_lat, max_lat = bbox
    if max_lon - min_lon < min_span_deg:
        mid = (min_lon + max_lon) / 2
        min_lon, max_lon = mid - min_span_deg / 2, mid + min_span_deg / 2
    if max_lat - min_lat < min_span_deg:
        mid = (min_lat + max_lat) / 2
        min_lat, max_lat = mid - min_span_deg / 2, mid + min_span_deg / 2
    return (min_lon, max_lon, min_lat, max_lat)


def make_country_svg(country_code, cities, out_path, size, padding_frac, r_min, r_max, use_log,
                     bbox_override=None, outline_geom=None, outline_opacity=0.0,
                     bg="transparent", frame=False, min_span_deg=0.03):
    lons = [c["lon"] for c in cities]
    lats = [c["lat"] for c in cities]
    pops = [float(c["population"]) for c in cities]

    if bbox_override is None:
        bbox = compute_bbox(lons, lats, padding_frac)
        bbox = ensure_min_span(bbox, min_span_deg)
    else:
        # bbox_override is (min_lon, max_lon, min_lat, max_lat) then apply padding
        min_lon, max_lon, min_lat, max_lat = bbox_override
        lon_span = max(max_lon - min_lon, 1e-9)
        lat_span = max(max_lat - min_lat, 1e-9)
        pad_lon = lon_span * padding_frac
        pad_lat = lat_span * padding_frac
        bbox = (min_lon - pad_lon, max_lon + pad_lon, min_lat - pad_lat, max_lat + pad_lat)

    min_lon, max_lon, min_lat, max_lat = bbox
    k = max(math.cos(math.radians((min_lat + max_lat) / 2)), 0.05)
    ratio = (max_lon - min_lon) * k / max(max_lat - min_lat, 1e-9)
    STRETCH[country_code] = max(ratio, 1 / ratio)
    bbox = keep_true_proportions(bbox)

    norms = normalize_pops(pops, use_log=use_log)
    pieces = [svg_header(size, bg=bg, frame=frame)]

    # ----- OUTLINE LAYER (hidden by default) -----
    if outline_geom is not None:
        # Draw every island that falls on the board, not just the mainland
        min_lon, max_lon, min_lat, max_lat = bbox
        outline_geom = outline_geom.intersection(box(min_lon, min_lat, max_lon, max_lat))
        # Drop detail smaller than about half a pixel to keep the files small
        tolerance = max(max_lon - min_lon, max_lat - min_lat) / size / 2
        outline_geom = outline_geom.simplify(tolerance, preserve_topology=False)
    if outline_geom is not None and not outline_geom.is_empty:
        lonlat_paths = polygon_to_lonlat_paths(outline_geom)
        px_paths = [lonlat_path_to_pixel_path(p, bbox, size) for p in lonlat_paths]

        pieces.append(f'  <g id="outline" opacity="{outline_opacity}">\n')
        for d in px_paths:
            pieces.append(f'    <path d="{d}" fill="none" stroke="#777777" stroke-width="2"/>\n')
        pieces.append("  </g>\n")

    # ----- DOTS LAYER -----
    pieces.append('  <g id="dots">\n')

    # Small dots first, big last; the capital's crown goes on top of everything
    order = sorted(range(len(cities)), key=lambda i: (bool(cities[i].get("capital")), norms[i]))
    for i in order:
        c = cities[i]
        x, y = lonlat_to_xy(c["lon"], c["lat"], bbox, size)
        r = radius_from_norm(norms[i], r_min, r_max)

        if c.get("capital"):
            half = max(2.2 * r, 22) / 2
            x = clamp(x, half, size - half)
            y = clamp(y, half, size - half)
            pieces.append("    " + svg_crown(x, y, r))
        else:
            x = clamp(x, r, size - r)
            y = clamp(y, r, size - r)
            pieces.append("    " + svg_circle(x, y, r))

    pieces.append("  </g>\n")
    pieces.append(svg_scale_bar(bbox, size))
    pieces.append(svg_footer())
    out_path.write_text("".join(pieces), encoding="utf-8")

    # pieces = [svg_header(size, bg=bg, frame=frame)]

    # # draw small first, big last so big sits on top
    # order = sorted(range(len(cities)), key=lambda i: norms[i])
    # for i in order:
    #     c = cities[i]
    #     x, y = lonlat_to_xy(c["lon"], c["lat"], bbox, size)
    #     r = radius_from_norm(norms[i], r_min, r_max)

    #     # keep fully on canvas
    #     x = clamp(x, r, size - r)
    #     y = clamp(y, r, size - r)

    #     pieces.append(svg_circle(x, y, r))

    # pieces.append(svg_footer())
    # out_path.write_text("".join(pieces), encoding="utf-8")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--data-file", "-d", required=True, help="Path to JSON file")
    parser.add_argument("--out-dir", "-o", default="images", help="Output directory for SVGs")
    parser.add_argument("--top-n", type=int, default=10, help="Top N cities per country")
    parser.add_argument("--size", type=int, default=512, help="SVG width and height in pixels")
    parser.add_argument("--padding-frac", type=float, default=0.10, help="Padding around extent")
    parser.add_argument("--r-min", type=float, default=2.0, help="Minimum dot radius in px")
    parser.add_argument("--r-max", type=float, default=26.0, help="Maximum dot radius in px")
    parser.add_argument("--use-log", action="store_true", help="Log-scale population before normalising")
    parser.add_argument("--allow-zero-pop", action="store_true", help="Keep cities with population <= 0")

    # New polygon options
    parser.add_argument("--use-polygons", action="store_true",
                        help="Use country polygons for extents (Mode B: mainland only)")
    parser.add_argument("--countries-file", type=str, nargs="+", default=None,
                        help="One or more countries GeoJSON/Shapefiles (Natural Earth admin-0 works well). "
                             "Earlier files win; later ones fill gaps.")
    parser.add_argument("--countries-iso2-field", type=str, default="ISO_A2_EH",
                        help="Column name in polygons file that stores ISO2 codes. Natural Earth's "
                             "ISO_A2_EH has real codes for France, Norway, Kosovo and Taiwan; ISO_A2 does not.")

    # New background/frame options
    parser.add_argument("--bg", choices=["transparent", "white"], default="transparent",
                        help="SVG background fill")
    parser.add_argument("--frame", action="store_true",
                        help="Draw a border rectangle stroke as a visible frame")

    args = parser.parse_args()

    data_path = Path(args.data_file)
    out_dir = Path(args.out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)

    rows = json.loads(data_path.read_text(encoding="utf-8"))
    if not isinstance(rows, list):
        raise ValueError("Expected JSON top level to be a list of city records")

    top, insufficient = group_top_cities(
        rows,
        top_n=args.top_n,
        require_positive_population=not args.allow_zero_pop,
    )

    if insufficient:
        print("Countries with fewer than top-n cities after filtering:")
        for cc, n in sorted(insufficient.items(), key=lambda x: x[0]):
            print(f"{cc}: {n}")

    # mainland_bboxes = None
    # if args.use_polygons:
    #     if args.countries_file is None:
    #         raise ValueError("--use-polygons requires --countries-file")
    #     mainland_bboxes = load_mainland_bboxes(Path(args.countries_file), args.countries_iso2_field)
    mainland_bboxes = None
    mainland_geoms = None
    if args.use_polygons:
        if args.countries_file is None:
            raise ValueError("--use-polygons requires --countries-file")
        mainland_bboxes, mainland_geoms = load_mainland_bboxes(args.countries_file, args.countries_iso2_field)

    missing_poly = []

    for cc, block in top.items():
        cities = block["cities"]
        if not cities:
            continue

        country_name = block["country_name"] or cc

        # sanitize filename (spaces → underscores, remove weird chars)
        safe_name = "".join(
            ch if ch.isalnum() or ch in (" ", "_") else "_"
            for ch in country_name
        ).strip().replace(" ", "_")

        bbox_override = None
        outline_geom = None
        if mainland_geoms is not None:
            outline_geom = mainland_geoms.get(cc)

        # Countries whose cities straddle the 180° line (Kiribati) would otherwise
        # be stretched across the whole world: move the western half east by 360°.
        crosses_dateline = max(c["lon"] for c in cities) - min(c["lon"] for c in cities) > 180
        if crosses_dateline:
            cities = [dict(c, lon=c["lon"] + 360 if c["lon"] < 0 else c["lon"]) for c in cities]
            if outline_geom is not None:
                outline_geom = shift_west_hemisphere_east(outline_geom)

        if outline_geom is not None:
            cities = snap_cities_onto_land(cities, outline_geom)

        if mainland_bboxes is not None:
            bbox_override = mainland_bboxes.get(cc)
            if bbox_override is not None and crosses_dateline and bbox_override[1] < 0:
                bbox_override = (bbox_override[0] + 360, bbox_override[1] + 360,
                                 bbox_override[2], bbox_override[3])
            if bbox_override is None:
                missing_poly.append(cc)
            else:
                bbox_override = widen_frame_for_cities(bbox_override, cities)

        out_path = out_dir / f"{safe_name}.svg"

        make_country_svg(
            country_code=cc,
            cities=cities,
            out_path=out_path,
            size=args.size,
            padding_frac=args.padding_frac,
            r_min=args.r_min,
            r_max=args.r_max,
            use_log=args.use_log,
            bbox_override=bbox_override,
            outline_geom=outline_geom,     # <-- pass it here
            outline_opacity=0.0,           # hidden by default
            bg=args.bg,
            frame=args.frame,
        )

    if missing_poly:
        missing_poly = sorted(set(missing_poly))
        print(f"Warning: No polygon found for {len(missing_poly)} ISO2 codes. "
              f"These used city-bbox instead. Examples: {missing_poly[:15]}")

    print(f"Wrote SVGs to {out_dir.resolve()}")


if __name__ == "__main__":
    main()