# Line 12 contact wire and mast clearance

Local build, 13 December 2026. The owner reported poles standing in the road and incomplete junctions. This pass covers support placement, including the track and street geometry at junctions. Missing roads, markings and path connections still require a street audit.

## Reproduction

Run a city bake, or run `python -m compiler.contact` on an existing complete local bake with its matching OSM and Helsinki source cache. The latter rewrites only the local `web/city/paths.rc`. Run `python -m pytest -q -s tests/test_contact.py` with the Node dependencies installed. No aerial tiles, reference game, network request or traffic graph is needed to compile. The directed traffic check runs when a local `traffic.rc` is available.

The additive RC v1 field `contact` supplies stable nominal station IDs, outbound and return chainages in metres, a median flag where appropriate and the final local XYZ bases. Each span owns both directions. An empty base list is a central street suspension. A null chainage means the two streets have separated. The legacy `supports` offsets are retained for older clients. The new view draws running wire alone on stale bundles until the city is refreshed.

## What was measured

Replaying the previous placement loop on the 0044851 city produced 180 bases. The conservative checks flagged 132, counting only the first rejection per base.

| Reason | Bases |
| --- | ---: |
| Mapped road or road reservation | 91 |
| Compiled moving vehicle lane | 15 |
| Cycle strip or cycle path | 12 |
| Main track sweep or turnout buffer | 6 |
| Bridge edge clearance | 4 |
| Boarding island | 2 |
| Zebra or crossing | 2 |

Road reservations include YLRE *Ajorata, muu*, including some grass pavers in dedicated tram reservations. These counts describe exclusion tests. They do not imply 132 vehicle collisions. The previous Merihaansilta offsets reached past the deck and into cycle space. H0871, H0883, crossings n4678706986 and n6048874490, and the w1354191065 crossover were also affected.

The local replacement has 225 suspension sites and 209 bases. There are 51 median sites, 96 side cantilevers, 31 paired spans and 47 street suspensions. All bases passed. Longest measured spacing was 50.00 m outbound and 50.02 m inbound against a 52 m test limit. The longest paired cross-span measured 39.72 m rounded up. Both orders of the X54 sections were sampled every 0.25 m through the driving routes and turnback with a 1.25 m half-width and 0.18 m base radius. Minimum body-to-base gaps were 0.1365 m outbound and 0.1370 m inbound at Pitkäsilta, above the 0.10 m regression threshold. These are game geometry checks, not engineering tolerances.

## Assumptions and outstanding checks

- The compiler uses the finished tile roads, pointwork, zebra orientation, obstacles, ground triangles, platform sweeps, Helsinki street polygons and OSM widths. Road and cycle edges have a 0.35 m centre buffer, vehicle paths 1.55 m and platform edges 0.40 m. The optional directed graph check includes junction connectors and uses centre distances of 1.35 m for cars, 1.60 m for buses and 0.75 m for cycles. It does not simulate full bus corner swing.
- Main centrelines and sampled 8.8 m chords have a 1.56 m exclusion. Tile-split auxiliary tracks get 2.25 m to allow for curves. Only line 12 and its operational turnback have a solved vehicle sweep. Wire follows both routes and the Yliskylä diagonal. Unused sidings do not gain service.
- Bridge sections use the compiled deck axis, widths, levels and bands. Underlying ground streets are excluded from that level. On Pitkäsilta w34140075 the optional cycle graph extends onto both footways. Two median supports at 8 and 30 m from the southern end leave a longer span northward. The north bank and central street façade anchors remain approximate.
- No `railway=catenary_mast` nodes were found within 30 m of the outbound line in the cached Helsinki PBF. Generic power poles and masts lack corroboration. All locations are inferred. Sidewalk walking width, physical pole collision for pedestrians, wire tension, individual tree crowns and façade attachments need further inspection.

## Repeatable views

Use the Metal stock harness from the project root. For the two extra camera tuples run the following in the project Python environment.

```sh
PYTHONPATH=qa python - merideck road granite <<'PY'
import stock
stock.CONFIG.update({
    'merideck': (1830,37,-7.2,3.8,-13,-1,2.6,58,15.1),
    'road': (5730,40,13,7.5,-15,0,2.2,58,15.3)
})
stock.main()
PY
```

At Merihaansilta the arm now reaches across both tracks from the paved edge. The red cycle strip stays clear. The side mast still narrows the pavement. On the Laajasalo curve the foreground base sits in the green separator beside the road. At Pitkäsilta the median pole is close to the car and occludes part of the destination display from this oblique view. These are stationary renders. Low-frame-rate driving and in-motion visual review remain separate checks.
