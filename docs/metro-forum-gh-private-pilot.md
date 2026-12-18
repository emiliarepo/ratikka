# Forum G and Mannerheimintie H: private open-world pilot

D and F were already separate street accesses. This pilot adds both real
leaves of G's Forum glass corner, and H's covered stair across
Mannerheimintie. They feed the same west concourse and the already-existing
Sokos and Kompassitaso approaches. There is no station scene preload, separate
tram pool, generated replica of the street, game-time reset, added accessible
lift or outdoor I doorway. The lobby and H parapets are material fits, not
measured construction drawings.

The [HSL station map](https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/metroasemat/rautatientori_1730x1180_7.11.2026.pdf),
[City Museum's Forum building/photo record](https://hkm.finna.fi/Record/hkm.CB3B490A-472F-4401-AD4C-930A9C745DC4),
[2019 municipal connector photos](https://www.hel.fi/static/liitteet/kaupunkiymparisto/julkaisut/aineistot/aineistoja-13-19.pdf#page=28),
and [HSY's 2026 Mannerheimintie glass enclosure photo](https://julkaisu.hsy.fi/ilmanlaadun-mittausasemat-vuonna-2026/1.html)
are independent location and appearance checks. G west is OSM n256258041, G
east n316414443, and H is n256203377. H's monitoring end is closed; road
traffic and both adjacent protected buildings remain untouched. The exact
dated map tells us routes, not whether the commercial doors stay open all night.

One registered component owns all three new pins, with one narrow cut to
the hash-checked 555-face b739801 Forum ground corner. Packed upper surfaces,
neighboring storefronts, the original collision records, and the separate
H frontage stay intact. G's terrain cut includes only the glass vestibule
and the two belt lanes, avoiding the artificial turf that otherwise drew
through the authored floor. H's terrain cut follows only its stairwell.
Neither change moves a street track. No whole Forum building is replaced.

The integration lives behind the explicit loopback QA flags and requires
the full D–F–Sokos chain. The asset handler verifies the immutable private
city revision `94502ad0b5e020614a641bb619455f70d4bdb2a607d143bacd3e9e990abdbfe7`.
The app modules are a non-publishable local overlay on that archive: this
does **not** establish a release-bound artifact, production eligibility,
ordinary iPhone touch controls, accessibility, or a live operating-hours claim.

```sh
python qa/metro_street_threshold.py "$LOCAL_ORIGIN" --preview --forum-gh --joint \
  --door n256258041 --width 390 --require-depth --require-state \
  --waypoints qa/central-forum-g-west-waypoints.json
python qa/metro_street_threshold.py "$LOCAL_ORIGIN" --preview --forum-gh --joint \
  --door n316414443 --width 1320 --require-depth --require-state \
  --waypoints qa/central-forum-g-east-waypoints.json
python qa/metro_street_threshold.py "$LOCAL_ORIGIN" --preview --forum-gh --joint \
  --door n256203377 --width 1320 --require-depth --require-state \
  --waypoints qa/central-forum-h-waypoints.json
```

The browser driver uses the ordinary Explore selector, keyboard movement
and actual arrows. The read-only observer records the retained surface
state, the renderer's street actors near threshold, the camera, and any
unexpected main-frame depth clear. Planar locations are goals for keyboard
steering, not player-pose writes.

## Measured results

All 67 focused checks passed, including the two archived-city gates, plus
build and typecheck. The pack guard retained the original building and wall
identities outside the G cut. The cut removed 120.74 m², about 0.57%, of
b739801's triangulated rendered surface, not 0.57% of its floor area.

| Ordinary browser route | Width | Reached / returned | In / out crossing movement | Camera angle/pitch delta | Suppressed / observed street draws |
|---|---:|---|---|---|---|
| H → platform → H | 1320 | 55 waypoints, Y −22 m | 5.30 / 3.17 cm | 0 / 0 rad | 0 / 500 |
| G east → platform → G east | 1320 | 63 waypoints, Y −22 m | 3.67 / 2.73 cm | 0 / 0 rad | 0 / 500 |
| G west → platform → G west | 390 | 65 waypoints, Y −22 m | 3.67 / 3.04 cm | 0 / 0 rad | 0 / 417 |
| G east → H, under Mannerheimintie | 390 | Ordinary lower crossing, actual H exit | 3.67 / 2.32 cm | 0.032 / 0 rad max during keyboard input | 0 / 500 |

All four browser runs retained the original separation state and reported
zero main-frame depth clears and zero browser page/WebGL shader errors.
H's full round trip used the initial terrain clip against otherwise
identical walking geometry; the later H terrain-only tightening was present
in the confirmed narrow G-to-H exit run. That cross-exit also retained the
original road simulation, tram fleet and timetable objects while game time
advanced 68.15 s. This is continuity of the running city and its draw
groups, not a claim that one particular tram was visible in both frames.

```sh
python qa/metro_forum_gh_cross.py "$LOCAL_ORIGIN" --width 390
```

The initial G-west high-load replay also exposed a short-arrow harness
failure; the final fallback uses real key taps instead of changing camera
pose and the narrow replay above passed. Still private: no G/H cold
Continue check, physical touch test, or universal real-life door-hour,
lift or street/retail finish qualification. No live files were changed.
