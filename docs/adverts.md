# Adverts

The posters advertise companies, products and services that exist only in RATIKKA. They are deadpan: the design is that of a real advert, with one joke that reads from across the tracks and a quieter one in the small print.

## Make a poster

Each poster is a script in `media/adverts/` that draws an SVG of 1200 × 1800. Text becomes outlines, so the game needs no fonts.

```sh
python3 -m venv .local/adverts/venv
.local/adverts/venv/bin/pip install uharfbuzz resvg_py pillow
python3 media/adverts/fonts.py
.local/adverts/venv/bin/python media/adverts/kuvatesti.py
.local/adverts/venv/bin/python media/adverts/publish.py
```

`publish.py` writes a WebP of 640 × 960 below 46 kB to `web/adverts/` and a sheet of all posters to `.local/adverts/sheet.png`. Add the name to `posters` in `src/town/adverts/choice.ts`.

- Give every company its own mark, colours, type and picture style. Two posters must not look like one designer made them.
- Look at the picture at full size and at 120 pixels high.
- Finnish comes first. Do not print real phone numbers, addresses or web domains, and do not refer to anybody real.
- Search the [company register](https://avoindata.prh.fi/) and the web for every name. All names so far were checked on 24, 28 and 29 December 2026. `Kotiovi` alone belongs to real estate agents, so the door is made by `Ulkopuoli`. Companies have `Lapanen` and `hiljaisuus` in their names, so the posters say `Toinen lapanen` and `Äänettä`. A creative agency has `Huomenna`, so the gym is `Huomissali`.

## Hang it

`adverts(world, station)` in `src/stations/parts/adverts/` collects the frames of one station. `frame` takes the lower corners as people see them, and the height. A wide frame holds two posters. Use it only where a real station sells the space, and leave maps, signs and art alone.

- A station shows six posters for two weeks. The next station continues where it stopped, so no poster hangs everywhere.
- Each frame takes the poster whose nearest copy is farthest away.
- All frames of a station are one mesh with one sheet of 1920 × 1936, about 20 MB with mipmaps. Touch devices use half the size, 5 MB. The pictures are fetched when the station is built, and the sheet goes when the station does.
- Every frame has the same light, `lamps`, as if lit from inside. A dark wall does not dim it.
- If a picture cannot load, the frames hold white paper.
- The long escalators of Rautatientori pass a number of their own, so they show other posters than the halls at the two ends.

A glass tram shelter has a lit case with two posters at its far end. All shelters draw from the same six posters on one sheet of three quarters of the size, 11 MB, and 5 MB on touch devices. It goes when the last shelter does. The code of the stop picks its posters, so the two sides of a case and the two platforms of a stop differ.

`python -m qa.adverts STAGE --out DIR` takes pictures of the frames in the game. Add `--phone` for the smaller sheet, or `--stops 12-0:3` for a shelter.

## Railway stations

- **Helsinki Central** has three wide screens of 10.4 × 2.5 m over the concourse, in `src/town/landmarks/central-tracks/screens.ts`. All three show adverts towards the station building. The outer two also show them towards the trains, and the middle one has the departures there. The owner of the screens lists these [five surfaces](https://paarautatieasema.fi/info/mainonta). Four more of 9.9 × 2.4 m hang over the doors to the platforms in the long hall, in `src/stations/rail/central-hall.ts`.
- **Pasila and Leppävaara** have lit cases on the platforms, in `src/stations/rail/advert-cases.ts`. They stand at a post of the roof and leave 3 m free in front. They use the same six posters for two weeks, like the Metro stations.
- Photographs of the commuter trains show only stops on their screens, and those of the Aviapolis platforms only information, so neither has adverts. No photograph settles where the frames at the airport and Tikkurila hang.

A wide screen shows eight pictures for ten seconds each. `media/adverts/wide.py` draws them at 2400 × 576 and writes a WebP of 1600 × 384 below 46 kB. `src/town/adverts/wide-show.ts` shows them, with one canvas of 3.3 MB with mipmaps for the concourse and another for the hall. `Kapsäkki` and `Takaisin` are real companies, so the case is by `Omin Pyörin` and the travel agent is `Paluupuoli`.

## Screens in the Metro trains

Every Metro car has a portrait screen on each side of its three doors, lit towards the seats. `src/vehicles/metro-screens/` draws them. They work in the train that the player rides, and are plain blue in the others.

- The next station fills the top of the screen, and nothing may cover it.
- `programme.ts` picks what is below it from the position of the train alone. `story.ts` holds the serial, one part for each stretch between stations.
- All screens share one canvas of 432 × 768, about 1.8 MB with mipmaps, and it is painted only when the picture changes.
- `media/adverts/screens.py` draws the still pictures, 98 kB in all. The game loads each the first time it is shown, and writes the numbers and subtitles over it.
- [Photographs of the cars](https://commons.wikimedia.org/wiki/Category:Interior_of_HKL_Class_M300) show where the screens hang and which way they face.

`python -m qa.train_screens STAGE --out DIR` rides past a few stations and takes a picture of each thing they show.
