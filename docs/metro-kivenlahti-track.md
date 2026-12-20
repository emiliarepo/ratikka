# Kivenlahti rail supplement

Use the [Matinkylä supplement](metro-matinkyla-track.md) and its pinned sources. The compiler reads both offline. It writes JSON to standard output and leaves the selector and city untouched.

```sh
python -m compiler.metro_kivenlahti .local /tmp/matinkyla21.json > /tmp/kivenlahti21.json
METRO_LOCAL=.local MATINKYLA_JSON=/tmp/matinkyla21.json python -m pytest -q tests/test_metro_kivenlahti.py tests/test_metro_west_extension.py
```

The output uses Matinkylä's original chainages. Prepend eastbound points except the last and append westbound points except the first. Each track adds five stops. Replace the previous patterns with the new ones. The six full HSL platform sequences retain their original dated trips and destinations. Each direction has 1,043 through trips with 24 calls to or from Itäkeskus and 876 Tapiola trips with 16 calls.

## Geometry

OSM relations 2390282 and 2390310 supply ways 543302059 and 543302060. Their terminal stop nodes lie near opposite ends of the island. Tunnel ways 1119332537 and 1119332538 continue the same rails beyond the relation endpoints. Use the paired platform outlines to centre the 90 m berths. Both rails continue at least 350 m beyond the centre. This geometry does not establish a crossover movement or a return duty.

The fit uses the remaining mapped track for smoothing at the terminal. The westbound smoothing scale is 35 m because 41 m moved the track more than 3 m from OSM. Both directions retain the 190 m minimum radius and 32‰ grade limit.

## Platform evidence

The [22 May 2012 project plan](https://www.lansimetro.fi/wp/wp-content/uploads/2017/03/1_matinkyla-kivenlahti_metro-hankesuunnittelu_web.pdf) states *laiturialue on tasolla* in each station design. The table gives PDF page numbers. These design levels lack a verified N2000 datum and as-built confirmation. The rock engineering sections give conflicting railhead levels for Espoonlahti and Kivenlahti on PDF pages 55 and 62. The simulation derives railhead from the platform using the M300 floor rise of 1.10 m and interpolates between level berths. Do not use this profile for surveyed clearance.

HSL diagrams and Länsimetro photographs show a shared island with straight boarding edges. Photo dates below identify the upload month. Street routes, lifts, tunnels beyond the mapped rails and station interiors remain outside this supplement.

| HSL station diagram and printed date | Design level and page | Operator views |
| --- | --- | --- |
| [Finnoo, 1 Oct 2026](https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/metroasemat/finnoo_865x1180_1.10.2026.pdf) | −35.70 m, 32 | [Platform](https://www.lansimetro.fi/wp/wp-content/uploads/2024/08/finnoo-asemalaituri.png), [Finnoonsilta lifts](https://www.lansimetro.fi/wp/wp-content/uploads/2024/08/finnoo-finnoonsilta.png), Aug 2024 |
| [Kaitaa, 14 Aug 2023](https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/metroasemat/kaitaa_865x1180_14.08.2023.pdf) | −14.70 m, 37 | [Platform](https://www.lansimetro.fi/wp/wp-content/uploads/2022/08/kaitaan-asemalaituri-970X545.jpg), [end screen](https://www.lansimetro.fi/wp/wp-content/uploads/2022/08/kaitaa-asemalaituri-970X545.jpg), Aug 2022 |
| [Soukka, 12 Aug 2024](https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/metroasemat/soukka_865x1180_12082024.pdf) | −13.70 m, 43 | [Platform](https://www.lansimetro.fi/wp/wp-content/uploads/2022/08/soukka-karuselli-02_netti.png), [lift bank](https://www.lansimetro.fi/wp/wp-content/uploads/2022/08/soukka-karuselli-06_netti.png), Aug 2022 |
| [Espoonlahti, 12 Aug 2024](https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/metroasemat/espoonlahti_865x1180_12.08.2024.pdf) | −13.50 m, 49 | [Platform](https://www.lansimetro.fi/wp/wp-content/uploads/2022/08/espoonlahti-karuselli-01_netti.png), [end doors](https://www.lansimetro.fi/wp/wp-content/uploads/2022/08/espoonlahti-karuselli-02_netti.png), Aug 2022 |
| [Kivenlahti, 12 Aug 2024](https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/metroasemat/kivenlahti_865x1180_14082023.pdf) | −24.00 m, 59 | [Platform](https://www.lansimetro.fi/wp/wp-content/uploads/2022/08/kivenlahden-asemalaituri_netti-1.jpg), [reverse view](https://www.lansimetro.fi/wp/wp-content/uploads/2022/08/kivenlahden-asemalaituri_netti.jpg), Aug 2022 |
