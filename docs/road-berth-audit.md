# Packed road berth audit

This offline audit samples the swept rectangular bodies of two movements and finds the last sampled upstream stop, first tail-clear position, and first whole-body geometric berth on the supplied receiving lanes. It does not change traffic.rc, simulate admission, or establish that a stop is legal or safe with live traffic. It rejects a disconnected or unlisted transition rather than projecting a straight-line extension. The scan uses each vehicle's dimensions (car, bus, cycle), checks elevation and runs at 0.5, 0.25 and 0.125m. The scan covers at most 22 m before connector entry and 32 m after its exit, clipped to each supplied path. The output shows each movement's first and last actual sampled center positions. The audit withholds a geometric berth beyond the last sampled center even if a later connected lane is long enough. Bounds are sampled, not a continuous clearance guarantee. See `berth_status` to distinguish an unobserved fit from insufficient receiving space. Stopping legality and live occupancy are separate unknowns.

## Reproduce the two Katajanokka replays

Use traffic.rc from an installed city with SHA-256 fac36ca1c6cf899c0deab5ab3e080b84733f9c61f7051166290e4c819b984a01. The pack is not in this change. Indices below are mode-local and valid only for this exact pack. Format: mode:incoming>receiving>selected continuation.

Run from the repository root (adjust CITY to the installed city location):

    CITY=web/city/traffic.rc
    python3 sources/traffic/audit_berths.py "$CITY" 'car:3415>3351>3350>3349>3348' 'car:3352>3386>3385'
    python3 sources/traffic/audit_berths.py "$CITY" 'car:3287>3362>3361' 'car:3404>3403'

- Original node 25413454: Sunday 14:00 walk replay, x960/z192; the paths are the selected car itineraries observed at road tick 3940. The turn via 3351 and 3350 first fits on lane 3349, ~19.24m after junction connector entry.
- Upstream node 30556088: same start with the rejected directional-ownership experiment, captured at road tick 1940. Both cars have geometric candidates on their first receiving lane. The command audits the two observed path fragments, not a production claim that the upstream experiment shipped.
- Re-run the first line without the suffix on 3351 to see the unresolved short receiving stub.

Additional size probes: the first bus and cycle continuations below are uniquely connected edges in this pack, **not** observed actor itineraries.

    python3 sources/traffic/audit_berths.py "$CITY" 'bus:4231>4230>4229' 'car:3415>3351>3350>3349>3348'
    python3 sources/traffic/audit_berths.py "$CITY" 'cycle:3798>3797>3796' 'car:3352>3386>3385'

The audit cannot determine whether a candidate occupies a no-stop zone, another live movement's exit, or a drivable surface wide enough for the complete swept chassis. Follow-on connectors in selected chains are geometrically joined, not independently cleared against all movements. A compiler-backed gate would need named physical receiving boundaries, keep-clear constraints, surface/provenance, and live occupancy before admission.

Synthetic audit tests (no city or dependencies required):

    python3 -m unittest discover -s sources/traffic -p test_audit_berths.py

## Source controls and limits

A read-only check on 15 December 2026 used 42 m half-width WFS windows around each replay junction in ETRS-GK25 (EPSG:3879). The [Helsinki Public Areas Register](https://avoindata.suomi.fi/data/en_GB/dataset/helsingin-kaupungin-yleisten-alueiden-rekisteri1) places the center and four sampled vehicle corners of all four candidate car poses inside mapped carriageway: Ankkurikatu feature 48718 and Kanavakatu feature 48398 (records updated 11 September 2026; feed published 14 December 2026). This is a point check, not a continuous swept-body or right-of-way check.

Helsinki's [KAMI street network](https://www.hel.fi/fi/paatoksenteko-ja-hallinto/tietoa-helsingista/kartat-ja-paikkatieto/paikkatiedot-tehokayttoon/digitaaliset-kartat) places the nearest mapped pedestrian-crossing centerlines 2.36–6.23 m from the four candidate centers (14 December 2026 feed). Use those distances as review flags, not as crossing footprints or legal stopping limits. [Drawing 7671](https://ahjojulkaisu.hel.fi/5F15662C-DEB9-CBCD-9780-947412300000.pdf) is a 1:500 traffic-control design [approved 24 January 2025](https://paatokset.hel.fi/fi/asia/hel-2024-009145/b278b9c3-6fd5-4308-b099-47959b98b647), not an as-built survey. The checked public layers do not establish the as-built stop-line, keep-clear boundaries, or stopping eligibility at either junction. Leave those fields unknown until verified with dated, location-matched evidence.

The [24 April 2026 decision](https://paatokset.hel.fi/fi/asia/hel-2026-001830/1bdcbcc0-f621-4316-8b99-6eee35235f29) approves [drawing 8126](https://ahjojulkaisu.hel.fi/187E7594-1D74-CC70-950E-9D9AE6E00000.pdf), including pedestrian-crossing changes on the Ankkurikatu–Linnankatu corridor. The drawing labels a 2.5 m crossing shift, but the public PDF has no embedded georeferencing; the shift has not been aligned to a packed candidate, and the decision does not establish that it was built. Helsinki's [2026 5 cm orthophoto metadata](https://kartta.hel.fi/paikkatietohakemisto/pth/?id=690&l=fi) dates the flights to 14–17 April, before approval despite the later publication date. Treat it as a pre-approval baseline, not implementation evidence.
