# Five landmarks along the inner network

The game uses five original, batched TypeScript models. Each uses one opaque shell and one independently illuminated glass batch. Existing distance retirement releases both geometries and materials. The mobile tier reduces the number of window divisions, boards and ribs. No image, atlas or imported mesh is required.

| Site | City key and RATU | OSM reference | Sightline |
| --- | --- | --- | --- |
| Oodi | b793735 · 63682 | w596937289 | 10 towards Pikku Huopalahti, across Kansalaistori |
| Musiikkitalo | b739766 · 50012 | w58023634 | Mannerheimintie on 4 and 10 |
| National Opera | b739675 · 3118 | w124699859 | Helsinginkatu on 8 and 1, also shared by 1T |
| Kallio Library | b746149 · 2324 | w20010806 | Porthaninkatu on 9 and 3 |
| Paavalinkirkko | b741006 · 35834 | w27484138 | Vallila on 6 and 8 |

## Construction

The [Kaari extract](kaari.md) supplies the Helsinki building and roof surveys (EPSG:3879, N2000) and OpenStreetMap objects. The plan frames are fitted to the long sides of the surveyed footprints using a local origin. Heights are absolute. The Music Centre model also covers service structure b875020. No platform, track, wire, service or stop moves.

* Oodi’s ground-floor glazing follows the covered edge of Helle Kannilan aukio (w1268444342). This leaves about 471 square metres of the former obstacle free. The raised timber apron, upper wave and balcony are interpolations. See the [square](https://commons.wikimedia.org/wiki/File:Helsingin_keskustakirjasto_Oodi_2019.jpg) and [reverse view](https://commons.wikimedia.org/wiki/File:OodiFromEast.JPG).
* The Music Centre has stepped volumes, copper fins and a dark lobby. Its concert display uses a simple original pattern. See the [concert hall](https://commons.wikimedia.org/wiki/File:HelsinkiMusicCentre-7171.jpg) and [façade](https://commons.wikimedia.org/wiki/File:Helsinki_Music_Centre_01.jpg).
* The Opera follows the workshop, foyer, fly tower and lake-facing barrel glazing in the survey. See the [aerial view](https://commons.wikimedia.org/wiki/File:Kansallisooppera_ilmasta.JPG), [entrance](https://commons.wikimedia.org/wiki/File:LOp%C3%A9ra_dHelsinki_%282768446378%29.jpg) and [waterfront](https://commons.wikimedia.org/wiki/File:Finnish_National_Opera_Helsinki_2016_02.jpg).
* The [library](https://commons.wikimedia.org/wiki/File:Kallion_kirjasto_2008.jpg) has a rounded rear, central arch, oculus and a projecting stone entrance. The previous low triangles omitted two outside corners from its collision polygon.
* The [church](https://commons.wikimedia.org/wiki/File:Paavalinkirkko_08-2026.jpg) has a separate belfry and clock, pitched copper nave and a courtyard between the brick wings. The tower roof reaches the measured 68.1 m and the cross above it is estimated.

The photographs informed proportions and colours only. The compiler builds walking masks for Oodi, Kallio Library and Paavalinkirkko in `compiler/civic.py`. The two larger performance venues keep their existing ground outlines. Both still have approximated doors, glazing and equipment. Models are exterior only. The tower cross, boards, small awnings and church stairs have no individual collision. Trees, pillars and seats obscure some views. The small buildings in front of the church remain standard shells.

## Repeatable checks

Run the normal TypeScript build and typecheck. Rebuild the city with all inner routes so the eight relevant wall tiles are up to date. Run the following in the repository root.

```sh
python3 -m pytest -q tests/test_civic.py tests/test_facades.py
node --test tests/civic.test.mjs tests/walls.test.mjs
python3 qa/civic.py
```

The WebGL check records ten in-car and six exterior views. It uses the actual cab and seat origins and a fixed aim at each landmark. The mesh checks include both tiers, nondegenerate faces, measured heights, replacement ownership and complete disposal. The ground checks include the open side of the balcony, courtyard and both missing library corners. Physical phone performance has not been measured.
