---
name: visual-check
description: Take matching before and after pictures of RATIKKA in the real client, by day and night, on desktop and phone. Use for any change a player can see, and before claiming that something looks right.
---

# Compare what players see

A passing test does not show that something looks right. Open every picture yourself.

## Get a city

The tools need a stage folder that holds `city/` and `release.json`. Reuse an existing one and treat it as read only. Otherwise download the published city once, about 1 GB:

```sh
python3 scripts/fetch_city.py .local/stage/city && mv .local/stage/city/release.json .local/stage/
```

On Windows, [set the computer up](../../../docs/rebuilding.md#pictures-on-windows) first.

## Take the pictures

1. Build the version you started from in a second worktree and point `--web` at its `web/`. Build your own version here.
2. Compare the ten fixed views at desktop and phone size in one browser turn. Set `STAGE` first.

```sh
python3 qa/turn.py browser .venv/bin/python -m qa.look "$STAGE" --against ../base/web
```

3. Inspect `.local/look/desktop.jpg` and `.local/look/phone.jpg`. The defaults are steps 5 and 2. Use `--levels 2 2` for the same step on both. A portrait touch page cannot measure phone speed or memory. For another camera or simulation step, use `qa.immersion` with `--view` or `--hz` and join the folders with `qa/pair_sheet.py`. For anything that moves or sounds, film the same ride in both builds with `.venv/bin/python -m qa.ride "$STAGE" NAME --out DIR [--web OLD]`. It drives with real input and writes the picture with its sound.
4. For outdoor scenes and lawn events use `.venv/bin/python -m qa.scene_gallery "$STAGE" --sheet TITLE NAME...`. It makes a contact sheet for each `--sheet`, and resumes. Add `--plan` to check the cameras without a browser.
5. For Metro entrances use `.venv/bin/python -m qa.metro_outer_views "$STAGE" Finnoo --out DIR`.

## Several agents on one computer

Hand in a list and start no browser. `qa/studio.py` builds all handed-in branches once and takes the pictures of all topics in one go. Its first lines say what a list holds and where the results are. Before you believe a fault, look into `result.json`: it names the branches that were built together.

`.venv/bin/python qa/flashes.py FILM...` counts the flashes of a film. The number is information and decides nothing: it also counts posters, trees and windows that rush past. Never slow, dim, cut or hold back a scene for it.

## Choose views that can prove you wrong

- The defect itself, from the place a player would see it, plus the same spot from the other side.
- One similar place that must not change.
- Day and night. Add rain or snow when materials or lights changed.
- The cab of line 12 in both directions, `12-0` and `12-1`, at `--hz 15` and `--hz 60`.
- Street level for ground, roads and buildings. Aerial views hide steps, gaps and floating parts.

Look for text too. Buttons carry short labels and live facts such as a distance. Do not add boxes that explain controls or messages about what the player can already see. Controls belong on the controls page.

A camera inside a wall, a tree or the sea proves nothing. Move it and take both pictures again.

The free camera (`lens.fly`) holds the game: cars and trams stand still in every film. For anything that moves, place the camera with `lens.operator`, or call `game.advance` yourself as `qa.ride` does for flights. Set `game.view='exterior'` when it stands outside, or the lamps leave out the track around it as if it were a cab.

## Report

Give the sheet's path, say what still looks wrong and add it to the issue you work on if you won't fix it now, and keep pictures out of Git. Draw calls vary between runs of the same build while tiles stream in, so do not use a single run as a cost. Do not time an ordinary visual change. [When to time](../../../docs/performance.md#when-to-time) names the exceptions, which get one round of `--against`.
