---
name: station-work
description: Research, build or fix a RATIKKA Metro or commuter train station, from the street to the train. Use for platforms, ticket halls, corridors, lifts, escalators, station signs, entrances and the ground around them.
---

# Build a station people can walk through

One owner takes a station from research to the finished walk and fixes what the walk reveals.

## Evidence first

1. Fetch the current diagram from [HSL's station maps](https://www.hsl.fi/matkustaminen/reitti_ja_asemakartat). It decides the layout, entrances, platforms, transfers, lifts and accessible routes. Record its link and date.
2. Gather photos of every space from several angles, following the [reference checklist](../../../docs/metro-station-references.md). Never commit them.
3. Record missing maps and conflicts. Leave a gap plain instead of inventing detail.

## Build

- Reuse the shared parts for stairs, lifts, escalators, gates, signs, halls and platforms. If two stations need the same thing, extend the shared part. Do not copy it.
- Do not add a separate world, menu entry or mode for one station or line.
- Fix ground, roads and generic buildings in `compiler/` with a rule that helps other places too. Cover it in the client only when it blocks a walk today, and note when the cover can go.
- Halls close fully, with no gaps, flicker, floating or crossing parts. Floor guides keep one width and join at turns. Lift cars open on the right sides and match their collision. Signs are readable and whole.
- Outside, the foundation meets the pavement and a real street path leads to the door.

## Walk it

For every entrance, go from train to street and back at eye height, including the step-free route. Look back the way you came, up at the ceiling, and from the cab entering and leaving in both directions. Then:

- Take [matching pictures](../visual-check/SKILL.md) of each entrance and hall, day and night, and look at them.
- Run the station's tests and the [combined check](../check-changes/SKILL.md). An automated journey can pass through an ugly or broken room.

Report by entrance what matches the evidence, what is still wrong and what could not be verified. Record what stays wrong as [issues](https://github.com/emiliarepo/ratikka/issues). Do not call a station complete with an unwalked entrance.
