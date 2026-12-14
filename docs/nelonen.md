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
