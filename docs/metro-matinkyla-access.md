# Matinkylä access in plan view

The [western inventory](metro-west-access.md) starts at lifts. This check starts on the fitted island, follows mapped paths to A–E and lists the first outdoor way separately. It leaves the city and the selector unchanged.

Use the same BBBike Helsinki extract (© OpenStreetMap contributors, ODbL) and [rail supplement](metro-matinkyla-track.md) as the inventory. Run from the repository root in the project Python environment.

```sh
export METRO_LOCAL=/Users/emialis/.t3/projects/ratikka/.local
export METRO_SUPPLEMENT=/tmp/matinkyla21.json
python -m qa.metro_matinkyla_access "$METRO_LOCAL/sources/extent" "$METRO_SUPPLEMENT" > /tmp/mak-layout.json
python -m pytest -q tests/test_metro_matinkyla_access.py tests/test_metro_west_access.py
```

The [HSL map dated 17 June 2024](https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/metroasemat/matinkyla_865x1180_17062024.pdf) labels the platform −2, intermediate level −1, terminal 0 and Piispansilta 1. [Länsimetro](https://www.lansimetro.fi/asemat/matinkyla/) assigns A–C to the east and D–E to the west. The JSON uses OSM levels throughout. Its `xz` table gives local metres by node ID after EPSG:3879 projection. Each segment lists nodes in outward order. Escalator lines represent banks. Direction of operation remains unknown.

## Platform and transfers

Both start nodes lie inside the fitted platform polygon. The check follows the crossways at those nodes, without extending them to the trains. The table gives the ends of each intermediate walk in local x,z metres.

| OSM way | Level | Start | End |
| --- | --- | --- | --- |
| East 490072445 | −2 | −11418.80, 1080.59 | −11418.35, 1073.84 |
| West 846354146 | −2 | −11569.38, 1144.59 | −11590.07, 1123.77 |
| West 846354149 | −1 | −11612.64, 1133.11 | −11632.74, 1141.73 |

- East node 5396172664 on 1085761907 leads to two escalator flights or either lift. Both lift nodes list −2 but lack a mapped walkway there. The lift traces go from −4 to 0. Take 490072453 to A or turn along the terminal via 490072455 and 995212972 to C. For B use mall lift 4822605944 or escalator 490072475 to 0.5. Corridor 995305242 ends at B. The separate flight to OSM 1 does not form part of that trace.
- West node 5396172665 on 1085761906 leads to three flights or two successive lift banks. The lower lifts have incident ways at −4, −2 and −1 but no stop tags. The two −2 approaches appear under `westLandingSpurs`. No passenger transfer there is assumed. The −1 passage leads to the upper lifts and the final flight. Way 846354156 joins D on Tynnyritie to E on Suomenlahdentie.
- Each eastern door has two lift paths and one escalator path. Each western door has four lift combinations and one escalator path. The 19 paths meet their respective `outside` ways at the lettered node. B opens onto a shared cycleway with designated foot access. The other four ways are footways.

## Visual and plan evidence

[Tony Hagerlund’s January 2018 series](https://www.hagerlund.net/fi/node/3372) predates the west opening. Compare the [closed west screen](https://www.hagerlund.net/sites/default/files/images/joukkoliikenne/matinkylan-matroasema/matinkylan_metroasema_1.jpg) with the operator’s [open west passage](https://www.lansimetro.fi/wp/wp-content/uploads/2020/09/matinkylan-lantinen-sisaankaynti-metrolaiturilta.jpg) and [lit escalators](https://www.lansimetro.fi/wp/wp-content/uploads/2020/09/matinkylan-lantinen-sisaankaynnin-liukuportaat.jpg). Use the [island axis](https://www.hagerlund.net/sites/default/files/images/joukkoliikenne/matinkylan-matroasema/matinkylan_metroasema_5.jpg) and [opposite train side](https://www.lansimetro.fi/wp/wp-content/uploads/2020/03/24721513967_b47704ebe7_h.jpg) for orientation.

The [east screen](https://www.hagerlund.net/sites/default/files/images/joukkoliikenne/matinkylan-matroasema/matinkylan_metroasema_8.jpg) and [closer operator view](https://www.lansimetro.fi/wp/wp-content/uploads/2019/04/24721512837_6649437b6c_o.jpg) show the offset between lift and escalator approaches. Follow the [illuminated incline](https://www.hagerlund.net/sites/default/files/images/joukkoliikenne/matinkylan-matroasema/matinkylan_metroasema_13.jpg), [landing beside the lift enclosure](https://www.hagerlund.net/sites/default/files/images/joukkoliikenne/matinkylan-matroasema/matinkylan_metroasema_15.jpg) and [mall entrance facing the ticket area](https://www.hagerlund.net/sites/default/files/images/joukkoliikenne/matinkylan-matroasema/matinkylan_metroasema_21.jpg). These photos do not locate the B threshold vertically.

[Espoo’s Finnoo partial master plan report, PDF page 42](https://kartat.espoo.fi/Documents/Ksk_Yk_dokumentit/Selostus%20Finnoon%20osayleiskaava.pdf#page=42) describes feeder traffic via Suomenlahdentie. [Länsimetro’s extension plan, PDF page 29](https://www.lansimetro.fi/wp/wp-content/uploads/2017/03/1_matinkyla-kivenlahti_metro-hankesuunnittelu_web.pdf#page=29) ties the alignment to the tracks beyond Matinkylä. Neither establishes as-built landing elevations. The [operator depth estimate](https://www.lansimetro.fi/uutiset/kuinka-syvalla-ollaan/) cannot supply those heights.

Before enabling entry, obtain sections with a height datum, verify west lift service and B’s split level, and check both faces of each outer door against street grades. Confirm widths, gates, operating directions and hours. No client walkthrough or bake was part of this local check.
