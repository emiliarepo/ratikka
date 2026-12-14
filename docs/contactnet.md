# Contact wire on lines 12, 13 and 11

Local solver and matched-route fixture, 14 December 2026. Lines 13 and 11 use one overhead installation per physical track. Acceptance requires continuous contact, inherited spans on shared tracks, separation at crossings and clear bases against the final city and tram sweeps. Full northern tiles, traffic, deck details and a journey in both directions still need verification.

## Integration

The compiler calls `compile_contact` with the installed road and track geometry. The network extension is in `compiler/contactnet.py` and the renderer source is [`src/contact/index.ts`](../src/contact/index.ts) and builds to `web/contact/index.js`.

The existing assignment `paths['contact'] = compile_contact(paths, clearance)` still returns the line 12 list. With extra routes it also sets `paths['contactNetwork']` before packing. Supply complete outbound and return pairs, metre-sampled XYZ, all platform polygons, tile keys, OSM ways and municipal streets for the whole region. A bridge may specify `track` to identify its station axis. Line 12 retains its compiled deck profile. Additional routes use the spatial exclusions from the 13 and 11-south overrides, bridge axes and crossing polygons. They receive no mast bases at excluded sites. A row without bases uses approximate transverse suspension. The 48 m cross-wires have no surveyed anchors and can extend beyond a bridge or through nearby walls.

- `shared[key]` lists [start, end, owner key, owner start, owner end] in route metres. Owner distances can decrease. Priority is 12, 13, 11, outbound before inbound. Each metre segment needs horizontal agreement within 0.12 m, vertical agreement within 0.35 m and absolute tangent dot product above 0.997. The browser joins the owner's rendered chord at the split. Parallel carriageways retain independent wires.
- `rows` contains only new supports. Each includes an ID, one or two [route key, metres] contacts, XYZ bases and optional median or suspended flags. The scheduler inherits existing sites, pairs opposing tracks on a normal and fills independent gaps. Maximum allowed spacing is 52 m. Extra bases use the same road, platform, terrain and all-route chord exclusions as line 12, with an additional 3 m separation from other bases.
- All bridge and tunnel positions are estimates. Check the finished Pasilansilta section, REDI, the Pasila loop and Nihti junctions before release. Missing terrain never authorizes a production mast.

## Reproduction

In the prepared local `.local/contactnet` directory run the following. The scratch fixture samples the matched EPSG:3879 routes, interpolates override heights, borrows line 12 heights on shared track and combines southern and northern street and OSM inventories. It substitutes rail height only for missing or inconsistent test terrain on extra routes. Its stop references are from the matched feed. It lacks northern platform solids, terrain and complete traffic. Keep this scratch file separate from the playable RC.

```sh
.venv/bin/python fixture.py
CONTACT_RC=fixture.rc .venv/bin/python -m pytest -qs tests/test_contactnet.py tests/test_contact.py
.venv/bin/python render.py
```

The last command uses software WebGL 2 and the actual contact meshes. The 960 × 540 camera looks from 13-0 at 195 m, lateral −8 m, height +8 m toward 230 m, height +4 m, vertical field 54°. Both wires follow the bend with one row of supports on each side. Fine messenger lines break into dots in the distance. The blue centrelines are guides. Ground, vehicles and buildings are absent.

After a complete city bake run `python -m pytest -qs tests/test_contact.py tests/test_contactnet.py` from the integration checkout without CONTACT_RC. This rechecks the placement against the current source inventory, the finished tiles and optional directed traffic including connectors. The [checked Node sweep](../tooling/web/contact/test.ts) emits to its existing path and accepts a separate file with `node web/contact/test.js path/to/paths.rc`. The standalone contact refresh uses the local compiler's default source loaders. Ensure these include the northern coverage before refreshing a combined bake.

## Scratch measurements

| Route | Shared wire (m) | Longest span (m) | Minimum body to base (m) |
| --- | ---: | ---: | ---: |
| 12-0 | 0 | 50.00 | 0.1365 |
| 12-1 | 64.99 | 50.02 | 0.1370 |
| 13-0 | 79.99 | 40.84 | 0.6937 |
| 13-1 | 120.99 | 46.92 | 0.4269 |
| 11-0 | 8527.84 | 40.84 | 0.1476 |
| 11-1 | 8503.81 | 46.92 | 0.1477 |

The sweep uses both section orders at 0.25 m intervals and requires more than 0.10 m clearance. The fixture added 218 sites with 234 bases. Of 34 baseless sites, 33 were structure exclusions. These are local geometry checks. No new line is playable from this patch alone.
