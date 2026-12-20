# Two façades on Hämeentie

Local additive detail for the Hakaniemi and Sörnäinen interchanges. The market hall, square pavilion and Ympyrätalo have dedicated models. Neither the replacement registry nor the compiled shop list has a frontage for the three IDs below. Keep all three stock shells, including their roofs, return walls, horizon geometry and collision polygons.

## Geometry and references

The [Helsinki municipal inventory](helsinki-sources.md) documents the underlying City of Helsinki 3D and building register data, CC BY 4.0. Coordinates are local metres, E − 25497000 and 6673000 − N in EPSG:3879, with N2000 heights. Wall endpoints in [the model](../src/landmarks/hameentie/index.ts) come from the packed vertical triangles. The local city used these tile hashes (SHA-256).

- `1_-7.rc` • `98e4246646d16d7232897b5e47c916b86ab1e01a0b9aad6fde549f5a0d6c5aac`
- `5_-11.rc` • `735ce8501f0f040a4698c95097cbc129affa86a11a11f2bad3f4f6a8c9e0537d`

**Arena, Hämeentie 2a and 2b.** RATU 2132 and 2131, b741026 and b742492, 1923 and 1928, seven registered storeys each. The two brick fronts meet at (250, −1152.81). The [Helsinki City Theatre venue page and its exterior photograph](https://hkt.fi/venue/arena-nayttamo/) informed the arches, pale stone base, paired top windows, turret roundels and location facing the market. The model puts five window rows above the shop level and retains the stock roof for the attic. Turret details stop at 29.10 m below the surveyed domes. The interpreted entrance occupies the last bay on 2a. A preliminary placement on 2b failed the walking check. The collision polygon goes directly from the parcel joint to (284.30, −1179.98), cutting behind the rendered wall. Only the first 2b bay gets new street-level detail. The remaining ground floor stays stock pending a compiler fix.

**Kansa, Hämeentie 33.** RATU 1982, b740148, 1962, twelve registered storeys. [KUVIO’s photographs for Avarrus Arkkitehdit](https://www.kuvio.com/projektit/noli-studios-srninen) show the Noli conversion, dark vertical mullions, pale spandrels, warm podium glazing and rooftop lettering. The street wall measures 43.96 m. At 26.13 m the tower steps back to an 18.32 m end face reaching 54.26 m. Two shop levels, a short window band and nine repeated upper rows approximate the visible divisions. The roof sign reaches 56.87 m below the 58.70 m plant. The long side elevation remains stock.

Bay counts, door coordinates, trim depths, night lighting, colours, theatre posters and letterforms are visual estimates. The entrance lettering is illustrative. All geometry is original. No reference photographs, logos, downloaded meshes or textures ship with it.

## Integration and checks

[CityView](../src/view/city.ts) creates [the Hämeentie frontages](../src/landmarks/hameentie/index.ts) once and updates them with the weather and camera position. Both sites share two vertex-coloured materials. Only one site can be inside the 205 m visibility radius at a time. Two meshes per site contain 3,902 and 2,028 triangles respectively. Attribute and index arrays total 462,540 bytes. The cutover to stock is abrupt. The model adds no point lights, texture fetches or gameplay changes.

Run `npm run build && npm run typecheck`, then `node --test tests/hameentie.test.mjs`. With a prepared city, the third test checks every walking-height vertex against actual packed wall occupancy. Run `.venv/bin/python qa/hameentie.py` for the [headless comparison](../qa/hameentie.py). It mounts the group independently and toggles visibility without moving the camera. It saves 72 PNGs under `.local/captures/hameentie` for Light and High at 960 × 576. Line 7 and both line 12 directions use the cab eye after one second of fixed-step driving at 15 and 60 Hz input rates. Line 7 faces the façades. Line 12 looks ahead along the rails. Walking views are static at local ground plus 1.67 m. Inspect both entrances by day and night, the tower from across the tracks and the cab views. Both line 12 cameras deliberately sit outside the cutoff and must be pixel-identical before and after.
