# Kruunuvuorensilta island landing

Local replay, 15 December 2026. The owner reported floating houses on lines 11 and 12. Check the west approach, the returning tram and both sides of the courtyard. Keep the path beside the building open.

## Kultaveneenkatu 2

The west view shows daylight below the brown corner of block C behind Koirasaarentie 43. The stair view shows the entire underside. The original walking mesh has no obstacle under C.

The [permit drawings for 45-2288-21-A](https://ahjojulkaisu.hel.fi/FCCBA977-72DC-C707-9724-7BF2F3C00000.pdf) show the garage and west stair on pages 3 and 4. Section A-A on page 9 shows solid ground under C beside the garage. Page 14 shows its courtyard elevation. The drawings establish a closed base. They do not establish the exposed height or material of a retaining wall on the game's terrain.

The compiler uses the measured floor of b877864, RATU 71003, at +9.44 m N2000. It adds 34 vertical triangles and 15 buried floor triangles for walking collision. The original 56 triangles stay in place. The approximation leaves the surrounding grade, garage and stair alone. It does not reconstruct the raised garden. The paved footway w1453188244 remains outside the footprint. The edge of the adjoining pedestrian area w1446332994 overlaps the surveyed wall by about 3 cm.

## Reproduce the review

Run these checks with a built client and a packed city containing both routes.

```sh
.venv/bin/python -m pytest -q tests/test_saari_base.py
.venv/bin/python qa/perustus.py --tile 20_0 --building b877864 --building b877865
.venv/bin/python qa/saari_base.py
```

The [camera list](../qa/saari_base.py) uses route metres and local walking coordinates. Inspect the PNGs in `.local/captures/saari-base`. Each view advances a third of a second at 15 and 60 simulation steps per second. These are stationary WebGL 2 captures, not frame rate measurements.

I replayed C against tile 20_0 with SHA-256 prefix `20f70cf21a23901da`, the municipal registry and nearby OSM ways. The isolated replay omitted bridge, crossing and water layers. At the worst corner, (3846.56, 39.31), the 4.53 m gap closed. The least buried edge now sits 8.59 cm below ground. The yard check blocks (3847, 36) and leaves (3851.56, 41.56) open.

On Apple M1 Max Metal, the west, stair, yard and outbound window views show a continuous base. The exposed masonry is tall and the path still dips sharply beside the shrubs. The nearer white building obscures much of C from the cab. The separate Koirasaarentie 43 repair skipped the original tile because the mapped pedestrian areas touch the walls. The east view shows that gap. The shore view shows another unsupported corner at Horisontti 2, b879189. Its extruded shell and shoreline need a separate grade check. This replay did not change either neighbour or the public city.
