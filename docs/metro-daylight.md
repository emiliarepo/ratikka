# Ruoholahti to Kalasatama

Local compiler handoff, 15 December 2026. This optional pack extends the [six-stop study](metro-east.md) onto the two [Junatie viaducts](metrosilta.md) through [REDI](redi.md). No shared bake, runtime, installation or release changes. The unmodified scene obstructs the tunnel mouths and leaves gaps beside the side platforms.

## Reproduce

Use the OSM and HSL hashes in [central.json](../sources/metro/central.json) and a prepared northern city. The local paths.rc SHA-256 was `baa222724f6d58a02ee1d2a4e0e3bda9d93386326e0b9c02fc81d395195f01c2`. Inputs and rights follow [the source inventory](sources.md) and [the viaduct evidence](metrosilta.md). The [additional IDs](../sources/metro/daylight.json) come from the same extract, © OpenStreetMap contributors, ODbL. Elevations are local scenery estimates in the N2000 frame. No engineering survey of the railheads was available.

```sh
.venv/bin/python -m compiler.metro
.venv/bin/python -m compiler.metro --extended
.venv/bin/python -m compiler.metro --east
.venv/bin/python -m compiler.metro --daylight
.venv/bin/python -m compiler.metro_survey
.venv/bin/python -m pytest -q tests/test_metro{,_extension,_east,_daylight}.py tests/test_metrosilta.py
```

Check skips. The diagnostic reports only distances, grades and service counts. The local seven-stop gzip at `.local/metro-daylight/metro.rc` measured 196,675 bytes with SHA-256 `92d905be780ea3cb73f9f3de3489bf6ddfae3863e192d8c0aad2d48e0d2d16fb`. The tests pin the three previous hashes.

## Reading the pack

Version 1 adds two inclusive chainage intervals in metres on each direction. Draw the bore only on `bore`. The cut, viaducts and covered REDI station use existing rail scenery on `surface`. Both intervals share one exact rail sample. The speed changes there from 70 to 80 km/h going east and back to 70 going west.

| Direction | bore | surface | Mouth x, y, z | Kalasatama s | Sörnäinen leg |
| --- | --- | --- | --- | ---: | ---: |
| E (0) | 0…4980.39074 | 4980.39074…5947.99656 | 1145.975, 7.28, −2139.23414 | 5595.997 | 1146.927 |
| W (1) | 968.40227…5920.67573 | 0…968.40227 | 1147.786, 3.03, −2149.69186 | 352.000 | 1180.582 |

HSL parent 1000107 is Kalasatama / Fiskehamnen. M1 and M2 relations include these connected ways in travel order.

| Direction | Bore, cut, spans and station | Platform and stop node | Code and HSL ID | 60 / 120 s legs |
| --- | --- | --- | --- | --- |
| E | w35744552, w15454691, w18382716, w35467085, w35467086 | w1069671585, n5401742767 | H0027 / 1100601 | 470 / 1449 |
| W | w18382894, w18382890, w18382714, w18380572, w122595259 | w1069671584, n5401742768 | H0026 / 1100602 | 203 / 1716 |

All 1,919 dated through trips each way preserve published stamps. Applying the [client calculation](../src/metro/service.ts) independently with the 70 km/h lower bound on speed limits, 1.2 m/s² and 12 s dwell gives minimum intervals of 88 and 89 s. Fitting outward from index 3 left at least 120 s between departures. No client run was made.

## REDI handoff

Both calls open on the right. Index `station.platforms` and `entrance.landings` by direction. The singular fields alias the east deck and landing. Never connect these decks by walking across the tracks. Corners follow the existing station frame, west south first, then east south, east north and west north. The stop nodes on the two axes lie near opposite ends. Centre the 88.22 m M300 at u=−13 on the 128 m slab so all 48 jambs have an 80 mm horizontal gap.

- Both walkable decks span u=−75…50. E spans v=−10.42…−5.47 and W spans −22.55…−17.63. Raise the existing +13.25 m slab to +13.30 for the M300 floor and extend its edge by 350 mm E and 320 mm W. Keep furniture and glazing clear of walking paths.
- The two level 0 A doors n1110673069 and n1721173720 use the public ends of w95841047 and w159206278 outside the pavilion collider at (1727, 3.66, −1963) and (1725, 3.72, −1957). Both transfer to the level 2 door longitudes of n12618371533 and n12618371547, inset to deck centres at (1719.803, 13.30, −1955.202) and (1722.62, 13.30, −1967.017). No interior paths or lifts are asserted. C and D are level 3, excluded from street entry.
- Remove the recessed black end planes of the western mouths. The packed terrain crosses the M300 3.5…2.5 m behind the eastbound mouth and 3…2.5 m behind the westbound mouth. Clip the ramp locally inside each opening, allowing for terrain triangles. In the viaduct frame the origin is (1146.88050, −2144.46300), tangent (0.985335, 0.170633), centres ±5.306687. Check the last 6 m inside the bores.

## Bounds and measurements

The new climb uses 24 m grade transitions at both ends and peaks below 3.182%. The complete bore checks retain 190 m minimum radius and 10 m opposing separation. A 3.2% cap applies everywhere except the existing north cut w18380572. Its mouth to bearing distance is 196.13416 m, with elevations +3.030 to +9.51989. Even a constant slope requires 3.30890%. Any smooth fit below 3.2% would have to move the endpoints by at least 0.2136 m in total, before allowing for end tangents. No measured uncertainty authorizes that change. Keeping the original scenery gives a source peak of 3.81752% and packed peak of 3.81790%. The exception is bounded to the first 196.14 m outward from the W mouth and capped at 3.82%. Only W chainages 780.32430…910.37863 exceed 3.2%.

The diagnostic samples every 0.5 m. Maximum plan offsets from packed scenery were 31.3 mm E and 19.2 mm W, with vertical error under 1.6 mm at equal distance. Nine samples across the body width found railheads at least 0.416 m E and 0.388 m W above outdoor terrain. In the last 600 m of bore excluding the portal transition, terrain exceeded the 3.7 m train roof by at least 2.116 m E and 6.501 m W. The portal soffit at 4.48 m and REDI ceiling at 17.55 m or above leave nominal clearances of 0.78 and 1.65 m.

Sweeping 22.11 by 3.2 m car rectangles on the client’s ±7.85 m bogie chord yielded at least 0.256 m between opposing bodies, 0.032 m to the E deck and 0.045 m to the W deck. These are sampled plan clearances. For the integrated door, camera and transfer checks, see the [client replay](metro-client-replay.md).

## Local west portal check

The last argument of `new CityView(scene, meta, paths, horizon, weather, quality, mobile, true)` opens both Sörnäinen mouths for the daylight pack. Use the default for street play and older packs. The host supplies the bore and its rails up to the shared sample. The viaduct takes over at that sample. The Kulosaaren cap stays closed.

The west approach's first section locates both openings. The concrete returns run 6 m into the bank, with 1.94 m clear on either side of each axis and 4.48 m overhead. The terrain material clips fragments inside the lining, leaving the surface above the roof and the packed walking data intact. Tiles `5_-12` and `6_-12` retain the 1 m terrain grid while loaded in this mode. The 2 and 4 m grids otherwise interpolate the south bank across the eastbound track beyond the portal. This adds terrain triangles at a distance. Building and vegetation detail follow normal selection.

Run `npm run build && node --test tests/metrosilta.test.mjs tests/ilma.test.mjs` with the northern city installed. Check that the packed bridge tests ran. The ray checks cover the closed fallback, both open passages, the floor, returns, soffit and the far portal.

For the local headless check, the street stage used the daylight flag and the existing bore section builder for the last 130 m inward on each track. Both M300s followed the seven-stop pack. Inspect cab, right-hand seat and roof views at −14, −5, −3, 0, 5 and 14 m relative to each mouth in travel order. At 12 m/s the 36 views matched between 15 and 60 Hz. The forward views showed continuous tracks without a cap or ground intrusion. The right window faces the nearby wall through the narrow section. This fixture used street lighting. In the [integrated replay](metro.md#reproduce-the-checks), 730 moving views matched across both simulation rates with cab and saloon lighting active.

Street controls used clear summer at 13:00, both directions of line 12 at 300 m, walking near (1142, −2121), and an overview from (1167, 15, −2141) towards (1146, 8, −2144) at both rates.
