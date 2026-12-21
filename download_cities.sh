#!/bin/sh
# Downloads cities.json (GeoNames cities with population > 1000, about 90 MB)
# from OpenDataSoft. Only needed to rebuild the boards; the game itself
# reads public/svgs/manifest.json.
set -e
cd "$(dirname "$0")"
curl -L -o cities.json \
  "https://public.opendatasoft.com/api/explore/v2.1/catalog/datasets/geonames-all-cities-with-a-population-1000/exports/json"
echo "Saved cities.json"
