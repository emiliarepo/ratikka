#!/bin/sh
# Run client tests with the public cities, as City checks does:
#   sh qa/with_city.sh node --test tests/streaming.test.mjs
# Without these variables many tests skip themselves. See docs/city-checks.md.
set -eu
cd "$(dirname "$0")/.."
city=web/city
trunk=${RATIKKA_GEOMETRY_DIR:-.local/geometry20}
missing=
[ -f "$city/city.json" ] || missing="$city"
[ -f "$trunk/metro.rc" ] || missing="$missing $trunk"
if [ -n "$missing" ]; then
  echo "Not here:$(printf ' %s' $missing). docs/city-checks.md says how to get it." >&2
  exit 2
fi
export RATIKKA_GEOMETRY_DIR="$trunk" HAKANIEMI_PACK="$trunk/metro.rc"
for name in KIVEN_CITY KIVENLAHTI_CITY MATINKYLA_CITY UPHILL_CITY FLEET_CITY RATIKKA_CITY \
  RATIKKA_WALKER_CITY RATIKKA_MESSUKESKUS_CITY RATIKKA_JAAHALLI_CITY; do
  export "$name=$city"
done
export RATIKKA_JUNONKATU_WEB=web METRO_WEST_FILE=$city/matinkyla.json VUOSAARI_FILE=$city/vuosaari.json
export METRO_KIVENLAHTI_FILE=$city/kivenlahti.json METRO_KIVEN_FILE=$city/kivenlahti.json
exec "$@"
