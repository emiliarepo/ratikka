# Central Simonkatu / Asematunneli joint private QA

This is a loopback-only visual/physical test of two previously separate
Central pilots on the same city and runtime, not deployment or a claim
that all the real Metro entrances are finished. The starting client was
`1bd0a40`; Simonkatu came from `e0f6c45` and Asematunneli K from
`6ff08c6`. The split improves the ordinary Explore route into and out
of Central without running one recreated station per door.

- D is two real street leaves sharing one vestibule/contact, requiring
  the existing F and Sokos physical link. It is not the old inside-Forum
  menu pin. Preserve D's owner check for exact `b784838` and its
  neighbor `b831677`.
- K has its own street pavilion and physically reaches A's upper
  north balcony; the small A wall aperture opens only with the real K
  door. It is not the unimplemented lower east bank.
- Standard Central A, B, O, E, S, F stay active with the existing
  Koivusaari, Lauttasaari and Hakaniemi pilots. L, J, D's lift and other
  unverified connections are not activated by these changes.

Use the existing exact archived 16-station city, not an unversioned
fallback or production deploy. Its marker SHA-256 is
`94502ad0b5e020614a641bb619455f70d4bdb2a607d143bacd3e9e990abdbfe7`.
The local HTML is unchanged from the test archive; the loopback test
overlay serves newly compiled client JS and reads the archived city bytes.

```sh
# $ORIGIN is an HTTP loopback origin for the verified 16-station archive.
run_walk() {
  python qa/metro_street_threshold.py "$ORIGIN" --preview --simonkatu \
    --central-east-k --joint --all-stations --require-depth --require-state \
    --width 1320 --door "$1" --waypoints "$2"
}
run_walk n296044102 qa/central-simonkatu-west-waypoints.json
run_walk n315285956 qa/central-asematunneli-k-waypoints.json
run_walk n4642650077 qa/central-simonkatu-north-waypoints.json
python qa/metro_central_cross_exit.py "$ORIGIN" --extended-central
```

These are real Explore selection and arrow/WASD input, not direct pose
updates or isolated collision probes. The cross-exit check also verifies
the live registry and shared model membership before walking to the real
platform and out by a different door. None of these commands covers Safari,
touch controls, every linked Metro station, all architectural detail, or
accessibility lifts.

## Combined receipt

The 1320px Chromium/Metal route suite passed on the same source
(`0ed4ad2`) and same archive. Each entered from the actual street and
reached the existing platform floor at −22 m:

| Route | Measured waypoints | Biggest doorway step | Nearby street draws |
| --- | ---: | ---: | ---: |
| D West → platform → D West | 57 | 3.667 cm | 500 |
| K → platform → K | 39 | 3.734 cm | 500 |
| D North → platform → D North | 59 | 3.676 cm | 487 |
| A → platform → real B outer pavement | 23 | 3.768 cm | 500 |

All four retained the original surface separation state. No crossing
changed yaw or pitch, cleared main-frame depth, or suppressed all
street actors in the sampled draws; no Shader Error/page error was
observed. The final walk also verified all 16 expected **portal IDs**
(not station count), the shared D and Sokos groups, separate K and D
groups, and absence of the unqualified L/J/lift records.

Build and strict typecheck passed, along with 60 focused checks using
the exact archived D/F/Sokos/Kaivotalo owner tiles (no skips). This
checks the combined functional links; D's exterior is not independently
photo-qualified and the underground finishes still read as approximate.
No city bytes, public files or deployments changed.
