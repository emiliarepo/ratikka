# Bridges

Read this before changing a deck, pier, approach, railing or landing. The first part covers how bridges are built and checked. The [design references](#design-references) that follow give the dimensions and sources for the line 12 bridges.

## How they are built

| What | Where |
| --- | --- |
| The six line 12 spans, drawn | [`src/town/bridges/`](../src/town/bridges/index.ts) |
| Other road, foot and cycle bridges over water | [`compiler/crossings.py`](../compiler/crossings.py), [`src/town/bridges/raised/`](../src/town/bridges/raised/index.ts) |
| Line 12 deck profiles and approaches | [`compiler/decks.py`](../compiler/decks.py) |
| Overlapping and stacked secondary bridges | [`compiler/secondary.py`](../compiler/secondary.py) |
| Streets on the roof of a hall, which the map does not call a bridge | [`compiler/street_slabs.py`](../compiler/street_slabs.py) |
| Ferry and small piers | [`compiler/piers.py`](../compiler/piers.py) |

- Drawing and walking must use the same fitted records from `fitBridges`. The packed records hold only the outbound height, and a flat deck under it left up to 53 mm of error on the other track. Each track bed now follows its own rail 35 mm below the head.
- The centre line and kerbs can run straight while the slab rises. Sample the deck every half metre and keep changes of grade within 5 mm of that profile before packing centimetres. A preserved station tile keeps its ground markings and takes the raised markings of its new slabs.
- On line 12 the abutment is level even where the deck climbs. Keep the concrete at least 8 cm below the lowest strip over its full reach. At Palosaari the cycle path runs below the tracks. Check the joint from both directions.
- A mapped bridge outline wins. Without one, the width is estimated from the road class, tags and lanes, and flagged as an estimate.
- Every roadway of a mapped bridge gets its own slab when a gap lies between them. The builder once kept only the largest piece of a bridge and of each box, and cut off gentle curves. That left 680 m of main road without a deck, such as one carriageway of Lahdenväylä. The mapped ways are the measure: `python -m qa.ground_scan` lists bridges without a deck over a dip.
- Where Helsinki's class 17 survey covers a road bridge, [the height fit](../compiler/bridge_scan.py) uses the median of each eight-metre section. Returns more than 4.5 m from the original profile can belong to another storey. The fit solves the heights at the ends of the packed slabs together, including side ramps and shared landings. A tram on a deck fixes its height. An underpass keeps at least its required room or, if already tight, the room it had. A bank can follow the new deck over up to 15 m at the street or footpath grade limit. Where several ways share a deck, its banks stay at the original heights so that paths away from the centre line still meet it.
- On raised road bridges, each panel starts with an upright. A run ends with one too, unless the next panel supplies it at the same point.
- A station may build its own landing across a bridge edge. Register the walk in `STATION_LINKS` in [bridge_stairs.py](../compiler/bridge_stairs.py) with the centre line, width and height from the station model. Only its own way opens at that level. At Malmi the landing crosses 1.83 m of railing. Walk from the road back to the south stair as well as out to the road.
- When a second slab touches the side of a bridge, cut the railing at both limits of the shared edge. Check the opening and the drop beyond it, even on a bridge made of one piece. On Hakamäentie a 1.7 m junction once left 30 m unguarded.
- A deck must not close a way that is open. Three rules keep people moving. A path that crosses a street bridge on a square meets it at the height of the square, and no railing stands across it. A path on a street's bridge stays on the surveyed ground when the survey shows that bridge from above, as at the airport terminal. A tunnel roof reaches the slab beside it, whatever its slant. Compare a compiled area with the live map before it ships.
- A street over a path tunnel gets a slab when the survey shows a gap in it, and so does the next carriageway without one. A carriageway with a marked crossing and no gap stays on the ground, because a slab has neither the stripes nor the islands. The tunnel below then stays shut.
- Only the streets on a slab decide how high it is. A path beside the street can dip to another level, and once pulled Ring I down by 2 m over a track. After a change to the levels, run `qa/bridge_room.py` against the released city: it lists every bridge that leaves a train or a tram less room than before.
- A stair that already has treads from `bridge_stairs` keeps the ground below it. A stair on the ground beside a bridge starts at the height of the slab. `flights` in `scripts/under_decks.py` brings up a landing that leaves the side of a slab and leads to one stair, and lays the ground of the stair in one slope down to the path that goes on from its foot. It changes nothing where the slope would be too flat or too steep for a stair.
- A mapped train or Metro bridge can lack a deck record. For clearing the way below, allow 2.16 m to either side of the track and 1.45 m below the rails. Join neighbouring tracks up to 12 m apart. A recorded deck at rail height takes precedence. A street passing higher up does not carry the rails.
- Ground under a bridge stays separate from the deck. Never raise a bank or fill water to close a gap. Extend a supported deck to the mapped street nodes.
- A road or foot bridge over line 15 starts and ends on the ground of the street that goes on from it. It rises, and then lifts its ends, only when the trams need the room: 4.6 m from the rail to the slab. The contact wire dips below it. The ground is filled up to the end of the slab, because the survey smears the last metre into the cut. Bridges of trains and the metro keep the level of their own track. Lifting every bridge flat to a fixed height left steps of up to 8 m at the ends.
- A bridge with no end on the ground takes its height from its stairs: only stairs and upper floors of houses (`level` 1 or more) go on from it, and the ground below says nothing. A mapped stair of 8 m or more climbs 36 cm for each metre of its length. The city's laser scan of 2021 shows that pitch at the footbridge over Itäväylä (w742111153): the stair climbs from 11.9 m and the roof of the bridge lies at 22.1 m, so the floor is near 19 m. With several stairs the lowest answer counts, because a long one can have landings. At Merihaka (w1580323016) that gives 8.3 m, and the scan 7.7 m.
- A stair that climbs from the ground to a bridge end in the air gets a flight with real treads ([`bridge_stairs.py`](../compiler/bridge_stairs.py)). Closer than 40 m to a platform for trains or the Metro, the model of the station draws the stairs, and the rule leaves them alone. Where a stair joins two bridge walks, both slab heights determine the flight. Its landing opens the railing on every adjoining piece of the same walk, even when the head of the stair falls on a seam. A retaining wall below a flight stays whole.
- The survey can show the floor of a hall while the streets are on its roof. Marjaniementie and the bus plaza at Itäkeskus were 5.6 m high like that, at the level of the Metro. `compiler/overrides/street_slabs.json` holds the measured outline and heights of such a slab, made by [`build.py`](../compiler/sources/slabs/build.py) from the city's laser scan. It becomes crossing records in cells, with holes for the halls that stand on it, and mapped bridges beside it end on it. The ground stays the floor. [`slab_things.py`](../scripts/slab_things.py) then stands lamps, racks and trees on the slab, paints the zebra crossings and lays the edge of the slab on the finished ground, so that no kerb runs across a street. Where the slab has its own `finish`, the model of the station leaves its floor out (`itisStreets`), and the mapped trees on that square go.
- Join each path at its own end. One tie for the whole bridge missed the side approaches at Hakaniemensilta by more than 5 m.
- Paths that only cross on the map can belong to different levels. The two Puistokansi bridges (w1095467437 and w1095467436) were once assigned to the metro bridge below them.
- Deck paving is drawn in city metres. Distances measured from the centreline stretched the paving on curves by up to a quarter.
- Slabs cast shadows from their back faces. When the top cast one it crawled as the camera moved.
- The sea is split into 200 m squares. With two triangles across 20 km, depth errors made the low rock w1490624102 under the pylon vanish for single frames.

## Checks

```sh
node --test tests/crossings.test.mjs tests/bridge-walks.test.mjs
.venv/bin/python -m pytest -q tests/test_approaches.py tests/test_secondary.py
node qa/decks.mjs web --strict
node qa/bridge-walks.mjs web --width
.venv/bin/python -m qa.bridge_alignment
.venv/bin/python qa/deck_motion.py .local/captures/deck --shared
.venv/bin/python qa/pylon.py --matrix
```

`bridge-walks` crosses the end of every walk and cycle strip and returns. `bridge_alignment` compares the deck with the surveyed street strips and flags a centre offset over 0.25 m, a width change over 0.35 m or a turn over 5°. `compiler/sources/coastcheck/audit.py web` tests the shore against aerial images.

## Piers

Korkeasaari has a floating pier (w122522041), a fixed one (w1571371700) and walks w688861634–638. Its gate, and the gate at Horisontti (n13056089621), are locked on the map and block walking. The municipal booth b832854 stands on w688861637, so people go around its south side. Freeboard, slopes, rails, shelters and lights are estimates. The zoo says [regular waterbus service has ended](https://korkeasaari.fi/vieraile/info/usein-kysyttya/).

## Sources outside line 12

- **Hiekkasilta** (w1103242090): [Nihti plans, page 12](https://www.hel.fi/static/kv/tontti/nihdin_asuinkerrostalotontit/Liite_20.pdf#page=12). Heights of 3.24 and 3.32 m are inferred from the banks.
- **Hakaniemensilta** (w1284482371): [project page](https://kruunusillat.fi/rakentaminen/hakaniemi/). Bank heights and lane paint are estimates. The old road embankment on the south side was [removed with the earlier bridge](https://kruunusillat.fi/rakentaminen/kruunuhaka/).
- **Bryga at REDI**: [park on floor 5](https://www.redi.fi/liikkeet-ja-palvelut/bryga-puistokansi/), [metro on floor 3](https://www.redi.fi/en/info/arrival/).
- **Kulosaarensilta ramp** (w442578579, w265932306): lanes s614527 and s580975. The west tie at 3.83 m is fitted.
- **Portus sauna** (b874238): [courtyard photographs](https://www.westpro.fi/portus/taloyhtio/). The soffit at 7.28 m and the podium wall are estimates.
- **Pyysaari** (w1447845265) is extended 1.85 m to the bank. **Väylänsuu** (w28213036, w4263832) is tied at 4.14 and 4.44 m.
- **Palosaari**: the [reclamation and underpass](https://kruunusillat.fi/rakentaminen/korkeasaari/). The water mask there differs from the OSM island w1064047152.
- **Pylon rocks** (w1490624102, w38355186, w38355187): the [temporary island was removed](https://kruunusillat.fi/tiedotteet/pylonin-tekosaaresta-karisiian-kutupaikka/). The notice describes a plan, not surveyed rock heights.
- **Meripaviljonki** (b750233) really [floats](https://paatokset.hel.fi/en/case/hel-2026-002466?decision=464d0e98-089c-4e1c-a349-7ed223d3b864), so its footprint over water is right.
- **Nihti and Hakaniemenranta** were building sites in the April 2026 images. [Work in southern Nihti runs to June 2028](https://www.hel.fi/fi/uutiset/nihdin-muuttaminen-asuinalueeksi-jatkuu-alueen-etelaosassa) and [Hakaniemenranta to spring 2027](https://www.hel.fi/fi/kaupunkiymparisto-ja-liikenne/kaupunkisuunnittelu-ja-rakentaminen/uutta-helsinkia-rakentamassa/hakaniemenranta).
- **Kruunuvuorenranta ferry**: the city [reviewed the service after the tram opened](https://paatokset.hel.fi/fi/asia/hel-2026-003342?decision=127d39f9-6c3f-4270-be1d-86da179979f6). The model does not imply a scheduled boat.

The aerial images used for these checks are the [2026 5 cm orthophoto](https://kartta.hel.fi/paikkatietohakemisto/pth/?id=690&l=fi), flown 14–17 April 2026, from the [city WMS](https://kartta.hel.fi/ws/geoserver/avoindata/wms). They were inspected only and are not in the repository.

## Known gaps

- 28 combinations of side and use on Pitkäsilta, Merihaansilta, Finkensilta, Palosaari and Kruunuvuorensilta have no independent survey to compare with.
- Vault rise, stone bond, support angles, sockets, wind screens, benches and lights on the line 12 bridges are drawn from photographs and drawings without exact dimensions.
- Paving changes unit or colour at some ends of Merihaansilta and Finkensilta, and some rails shimmer far away.
- Road and railway bridges over dry land have not had a full level check.
- Pier heights, undersides and navigation clearances are approximate on the secondary bridges.

### Inspection imagery

© Helsingin kaupunki, kaupunkimittauspalvelut. [Helsinki WMS](https://kartta.hel.fi/ws/geoserver/avoindata/wms), layer `avoindata:Ortoilmakuva_2026_5cm`, GetMap 1.1.1, EPSG:3879, JPEG 1024 × 1024, fetched 2026-12-13. Inspection only. No images are bundled. OSM geometry © OpenStreetMap contributors.

| Bounding box | SHA-256 |
| --- | --- |
| 25501230,6673978,25501294,6674042 | 6250fcacc2bafac26af0cbdc73338d374101fb6fdbd4d2d88b50d3cdd29dda7b |
| 25498754,6674829,25498946,6675021 | a14e09430d3153a6dc70ecc2b04a7f7baf924d8dc5b3bf4de5efd1b99fe45ccb |
| 25499126,6674997,25499190,6675061 | 30b57069d88f2532074664e8334dddefbbb94faf95dee48d0ff0b711917d59ae |
| 25498960,6674814,25499096,6674950 | 5aa5e59b34e6cddc129f6d055b2018253d510b8d321e04b0f8b5a4fb6baabc8c |
| 25502650,6675197,25502730,6675277 | 5f81885f6eb9a974d42acfe7736a8f458d7dd34c495df8fa784cfcc0c2a6b820 |

OpenStreetMap [way 1103242090](https://www.openstreetmap.org/way/1103242090) gives the outline of the crossing in the city's [Nihti plans](https://www.hel.fi/static/kv/tontti/nihdin_asuinkerrostalotontit/Liite_20.pdf#page=12).

## Design references

Use metres. Read sections north to south (left to right travelling east). Sweep perpendicular to the local tangent. Keep the two rail centrelines independent of the deck centre. Use smooth vertical curves through spot levels. Treat street plans as design references and photos as appearance checks. [City drawing index][fi] · [Traffic plans 7770–75][plans] · [English overview][en]

### Kruunuvuorensilta • Palosaari → Kruunuvuorenranta

* **Set out T6 first.** [Betoni, printed pp. 10–12, fig. 3][article.pdf] gives plan, side elevation and construction photos. Follow the continuous horizontal curve. The single concrete diamond lies **along** the bridge, between Nimismies and Emäntä, south of the tracks. Its opening reads from the water broadside. Approach piers instead fork **across** the bridge, two tapering concrete legs per V, tallest T8 about 18. Use two longitudinal steel girders, crossbeams and concrete slab. [Engineering summary, slide 6][betoni.pdf] · [Architect’s gallery][knight] · [Deck views][walk]
* **Approximate span sequence** west to east, scaled from fig. 3 and constrained to the [project’s 1,191 sum][kruunuvuorensilta] and [two 260 main spans](https://www.rakennustaito.fi/kruunuvuorensilta-on-vuoden-terasrakenne/) — 52, 66, 66, 66, 260, 260, six × 62, 49. Thus T1 at 0, T5 at 250, T6 at 510, T7 at 770, T14 at 1,191. Approach values are estimates. Prefer the engineering dimensions over [Knight’s 250][knight].
* **Plan anchor** roughly E 25,500,103 N 6,673,487, ETRS-GK25, heights N2000. Derived from [30523/2][kruunuvuorensilta2.pdf] rotated upright at 1905 × 539. With origin top left, ticks (164,148) and (1430,357) correspond to (25500050,6673550) and (25500300,6673300). Apply similarity transform to pylon symbol (453,222). Allow several metres for plan and construction differences. Rail spot here ≈ +24.7. [West E–E][kruunuvuorensilta1.pdf] rises through +12.1, +15.2, +17.7, +22.4. [East H–H][kruunuvuorensilta3.pdf] descends through +19.5, +18.1, +16.4, +14.9, +13.3, +11.7, +10.5. [Project crest ≈ +25, maximum grade 3.9%][kruunuvuorensilta].
* **Section** [E/H][kruunuvuorensilta1.pdf] typical 15.30 dimension line, rail zone 9.20, divider 0.75, red cycleway 3, outer walk 2 plus edge details. [G–G][kruunuvuorensilta2.pdf] widens to 18.80 with 5.50 walk, grey stone and benches. At F–F width 19.30, allow 4.40 for tower zone, cycleway bends south and pinches to 2.85 beside 2 walk. Model separate transverse falls and outer walk roughly 0.5 below rail datum. Check markings against [7773][7773.pdf], [7774][7774.pdf], [7775][7775.pdf].
* **Tower** [construction breakdown and render][nippelitietoa-pylonista] — base from −9.5, stacked 18 × 18 × 4.5 and 12 × 12 × 3.5 footings. Solid pedestal to +19.5, tie beam +19 to +25. Hollow diverging legs to +78, reconverge by +101. Taper head to +135 absolute, then lightning mast. [Crane view][kruunuvuorensillan-pyloni-on-valmistunut].
* **Stays** [68 individual sheaths][nippelitietoa-kruunuvuorensillan-vinokoysista], 17 pairs west and 17 east, Ø 0.160–0.225, lengths 90–260. Use [installed anchorage band +101 to +122][pylonin-koysikotelot-on-asennettu] within earlier +101–124 structural zone. For a first pass interpolate 17 heights, lowest to nearest, highest to farthest. From [fig. 3][article.pdf] try distances 40–235 along deck either way. Check both edges against [installation photos][kruunuvuorensillan-vinokoydet]. Exact sockets, leg sections and offsets unverified.
* **Night** [warm oblique beams on tower, special occasion colour, concealed warm white handrail LEDs][kruunuvuorensillan-valaistus]. [Combined wire/light poles between tracks, south wind rail, aviation lamps][kruunuvuorensilta]. Start with pale concrete and light stays against darker deck edges from [completion photos][knight]. No verified paint codes.

### Finkensilta • Nihti → Korkeasaari

[Project sections in words and opposing WSP views][finkensilta] · [7770 plan][7770.pdf] · [7771 east plaza][7771.pdf] · [7772 continuation][7772.pdf]. Straight crossing, with a bend toward the northeast at the plaza. About 293 × 18. Walk/cycle profile +4.2 → +9.7 near middle → +5.4, maximum 5%. [Two prestressed concrete main beams continuous over six intermediate supports between two abutments][work], hence seven bays. [Deck pour photos][pour]. Actual bay spacing and full dimensioned cross-section unverified.

North walk 2.5, two-way cycleway 3, central tram pair with separator poles, south walk 3.5. The remaining ≈9 includes separators and edges. Keep cycleway on the **north** here. Use shared lighting and wire poles, handrail LEDs, dim pier wash and channel markers. [Project specification][finkensilta]

### Merihaansilta • Hakaniemenranta → Nihti

[Built project and north view][merihaansilta] — 422 continuous reinforced concrete slab, shallow rise to future Hiilisatamansilta junction then descent. Omit the unbuilt branch. [31404/1 plan][meri2.pdf] bows north. [31404/2 elevation and section][meri3.pdf] shows frequent thin supports, a removable east section lifted by mobile cranes, steel slat railings and stone-faced ends. Use its pier spacing proportionally, design length ≈420.

[Design description][meri1.pdf] gives 18.9 usable width. North asphalt walk 2.5, grey setts 1, raised cast concrete tram strip 6.4, grey setts 1, red cycleway 4, south walk 2.5–3.5 at separate level. Allow local widening. Stainless cladding on visible piers, suspended lights on [shared poles][merihaansilta]. Exact final surface elevations unverified.

### Pitkäsilta • Unioninkatu → Siltasaarenkatu

[City history, p. 6][pitcity.pdf] documents the restrained 1911–12 granite arch bridge. [Finnish secondary dimensions][pitfi] and [historical photo collection][pitka] suggest 75 × 22, three clear openings of 16 each. Block out two solid piers and abutments with shallow stone vaults. Keep both tram directions, road lanes and outer footways. Check street furniture, block joints and parapet against [modern views](https://commons.wikimedia.org/wiki/Category:Pitk%C3%A4silta). [English locator][piten]. Exact current lane allocation, vertical profile, arch rises, lamps and clearance unverified.

### Water openings

Use the [city’s final channel information and map, 10 April 2026][boat]. Values below are clearances in MW / N2000. They constrain the underside locally and do not give rail elevations.

| Crossing | MW / N2000 | Placement |
|---|---|---|
| Merihaansilta | 2.6 / 2.8 | Supersedes [design 3.1][meri1.pdf] |
| Finkensilta | 6.7 / 6.9 | 20 clear width |
| Kruunuvuorensilta main | 20.0 / 20.2 | East of Emäntä, 30 clear opening |
| Kruunuvuorensilta secondary | 13.8 / 14.0 | Near Laajasalo, both channels have stated minimum width 31 |

[Source hashes and original URLs](../compiler/sources/bridges/manifest.tsv) identify the local reference cache under `.local/sources/bridges/`. Keep source documents and imagery there.

[7770.pdf]: https://ahjojulkaisu.hel.fi/3F4DF1A8-F106-CB67-A29F-93CF64200000.pdf
[7771.pdf]: https://ahjojulkaisu.hel.fi/2F6E5B37-EAB2-CE28-9D5B-93CF64C00000.pdf
[7772.pdf]: https://ahjojulkaisu.hel.fi/8B6EBA70-2F05-CBEC-9B74-93CF65600003.pdf
[7773.pdf]: https://ahjojulkaisu.hel.fi/890D8880-0B38-C147-8647-93CF66100002.pdf
[7774.pdf]: https://ahjojulkaisu.hel.fi/3E5C3C68-6698-C1D8-9C50-93CF66A00000.pdf
[7775.pdf]: https://ahjojulkaisu.hel.fi/F225F311-6606-C574-8894-93CF67900003.pdf
[article.pdf]: https://betoni.com/lehti/wp-content/uploads/sites/4/2026/03/BET_2601_8-17.pdf
[betoni.pdf]: https://betoni.com/wp-content/uploads/2026/03/Vuoden-Betonirakenne-2025-Kohteen-esittely.pdf
[boat]: https://kruunusillat.fi/veneilijoille/
[en]: https://kruunusillat.fi/en/construction/
[fi]: https://paatokset.hel.fi/fi/asia/hel-2017-004451
[finkensilta]: https://kruunusillat.fi/rakentaminen/finkensilta/
[knight]: https://www.knightarchitects.co.uk/bridges/kruunusillat
[kruunuvuorensillan-pyloni-on-valmistunut]: https://kruunusillat.fi/kruunuvuorensilta/kruunuvuorensillan-pyloni-on-valmistunut/
[kruunuvuorensillan-valaistus]: https://kruunusillat.fi/tiedotteet/kruunuvuorensillan-valaistus/
[kruunuvuorensillan-vinokoydet]: https://kruunusillat.fi/kruunuvuorensilta/kruunuvuorensillan-vinokoydet/
[kruunuvuorensilta]: https://kruunusillat.fi/rakentaminen/kruunuvuorensilta/
[kruunuvuorensilta1.pdf]: https://www.hel.fi/static/hkr/nahtavilla/020517/kruunuvuorensilta1.pdf
[kruunuvuorensilta2.pdf]: https://www.hel.fi/static/hkr/nahtavilla/020517/kruunuvuorensilta2.pdf
[kruunuvuorensilta3.pdf]: https://www.hel.fi/static/hkr/nahtavilla/020517/kruunuvuorensilta3.pdf
[meri1.pdf]: https://ahjojulkaisu.hel.fi/C308D95B-5BF6-C193-9686-7978FD600000.pdf
[meri2.pdf]: https://ahjojulkaisu.hel.fi/F9F37A92-B133-C7D7-9472-797900E00000.pdf
[meri3.pdf]: https://ahjojulkaisu.hel.fi/04FE2035-8699-C69A-96B0-797904D00000.pdf
[merihaansilta]: https://kruunusillat.fi/rakentaminen/merihaansilta/
[nippelitietoa-kruunuvuorensillan-vinokoysista]: https://kruunusillat.fi/tiedotteet/nippelitietoa-kruunuvuorensillan-vinokoysista/
[nippelitietoa-pylonista]: https://kruunusillat.fi/kruunuvuorensilta/nippelitietoa-pylonista/
[pitcity.pdf]: https://www.hel.fi/static/public/hela/Kaupunginvaltuusto/Suomi/Paatoshistoria/2012/Halke_2012-11-28_Kvsto_20_Pk/A8437CD7-1EA4-4B7E-9B31-BB51AB871B86/Sj_-_Den_av_ledamoten_Maija_Anttila_vackta_motione.pdf
[piten]: https://en.wikipedia.org/wiki/Pitk%C3%A4silta
[pitfi]: https://fi.wikipedia.org/wiki/Pitk%C3%A4silta
[pitka]: https://riveri68.blogaaja.fi/2022/10/17/helsinkia-vanhoissa-kuvissa-pitkasilta/
[plans]: https://paatokset.hel.fi/fi/asia/hel-2024-016511/bd32cc97-2aa7-4287-9b6c-4620f32e153c
[pour]: https://kruunusillat.fi/finkensilta/finkensillanm-kannen-valu-on-aloitettu/
[pylonin-koysikotelot-on-asennettu]: https://kruunusillat.fi/kruunuvuorensilta/pylonin-koysikotelot-on-asennettu/
[walk]: https://www.knightarchitects.co.uk/insight/crossing-kruunuvuorensilta
[work]: https://kruunusillat.fi/finkensilta/finkensilta/

### Completion date and the offshore works

The municipal sea outline still connects Nimismies to the temporary construction fill. The [city’s habitat design](https://kruunusillat.fi/tiedotteet/pylonin-tekosaaresta-karisiian-kutupaikka/) puts the finished spawning gravel under water. The 2026 aerial check shows some work still in progress. For this operational scenario, `compiler/overrides/shore.json` restores water around the pedestal and retains the actual OSM polygons for Nimismies, Emäntä and a smaller adjacent skerry. The compiler checks all three source outlines before applying the override. The underwater depth is a rendering approximation, and the precise as-built limit of exposed stone remains unverified.
