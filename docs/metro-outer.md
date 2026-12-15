# Ruoholahti and Hakaniemi interiors

The five-stop pack supplies the island corners, track poses, landings and bilingual names. The halls use the same local frame and portal edges as the three original stations. Sign diagrams run west to east in pack order. The endpoint labels refer to the playable section. Shared escalator banks have one approach sign with both letters and separate labels at the bank.

## Visual references

- [Metropolitan Area Transport station photographs](https://kaupunkiliikenne.fi/liikennointi/metrolla/metroasemat/) show [Ruoholahti](https://kaupunkiliikenne.fi/content/uploads/2021/10/Ruoholahti_metroasema.jpg) with a rock canopy, pendant lamps, glazed bands and circular forms. The [HAM description](https://www.hamhelsinki.fi/veistos/ruoholahden-tilateos/) explains the maritime blue and white palette. The model uses original banding, flared columns and a stepped circular centrepiece.
- [Hakaniemi](https://kaupunkiliikenne.fi/content/uploads/2021/10/Hakaniemi_metroasema.jpg) has a continuous slatted vault, violet suspended lighting, pale paving and timber seats beside metal information panels. A single line of furniture and two compact escalator banks leave boarding aisles along both edges of the roughly 10 m island.

All geometry and textures are procedural. The photographs informed the design only. Heights, spacing, escalator runs and finishes are visual approximations. The escalators represent street transitions and end inside the shell. These tests cover the station and train geometry independently of timetable, live departure boards and passenger simulation.

## Reproduce

After npm ci, put the five-station pack at `web/city/metro.rc`. Run `node --test tests/metro-outer.test.mjs` to check both M300 door jambs and the centre at three heights, the walking area, landing obstacles, diagrams and geometry disposal. Set METRO_FILE to repeat with a separate three-stop pack.

Run `.venv/bin/python qa/metro_outer.py` for the five-stop fixture. The shared station harness tests the longitudinal train and walkway envelopes and vertical landing clearances. The bore harness renders the actual M300 on the fitted track. Both directions and both quality settings use identical end poses at 15 and 60 steps per second. Inspect the 960 × 540 captures in `.local/captures/metro-outer/`. The station train view is an unobstructed sightline and the bore seat view is from inside the carriage. The comparison covers matched frames and does not measure throughput.
