# A Geography guessing game

**Goal:** is to guess the name of the country

## How to play

- **Daily:** everyone gets the same country each day, and a new one starts at midnight in your own time zone. Your progress is saved in the browser, so a refresh doesn't lose it.
- **Practice:** a random country each round, with a Skip button.
- **Hard mode:** also includes territories such as Bermuda, Greenland and Réunion. Normal games only use independent countries.

You have 12 guesses. Each guess must be a country from the list, and each wrong one shows how far away it is and which way to go.

## Clues

To start, you see dots for the country's biggest cities (up to 10). Bigger dots mean bigger populations, and the capital is a 👑. Places with only one or two cities show their outline from the start.

Each wrong guess can unlock another clue:

| Wrong guesses | Clue |
|---|---|
| 1 | A scale bar on the map |
| 2 | Populations of the top 3 cities |
| 4 | Elevations of the top 3 cities |
| 6 | The country's outline |
| 8 | Name of the 3rd biggest city |
| 9 | Name of the 2nd biggest city |
| 10 | Name of the biggest city |
| 11 | The flag |
| 12 | Out of guesses: the answer is shown |

## Running it

```
npm install
npm run dev
```

## Rebuilding the map data

The boards in `public/svgs/` are made from `cities.json` with Python (needs `geopandas`):

```
./country-shape/download_10m.sh
python3 main.py -d cities.json -o public/svgs --use-polygons \
  --countries-file country-shape/ne_10m_admin_0_countries.shp country-shape/ne_10m_admin_0_map_units.shp \
  --bg transparent --frame
python3 make_manifest.py -c cities.json -s public/svgs -o public/svgs/manifest.json --only-with-svg
python3 check_outlines.py public/svgs
```

Country names and alternative names are in `country_names.py`, and the rules for which cities appear are in `city_filter.py`. Flags are from [flag-icons](https://github.com/lipis/flag-icons) (MIT).

Inspired by my love for [this particular](https://worldle.teuteuf.fr/) version of the -le games.



