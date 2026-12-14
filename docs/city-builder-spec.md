# RATIKKA city builder

**Product spec · first draft**

## The goal

Build a Helsinki that feels like one place. A player should be able to drive a tram, get off at an ordinary stop, and walk a few blocks uphill or into a park without finding a bench in the middle of the pavement, a floating building, or a footpath that stops at an invisible boundary. The blocks between famous places should feel like real streets even when nobody has modelled them by hand.

The builder should turn several imperfect sources, plus our own corrections and buildings, into one playable map. Expanding the city should make it bigger without making it less trustworthy. The result should improve as we add better data or fix a specific place, without throwing away what worked before.

## One city, seen and used the same way

- The tram, road traffic, pedestrians, map and camera should agree about where routes, platforms, crossings, kerbs, stairs, entrances and buildings are. A pavement that looks continuous should be usable; a visible wall should be solid unless it has an actual opening.
- Different levels can occupy the same spot on the map. A bridge deck, the street below and a staircase between them are separate surfaces. The builder should keep each route on its intended level, join both ends of a bridge or path, and preserve real underpasses, ramps, terraces and access points. The seam between two loaded areas should not change who can go where or make a visible surface jump.
- Generated neighbourhoods should be worth exploring, not just scenery seen through a tram window. Even away from the tracks, players should find connected streets, sensible entrances, walkable parks and recognizable block shapes. Use clues grounded in the place: varied roofs, local street materials, vegetation and the rhythm of actual buildings. Save bespoke detail for landmarks and authored areas. Where the data ends, show the playable boundary honestly instead of implying a way through.

## Reconcile the sources, don't just stack them

Use whichever evidence is strongest for the part of the place we are building. The timetable says where a tram stops and when it runs; track and platform geometry determine where the tram and doors actually go. Building surveys are better evidence for a roof than a rough map outline. A city terrain snapshot can describe bare ground correctly and still be the wrong surface for a raised courtyard built later.

- Use current, attributable sources. Distinguish a built feature from a proposed one, and keep enough source information to explain a result later.
- If sources disagree, choose the more trustworthy one for that feature and level. Keep both when they describe different real surfaces. If neither is strong enough, preserve a previously verified result or flag the conflict. Don't average two incompatible levels into a hill.
- The same inputs and accepted edits should produce the same city. A refresh should show what changed, where it changed, and why. It should be possible to compare against and return to the last good city.

### Extra data worth checking first

| Evidence | What it should settle | What it cannot settle alone |
| --- | --- | --- |
| [Helsinki base map (kantakartta)](https://avoindata.suomi.fi/data/fi/dataset/helsingin-kaupungin-kantakartta): spot heights, contours and mapped edges | Local height and boundary checks at pavement, landings, banks and retaining edges, where the relevant points are available. | A nearby height point is not necessarily on the level we need. Confirm the surface and datum before fitting anything. |
| [Helsinki accessibility-route layer (WFS)](https://kartta.hel.fi/ws/geoserver/avoindata/wfs?service=WFS&version=2.0.0&request=GetCapabilities) and the [city cycling map](https://kartta.hel.fi/paikkatietohakemisto/pth/?id=665) | Check whether an expected street-to-stop or off-track link exists and whether it is a separate cycle route, underpass or road segment. The accessibility layer returned 1,210 line records on 14 December; sampled records include an assessed accessibility field and crossing-audio information. | Coverage is selective, and a route line does not define its width, slope or surface elevation. A missing record proves nothing about access. |
| [Service Map entrance and accessibility records](https://tpr.hel.fi/palvelukarttaws/restpages/ver4_en.html) and the [city's current API directory](https://kaupunkialustana.hel.fi/ohjeet-2/tpr-rajapinnat/) | Locate documented public entrances and look for evidence of a step, ramp or alternate accessible door. Join the specific entrance to the correct building and approach. | A service pin is not a door or measured threshold. Absence of an accessibility record does not make an entrance private or inaccessible. |
| [Helsinki laser point clouds](https://kartta.hel.fi/paikkatietohakemisto/pth/?id=84), [open NLS point clouds](https://www.maanmittauslaitos.fi/en/maps-and-spatial-data/datasets-and-interfaces/product-descriptions/laser-scanning-data-05-p), and [Aalto’s classified Kalasatama survey](https://doi.org/10.5281/zenodo.5578198) | On selected problem blocks, compare point profiles against a ground raster to look for separate decks, walls, roofs or vegetation. Prefer small representative samples before expanding coverage. | Capture age and occlusion matter; the 2021 Kalasatama survey cannot prove later waterfront construction. Sparse returns cannot resolve individual stair treads. Verify classification, coverage and terms before use. |
| [Dated Helsinki orthophotos](https://kartta.hel.fi/paikkatietohakemisto/pth/?id=690) and [commissioned Kruunusillat channel information](https://kruunusillat.fi/veneilijoille/) | Use imagery to tell whether a feature existed and where its footprint or stair flights run. Use the channel chart to constrain bridge undersides at the named openings. | Imagery alone cannot measure threshold heights. Channel clearance is not the rail or walking level. Keep imagery as reference unless reuse is separately cleared. |

Treat these as checks, not new requirements to download everything. Start with spot heights and entrances in Messukeskus–East Tripla, then use route datasets to check the connections out of the corridor. Record capture date separately from publication or download date. Give one survey shared by several products one vote, not several. Keep the chosen city date explicit so a drawing or an old shoreline does not silently replace a completed street.

## Keep the work we've already done

- Start from an inventory of the existing authored buildings, streets, platforms, crossings, walking passages, elevation fixes, and other accepted corrections. Keep the good ones by default. Importing new data is not a reason to delete a hand-built landmark, overwrite a corrected landing, or bring back a generic building in the same footprint.
- A manual correction belongs to a named place or feature and can affect just one thing: a height, a path join, a door threshold, a surface, an exclusion, or a complete building. Keep the reason, evidence and the part it is allowed to change. Apply it only where it still matches the place.
- If new data moves, replaces, or removes the underlying feature, flag the edit for review. Keep a working version where possible, explain the difference, and make it easy to keep, adapt or retire the correction. Never silently relocate it to the next building.
- An accepted correction takes precedence within its declared scope. Automatic checks still test it and report any new conflict, but they must not undo the correction on their own.
- Preserve good existing work, not every experiment. Drafts and unapproved previews stay out. A correction that only makes sense in an old build does not become permanent by accident.

## Fix common problems automatically

### Furniture and paths

Keep the actual walking route clear, including the usable width around a chair or bench, the approach to a door, the landing of a stair, crossings, ramps and the space to board a tram. Test rendered objects as well as anything that blocks movement; a path can look obstructed even if the player can walk through the prop.

- Keep correctly placed seating. Move an inferred chair to a believable safe spot on the **same level**, or omit it if there is no good spot. Do not scatter replacements into neighbouring slopes, cycleways, platforms or another elevation.
- For mapped or deliberately authored seating that visibly conflicts with the route, first check whether the path is the thing that's wrong. If still uncertain, flag the exact location for review rather than silently moving a known real object. Treat trees, signs, bins and other recurring obstructions with the same care.
- Check empty-looking pavements too: a clean path that is disconnected, too narrow, blocked by collision, or goes through a building still fails.

### Building heights and ground contact

A building has at least three different height questions: where the ground meets it, where its entrances or usable floors sit, and how high the roof rises. Get each right without moving the others unnecessarily.

- Keep a reliable surveyed roof, shape and absolute level. Fix a verified floating edge or buried door at the affected edge. Use a foundation, retaining edge, step or raised surface only where supported by the place. Do not flatten the whole site, fill a passage under a building, or lower a roof to match a bad ground sample.
- For a building without a usable height, infer a believable one from the strongest available evidence: a measured height, a storey count, or comparable local buildings of the same kind. Keep the roofline and block silhouette plausible, and distinguish an estimate from a measurement. An obviously bad tag or outlier should be caught rather than turning a small block into a tower.
- On slopes, judge all sides of the building and every known entrance. A wall gap on one side and deep burial on the other are not a case for a uniform height shift. A missing deck or stair should be treated as missing geometry, not disguised by changing building height.

### What the current data can safely tell us

- **Compare terrain locally, at the right level.** In the 2,171-tile baseline, all 4,032 shared height edges matched, even across mixed material resolutions. The two terrain rasters agreed within roughly 36 cm at 90% of about 65,600 sampled green and paved points, yet disagree by about 5.2 m at the north Messukeskus stair head and by only 9 cm at its toe. Flag the head as an upper/lower-surface conflict. Check materials, collision, bridge approaches and prop placement at seams separately; matching terrain heights do not test any of those.
- **Join identities before deciding what to build.** The pinned municipal records match 14,147 packed buildings by both feature ID and RATU. Check persistent identifiers and footprint overlap on refresh before carrying an override across. For stairs, two Messukeskus polygons line up with the same OSM stair. Treat that as a possible parent-and-flight relationship and check the landings before building either. Keep useful raw tags such as step count, level, access and ramps when available; the existing normalized extract did not carry step counts. A plan-view match alone never joins different levels.
- **Keep service stops separate from vehicle geometry.** Of 295 baseline platform records, 31 matched more than one GTFS stop row by public code. Use the feed’s stop identity, direction and service to resolve a platform; use the actual rail and platform edges to check boardable gaps, side and height. Do not snap a real rail or platform to a public stop pin.
- **Learn a roof-height fallback from representative buildings.** A held-out check on 13,638 municipal meshes with known storeys compared the current storey rule with typical mesh heights by building use, era and storey count. With whole 768 m blocks held out and the existing rule retained where a group lacked examples, the median error against mesh span fell from **2.15 to 1.33 m** and the 90th-percentile error from **6.12 to 4.50 m**. This supports a better fallback for unmeasured buildings, not a way to survey a roof or threshold. Show a range where the evidence is weak; keep surveyed roofs and validate separately on ordinary buildings outside the tram corridor.
- **Infer a connection only where a player could actually take it.** A short gap between matching path ends is a repair candidate when they share a level and both land on walkable ground. Check slope, width, barriers, the crossing on the far side and access in both directions. Never join across water, tracks, a retaining wall or private ground without evidence of a real crossing or entrance. For furniture, test the full occupied shape against that same usable corridor, not just its distance to a path line.

## How we know it works

The first proof should cover an entire short corridor plus nearby blocks, in both directions and on foot. It should connect to unedited streets at both ends. Include these known problem shapes:

1. **Messukeskus:** distinct upper and lower paths, with recognizable, walkable stairs and landings instead of rounded hills against buildings. No route is levelled into a deck or filled underneath it.
2. **Hillside block and park edge:** a genuine wall gap is closed without burying an entrance, filling an intentional opening, or altering a known roof. A neighbouring block that already works stays unchanged.
3. **Seat and narrow path:** an obstructing inferred seat is placed safely or omitted; an intentional bench remains. The path is visibly clear and usable in both directions, including at the tile seam.
4. **Bridge and off-track loop:** both approaches connect at the correct height. Walking off the tram corridor and back does not require hopping a seam or finding a route the map didn't show.
5. **Source refresh:** an accepted building and a hand-fixed junction survive a refresh. A deliberately broken source conflict is called out with its location and reason instead of quietly replacing either.

For the Messukeskus–East Tripla proof, name the stair toes, heads and landings, lower and upper routes, entrance thresholds, platform edges and one known-good neighbouring block. For each, report which surface it constrains, source date, datum, confidence and whether the builder kept, changed or flagged it. Add a Kruunuvuorensilta bridge-and-approaches check next, with separate rail, walking/cycling and underside controls.

Each candidate should show where it was checked, what it changed, which corrections it preserved, and which unresolved areas still need review. Show matched before/after views from the tram and pavement for visible fixes, alongside walking, boarding and continuity checks. An issue report says what we found; it does not count as a repaired street. A local comparison does not count as a released map.

## Out of scope for this first spec

No choice of engine, file format or implementation. No automatic promotion to the public game; beta is where we should try a complete, verified candidate first. No requirement to hand-model every block or invent missing details. The goal is a city where reliable generated coverage and worthwhile authored work make each other better.
