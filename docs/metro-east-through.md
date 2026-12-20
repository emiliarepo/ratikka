# Eastern Metro through journeys on geometry20

The local client can run either Tapiola–Vuosaari or Tapiola–Mellunmäki. Each
uses the existing 16-station trunk and adds three stations. Choose one corridor
per page. The two branches do not run concurrently, so a change between M1
and M2 at Itäkeskus still needs a combined network.

## Reproduce

Use the pinned geometry20 archive in `.local/geometry20`. Copy the existing
`vuosaari.json`, `mellunmaki.json` and Mellunmäki `ground/` supplement into
`.local/`, or symlink them. The [M1](metro-vuosaari.md) and
[M2](metro-mellunmaki.md) notes describe the source files and compiler
commands. Use the M1 file with surroundings. The M2 ground directory needs
its own horizon, manifest and 48 additional cells.

```sh
npm run build
VUOSAARI_FILE=.local/vuosaari.json node --test tests/metro-{east-through,vuosaari,mellunmaki}.test.mjs
.venv/bin/python -m qa.metro_east_through
.venv/bin/python -m qa.metro_east_through --serve
```

The last command prints two loopback URLs. Select Ride or Drive, choose the
line and swap directions. Compare the map endpoints with the station list.
Continue uses a separate slot for each branch. The QA loader checks the
archived manifest and supplement hashes. Leave the regular selector,
published city and western overlay unchanged.

## Junction and timetable

The join keeps the exact last eastbound and first westbound XYZ samples of
the trunk. It discards the duplicate approach, station and call. It shifts
westbound trunk distances by the length of the new approach and clips the
branch track and structure spans at the seam. The city builds its original
geometry before the service starts using the longer alignments.

Match by service date and trip ID. Check the line, platform identifiers,
side and both times at Itäkeskus. The two files together account for all
3,838 trunk workings once. Retain the 87 westbound M1 workings from
Mellunmäki in the timetable. The reversible picker offers M2 on that
corridor. Only the Mellunmäki set contains the paired Tapiola pocket trips.

## Verification and limits

The browser test launches through the selector and then starts each
scheduled run at its first stop. It advances the real journey at fixed 15
and 60 Hz. In Drive it applies power and braking and cycles the doors at
intermediate stops. It renders WebGL 2 at calls, corridor section starts
and 30-second intervals. It checks run identity, stop order, restore and
a cold Continue. These are simulation rates. No frame rate was measured.

The lift probe starts at each platform lift and checks both landings.
The transfer probe places the passenger beside a train door, boards and
alights at the same station. These probes exclude the approach from the
street. Inspect the default cab and platform views at Itäkeskus and each
branch station. Some enclosed M2 spaces appear dark.

On 20 December 2026 the [HSL index](https://www.hsl.fi/matkustaminen/reitti_ja_asemakartat)
linked the diagrams recorded for [Itäkeskus](metro-itakeskus.md),
[Puotila, Rastila and Vuosaari](metro-vuosaari.md) and
[Myllypuro, Kontula and Mellunmäki](metro-mellunmaki.md). Those notes
contain the dated drawings, transfer evidence and photo references.
Some Commons photo downloads were rate limited. The shared wiring reuses
the station models and leaves their measurement gaps open.

Vuosaari uses the local ground mesh and entrance aprons. Mellunmäki uses
registered doors and extra cells with a matching horizon. Recheck both
against regional terrain, including tunnel mouths, bridge ends, clearance,
station shells and the full street-to-train round trips at each entrance.
The archive lacks optional vehicle-mark artwork.
