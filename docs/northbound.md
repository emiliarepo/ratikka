# Nihti to Pasila

Line 13 connects Nihti to Maistraatintori through Sompasaari, Kalasatama, Vallilanlaakso and Pasila. The return goes past the last passenger arrival at Nihti H0871, around the loop and back to the departure at H0870. It retains the vehicle, its orientation and the passenger's position. Line 12 still changes driving ends in its two terminals.

Choose a line number in Drive, Ride or Walk. The direction control switches termini. In the live map, switching the selected line changes only the view. Choose a tram to board it, or a boardable stop or clear pin to visit on foot.

## City and service data

The default build includes lines 12 and 13. Use `RATIKKA_LINES=12` with a separate output checkout for the smaller reference corridor. For development the three-line build uses `RATIKKA_LINES=12,13,11`. Use the same variable for the compiler, scripts that rebuild the extras and Python tests. Start from the [main build instructions](../README.md). On an existing line 12 cache, run `.venv/bin/python sources/north/build.py all` first.

- The [municipal and OSM extension](north.md) covers a 9,024 × 4,992 m grid. The December snapshot yields 1,071 occupied cells and 1,994 adjacent joins. Rail, walking and traffic coordinates have a common origin, keeping downtown in the same place.
- [Nihti](nihti.md) adds a forward connector in geometry. [The service layer](ajot.md) keeps the 13 published calls and gives the extra movement a running time using the rail speed profile. The ETA in the planner uses the final passenger arrival. [Measured platforms](laiturit.md) fix lateral source errors and stop offsets.
- The [survey profiles](pasila.md) distinguish the [REDI arcade](sornainen.md), the [Vallilanlaakso crossings](vallila.md), [East Pasila walkways](kansi.md) and [Pasilansilta](pasilansilta.md) from the ground or railway below. The [heavy railway](rata.md) extends from the Central Station yard to Pasila. [Tripla](tripla.md), [Kalasatama](redi.md), [paving](siltakivi.md) and [station traffic](vaihto.md) are drawn as separate layers.
- [Shared rail](sharing.md) owns each paired strip once. [Bonded rail tips](solmu.md), [contact geometry](contactnet.md) and [crossing movements](saattue.md) use the same alignments. The timetable still shows planned service. Braking behind the player and dispatch through a diamond can change actual arrivals.

## Checks

```sh
node --test tests/*.test.mjs
RATIKKA_POINTWORK_CITY=web/city .venv/bin/python -m pytest -q tests
node qa/network.mjs web/city
node qa/ajot.mjs web/city --13-only
node qa/kolari.mjs replay
node qa/kolari.mjs manual
.venv/bin/python qa/multiline.py --profile all
.venv/bin/python qa/routebook.py nihti redi cuts station tripla loop
.venv/bin/python qa/traverse.py --line 13 --speed 60 --quality 1 --shots
```

Omit `--13-only` in the three-line build. The [network audit](network-gate.md) distinguishes coarse distant terrain warnings from the actual driving surface. Check both the reports and the rendered views. The December two-line fixture has 2,621 scheduled trips and 2,550 linked movements. The boarding test covers 47 directional visits. The manual and replay tests exercise holds, late services, shared approaches and freshly loaded junctions at 10 and 60 Hz.

During development at 1440 × 900 on Apple M1 Max using Chromium ANGLE Metal, the accelerated 60 m/s line 13 pass sustained 60 fps in both directions. The outbound run had 5,892 frame intervals, p99 18.5 ms, worst 19.6 ms. Inbound had 6,317 intervals, p99 18.4 ms, worst 32.3 ms. Both passed the streaming checks, including 2,112 moving probes in total. These figures cover the initial complete corridor before the final pointwork and forecourt refinements. They do not measure other devices.

## Remaining checks

Estimates include exact pier dimensions, entrance details, overhead-wire supports, operating speeds, loop layover positions and some terrain below elevated structures. Lower-level walking clearances remain sensitive to small changes in the underlying map. The train timetable does not drive the parked commuter trains. The service week is a fixed snapshot.
