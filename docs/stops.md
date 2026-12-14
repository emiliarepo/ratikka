# Line 12 passenger furniture

Import `createStop` from the generated browser module `web/stops/index.js` (source: [`src/stops/index.ts`](../src/stops/index.ts)) with the project's
`three` import map. Place the returned group at the compiled paving height at
the midpoint of the trackside edge. Local −Z follows travel, +Y is up. Use
`side: -1` for a platform extending towards −X. Supply the actual width in
metres and the stop identity from the route data. The defaults are examples.

```js
const stop = createStop({name, nameSV, code, platform, line, destination, width, side})
platformGroup.add(stop.group)
stop.update({time, night, departures: [{line, destination, minutes}]})
// On unload
stop.group.removeFromParent()
stop.dispose()
```

The blue screen highlights the first departure and shows up to two more.
It accepts departures in order or a synchronous function of
simulation seconds returning that array. Minutes are caller-provided, including
zero or a prefixed estimate. Omission retains the last table, an empty array
clears it, and the initial dash means unknown. An optional `clock` string in `update` supplies the simulated local HH:MM,
otherwise the clock field shows the stop code. Pass `zone` to `createStop` to
show a fare-zone disc. Omission leaves that field blank. Use `destinationSV`
on the stop or a departure to supply a Swedish translation. A small built-in
list covers common destinations. Only changes to the rows or clock redraw
the canvas. Night ranges from 0 to 1. The module makes no network
requests and adds no scene lights. Printed schedule times are illustrative.

The 8.56 m canopy has its rear glass 0.15 m from the outside edge. The pole
is 5.25 m ahead of centre. Seat heights are 0.46 and 0.54 m to slat centre.
Below 2.85 m or with `compact: true`, a pole and braced display replace the
shelter. Minimum supported width is 2 m. The 1.4 m edge strip stays clear.
The five full or three compact meshes use shared geometry for identical
width, side and variant. Two canvas textures belong to each stop.

## Reference notes

- [Yle’s Töölön halli photograph](https://yle.fi/a/74-20181553) shows the
  yellow tram silhouette plate, bilingual stop names and code, zone band,
  separate white route slats and dark green rooftop frame.
  [Kalevankatu detail](https://ocsc00skc0wokcs8kw8g8k84.geohints.com/storage/signs/sign_4242.jpg)
  shows the stacked pole arrangement. The platform number uses space occupied
  by branding on the reference.
- [Teleste’s light-rail display photo](https://mb.cision.com/Public/15775/3858682/97e0686f1a8c9b39_org.jpg)
  informed the blue field, inset clock and enlarged first departure. The game
  uses the stop name in the header and omits the onward stop diagram because
  the departure feed contains no onward times. This combines Helsinki street
  tram signage with newer light-rail screen styling.

- [WSP Design Studio 2026, Kruunusillat, väyläarkkitehtuuri](https://www.wsp.com/-/media/service/finland/documents/portfolio_wsp_design_studio_2026.pdf#page=72)
  describes slender steel, glass wind protection, planted roofs, wooden
  seating and leaning supports, and real-time information at Korkeasaari.
- [City project illustration of Mischan ja Maschan aukio](https://kruunusillat.fi/content/uploads/2021/02/korkeasaari_ilmakuva_hki_wsp.jpg)
  informed the long light fascia and open sightlines. This is a concept view.
- [HSL passenger guidance](https://www.hsl.fi/en/travelling/at-stop-or-station)
  explains the stop number. [Kaupunkiliikenne on tram stops](https://kaupunkiliikenne.fi/en/transport/by-tram/tram-stops-and-tracks/)
  describes two arrivals and timetable estimates. All shapes, the tram
  pictogram and blue bilingual graphics are original procedural interpretations.
  Exact as-built dimensions, finishes and sign layouts remain unverified.

## Isolated render check

Run `PYTHONPATH=. .venv/bin/python .local/stops/test.py` where the ignored
fixture is available. Chromium WebGL2 on Apple M1 Max Metal, 1500 × 850,
43° vertical field of view, near/far 0.05/100 m. Camera positions and targets
in group-parent space follow.

| Capture | Eye | Target | Side | Width |
| --- | --- | --- | --- | --- |
| screen | 0.18, 1.96, 1.55 | 1.83, 2.32, 1.14 | +1 | 3.8 |
| flag | 0.58, 2.52, −7.45 | 1.86, 2.86, −5.25 | +1 | 3.8 |
| day | −5, 3.2, 6 | 2.5, 1.45, −0.35 | +1 | 3.8 |
| left | 4, 2, 7 | −2, 1.7, 1 | −1 | 3.8 |
| seat | −0.7, 1.55, 1 | 3, 1.4, 0.4 | +1 | 3.8 |
| small | −1.4, 1.8, 4 | 1.7, 1.9, 1 | +1 | 2 |
| night | −2, 1.6, −2 | 2, 1.8, 0 | +1 | 3.8 |

The fixture measured 7 calls full and 5 compact including the ground and
shadow pass. Bounds passed at 2, 2.6, 2.85, 3, 3.8 and 5 m on both sides.
Simulated 15 and 60 Hz callbacks each triggered two uploads for two distinct
tables. These are isolated functional checks, not route frame rates.
The roof planting still looks regular from above and the glass has simplified
reflections. Night lighting brightens the furniture but casts no light onto
paving. In-game placement, occlusion and exposure need a route render.
