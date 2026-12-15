# Five more line 15 frontages

Local branch only, tested on the initial 32-direction city. The request covers visible street architecture outside central Aalto. Keep measured walls, skyline, walking clearances and entrances. The [site records](../src/landmarks/jokeri-neighbours/sites.ts) use the compiler's local east/south metres and N2000 heights. Retain all original buildings and collision data. No replacement IDs are needed.

## Integrate

Import `createJokeriNeighbours` from `../landmarks/jokeri-neighbours/index.js` in CityView. Set `this.neighbours=createJokeriNeighbours(expanded,quality)`, add `this.neighbours.group` to the landmark layer, call `this.neighbours.update(ctx,p)` with the camera position and dispose it alongside `jokeri`. Each site batches opaque surfaces and glazing separately. The camera distance limit is 330 m. Quality 0 omits secondary mullions and fine panelling. The construction quality stays fixed until the city reloads.

Ignore the emitted `/web/landmarks/jokeri-neighbours/` and `/tests/jokeri-neighbours.test.mjs` at integration. For this isolated check only, I injected registration into generated CityView after compiling.

## References and limits

| Site | Street treatment and evidence |
| --- | --- |
| Hevosenkenkä 3, Leppävaara | [RHG exterior](https://rhg.fi/toimitilat/espoo/hevosenkenka-3) shows red masonry bands, a glazed vertical bay and a silver cap. HSY combines the lower wings and tower in one tall extrusion. Their real roof steps remain missing. The lobby is projected to the nearest street face because the mapped entrance lies inside this footprint. |
| Biokeskus 1, Viikinkaari 9 | [University entrance photo](https://tilavaraus.helsinki.fi/fi/viikki) shows tall glass with projecting supports and dark bands. The main entry follows the uphill path at 8.24 m. Side entrances descend to the tram side. |
| Veterinary Teaching Hospital, Koetilantie 4 | [University hospital photo](https://tilavaraus.helsinki.fi/fi/viikki) shows pale slabs above a darker base with narrow lights. The indented wall follows the tracks. The main entrance faces the return, away from the straight cab view. |
| Ogeli, Kylänvanhimmantie 29 | [Centre gallery](https://www.ogeli.fi/) shows pale tiles, blue window strips, raised red letters and a glass atrium with red trim. The smaller tenant panels are colour strips. |
| Itäkeskus metro | [Kaupunkiliikenne](https://kaupunkiliikenne.fi/kaupunkiraidehankkeet-ja-kunnossapito/itakeskuksen-metroaseman-kunnostus/) and the [station plan](https://storage.googleapis.com/cc-downloads/itis-jlt/It%C3%A4keskuksen_JLT_kilpailuohjelma_.pdf#page=23) inform the red steel, braces and glazing. The doors follow the two recessed entrances. The hall is at grade in this pack. Tree crowns intrude in the walking view. |

Photos informed original geometry. No photos, logos or source assets are bundled. Window counts, finish colours and trim are interpretations. The HSY address and OpenStreetMap ways and entrance nodes were checked in the local source cache. See [extent inputs](../sources/extent/build.py) for provenance and OpenStreetMap contributor attribution under ODbL. The QA script verifies each copied edge, height and collision owner against the packed tiles. The initial gzip tile SHA-256 values follow.

```text
6aa52fd3e561885acaa7d81bfc5d95b40eb577a117c729d367842a3b9dc06fff  web/city/tiles/-38_-29.rc
8e027e1412091d3a4a9c9919e624f2e1c6ed31f03868c0c8214015bc75c1fcc6  web/city/tiles/5_-34.rc
5b720e7d48ea8ef3a39e1b790bca84de7ea9f964fe5874cbb0846c24d9ecbb74  web/city/tiles/19_-34.rc
4ab45b05309fc2592891a02e3d0ce82a5c3f2587a607b4fbeb547a6563deebef  web/city/tiles/21_-32.rc
028102fd3734fdef616bd0b42cca734f36895af9fcf85d9582e58d71a2bee389  web/city/tiles/37_-24.rc
```

## Repeat the local check

With registration and the packed city in place, run `npm ci`, `npm run typecheck`, `node --test tests/jokeri-neighbours.test.mjs` and `.venv/bin/python qa/jokeri_neighbours.py`. The [camera fixture](../qa/jokeri_neighbours.py) writes PNGs and results to `.local/captures/jokeri-neighbours`. Each pair advances one 15 Hz frame or four 60 Hz frames at the same pose. The 640 × 360 CSS viewport runs with touch at quality 0 and desktop at 2.

All five walking views and four passenger views showed the additions in both directions. The metro hall was hidden from both tram cameras. Ogeli was out of frame in the Keilaniemi-bound cab. Both line 12 cab controls had zero changed pixels when hiding the group. These are short pose checks. They do not prove continuous walking routes or physical device performance. The optional menu audio returned HTTP 404 in the local build.
