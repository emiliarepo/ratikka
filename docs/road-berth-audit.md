# Packed road berth audit

This offline audit samples the swept rectangular bodies of two movements and finds the last sampled upstream stop, first tail-clear position, and first whole-body geometric berth on the supplied receiving lanes. It does not change traffic.rc, simulate admission, or establish that a stop is legal or safe with live traffic. It rejects a disconnected or unlisted transition rather than projecting a straight-line extension. The scan uses each vehicle's dimensions (car, bus, cycle), checks elevation and runs at 0.5, 0.25 and 0.125m. Bounds are sampled, not a continuous clearance guarantee. A null result means the bound was not observed, or the supplied receiving lanes could not fit the full body; see berth_status.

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
