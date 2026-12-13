# Line 12 bridges • modelling notes

Use metres. Read sections north to south (left to right travelling east). Sweep perpendicular to the local tangent. Keep the two rail centrelines independent of the deck centre. Use smooth vertical curves through spot levels. Treat street plans as design references and photos as appearance checks. [City drawing index][fi] · [Traffic plans 7770–75][plans] · [English overview][en]

## Kruunuvuorensilta • Palosaari → Kruunuvuorenranta

* **Set out T6 first.** [Betoni, printed pp. 10–12, fig. 3][article.pdf] gives plan, side elevation and construction photos. Follow the continuous horizontal curve. The single concrete diamond lies **along** the bridge, between Nimismies and Emäntä, south of the tracks. Its opening reads from the water broadside. Approach piers instead fork **across** the bridge, two tapering concrete legs per V, tallest T8 about 18. Use two longitudinal steel girders, crossbeams and concrete slab. [Engineering summary, slide 6][betoni.pdf] · [Architect’s gallery][knight] · [Deck views][walk]
* **Approximate span sequence** west to east, scaled from fig. 3 and constrained to the [project’s 1,191 sum][kruunuvuorensilta] and [two 260 main spans](https://www.rakennustaito.fi/kruunuvuorensilta-on-vuoden-terasrakenne/) — 52, 66, 66, 66, 260, 260, six × 62, 49. Thus T1 at 0, T5 at 250, T6 at 510, T7 at 770, T14 at 1,191. Approach values are estimates. Prefer the engineering dimensions over [Knight’s 250][knight].
* **Plan anchor** roughly E 25,500,103 N 6,673,487, ETRS-GK25, heights N2000. Derived from [30523/2][kruunuvuorensilta2.pdf] rotated upright at 1905 × 539. With origin top left, ticks (164,148) and (1430,357) correspond to (25500050,6673550) and (25500300,6673300). Apply similarity transform to pylon symbol (453,222). Allow several metres for plan and construction differences. Rail spot here ≈ +24.7. [West E–E][kruunuvuorensilta1.pdf] rises through +12.1, +15.2, +17.7, +22.4. [East H–H][kruunuvuorensilta3.pdf] descends through +19.5, +18.1, +16.4, +14.9, +13.3, +11.7, +10.5. [Project crest ≈ +25, maximum grade 3.9%][kruunuvuorensilta].
* **Section** [E/H][kruunuvuorensilta1.pdf] typical 15.30 dimension line, rail zone 9.20, divider 0.75, red cycleway 3, outer walk 2 plus edge details. [G–G][kruunuvuorensilta2.pdf] widens to 18.80 with 5.50 walk, grey stone and benches. At F–F width 19.30, allow 4.40 for tower zone, cycleway bends south and pinches to 2.85 beside 2 walk. Model separate transverse falls and outer walk roughly 0.5 below rail datum. Check markings against [7773][7773.pdf], [7774][7774.pdf], [7775][7775.pdf].
* **Tower** [construction breakdown and render][nippelitietoa-pylonista] — base from −9.5, stacked 18 × 18 × 4.5 and 12 × 12 × 3.5 footings. Solid pedestal to +19.5, tie beam +19 to +25. Hollow diverging legs to +78, reconverge by +101. Taper head to +135 absolute, then lightning mast. [Crane view][kruunuvuorensillan-pyloni-on-valmistunut].
* **Stays** [68 individual sheaths][nippelitietoa-kruunuvuorensillan-vinokoysista], 17 pairs west and 17 east, Ø 0.160–0.225, lengths 90–260. Use [installed anchorage band +101 to +122][pylonin-koysikotelot-on-asennettu] within earlier +101–124 structural zone. For a first pass interpolate 17 heights, lowest to nearest, highest to farthest. From [fig. 3][article.pdf] try distances 40–235 along deck either way. Check both edges against [installation photos][kruunuvuorensillan-vinokoydet]. Exact sockets, leg sections and offsets unverified.
* **Night** [warm oblique beams on tower, special occasion colour, concealed warm white handrail LEDs][kruunuvuorensillan-valaistus]. [Combined wire/light poles between tracks, south wind rail, aviation lamps][kruunuvuorensilta]. Start with pale concrete and light stays against darker deck edges from [completion photos][knight]. No verified paint codes.

## Finkensilta • Nihti → Korkeasaari

[Project sections in words and opposing WSP views][finkensilta] · [7770 plan][7770.pdf] · [7771 east plaza][7771.pdf] · [7772 continuation][7772.pdf]. Straight crossing, with a bend toward the northeast at the plaza. About 293 × 18. Walk/cycle profile +4.2 → +9.7 near middle → +5.4, maximum 5%. [Two prestressed concrete main beams continuous over six intermediate supports between two abutments][work], hence seven bays. [Deck pour photos][pour]. Actual bay spacing and full dimensioned cross-section unverified.

North walk 2.5, two-way cycleway 3, central tram pair with separator poles, south walk 3.5. The remaining ≈9 includes separators and edges. Keep cycleway on the **north** here. Use shared lighting and wire poles, handrail LEDs, dim pier wash and channel markers. [Project specification][finkensilta]

## Merihaansilta • Hakaniemenranta → Nihti

[Built project and north view][merihaansilta] — 422 continuous reinforced concrete slab, shallow rise to future Hiilisatamansilta junction then descent. Omit the unbuilt branch. [31404/1 plan][meri2.pdf] bows north. [31404/2 elevation and section][meri3.pdf] shows frequent thin supports, a removable east section lifted by mobile cranes, steel slat railings and stone-faced ends. Use its pier spacing proportionally, design length ≈420.

[Design description][meri1.pdf] gives 18.9 usable width. North asphalt walk 2.5, grey setts 1, raised cast concrete tram strip 6.4, grey setts 1, red cycleway 4, south walk 2.5–3.5 at separate level. Allow local widening. Stainless cladding on visible piers, suspended lights on [shared poles][merihaansilta]. Exact final surface elevations unverified.

## Pitkäsilta • Unioninkatu → Siltasaarenkatu

[City history, p. 6][pitcity.pdf] documents the restrained 1911–12 granite arch bridge. [Finnish secondary dimensions][pitfi] and [historical photo collection][pitka] suggest 75 × 22, three clear openings of 16 each. Block out two solid piers and abutments with shallow stone vaults. Keep both tram directions, road lanes and outer footways. Check street furniture, block joints and parapet against [modern views](https://commons.wikimedia.org/wiki/Category:Pitk%C3%A4silta). [English locator][piten]. Exact current lane allocation, vertical profile, arch rises, lamps and clearance unverified.

## Water openings

Use the [city’s final channel information and map, 10 April 2026][boat]. Values below are clearances in MW / N2000. They constrain the underside locally and do not give rail elevations.

| Crossing | MW / N2000 | Placement |
|---|---|---|
| Merihaansilta | 2.6 / 2.8 | Supersedes [design 3.1][meri1.pdf] |
| Finkensilta | 6.7 / 6.9 | 20 clear width |
| Kruunuvuorensilta main | 20.0 / 20.2 | East of Emäntä, 30 clear opening |
| Kruunuvuorensilta secondary | 13.8 / 14.0 | Near Laajasalo, both channels have stated minimum width 31 |

[Source hashes and original URLs](../sources/bridges/manifest.tsv) identify the local reference cache under `.local/sources/bridges/`. Keep source documents and imagery there.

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

## Completion date and the offshore works

The municipal sea outline still connects Nimismies to the temporary construction fill. The [city’s habitat design](https://kruunusillat.fi/tiedotteet/pylonin-tekosaaresta-karisiian-kutupaikka/) puts the finished spawning gravel under water. The 2026 aerial check shows some work still in progress. For this operational scenario, `compiler/overrides/shore.json` restores water around the pedestal and retains the actual OSM polygons for Nimismies, Emäntä and a smaller adjacent skerry. The compiler checks all three source outlines before applying the override. The underwater depth is a rendering approximation, and the precise as-built limit of exposed stone remains unverified.
