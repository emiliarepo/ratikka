# Tram tracks

Read this before changing track positions, grades, pointwork, platforms, overhead wire or line 15 structures. How trams run on them is in [service](service.md).

## From map to rails

1. `compiler/sources/rails/extract.py` reads tracks from the pinned OSM file. Only shared node IDs connect tracks. A geometric crossing never adds a link.
2. `compiler/sources/rails/match.py` walks each HSL shape along connected running rail inside a 22 m corridor. A failed match falls back to the smoothed HSL shape for the whole route, and the tests reject any such fallback.
3. [`track_joints.py`](../compiler/track_joints.py) smooths isolated bends in the matched path.
4. [`rail.py`](../compiler/rail.py) fits one horizontal and vertical alignment that every other layer uses.
5. [`pointwork.py`](../compiler/pointwork.py) builds the switches and the unused branches around the running tracks.
6. [`sharing.py`](../compiler/sharing.py) records where two services run on the same physical rail.

Files in `.local/sources/rails/` are in EPSG:3879 metres and have no heights. The first line to claim a stretch owns it. Keep earlier lines first in the build order, because a later line's slightly different sampling can fail the platform fit.

`paths.sharing` maps distances between lines on common rail. It says nothing about safe headway or conflicting moves. A large difference in height between two profiles breaks sharing on purpose, so reconcile heights upstream.

## Grades

- Fit steep sections towards 4.9% and reject a solve above 5.05%. The packed check allows 5.1%.
- Helsinginkatu east of the railway is the exception, because it climbs 6.3% in both surveys. There the fit allows 7% and the packed check 7.2%. The climb begins with a hollow of 160 m radius at the end of the railway bridge. Allowing 7% everywhere would put the stop at Ilmalantori on a 7% slope.
- Short stretches are steeper. [Helsinki’s 2021 one-metre terrain model](../compiler/sources/helsinki/fetch.py) rises from 11.619 to 11.979 m over five metres along line 1 towards Linnanmäki. The samples use bilinear interpolation at local (−380.507, −1768.135) and (−375.708, −1769.540). That is 7.2% on the street. The client pose check uses the same hill boundary and packed limit as the network check.
- Track heights come from terrain, street plans and bridge profiles. No surveyed railheads were available, so every height is an estimate, and even more so under decks and in tunnels.
- Control rows in the per-line modules (`korkeus.py`, `seiska.py`, `nelonen.py`, `vallila.py`, `koirasaaret.py` and others) tie the fit to a street or bridge. Their sources are in [landmark evidence](track-evidence.md).
- A slope across a seam or bridge end must stay continuous. The approaches at Hämeentie tie into the deck over three metres because a 20 mm recess at the abutment once lowered the rail ends.

## Checks after a bake

```sh
node qa/network.mjs web/city
node qa/ajot.mjs web/city
RATIKKA_POINTWORK_CITY=web/city .venv/bin/python -m pytest -q -s tests/test_pointwork.py
```

The network gate walks every direction in `paths.rc`, including the leads, and fails on:

- ground or deck less than 13 mm below the rail datum, or a support gap over 150 mm
- water or missing terrain without a deck
- less than 3.6 m of free height, or a building inside the car body
- a stop where none of the five doors can reach the platform

Warnings do not fail the run but need a look. The gate does not test moving traffic, wires, custom landmarks or walking.

Every unmatched rail head within 25 m of a line must meet its neighbour within a millimetre. `node qa/headways.mjs web --strict` sweeps the ride itself for jumps in direction, curvature and body position.

## Speeds

[`speeds.py`](../compiler/speeds.py) keeps the evidence for each limit in [`compiler/sources/speeds/review.json`](../compiler/sources/speeds/review.json).

- [Helsinki's Kruunusillat FAQ](https://kruunusillat.hel.fi/hanketietoa/usein-kysytyt-kysymykset/) gives 60 km/h on Kruunuvuorensilta and an average of 22 along the corridor. The two bridge tracks [576084801](https://www.openstreetmap.org/way/576084801/history) and [1024835263](https://www.openstreetmap.org/way/1024835263/history) carry the same figure from [one July 2026 edit](https://www.openstreetmap.org/changeset/185924418). Use 60 only as an upper bound there.
- [The trial notice](https://kaupunkiliikenne.fi/uutisartikkelit/raitiotien-koeajot-alkavat-kruunuvuorensillalla/) speaks of 70 km/h in tests. That is not an operating limit.
- [HSL](https://www.hsl.fi/en/hsl/kruunusillat) estimates about 20 minutes for Yliskylä–Hakaniemi. Keep the real timetable for running charts.
- [The 2016 Kruunuvuori plan](https://www.hel.fi/static/public/hela/Kaupunkisuunnittelulautakunta/Suomi/Paatos/2016/Ksv_2016-04-19_Kslk_13_Pk/9514478F-1E93-4609-A9D2-A7FDB04D3C24/Kruunuvuoren_liikennesuunnitelma_.html) and [Kaupunkiliikenne §2.5](https://kaupunkiliikenne.fi/2-5-raitiotien-nopeus-ja-nakematarkastelut/) tie trams to the street limit in mixed traffic. No lane was matched to a restriction, so road limits are not used.
- Mapped 10 and 55 km/h values on [1354190253](https://www.openstreetmap.org/way/1354190253/history) and [1315670053](https://www.openstreetmap.org/way/1315670053/history) date from [January 2025](https://www.openstreetmap.org/changeset/161749362), before [testing in Laajasalo](https://www.hsl.fi/hsl/uutiset/uutinen/2025/08/raitiovaunujen-koeajot-alkavat-laajasalossa). The [June 2024 edit](https://www.openstreetmap.org/changeset/152453111) with [1290636998](https://www.openstreetmap.org/way/1290636998/history) does not say which limits came from signs. Keep these for diagnosis only.
- Only three mapped railway signal nodes were found, [253917436](https://www.openstreetmap.org/node/253917436), [4053300195](https://www.openstreetmap.org/node/4053300195) and [4053300196](https://www.openstreetmap.org/node/4053300196), and none lies on a line. That does not prove there are no boards in the street.

Do not place a speed board at every split in an OSM way. A board needs dated imagery or an operator record of its face, side and direction. The drawings are in [Traficom 59914/03.04.03.00/2026, attachment 17](https://www.finlex.fi/api/media/authority-regulation/1152713/media/Liite%2017%20Merkkiryhm%C3%A4%20R.pdf?typeDiscriminator=traficom-transport-rail) (SHA-256 `487c689e812b99bdb45eb2362a834c93b84892836e1cbb275e1b85af780eac79`), pages 12, 24–25, 31 and 38.

## Platforms and boarding

- Platforms come from OSM platform ways and municipal strips. Where a way is shorter than the door span, the length or width is an estimate from the stop position and nearby crossings. The per-line tables in `kolmonen.py`, `laiturit.py`, `vitolaiturit.py`, `nelonen.py` and `ysi.py` say which.
- Face offset is 1.35 m from the rail centre. The whole body needs at least 1.255 m.
- Shared boarding points must agree within 25 mm between lines.
- Stops narrower than 2 m get one shaft between the doorways, and below 1.40 m none. H0813 is only 25.40 m long, so its ramps overlap the outer doors. This is a gameplay fit, not an accessibility survey.
- H0606, H0611, H0860, H0861 and H0870 have mapped faces that disagree with the rail or are very narrow. Review the source before fitting furniture there.
- H0254, H0814 and H0816 use a provisional 30 m of pavement. H0446 uses 30 m, and Tahitinkatu 35 m without a surveyed outline.

The X54 also runs on 4 and 5. Lines keep their Valmet positions. The remaining tight places are the 0.8 m ramp at Tahitinkatu, a lamp in the wider pavement, the Valmet sweep at H0408, H0413, H0417, H0420 and H0425, and the line 10 ramps at H0140, H0143 and H0148. Repeat the clearance checks with each city bake.

## Trees beside the tracks

The compiler keeps a trunk 3.05 m from the middle of a tram track, but a crown is often wider. [`track_trees.py`](../scripts/track_trees.py) runs last on the finished stage, where the lines of trams, Metro and trains are known. It compares the drawn shape of every tree and bush with the space of a passing vehicle: 1.7 m to each side for trams and 1.75 m for trains and the Metro, and only at the height of the vehicle. The first remedy that gives room wins:

1. It moves up to 2 m on soft ground. A tree in paving never moves.
2. A birch, linden, maple or oak takes the shape of a pruned street tree, which starts at about 35% of the height and is a third slimmer. These are the `street` kinds in [`trees.ts`](../src/town/flora/trees.ts).
3. It gets smaller: a surveyed tree down to 67% of its height, one that the compiler planted down to 45%.
4. It goes, but only if it would still reach in with 0.3 m less room.

All others stay exactly where they are. `scripts/track_trees.py STAGE --count` lists the places by line and changes nothing. `compiler/crowns.json` holds how far each kind reaches at each height, and `tests/flora-variety.test.mts` compares it with the drawn trees.

In the published city of December 2026 the pass changes 1,770 plants: 766 beside trams, 676 beside trains and 328 beside the Metro. Of the 801 surveyed trees among them, 30 get smaller and 4 go.

## Overhead wire

[`contact.py`](../compiler/contact.py) places line 12 supports and [`contactnet.py`](../compiler/contactnet.py) the others. Supports keep clear of roads, lanes, cycle paths, crossings, platforms, bridge edges and the swept car. Spans are at most 52 m. OSM has no mast nodes near line 12, so every mast, bridge and tunnel position is an estimate, and façade anchors are not surveyed. Missing terrain never justifies a mast. A row without a base is a suspended span.

## Rail finish

[`src/town/track/groove/index.ts`](../src/town/track/groove/index.ts) shades the rails inside a 199 mm footprint, with the inner faces 1,000 mm apart. It changes no geometry. In photographs a rail is darker than the granite beside it. Wheels keep only a line of 12 to 22 mm of the 49 mm head bright: one line of trams leaves it thin, and three or four widen it. Beside it the steel is dull, and rust starts at the edges. The sides and the groove are brown, with sand in the groove and leaves in autumn. In the wet and at night only the thin line shines. Its light is pale, without the blue of the sky. `INK` holds all these colours. Phones keep a paler rail with a band of 26 to 34 mm, as they draw it a few pixels wide. Slivers of paving can show between the strips at a very low angle.

Junctions and bridges take the same steel from `railFinish`, so never give a rail a plain colour of its own. `railHead` draws one rail of a junction and narrows the head of a blade. `BRANCH` and `BLADE` in [`points/index.ts`](../src/town/track/points/index.ts) say how much they are used: a branch without a line, such as a siding or the yard of a depot, is brown all over, and a blade lies in the way of every tram. On bridges the shoulders beside the rail collect snow, and the steel between them wears as in the street. On High and Ultra the bright line wavers by a few millimetres and has soft edges. In winter grey slush lies in the groove and crumbs of snow beside the rail. Never lay an even strip of snow along a rail: from the cab it looks like chrome.

## Line 15

Line 15 is compiled by the `jokeri*.py` modules and is in the 32-direction network. The profile pins the HSL and OSM input hashes, and stops if either changes.

- **Stops.** 34 calls each way. Only Keilaniemi boards on the left. Many outlines are too rough to use, so faces are redrawn parallel to the rail. H0744 and H0745 at Huopalahti have open ways under the railway and use estimated 45 × 3 m rectangles. H0740 has a 38 m design span and H0711 is clipped at the buffer.
- **Grades.** Peak 5.0%. Bridges, tunnels and underpasses are listed as ranges along each direction. Heights inside structures are interpolated.
- **Bridges.** Nine groups each way. Slab depth and approach blends are estimates, and no piers stand on unverified lower routes. The five short cycle passages other than Postipuunkäytävä use one mapped and four estimated 14 m roofs.
- **Tunnels.** Patterimäki is about 370 m and Huopalahti 355 m. Side clearance 3.45 m, ceiling 7.1 m and slab 0.65 m are design values. The wire is 5.5 m above rail. Within 60 m of a platform, where a mapped path crosses a wall with level ground on both sides, `jokeri_exits.py` opens the wall 4 m wide and 3 m high.
- **Turnbacks.** At Keilaniemi and Itäkeskus the switches come from the map, since GTFS gives none. Project each switch sample onto both tracks and blend their heights. A straight line between the ends once cut through the ground.
- **Limits.** The last 240.69 m of w1303065069 towards Itäkeskus use 45 km/h, the limit of both adjoining ways.

Open places are five Espoo approaches, Oulunkylä, Harjannetie and the Päärata ends. They are listed in [#697](https://github.com/emiliarepo/ratikka/issues/697).

`python qa/corridor_review.py` reviews the whole line with pictures, and `node qa/jokeri_boarding.mjs web/city` tests the doors. `python qa/jokeri_exits.py web/city` walks from both Huopalahti platforms to the street.
