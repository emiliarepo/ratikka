# Both eastern Metro branches on the regional city

The loopback selector runs M1 to Vuosaari and M2 to Mellunmäki at the
same time. The shared timetable has 22 stations from Tapiola or 30 with
the complete western extension. Walkers can take the next train from
either branch at a shared stop.

## Reproduce

Use the read-only compact candidate. Its city/city.json SHA-256 is
`6b5df094c907f405d2bf5bf4c29225c9fbc599d4e13f5ab346c726d5a14ac780`.
The QA server mounts its `city/`, `trunk/`, `vuosaari.json`,
`mellunmaki.json`, `matinkyla.json` and `kivenlahti.json` at the site root.
The four supplements are siblings of the two directories.

```sh
candidate=/Users/emialis/.t3/worktrees/ratikka/t3-f7b6b359-15e6cb008c255c9b/.local/regional
npm run build
fixtures=$(mktemp -d)
ln -s "$candidate/trunk" "$fixtures/geometry20"
for name in vuosaari mellunmaki matinkyla kivenlahti; do
  ln -s "$candidate/$name.json" "$fixtures/$name.json"
done
METRO_LOCAL="$fixtures" node --test tests/metro-east-through.test.mjs
.venv/bin/python -m qa.metro_east_through --candidate "$candidate"
.venv/bin/python -m qa.metro_east_through --candidate "$candidate" --west kivenlahti
.venv/bin/python -m qa.metro_east_through --candidate "$candidate" --west kivenlahti --audit .local/bridge
.venv/bin/python -m qa.metro_east_through --candidate "$candidate" --serve
```

Open the printed URL, choose Ride or Drive, then switch between M1 and M2
and reverse each direction. Add `--west matinkyla` or `--west kivenlahti`
to extend the route. The eastern pair uses `session-east-both`. Western
QA keeps its existing checkpoint quarantine. The tests check in-memory
restore with either configuration and cold Continue without the western flag.

## Composition

`combinedEasternTracks(base, vuosaariBytes, mellunmakiBytes)` in
`src/metro/east-extension.ts` takes the archived trunk plus two ArrayBuffers.
For western service pass `{...trunk, ...await westernTracks(trunk, inner, outer)}`
as the base. The result exposes both source branches and a `tracks` object.
Build the static trunk scene with the original trunk, then apply
`Object.assign(trunk, tracks)` before constructing the timetable. Keep the
original object so the archived access proof survives. Use
`service.forLine('M1')` or `service.forLine('M2')` to get a direction pair.
The latter also owns the Tapiola pocket.

The regional client hydrates the selected city's tiles and calls
`fitEastTile` once with archived access before applying street fits.
The uncorrected regional input disagrees with the trench at 36_-23,
37_-23 and 37_-24 and the aperture at 38_-25. Only the compact candidate
is enabled. Do not mount archived tile bytes as city terrain.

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

The regional audit loads all nine guarded cells from the city, checks
pavement and contact on both sides of 15 thresholds, and steps Line 12
for five frames per direction and rate. It captures the bridge approaches
and the omitted sea cell 47_-22 in both directions from the cab and
saloon. The rail deck replaces the generic crossing w466088453. The
parallel road and footbridge stay in place. Pier spacing is approximate.
The audit checks that the sea tile is never requested.

Full walks between each street and train, side-street views and the
remaining station photo gaps still need review. The optional vehicle
mark is absent from the compact city.
