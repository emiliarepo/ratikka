# Guides

Read the guide for your task before you start. Each one describes the game as it is now. If a guide disagrees with the code, trust the code and fix the guide in the same pull request.

Studies, test runs, review logs and other one-off reports go in the pull request, not in this folder. When a change lands, add only what the next person needs to the matching guide: rules, sources, the reason behind an odd number. Git keeps the older notes that used to be here. To read one, run `git log --diff-filter=D --name-only -- docs`.

## Plans

Open work and defects are [GitHub issues](https://github.com/emiliarepo/ratikka/issues). A larger plan stays here only while its work runs.

| Guide | Read it when |
| --- | --- |
| [Ideas](ideas.md) | You look for something new to make. Nothing here is decided. |
| [Next graphics push](graphics-push.md) | You work on street-level looks, dusk, wet streets, clouds or the test corner. |
| [Cleanup plan](cleanup-plan.md) | You move folders, share code between vehicles or stations, or wonder where new code will go. |
| [Open branches](open-branches.md) | Your branch started before the folders moved on 22 December 2026. |
| [One authority over heights](height-order.md) | You change any pass that writes the ground. |
| [Coast line and the main line north](coast-line.md) | You work on the railway to Kauklahti or north of Hiekkaharju, or on its stations. |

## Code

| Guide | Read it when |
| --- | --- |
| [Architecture](architecture.md) | You are new to the code, or don't know which file owns something. |
| [Graphics](graphics.md) | You change light, weather, water, trees or materials, or see flicker. |
| [WebGPU](webgpu.md) | You write or change a material, shader or pass, or something draws wrong in one browser only. |
| [Performance](performance.md) | The game stutters, loads slowly or runs out of memory, or you change streaming. |
| [Renderers](renderers.md) | You want the measured results of the old Godot and Rust studies. |
| [Engines](engines.md) | You wonder why the game uses Three.js, or plan an engine trial. |
| [Interface](interface.md) | You change the menu, prompts, map, trip page or icon. |
| [Controls](controls.md) | You change keys, touch, gamepad, walking or cameras. |
| [Sound](sound.md) | You change music, announcements or effects. |
| [Encounters](events.md) | You add or change a street scene or seasonal event. |
| [Adverts](adverts.md) | You draw a poster or place an advertising frame. |

## Transport

| Guide | Read it when |
| --- | --- |
| [Tram service](service.md) | You change timetables, vehicle duties or terminals. |
| [Traffic](traffic.md) | You change cars, cyclists, signals or who goes first. |
| [Vehicles](vehicles.md) | You change a tram or train model, its cab or its seats. |
| [Rails](rails.md) | You change tracks, stops, grades or overhead wires. |
| [Track and street evidence](track-evidence.md) | You need the source of a stop, junction or grade on one line. |
| [Line 9 review](line-9-review.md) | You work around Ilmala or on Line 9 traffic. |
| [Metro](metro.md) | You change Metro stations, trains, timetable or street access. |
| [Metro stations, west](metro-stations-west.md) | You need the facts and sources for Kivenlahti to Lauttasaari. |
| [Metro stations, central](metro-stations-central.md) | The same for Ruoholahti to Sörnäinen. |
| [Metro stations, east](metro-stations-east.md) | The same for Kalasatama to Vuosaari and Mellunmäki. |
| [Metro station references](metro-station-references.md) | You need the current HSL diagram and photographs of a station. |
| [Commuter rail](commuter-rail.md) | You change the I and P trains, their railway or Helsinki Central. |
| [Ring Rail stations](ring-stations.md) | You need the diagram, layout or walks of a Ring Rail station. |

## City

| Guide | Read it when |
| --- | --- |
| [Rebuilding](rebuilding.md) | You build the city from its sources. |
| [Compiler and city format](city.md) | You read or write packed city files, or change the order of compiler steps. |
| [Source inventory](sources.md) | You add or refresh data, or need a licence, credit or hash. |
| [Survey downloads](surveys.md) | You run or repair one of the download scripts. |
| [Terrain, streets and paths](terrain.md) | You change ground, pavements, crossings, stairs or shores. |
| [Regional ground](regional-ground.md) | You change ground away from the tram lines, or smooth a finished city. |
| [Buildings](buildings.md) | You change walls, windows, roofs, doors or collision. |
| [Bridges](bridges.md) | You change a deck, its supports or what passes below. |
| [Landmarks](landmarks.md) | You add a landmark or choose the next one. |
| [Landmark evidence](landmark-evidence.md) | You change a landmark that exists. |
| [Check a built city](world-check.md) | You compare a new city with the published one before you publish it. |
| [Look at every street](street-scan.md) | You want to find floating houses, spikes of paving and blocked ways without a browser. |
| [Testing a city](testing.md) | You compare two built cities or look into a geometry finding. |
| [Test rides on a real iPhone](phone-check.md) | You want to know whether the game holds on a phone, or a phone is on the cable. |
| [Check a finished map on GitHub](map-checks.md) | You have a new city and want every check of it that needs no browser. |
| [City checks](city-checks.md) | You run the full-city tests on GitHub. |

## Publishing

| Guide | Read it when |
| --- | --- |
| [Web edition](web-edition.md) | You package, publish or roll back the public game. |
| [Desktop](desktop.md) | You build or test the Mac, Windows and Linux versions. |

Station work, picture checks, bakes, reviews and releases have step-by-step [skills](../.agents/skills).
