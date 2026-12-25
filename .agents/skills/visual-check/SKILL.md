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

## Take the pictures

1. Build the version you started from in a second worktree and point `--web` at its `web/`. Build your own version here.
2. Run the same views against both. Set `STAGE` first. Named scenes are listed in [qa/immersion.py](../../../qa/immersion.py), and `--view` adds a camera in local metres.

```sh
for side in before after; do
  web=web; [ $side = before ] && web=../base/web
  .venv/bin/python -m qa.immersion "$STAGE" cab-noon street-rain-night \
    --view "corner=94,1.7,-210,202,8,-315@23,clear,autumn" --web $web --out .local/views/$side
done
.venv/bin/python qa/pair_sheet.py .local/views/before .local/views/after .local/views/sheet.png
```

3. Repeat with `--phone` in separate folders. This is a portrait touch page on the Light setting. It is not a real phone and says nothing about phone speed.
4. For outdoor scenes and lawn events use `.venv/bin/python -m qa.scene_gallery "$STAGE" --sheet TITLE NAME...`. It makes a contact sheet for each `--sheet`, and resumes. Add `--plan` to check the cameras without a browser.
5. For Metro entrances use `.venv/bin/python -m qa.metro_outer_views "$STAGE" Finnoo --out DIR`.

## Choose views that can prove you wrong

- The defect itself, from the place a player would see it, plus the same spot from the other side.
- One similar place that must not change.
- Day and night. Add rain or snow when materials or lights changed.
- The cab of line 12 in both directions, `12-0` and `12-1`, at `--hz 15` and `--hz 60`.
- Street level for ground, roads and buildings. Aerial views hide steps, gaps and floating parts.

A camera inside a wall, a tree or the sea proves nothing. Move it and take both pictures again.

## Report

Give the sheet's path, say what still looks wrong and add it to the issue you work on if you won't fix it now, and keep pictures out of Git. Draw calls vary between runs of the same build while tiles stream in, so do not use a single run as a cost. Do not time an ordinary visual change. [When to time](../../../docs/performance.md#when-to-time) names the exceptions, which get one round of `--against`.
