# Expanded timetable check, 14 December 2026

The timetable applies a delay to all downstream arrivals and departures when an arriving vehicle cannot reach the first departure time.

The previous sort reserved downstream visits before finalising the terminal handoff. Eight Sunday 11-1 trips had impossible first legs. For example, the 07.17 service left H0606 at 26927 service seconds but had already reached H0629 at 26359. Its corrected arrival is 27030. Each vehicle now submits only its next reachable visit, using the previous actual departure plus the compiled leg minimum. The shared approach preserves the order established at the upstream stop. The published times and vehicle pairing remain intact.

## Local results

- node qa/ajot.mjs web/city passed for all 3,413 trips, 3,309 links and 80 platform visits. Both directions of all three lines passed driving and riding handoffs at 15 and 60 Hz. No berth overlaps or minimum-time violations.
- node --test tests/ajot.test.mjs tests/layovers.test.mjs passed all six checks with the local rails fixture available. The new expanded-city tests check every leg, continuous stage positions, closed stationary holds and arrival, boarding and departure at the second stop of all six routes at both rates.
- A separate 60 Hz scratch sweep from each following loop departure through the preceding car's terminal dwell measured minimum centre gaps of 45 m at H0606 and 55 m at H0870. A separate 4 Hz check of concurrent 12 and 13 approaches within the last 150 m of H0870 found no gap below 34 m. These are longitudinal samples, not a network collision audit. The original turn pairing can still produce long delays on Sunday.
