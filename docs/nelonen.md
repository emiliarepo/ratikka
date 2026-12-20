# Lines 4 and 10

The central network includes both lines and their shared western approaches. See [the crossing checks](#two-levels-on-the-western-routes) for the full build.

Use the matched HSL service week of 14 December 2026 and the kaari OSM and Helsinki YLRE caches. Call `nelonen.routes(service)` with the full matched dictionary, apply `correct` once during Alignment construction, merge `PLATFORMS` and update turns in place. Keep the 23 original arrivals on 4-1. Its extra H0421 call belongs to the 193 m Merisotilaantori connector after H0417. All four turns continue forward. The Korppaanmäki curve is faired across the source cut with up to 65 mm of lateral adjustment toward the mapped bend to clear the platform and crossing.

The 66 boarding edges include 32 shared registrations. New rows identify the OSM way where available and a municipal part for location or width. Usable lengths and widths are estimates from those maps and crossing setbacks. H0148 is particularly tight. Check the first and last doors and platform ramp from the passenger and walking cameras.

Use CONTROLS in the joint N2000 solver. They replace water voids and tie mapped upper roads to the banks. The steep dry streets on Katajanokka and in southern Helsinki still need the shared grade limits. Run prepare after kanava and ylitys and before railhead protection. Those modules own Kanavakatu and Baana. The four added slabs carry Paciuksenkatu and Korppaanmäentie over water and the upper tracks over the Paciuksenkatu path and Tilkanvierto road. The lower floors interpolate portal samples. Deck thicknesses and retaining walls are estimates.

Run `python3 -m pytest -q tests/test_nelonen.py` with the matched sources. Checks cover handoffs, the service week, source placement, crossings, track conflicts, body clearance and all ten jambs of the five Valmet doors at each of 82 calls. The full city adds the checks below.

## Two levels on the western routes

For each of the four crossings, intersect upper maintenance polygons with the deck in its own local frame before cutting the lower street. Use only the listed upper YLRE records, since a median and a cycle lane can occupy the same map coordinates at different heights. Keep the two separate pedestrian and cycle asphalt materials through rendering. Run `nelonen.approaches(city)` after the nearby ground passes and before preparing the final surface index. The lower polygons are scoped to short buffers around w385796113 and w16732727.

- On Paciuksenkatu the terrain had placed the route below the water plane. The dry path now follows the tunnel at about +0.45 m N2000, with its two surveyed strips s537808 and s537809 carried out to the banks. This adjustment is local to the dry approach.
- At Tilkanvierto connect both mouths of w1103647933 to street grade. Keep the footways and advisory cycle lanes under the tram alignment. Immediately east, Helsinki’s [Tilkanvierto planning report, page 8](https://www.hel.fi/static/public/hela/Kaupunkisuunnittelulautakunta/Suomi/Paatos/2013/Ksv_2013-12-10_Kslk_34_Pk/A2A2B6B4-031F-4176-9287-21DA9E17F556/Ruskeasuo_ja_Laakso_Tilkanvierron_senioritalon_ase.pdf#page=8) describes an elevated link between the buildings. Municipal shell b794033, RATU 65226, used to reach the street across all five routes. Preserve its +18.70 m roof and infer a +14.85 m soffit and three support footprints from the outline. The space mask and pedestrian collision now use those supports. A survey change that moves a road against a support requires review.

Run `python3 -m pytest -q tests/test_northwest.py` without city data. After a full build, run `node --test tests/approaches.test.mjs` to walk eight upper paths and seven lower passages both ways at 15 and 60 Hz. Run `python3 qa/northwest.py` for repeatable cab, window and street views including [Ilmalantori](ysi.md). Inspect the nearest kerb seams and sloping shoulders as well as the cross sections.

## Local graduation on geometry20

The drive selector and Explore map showed “4 Merisotilaantori – Munkkiniemi”
and “10 Tarkk´ampujankatu – Pikku Huopalahti” without Beta badges.
These are the public destinations. The timetable uses Saunalahdentie
and Korppaanmäki as the terminal stops.

Use geometry20 with paths `4d35b6e8b6aa`, traffic `69341ed46836` and the
matched service week of 14 December 2026. Run from the repository root.

```sh
node qa/service_acceptance.mjs web/city 4 10
for mode in list origin transfer; do
  node qa/service_acceptance.mjs web/city 4 10 --"$mode"
done
node qa/service_acceptance.mjs web/city 4 --connector
node qa/line-6-access.mjs web/city 4-0 4-1 10-0 10-1
node --test tests/approaches.test.mjs tests/linjat.test.mjs tests/traffic-rejoin.test.mjs
.venv/bin/python qa/corridor_review.py --keys 4-0 4-1 10-0 10-1
.venv/bin/python qa/northwest.py
for hz in 15 60; do
  node qa/flow_sweep.mjs --hz="$hz" \
    --case=4-0,0,11:13,0,21,board --case=4-1,0,11:08,0,22,board \
    --case=10-0,0,11:13,0,17,board --case=10-1,0,11:12,0,17,board
done
```

Monday and Saturday rides passed all 324 scheduled calls at 15 and
60 Hz. All 16 origins, 16 transfers and four empty connector runs passed.
At H0403 the correct tram's doors were only 17% open on the first sample.
The transfer check now waits for that vehicle to become boardable within
the scheduled dwell. It still fails if the doors miss departure.

On Monday’s 11:12 inbound Line 10, cyclists 12002343 and 12002344 on
way 1268239388 exchanged priority every tick. The tram finished its run,
but the pair exceeded the 45-second road loop limit at both rates.
The controller now keeps the lease holder first when two isolated
cyclists have room to move toward each other off the tracks. Both pass
the bend without contact in the regression. All eight Monday road
replays above finished without a persistent loop.

The Metal client rendered all 82 calls, including the connector, and
177 bend, grade and deck locations at both rates. Compare cab, window,
walking and side-street views. The deck checks include both ends, the
midpoint and 20 m beyond each end. The lower passages at Paciuksenkatu
and Tilkanvierto remained open. The steep shoulders beside the portals
still look angular.

The network scan used the client height decoder for the public tiles.
It found no failures or missing spans. Inspect the 15 distant terrain
warnings at Johanneksenkirkko, Ylioppilastalo and Kuusitie after the
next bake. No broken track was visible there. Generic door probes
missed H0143, H0148, H0144 and H0140 on Line 10. The five actual Valmet
and X34 doors reached the correct platform at every call. Both ramp
walks and same-door returns passed, including the tight H0148 curve.
Line 4 also passed with the X54.
