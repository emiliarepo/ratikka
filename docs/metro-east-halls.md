# Eastern public station walks

The playable scope is the [ten existing street approaches](metro-entrances.md) from Hakaniemi to Kulosaari. Counting the two destinations from each of Kalasatama’s two doors gives **12 walks**. This changes neither the packed public anchor positions nor the timetable. The renderer uses procedural geometry and signs, not photos.

## What was matched, and where the model takes liberties

Control points follow the public ways in the [OSM connection audit](metro-connections.md), © OpenStreetMap contributors, ODbL. Street and platform heights are from the pack; intermediate levels are estimates. Straight segments hold flat halls and stair banks. Analytic circular corners avoid discontinuities in the walking camera. An approach must begin on the game’s outward-facing bearing reversed and finish pointing into the boarding area. Some real stair runs and turns therefore need more space in the game. Compare the **order of spaces**, not metre-accurate door-to-door distances. The game loads one selected route at a time: sharing a hall axis does not yet mean you can change exits mid-walk. Lift fronts are scenery. Stair flights use the existing moving-belt mechanic, including where the actual connection is a fixed stair or lift.

### Hakaniemi / Hagnäs

- A and D have different concourses. Both now have a street transition, ticket hall, long descent, lower transverse link and final short descent. The Toinen linja initial turn and longitudinal run are offset to keep the street bearing and fitted landing. The southern route stays playable as in the pack, not a reconstruction of [temporary restrictions](https://kaupunkiliikenne.fi/uutisartikkelit/hakaniemen-asemalla-uusitaan-etelaiset-laituritasolle-vievat-liukuportaat-kulku-metroon-1-10-alkaen-vain-pohjoisesta-sisaankaynnista/).
- [Arco’s northern hall](https://www.arco.fi/projektit/hakaniemen-lippuhalli-ja-metroasema/) and [May 2025 eye-level photo](https://commons.wikimedia.org/wiki/File:Northern_ticket_hall_at_Hakaniemi_metro_station_on_an_evening_in_May_2025.jpg) show a bright central ceiling framed by dark timber, continuous red and white fascia, and retail glazing, not a colonnade. [A’s escalator photo](https://commons.wikimedia.org/wiki/File:Hakaniemi_metro_station_%28Helsinki%2C_Finland%29_northern_%28A%29_entrance_escalators_Jan_25%2C_2024.jpg) shows green illumination; the game approximates it on the lining rather than the treads. D’s finishes and room depth are inferred.
- [Operator platform photo](https://kaupunkiliikenne.fi/content/uploads/2021/10/Hakaniemi_metroasema-1013x675.jpg): the high ribbed barrel and violet suspended runs already existed. A narrow central line of rounded wooden seating and freestanding two-sided information now keeps the long view open beside it.

### Sörnäinen / Sörnäs

- A–E converge at the **same world position and height** before one bank. A and C have mapped stair runs. B’s lift change and D/E’s outside stairs are approximated as walkable flights. [A looking down](https://commons.wikimedia.org/wiki/File:S%C3%B6rn%C3%A4inen_metro_station_%28Helsinki%2C_Finland%29_entrance_A_stairs_and_escalators_September_2023.jpg) and [C](https://commons.wikimedia.org/wiki/File:S%C3%B6rn%C3%A4inen_metro_station_%28Helsinki%2C_Finland%29_entrance_C_stairs_and_escalators_September_2023.jpg) show the difference between a glazed street opening and a more enclosed one. Street hoods remain schematic, particularly D/E.
- [Renovation photos](https://www.vmsuomalainen.fi/sornaisten-metroaseman-peruskorjaus/), [ticket hall](https://commons.wikimedia.org/wiki/File:Ticket_hall_at_S%C3%B6rn%C3%A4inen_metro_station_empty_of_people_on_a_morning_in_June_2025.jpg) and [bank approach](https://commons.wikimedia.org/wiki/File:S%C3%B6rn%C3%A4inen_metro_station_%28Helsinki%2C_Finland%29_entrance_to_platform_level_September_2023.jpg) informed the long, low gallery: glazed side, opposite ribbed wall and maps, dark guide strip, transverse ceiling lights. The model folds the changes in width into one long bay.
- [Operator platform photo](https://kaupunkiliikenne.fi/content/uploads/2021/10/Sornainen_metroasema-1013x675.jpg): keep separated yellow-lined bores, short fixtures set into a dark grid and cross-passages. Short return faces now carry enamel panels and collision, not just the two long faces. The central apron beside the landing remains open across the full width.

### Kalasatama / Fiskehamnen

- [REDI](redi.md) still owns the two signed street doors. Both are labelled A in the pack. From each door the two choices now start in the same **ground-level** room and unfold into separate returning stairs. The real ground passage is shared between doors too; the game represents it as two approaches so it can retain the opposing bearings. The fitted runs are not the exact stacked geometry. No new upper-level interchange is implied; see the [operator’s connector notice](https://kaupunkiliikenne.fi/kalasataman-metrokatko-2027/kalasataman-metroaseman-hermannin-rantatien-portaikkojen-valinen-yhdyskaytava-suljetaan-pysyvasti/).
- [Mall approach](https://commons.wikimedia.org/wiki/File:Entrance_to_Kalasatama_metro_station_from_Redi_on_an_afternoon_in_February_2024.jpg) and [stair view](https://commons.wikimedia.org/wiki/File:Kalasatama_metro_station_escalators_to_shopping_centre_April_2022.jpg) show glass returns, angled tube lighting, floor mats and slender fare posts. These inform the finishes, not a claim that the Hermannin rantatie doors are inside the mall.
- [Operator platform photo](https://kaupunkiliikenne.fi/content/uploads/2021/10/Kalasatama_metroasema-1013x675.jpg) and [daylight view](https://commons.wikimedia.org/wiki/File:Platform_at_Kalasatama_metro_station_on_an_afternoon_in_July_2025.jpg): separate side platforms under a rail-side suspended screen, with a bright strip and pendants over the glazed aisle. These are batched with the existing deck.

### Kulosaari / Brändö

- A turns into the lower vestibule and ascends to the west end of the island. [Vestibule, July 2025](https://commons.wikimedia.org/wiki/File:Escalators_at_Kulosaari_metro_station_on_an_evening_in_July_2025.jpg): paired escalators and adjacent right lift face, dark left recesses, ochre wall, interrupted lane marks and transverse fare line. The bright clerestory is a lighting approximation, not an actual upper-level void. [Entrance photo](https://commons.wikimedia.org/wiki/File:Kulosaari_metro_station_entrance_April_2022.jpg) shows the dark mullions and glazed doors. The lower street underpass is **not** carved through the surrounding terrain; some free-camera positions still clip into the existing urban shell.
- [Operator platform photo](https://kaupunkiliikenne.fi/content/uploads/2021/10/Kulosaari_metroasema-1013x675.jpg), [outside elevation](https://commons.wikimedia.org/wiki/File:Kulosaari_metro_station_%28Helsinki%2C_Finland%29_outside_September_2023.jpg) and [island references](kulosaari-station.md): slim paired central supports, suspended centre screen and daylight through the canopy wings. Removed a second underground station drawn on top of the surface model. This also removes the hidden duplicate obstacles.

## Verification

Run the build and strict typecheck. With a matching city installed:

```sh
node --test tests/metro-{east-halls,passage,halls,entrances,outer,kulosaari}.test.mjs tests/kalasatama.test.mjs
.venv/bin/python qa/metro_walk.py --hz 15 8 9 10 11 12 13 14 15 16 17
.venv/bin/python qa/metro_walk.py --hz 60 --frames 8 9 10 11 12 13 14 15 16 17
```

The browser indices above are for the eight-stop city; use the corresponding packed entrance indices for other versions. The Kalasatama jamb tests expect a compatible daylight fixture under `.local/metro-daylight/metro.rc`. The new hall test checks the number and order of levels, shared world-space endpoints and physical floor/headroom in both quality modes, including both Kalasatama decks. The browser walks test actual street handoffs, belt travel, the platform opening, and the return to each street point, not just standalone station renders.
