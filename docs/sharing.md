# Shared running rail

Both the compiler and renderer use directed tables of physically shared running lines.

## Integration

Call `compiler.sharing.compile_routes(routes)` after finishing heights and before exporting the paths. Store the result as `paths.sharing`. Pass finished alignments in first-claim order `12-0, 12-1, 13-0, 13-1, 11-0, 11-1`. Each needs `key`, horizontal `station`, local `xy` and N2000 `h`. Use metres from the beginning of the extended path, including any lead. Neither stop chainage nor the return alignment's projected `chain` is suitable.

Version 1 stores `{version: 1, spans: [{owner, other, knots}]}`. Each span contains increasing pairs of owner and secondary stations. Both endpoints are included. One table covers both directions of lookup. Every matching pair gets a table, even when a third route owns the geometry.

Import `createSharing` from `web/sharing/index.js` and call it once with `paths.sharing`. Missing data gives an empty index for older cities.

- `owner(key, s)` is true on unique or first-claimed rail. Split main rail and contact wire strips at secondary span endpoints, then test each piece's midpoint. Keep the boundary vertex on the retained piece. For a flush join use the owner's mapped pose at the contact. Preserve turnout hardware, stop visits and service data. Keep owner geometry loaded even when driving another line.
- `map(fromKey, toKey, s)` returns a horizontal station in metres or `null` outside shared ranges, including unknown or identical keys. Zero is valid. For same-route traffic use its own station directly.
- `ranges(fromKey, toKey)` returns the knot tables ordered by source station, with source in column zero. Treat these arrays as read-only. For upcoming conflicts compare distances to the two entry stations in each table. Clip vehicle occupancy to the span before mapping its ends. Account separately for vehicle length, reversing and switches. This index does not establish a safe headway or identify intersecting movements.

## Matching and limits

The compiler projects quarter-metre probes and terminal contacts onto the other sampled alignment. Runs require forward progress within 10% of source distance, horizontal separation at most 80 mm, height difference at most 100 mm and unit heading difference at most 0.09. The wider interior allowance accommodates independent curve sampling. At contacts both horizontal and heading limits tighten to 0.004 in metres and unit-vector distance respectively. A run must cover at least 4 m with probes within 2 mm spanning 12 m or 80% of a shorter run, whichever is less. Tables retain station changes above 2 mm interpolation error at probes and round to 0.1 mm.

This assumes approximately metre-spaced samples and an unambiguous nearest running line. Repeated traversals of the exact same track within a single path would need separate occurrence IDs. Reconcile heights upstream. A large profile mismatch deliberately breaks sharing.

## Local verification

Run `.venv/bin/python -m pytest -q tests/test_sharing.py` and `node --test tests/sharing.test.mjs`. The optional source test uses compiled line 12 from `web/city/paths.rc`, matched 13 and 11 from the local rail cache, and the Nihti extension on 13-1. Temporary alignments have no extra leads and inherit nearby line 12 heights within 1 m, with zero elsewhere. Rerun against final profiles and leads before accepting production contacts.

The fixture yielded nine spans, including the 65 m downtown overlap and 5.506 m Nihti handoff. Both directions share with 11 through Pasila on 13 and over Finkensilta on 12. Opposing tracks and the Koirasaaret terminal remain separate. The 10 cm sweep measured maximum horizontal gaps of 3.71 mm at endpoints and 48.34 mm inside spans. Maximum vertical difference was 15.25 mm rounded up. These checks cover geometry and stationing only. Inspect rendered joins and test traffic under load after integration.
