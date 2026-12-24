# A Geography guessing game

**Goal:** is to guess the name of the country

## How to play

- **Daily:** everyone gets the same country each day, and a new one starts for everyone at midnight UK time (GMT, or BST in summer). Your progress is saved in the browser, so a refresh doesn't lose it.
- **Practice:** a random country each round, with a Give up button and Next to start another.
- **Hard mode (Practice only):** also includes crown dependencies and overseas territories such as Bermuda, Jersey and Réunion. The daily puzzle and normal Practice only use independent countries.

You have 12 guesses. Each guess must be a country from the list, and each wrong one shows how far away it is and which way to go.

## Clues

To start, you see dots for the country's biggest cities (up to 10). Bigger dots mean bigger populations, and the capital is a 👑. Places with only one or two cities show their outline from the start.

Each wrong guess unlocks the next clue:

| Wrong guesses | Clue |
|---|---|
| 1 | A scale bar on the map |
| 2 | Populations of the top 3 cities |
| 3 | Elevations of the top 3 cities |
| 4 | The country's outline |
| 5 | Name of the 3rd biggest city |
| 6 | Name of the 2nd biggest city |
| 7 | Name of the biggest city |
| 8 | The flag |
| 12 | Out of guesses: the answer is shown |

## Running it

```
npm install
npm run dev
```

## Pie-Flaggle

A second game on the same site, at `/pie/` (code in `src/pie/`): guess the country from a pie chart of its flag's colours. It has its own daily puzzle, 8 guesses, and clues after 3, 5 and 7 wrong ones. The guess limit and clue timings are at the top of `src/pie/PieApp.jsx`.

`npm run build:pies` draws each flag in `public/pie/flags/` and counts its pixels by colour to make `public/pie/pies.json`. Colours under 0.5% aren't drawn but are listed beside the pie. It also groups the countries that share a pie, and players have to find every one of them (`sharedPies` in `src/pie/match.js`). The flags are the public domain Wikimedia Commons ones from [country-flags](https://github.com/hampusborgos/country-flags); see `public/pie/flags/SOURCE.txt`.

## Rebuilding the map data

The boards in `public/svgs/` are made from `cities.json` with Python. Neither the city data nor the Python packages are kept in the repo, so set them up first:

```
python3 -m venv venv && venv/bin/pip install -r requirements.txt && . venv/bin/activate
./download_cities.sh
./country-shape/download_10m.sh
```

Then rebuild:

```
python3 main.py -d cities.json -o public/svgs --use-polygons \
  --countries-file country-shape/osm_small_outlines.geojson country-shape/ne_10m_admin_0_countries.shp country-shape/ne_10m_admin_0_map_units.shp \
  --bg transparent --frame
python3 make_manifest.py -c cities.json -s public/svgs -o public/svgs/manifest.json --only-with-svg
python3 check_outlines.py public/svgs
python3 make_special_boards.py   # Easter Island and Wadiya boards for special days
python3 make_manifest.py -c cities.json -s public/svgs -o public/svgs/manifest.json --only-with-svg
```

Special days in the daily: Christmas Island on 25 December, Easter Island on Easter Sunday and Wadiya (the made-up country from *The Dictator*) on 1 April. They are set in `src/daily.js`.

Tiny places (under about 1,000 km², like Vatican City and Monaco) use OpenStreetMap outlines from `country-shape/osm_small_outlines.geojson`, because Natural Earth's are too rough at that size. `country-shape/build_osm_small.py` explains how to rebuild that file.

Country names and alternative names are in `country_names.py`, and the rules for which cities appear are in `city_filter.py`. Flags are from [flag-icons](https://github.com/lipis/flag-icons) (MIT). Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) (ODbL) and [Natural Earth](https://www.naturalearthdata.com/).

Inspired by my love for [this particular](https://worldle.teuteuf.fr/) version of the -le games.



