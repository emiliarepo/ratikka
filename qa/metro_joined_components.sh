#!/usr/bin/env sh
# Layer 1: both sides/paths of each authored component and exact packed
# owners. Run in the isolated client checkout; the three fixture inputs
# are read-only. No browser, network, or deployment.
set -eu
if [ "$#" -ne 3 ]; then
  echo "Usage: sh qa/metro_joined_components.sh PRIVATE_PACK FORUM_STOCK_CITY ORDINARY_METRO_RC" >&2
  exit 64
fi
pack=$1
stock=$2
ordinary=$3
test -s "$pack/release.json"
test -s "$stock/REVISION"
test -s "$ordinary"
export RATIKKA_METRO_PRIVATE_PACK="$pack"
export RATIKKA_FORUM_PRIVATE_PACK="$pack"
export RATIKKA_KALA_ARCHIVE="$pack"
export RATIKKA_FORUM_CITY="$stock"
export UNIVERSITY_OPINTOPUTKI_CITY="$pack/city"
export RUOHOLAHTI_TILE="$pack/city/tiles/-10_3.rc"
export METRO_SIMONKATU_TILE="$pack/city/tiles/-3_0.rc"
export METRO_SOKOS_TILE="$pack/city/tiles/-3_-1.rc"
export METRO_ARCADE_TILE="$pack/city/tiles/-2_-1.rc"
export METRO_KEILA_TILE="$pack/city/tiles/-34_-4.rc"
export METRO_ITIS_A_CITY="$pack/city"
export METRO_AALTO_CITY="$pack/city"
export SIILI_CITY="$pack/city"
export LAUTTA_LIFT_CITY="$pack/city"
export HAKANIEMI_PACK="$pack/city/metro.rc"
export RATIKKA_KAMPPI_ARCHIVE="$pack"
export METRO_FILE="$ordinary"
npm run build
npm run typecheck
node --test \
  tests/metro-central-forum-d.test.mjs \
  tests/metro-central-forum-gh.test.mjs \
  tests/metro-forum-gh-street.test.mjs \
  tests/metro-simonkatu-street.test.mjs \
  tests/metro-central-asematunneli-east.test.mjs \
  tests/metro-central-railway-frontage.test.mjs \
  tests/metro-street-shader.test.mjs \
  tests/metro-central-street-runtime.test.mjs \
  tests/metro-street-shell-opening.test.mjs \
  tests/metro-ruoholahti-street.test.mjs \
  tests/metro-ruoholahti-lifts.test.mjs \
  tests/metro-hakaniemi-access.test.mjs \
  tests/metro-hakaniemi-north-fit.test.mjs \
  tests/metro-hakaniemi-b-street-lift.test.mjs \
  tests/metro-hakaniemi-deep-lifts.test.mjs \
  tests/metro-university-public.test.mjs \
  tests/metro-university-opintoputki.test.mjs \
  tests/metro-university-east.test.mjs \
  tests/metro-university-fennia.test.mjs \
  tests/metro-fennia-mouth-audit.test.mjs \
  tests/metro-koivusaari-street.test.mjs \
  tests/metro-lauttasaari-street.test.mjs \
  tests/metro-lauttasaari-lift-fit.test.mjs \
  tests/metro-lauttasaari-incline-joined.test.mjs \
  tests/metro-kalasatama-street-a.test.mjs \
  tests/metro-kalasatama-north.test.mjs \
  tests/metro-kalasatama-north-lift.test.mjs \
  tests/metro-keilaniemi.test.mjs \
  tests/metro-aalto-station.test.mjs \
  tests/metro-itis-a-approach.test.mjs \
  tests/metro-siilitie-native-a.test.mjs \
  tests/metro-siilitie-native-b.test.mjs \
  tests/metro-siilitie-joint-admission.test.mjs \
  tests/metro-siilitie-b-cabin-finish.test.mjs \
  tests/metro-itis-kala-lift-combination.test.mjs \
  tests/metro-kamppi-west.test.mjs \
  tests/metro-kamppi-east.test.mjs \
  tests/metro-kamppi-east-lift.test.mjs \
  tests/metro-kamppi-native-depth.test.mjs \
  tests/metro-kamppi-mouth-audit.test.mjs \
  tests/metro-extended-combination.test.mjs \
  tests/metro-djk-combination.test.mjs
node --test \
  tests/metro-journey.test.mjs tests/metro-manual-controls.test.mjs \
  tests/city-release.test.mjs tests/stride.test.mjs tests/walk-bob.test.mjs
