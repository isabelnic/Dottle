#!/bin/sh
# Downloads Natural Earth's detailed (1:10m) country maps, used by main.py.
# They are too big to keep in git (~20 MB), so fetch them once with this script.
# Source: https://www.naturalearthdata.com/ (mirrored on GitHub by nvkelso)
set -e
cd "$(dirname "$0")"
BASE=https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/10m_cultural
for layer in ne_10m_admin_0_countries ne_10m_admin_0_map_units; do
  for ext in shp shx dbf prj cpg; do
    echo "Downloading $layer.$ext"
    curl -sfLO "$BASE/$layer.$ext"
  done
done
