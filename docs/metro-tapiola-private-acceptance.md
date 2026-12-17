# Private Tapiola acceptance notes

This is a local rehearsal, not a released corridor. Start from the verified
12-station integration revision and known full raw city, in a disposable
checkout. Keep the approved `qa/metro_corridor.py` list and legacy resources
unchanged. An explicit loopback-only experiment must not change ordinary boot
or make the preview part of the production site or R2 manifest.

`qa/metro_tapiola_inventory.py` checks the candidate against an independently recorded
SHA-256, exact station order and HSL directional boarding sides, the modeled H
entrance, service disposition counts, 12-stop timing/door compatibility and the
named raw HRI surface. Supply `--packed DIR INVENTORY_SHA256` only if someone
has actually built and independently reviewed a compacted inventory. It will
read and hash every member, require the same rail bytes, and reject the
10-stop pin. That does not enable release packaging.

Before calling the local experience good enough:

1. Verify the default menu still ends at Aalto (and validate the installed
   8-stop archive). The experimental asset must be absent in normal mode. Load
   the source-backed train and station only in the proper loopback preview.
   Rejection tests cover no extra directions/entrance aliases, shifted original
   runs, wrong train doors, no unknown digest, no known shorter pack under
   the preview name, and no active pin in the scratch checkout.
2. Launch from **Drive** and **Ride along** in the real title UI. Use both M1/M2,
   both directions, desktop and touch. Confirm moving manual train shuts
   doors and keeps controls 1×. For Ride, continue from the adjacent station,
   brake/open on the same correctly sided platform, and step off while stopped.
   Probe both jambs on all 24 direction-side M300 doors. Recheck the appropriate
   restrictions beyond the playable area: M1 timetable/routing label may be
   beyond the boundary; a westbound M2 is drop-off only there; distinction
   between actual terminating and through eastbound M2 duties must survive.
3. For turnback use measured **game** track coordinates, coherent time and
   the ordinary runtime scheduler. Exercise busy departures, approaching M1
   on both mainline tracks, a stalled pocket and a stale/invalid handoff.
   Ensure westbound terminal drop-off, cleared complete train at every
   merge, one physical vehicle while turning, no public boarding inside the
   pocket, no phantom matching of unrelated duties, no overlap, no skip to an
   arbitrary location and no discontinuity during delayed recovery.
4. Use **Explore on foot** to find H / Helmakuja. It is an elevated,
   signed approach; don't describe it as a new ground-level door. Retain the
   exact source key and refuse entry at the same XY below the raised deck.
   Follow the modeled threshold, lift and L hall on foot to both platform sides;
   turn and walk back, use the reverse lift, and land on the same signed deck.
   Omit unverified routes and floors, including lift U, rather than substituting
   a shortcut or silently merging bus and platform levels. Check the outside
   collision with an ordinary spawn, not a forced camera position. Test the
   lift while paused and alighting with held movement; no stuck/mid-air save.
5. Check real menu **Continue** on a moving train and a returned street save.
   Run the moving checkpoint against full 8- and 12-stop prior cities plus
   13→13. Add the entire serial migration matrix without changing archive
   digests. Save before Home and on renderer interruption; don't persist
   unstable door/lift states or restore a different vehicle.
6. Record captured street, vestibule, hall, platform arrival, cabin and return
   view at matched identifiable directions. Do not equate smooth gameplay
   with a survey of the real station. Note modeled levels, covered doors,
   approximate absolute heights and owner limitations separately.

## Why AINOA isn't a faster substitute for H

[HSL's August 2025 map][hsl] shows A on the AINOA/bus-terminal level and B
on Sammonsilta, two levels above. The raw point for A is inside a packed
shell; B needs a modeled elevated walking connection. Don't turn either into
a stand-alone street portal. [Espoo][espoo] and [Kaupunkiliikenne][operator]
independently document the raised level-1 Helmakuja route. The reported closure
of lift U was time-specific. This supports an H level-1 recreation, not a claim
about current U or G availability or a direct H-to-platform lift.

[hsl]: https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/metroasemat/tapiola_865x1180_11082025.pdf
[espoo]: https://www.espoo.fi/fi/uutiset/2024/11/tapiolan-valiaikaisilla-kulkureiteilla-muutoksia-25112024
[operator]: https://kaupunkiliikenne.fi/uutisartikkelit/muutoksia-kulkureiteissa-tapiolan-metroaseman-etelapuolella/
## Combined scheduled and cab modes

Use a normal verified 12-stop development city as the base, and only in a local
sandbox serve the reviewed `metro-tapiola-preview.rc` beside (not over)
`metro.rc`. The current preview also checks the source-backed H manifest and
tile bytes. Don't re-compress the city and assume the raw proof still applies.

- `/?metro-preview=tapiola`: scheduled 13-stop travel, M2 turnbacks, and H as
  the only modeled public entrance for Tapiola. Drive takeover is disabled.
- `/?metro-preview=tapiola&metro-cab=practice`: opt-in manual M1 and M2 with
  the same passenger timetable and live train spacing; no non-passenger
  turnback movements in this mode. This is not a test of manually holding
  an incoming M2 while its scheduled counterpart is sent into the pocket.
- No query: original city / service. All three keep distinct save keys. A
  supported earlier save can seed the private preview, without replacing the
  original storage key.

Run `python qa/metro_tapiola_h_acceptance.py` for the real picker, raised
threshold, both lift legs, pause and return. Run
`python qa/metro_tapiola_journey.py --mode ride` for scheduled loops, or
`python qa/metro_tapiola_journey.py --cab-practice` for the separate manual
controls and arrivals. The timetable, exact door measurements, rendered
behavior and on-foot access are complementary checks. Survey accuracy and
full city access beyond the modeled H deck are not proven by a good replay.
