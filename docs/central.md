# The central tram network

This edition has 13 numbered lines, two weekend variants and 30 playable directions. Weekday lines 1 and 5 give way to 1T and 5T on Saturday and Sunday. The selected day changes with the chosen service and the time of day is preserved. Atlas-only H and N movements have no playable start.

## Rebuild

Follow the [central build prerequisites](rebuilding.md#choose-a-line-profile) for the pinned surveys and PUB-0. The default profile uses the [Kaari source grid](kaari.md). Build the whole city, including traffic, walkers, contact wiring and the horizon, against the same source edition. The route compiler reads the matched HSL departure week and OSM walks. Downloaded data and generated tile files stay out of Git. Older smaller profiles are available for regression tests using `RATIKKA_LINES`.

The first ten directions anchor the elevation solve. Five-line control fixtures deliberately use the smaller Etelä DEM. See [lines 5 and 7](vitoset.md), [line 9](ysi.md), [weekend variants](viikonloppu.md), [lines 4 and 10](nelonen.md) and [lines 6 and 8](arabia.md). The 7 and 9 interchange uses the forward through movement. The alternative line 7 loop is for a build without 9. HSL does not provide complete vehicle blocks. Through assignments are simulation choices.

## Checks

The initial joint timetable check covered 16,987 trips and 16,303 handoffs. The grade check covers the rail centreline at one-metre intervals. Pitkäsilta has explicit line 6 ranges. The road decks at Junatie, Paciuksenkatu and Mannerheimintie extend over the lattice at the retaining walls so lower footpaths can remain open. The Hämeentie and Vallilanlaakso alignments cross at different levels. The upper railway deck over Helsinginkatu remains separate from the street.

Run these against the generated edition.

```sh
npm run build
npm run typecheck
node qa/ajot.mjs web/city
node qa/network.mjs web/city
.venv/bin/python qa/multiline.py --profile desktop
.venv/bin/python qa/corridors.py 3-0 3-1 --metres 230
```

The corridor review writes individual gameplay frames with the nearest stop, chainage, elevation and exact camera pose in `views.csv`. Review suspected gaps against the ground arrays and the map. At Eläintarha a sand strip can resemble a broken path. At Kuusitie the rock outcrop is a surveyed feature. The [Olympia](olympiaranta.md) cycleway did have a broken finish at the transition off the slab.

## Beta limitations

The [roadmap](roadmap.md) lists the lighter streets. Check the doorway gap on the tight curve at Pohjolanaukio, shared departures at the West Terminal, busy crossings and joins between lower paths and elevated decks. The current controls cover one service week. They do not model temporary disruption notices. Mobile browser tests cannot establish physical iPhone thermal or memory behaviour.
