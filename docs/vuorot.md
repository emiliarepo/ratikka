# Duty and traffic types

The browser loads the emitted core/duties.js, core/separation.js and sharing/index.js modules. Build the strict TypeScript sources before running the service checks.

## Input boundaries

Pass decoded turn data to dutyRoutes and DutyTable. Both validate target keys, reverse and connector flags, and dense, finite XYZ samples. A physical reversal needs a crossover. Timetable-only pairings can omit geometry. A table can use a subset of a larger city's turns. The route builder still requires a destination for each route.

Pass decoded sharing data to createSharing. Undefined or null yields an empty index for older cities. A supplied version 1 table needs spans, each with two distinct names and at least two strictly increasing station pairs. Optional crossing rows contain two distinct names and two nonnegative stations. Mapping a gap returns null. A reader with a narrowed Paths object can use `'sharing' in paths ? paths.sharing : undefined`.

## Session integration

- DutyRun adds optional pairing and vehicle fields to Run. ActiveDuty has a physical uid, number and flip. The arrival belongs to the departing service from its first instant at the berth.
- Separation accepts either Timetable or DutyTable through TrafficTable. TrafficEntry represents a live service. HeldEntry has a required local chart clock. SavedCar[] is the queue payload. Session should validate decoded saves before restoring them.
- Use Car for distance checks, including a parked tram. Session can combine TrafficEntry and its own parked cab type in its traffic list. A parked cab has no full service run. DrivingCab and DriveInput describe the small interface used by drive.
- RailSharing is the live index. Sharing is the validated source shape. No change to the shared route, service or RC modules is needed.

## Verification

Run the strict build and type tests, then the Node suite. Run `node qa/ajot.mjs --13-only` for the four-direction city, `node qa/ajot.mjs PATH_TO_SIX_DIRECTION_CITY` for the expanded city and `node qa/headways.mjs --strict` for line 12. Run the saattue tests with matching paths.rc and service.rc in each test tree. The expanded case skips in the smaller tree.
