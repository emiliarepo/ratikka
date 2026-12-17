# Private east expansion acceptance

The release target is **Tapiola → Itäkeskus**, with Herttoniemi and Siilitie
in between. A private 14- or 15-stop artifact can help isolate bugs, not
substitute for the complete target. The test baseline is the verified
13-stop private branch and [its two separate modes](metro-tapiola-private-acceptance.md).
Keep the actual current published city and the earlier archive unchanged.

## Independent identity check

For a reviewed, newly produced local artifact:

```sh
python qa/metro_east_readiness.py .local/metro-13-base.rc .local/metro-16.rc \
  --candidate-sha256 <independently-reviewed-sha256> --stations 16
```

This compares the pre-existing station/entrance records, route order, shared
axis, train geometry, unchanged Tapiola pocket, all 3,838 trips' shared raw
times and the exact directional stop codes and boarding faces. Offset is zero
on the eastbound existing section; westbound's samples move in route-distance
space but not in world coordinates. It checks every shared interior rail
sample to 3 mm rather than a few station centres. Itäkeskus must be right/left,
not a copy of Kalasatama's right/right layout or the temporary third-track
exception. The source contracts are in the [HSL map index][hsl] and pinned
route audit; [the operator's temporary platform notice][track3] is an
exception, not the normal route. The JSON result is *rail identity only*,
never a release or actual playability claim.

`python qa/metro_east_readiness_test.py` runs positive synthetic and deliberate
mutation checks against the exact saved 13 archive. Its new east segment is
only test data. It cannot be mounted as a playable city.

## Still required on the real compiled 16

1. **Physical train clearance.** Test both occupied M300 track faces in both
   directions, including each articulated part and every actual jamb. Check
   both roads/walking links below the Naurissalmi/Kipparlahti spans and full
   building cutouts at Herttoniemi. Keep the public platform/hall heights
   distinct. The stage must not create collision-free rail by simply deleting
   a street deck or clipping a body.
2. **Actual service.** Prove the existing **fitted** timetable and holds remain
   fixed at the shared stops, particularly Kulosaari. New lines must retain
   HSL IDs, displayed destinations and the existing 876 scheduled Tapiola
   turns. Real Itäkeskus headsigns are beyond the playable boundary: no fake
   counter-direction or common spur across the divergence. Validate branch
   slot timelines, earlier/later arrivals, interrupted manual moves, player
   leaving before/after doors, and simulated headways across the full week.
3. **Player entry and walking.** Require declared real public door IDs and
   separately signed physical routes. Walk both sides to/through station
   halls at 15/60 Hz and both graphics tiers. Verify outdoor walks at true
   street, deck or bus level, reject the same horizontal position on the
   wrong level, compare recognizable station features to current maps/photos,
   and record which doors/lifts or pathways are still omitted. A menu pin,
   skipped transit or an isolated snapshot is not a continuous route.
4. **Save migration.** Test earlier 8, 10, 11, 12 and 13 to each useful
   longer build and back to the original *unchanged* keys, with both normal
   and independently labeled practice modes. Older eight-stop westbound
   train saves without origin need explicit coverage: the current older
   eastbound Ruoholahti fallback doesn't identify that new eastern prefix.
   Old unmarked ten-stop holds must use the historical Kulosaari boundary,
   not assume it is still the first or last station. Assert restored mode,
   original duty, position, exact current clock and first next step. Include
   train moving, doors open, early/late arrivals, held manual queue, pause,
   Home and native reload. Reject unsupported/ambiguous checkpoints rather
   than transporting the player or overwriting them.
5. **Release safety.** Loader must reject mismatched or unapproved data,
   normal metro.rc must reject experimental variants, and no UI should
   advertise missing stations or a third normal Itäkeskus platform. Final
   release needs a separately verified packed city, exact application/asset
   manifest and boot verification; the 10/12/13 versions and their immutable
   objects must remain available. No production changes are performed by
   this audit.

[hsl]: https://www.hsl.fi/matkustaminen/reitti_ja_asemakartat
[track3]: https://kaupunkiliikenne.fi/uutisartikkelit/itakeskuksen-metroasemalla-poikkeuksia-lahtoraiteissa-vaihteiden-uusimisen-vuoksi/

## Earlier checkpoint witness

The standalone `node qa/metro-east-legacy-probe.mjs` uses real archived
eight- and ten-stop saves and adds a synthetic 1,400 m prefix to the
westbound route axis, without changing its world geometry. Before the
compatibility fix, an eight-stop westbound legacy checkpoint was reported
as restored but displaced by about 1,171 m, and five unmarked ten-stop held
duties were all refused. Modern checkpoint and hold metadata preserved both.
Run with `--require-fixed` after applying the compatibility changes; this
still does not take the place of a moving restore in the actual 16-stop build.
