# Esterinportti and Kronqvistinkuja

The streets around western Tripla now meet the storefronts on the long slope. The bridge apron continues to the square, the headland retains its rock cut and Kronqvistinkuja passes underneath the upper crossing.

## Integration

Call `esteri.prepare(city)` directly after `pasilansilta.prepare(city)` in the bake. Rebuild paths and the affected city tiles together. The function skips editions without a station deck. It keeps the original rail alignment, uses the station frame and works in metres N2000. The additional pedestrian deck uses the existing secondary crossing mesh and walking lookup. There is no separate runtime terrain displacement. The existing Tripla batches include both the tunnel lining and retaining walls. The light callback accepts the numeric night factor sent by CityView as well as the object used by standalone fixtures.

## Sources and estimates

- City of Helsinki [Kantakartta](https://kartta.hel.fi/), CC BY 4.0, [survey inventory](../sources/pasila/maps.tsv) 13-0-5160, 5340 and 5520. Street marks around +21 to +25 m and the +27.3 m plaza constrain the west profile. The 24.7 m shopping base was above the street at the north end. The door apron uses the existing deck sill of +27.23 m.
- City of Helsinki YLRE normalized streets SHA-256 `4026571b8ddf6caef40017bc1582edc804f44b084ba8873552a608122b3347b1`. Registered streets and kerbs retain priority over the new station apron. The loop pavement follows the lower road where the upper walk was painted on terrain.
- © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL. North extract features SHA-256 `4c73bfb8dee37650ed2b30a6abda07d8c868b70f7970e26864666b60c85b7639`. West paths w734833795, w777648126, w930189446 and passage w736724245 locate the paved walk and entry. The recess ends at doors before internal stairs w1023657733. Cliff w1205962977 and rock w338700759 sit beside w930189449. Service ways w25950076 and w339028230 are tunnels linked by open w339028231 below w24284806 and w16276589.
- The upper path level +24.44 m and lower drive +20.05 to +20.19 m in the court are estimates from nearby terrain. Deck outline, soffit depth, stonework, slope profile, plant beds and shop detailing are approximations. The retaining toe preserves the rock cut. No interior, parking simulation or commercial assets are included.

## Local checks

Six tiles at i = −6, −5 and k = −18, −17, −16 were rebaked against the local northbound city. Grade checks reported zero gaps for both lines in both directions. The added geometry brings Tripla to 47,588 triangles in five batches. Run `node --test tests/{tripla,esteri,vaihto,crossings}.test.mjs` after baking and `.venv/bin/python -m pytest -q tests/test_pasilansilta.py`. Walking tests traverse the west sidewalk and the mapped lower loop both ways at 3 m/s with 15 and 60 Hz steps. They check the recessed entry, plaza, foot/cycle path and both upper approaches.

Integrated summer cloudy cab views at 1056 × 660 used 13-0 s5400 and 13-1 s570 at 13.5 and 23 h, with 15 and 60 Hz simulation steps. The suspended sill now meets a continuous run of lit shop windows. The cut has a stepped stone edge. Repeat walking views in the Tripla frame at (−267, −91.4) facing east at 23 h, (−262, 68) facing north and (−352, −232) facing north at 14 h. The tunnel opens to a paved court under the two connected upper paths.

The west forecourt connects directly to the bridge from u = −228 to −175. The rest of the northern drop remains blocked. Tests walk five points across this seam in both directions at 15 and 60 Hz. The service court still repeats some wall panels.
