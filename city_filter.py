"""
Choosing which cities to show for a country. Shared by main.py (the SVG dots)
and make_manifest.py (the hints), so both always agree.

cities.json counts some places twice: a city and the districts inside it
(New York City plus Brooklyn, Queens and Manhattan; Vienna plus Favoriten...).
We leave those out so every dot is a separate city.
"""
import math

# GeoNames "PPLX" = a section of a populated place (a district or neighbourhood)
DISTRICT_FEATURE_CODES = {"PPLX"}

# Districts that GeoNames lists as ordinary places, and points with bad data.
# Keyed by ISO2 code -> names to leave out.
EXCLUDED_PLACES = {
    "US": {"Brooklyn", "Queens", "Manhattan", "The Bronx", "Staten Island"},  # New York City boroughs
    "MX": {"Iztapalapa", "Gustavo Adolfo Madero", "Álvaro Obregón", "Coyoacán",
           "Tlalpan", "Venustiano Carranza", "Cuauhtémoc", "Azcapotzalco"},  # Mexico City boroughs
    "HK": {"Victoria"},  # the old name for central Hong Kong Island, same place as "Hong Kong"
    "PH": {"Budta", "Malingao"},  # small villages given a whole province's population
    "GN": {"Camayenne"},  # a neighbourhood of Conakry listed with Conakry's population
    "LK": {"Pita Kotte"},  # same place as Sri Jayewardenepura Kotte
}

# Old or unusual spellings in cities.json -> the usual English name.
# Keyed by ISO2 code -> {name in the data: name to show}.
CITY_NAME_FIXES = {
    "MN": {"Ulan Bator": "Ulaanbaatar"},
    "MM": {"Nay Pyi Taw": "Naypyidaw"},
    "MV": {"Male": "Malé"},
    "PA": {"Panamá": "Panama City"},
}

# A smaller place this close to a bigger one is the same place listed twice
# (tiny countries like Liechtenstein have real towns 1.5 km apart, so keep it small)
DUPLICATE_DISTANCE_KM = 1.0


def distance_km(a, b):
    lat1, lon1, lat2, lon2 = map(math.radians, (a["lat"], a["lon"], b["lat"], b["lon"]))
    h = (math.sin((lat2 - lat1) / 2) ** 2
         + math.cos(lat1) * math.cos(lat2) * math.sin((lon2 - lon1) / 2) ** 2)
    return 2 * 6371 * math.asin(math.sqrt(min(1.0, h)))


def pick_cities(country_code, cities, top_n):
    """
    cities: dicts with name, lat, lon, population, feature_code.
    Returns the top_n biggest real cities, plus the capital if it isn't one of
    them, each with a "capital" flag.
    """
    excluded = EXCLUDED_PLACES.get(country_code, set())
    candidates = [c for c in cities
                  if c.get("feature_code") not in DISTRICT_FEATURE_CODES and c["name"] not in excluded]
    if not candidates:  # e.g. a city-state listed only by its districts
        candidates = list(cities)
    candidates.sort(key=lambda c: c["population"], reverse=True)

    def is_duplicate(c, kept):
        return any(distance_km(c, k) < DUPLICATE_DISTANCE_KM for k in kept)

    # The capital is checked first, so if it has a duplicate the capital is the one kept
    capital = next((c for c in candidates if c.get("feature_code") == "PPLC"), None)
    kept = [capital] if capital is not None else []
    others = 0
    for c in candidates:
        if others == top_n:
            break
        if c is capital or is_duplicate(c, kept):
            continue
        kept.append(c)
        others += 1

    # Top N by population, plus the capital if it didn't make the cut
    kept.sort(key=lambda c: c["population"], reverse=True)
    chosen = [dict(c, capital=c is capital) for c in kept[:top_n]]
    if capital is not None and not any(c["capital"] for c in chosen):
        chosen.append(dict(capital, capital=True))

    fixes = CITY_NAME_FIXES.get(country_code, {})
    for c in chosen:
        c["name"] = fixes.get(c["name"], c["name"])
    return chosen
