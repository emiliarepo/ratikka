# Eastern line 12: street entrances

This is a decorative pass for the Gunillankallio–Yliskylä section, not a reconstruction of interior access or a replacement for the municipal building meshes. It preserves the measured walls, roofs, hillside levels, existing pavement and collision around each block. The rendering style uses the existing approximate frontage assets; the verified details are position, street number and, for the shopping centre, floor. Residential doors are decoration only and carry no access or unit metadata.

| Area | Source evidence |
| --- | --- |
| Gunillankallio: Koirasaarentie 19, 21 and 32 | [19](https://www.openstreetmap.org/node/7676685636), [21](https://www.openstreetmap.org/node/7676685680), [32](https://www.openstreetmap.org/node/7671130331): entrance pins on surveyed exterior walls |
| Reiherintie / Henrik Borgströmin tie | [Reiherintie 1](https://www.openstreetmap.org/node/1772928235), [Henrik Borgströmin tie 2](https://www.openstreetmap.org/node/7676412915): stairs from the local pavement, not the hillside ground below |
| Yliskylä: Saari shopping centre | [City service map](https://palvelukartta.hel.fi/fi/unit/59880), and verified ground-level [south](https://www.openstreetmap.org/node/9893730268), [southeast](https://www.openstreetmap.org/node/9893730283) and [east](https://www.openstreetmap.org/node/9893730292) entrance pins. Basement and level-1 pins are not rendered. |

Reproduce from a packed city and its pinned OSM input:

```sh
.venv/bin/python sources/fronts/extract.py --city web/city
.venv/bin/python -m pytest -q sources/fronts
```

The regular build's `--extras-only` mode refreshes the browser's `city/fronts.json` against its already packed city; a full terrain rebuild is not needed for this overlay alone. The derived `.local/sources/fronts/sources.json` stores the PBF and wall tile hashes and counts accepted, skipped and out-of-coverage rows. The compiler deliberately omits mismatched wall/levels, blocked or unpaved approaches and pins outside packed coverage. It doesn't add a path, lower ground or make a private door enterable. A passing match is evidence about the sampled pavement and wall, not route accessibility. Future work should use new municipal sources or dated, primary imagery for the unnamed recent blocks around Koirasaarentie; [the city's construction notice](https://www.hel.fi/fi/uutiset/koirasaarentien-tyomaat-muuttavat-kulkureitteja) warns that several pedestrian arrangements are temporary.
