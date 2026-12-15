# Fleet menu release check

Run from the repository root with a built client (`npm ci`), a prepared
`web/city`, and the Playwright browsers installed in the project environment.
Keep one run active at a time. The gate uses the loopback server and headless
Chromium from [the browser harness](../qa/browser.py). Add `--webkit` to run a
smaller second pass after Chromium closes.

```sh
# Public pack
.venv/bin/python qa/fleet_menu.py --directions 30 --long no
# Rebuilt pack with line 15 and both long-tram upgrades
.venv/bin/python qa/fleet_menu.py --directions 32 --long yes --webkit
```

For intermediate packs, omit either flag to detect that property. The gate
accepts the 15 original lines with or without the two line 15 directions.
It expects X54 on 4 and 5 only when both directions of that line advertise
long platforms. Line 5T stays short. Pin both flags for a release so missing
data cannot silently reduce coverage.

The check opens the real directory, reverses each line, searches both line 15
termini when available, and compares the stock buttons and fleet numbers.
It measures English labels at 320 and 375 CSS pixels and on desktop, with
light and dark system preferences. It drives an X34 on 11, reloads through
Continue, steps onto the platform and reboards. It then uses the pause menu
to ride line 4, compares the displayed departure with the loaded run, reloads
that service and waits for movement. WebKit samples lines 4, 5, 5T, 11, 12
and 15 when present and skips manual acceleration.

A nonzero exit indicates a failed check or missing browser. The printed rows
show the actual pack capabilities and the live and saved journey identity
after each successful transition. This checks layout geometry and service
identity. It does not assess scenery, visual contrast or frame timing.
