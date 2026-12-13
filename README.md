# RATIKKA

A Helsinki tram simulator for driving, riding and walking. The first detailed corridor follows line 12 between Rautatientori and Yliskylän keskusta. The city is compiled offline from georeferenced sources.

## Development

Use Python 3.11 or newer, Node 20+ and a recent browser with WebGL 2. Run commands from the repository root.

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/python -m playwright install chromium --no-shell
.venv/bin/python sources/hsl/convert.py
.venv/bin/python -m unittest discover -s sources/hsl
.venv/bin/python sources/helsinki/normalize.py
```

Source services update over time. Preserve the hash-identified local cache to repeat a particular build. No data downloads are needed for the synthetic unit tests.

Read the [renderer evaluation](docs/engines.md), [baseline](docs/baseline.md), [HSL service and shapes](docs/hsl.md), [municipal geometry](docs/helsinki-sources.md), [bridge engineering references](docs/bridges.md) and [progress log](docs/progress.md).

Unofficial and independent of HSL, the City of Helsinki and the manufacturers. Respect the source terms in the linked documentation. This repository contains code and source inventories. The reference game and the raw data remain separate.

For the line 12 build, also acquire [regional terrain and streets](docs/ground.md), [physical rails](docs/rails.md) and [selected landmark textures](docs/textured.md).

[Compile a city and inspect the file format](docs/city.md) · [Open the native Metal viewer](docs/godot.md) · [Inspect orthophotos](docs/aerial.md) · [Review Espoo and HSY samples](docs/region.md)
