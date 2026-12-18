# Rautatientori: continuous Sokos access pilot

This is a local test build, not a production change. Asema-aukio E
(`n1110731829`) and Mannerheimintie S (`n664317439`) retain separate
street thresholds but share one physical fork, stair and west gallery.
Walk through the gallery to O's balcony, then down the east-descending
west side bank to Kompassitaso and the original main descent. Neither
door uses an old hall selector or a camera reset.

The official [station plan](https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/metroasemat/rautatientori_1730x1180_7.11.2026.pdf)
establishes both exits. The public OSM paths establish the fork axes and
lower bends; game pavement and the actual packed balcony establish the
vertical endpoints. Intermediate heights are a fit, not a survey.
[The operator's 2025 building history](https://kaupunkiliikenne.fi/content/uploads/2026/01/RHS-Rautatientorin-metroasema_Arkbyroo2025_saavutettava_netti.pdf)
covers E/S on p. 74 and documents the lower corridor materials on p. 80.
[The City Museum's 2024 exterior photo](https://hkm.finna.fi/Record/hkm.755f9a0b-0d71-4d5d-9d0d-32ea2785b554)
supports the red wayfinding fascia and dark metal glazing at S. The
artwork is generated, not a copy of the photograph. Upper E and the
interior fork still need better visual references. The map's access
symbol is not a claim that a lift is modelled or usable.

Street edits only adapt the stream copy of the exact `b739911` source
shell in tile `-3_-1` (292 raw faces). The vestibule aperture preserves
above-lintel faces and neighboring buildings. The underside face at
4.25 m is clipped only where it intrudes into the lower stair and
corridor; the same face remains outside. Generated trim removal uses the
same bounded clip on the same building. The physical approach floor,
terrain aperture and already-functional public O remain independent.
No city archive or live bucket has been updated.

## Reproduce

Use the exact 16-station private city fixture plus locally built JS.
Its release digest is
`94502ad0b5e020614a641bb619455f70d4bdb2a607d143bacd3e9e990abdbfe7`.
Open on loopback with `?qa&central-street&central-kaivotalo&central-tram-island&central-sokos&koivusaari-street`.
The underlying fixture is explicitly not publishable.

```sh
python qa/metro_street_threshold.py "$LOCAL_ORIGIN" --preview --sokos --joint \
  --door n1110731829 --waypoints qa/central-sokos-e-waypoints.json \
  --require-depth --require-state --width 1320
python qa/metro_street_threshold.py "$LOCAL_ORIGIN" --preview --sokos --joint \
  --door n664317439 --waypoints qa/central-sokos-s-waypoints.json \
  --require-depth --require-state --width 1320 --width 390
python qa/metro_shared_station_scope.py "$LOCAL_ORIGIN" --sokos
```

Chromium keyboard checks completed 35 milestones per full round trip
from each measured street plane to the −22 m platform and out. Maximum
position step crossing a street seam was under 3.67 cm, with no change
in angle/pitch, depth clear, or suppression of surface actors. The 390 px
test was Chromium mobile emulation using a keyboard, not physical
phone, touch performance or Safari. A separate same-browser Central
then Koivusaari walk preserved station-specific contact and rendered
rooms; E and S shared exactly one component. The cosmetic follow-on
was visually checked in a short S route and excluded from collision.
The rest of Rautatientori's public network and any lifts remain
outside this pilot.
