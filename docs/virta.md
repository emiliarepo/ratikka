# Passenger exchange

Local integration, 14 December 2026. The X54 uses the articulated section frames and the same door widths and centres as the vehicle. Alighters go first. Waiting passengers step aside, board in single file and reach for a stanchion. A closing command turns back anyone who has yet to commit to crossing. Riders stay with their section through departure. Clock jumps reset the exchange.

The Valmet uses its truck chords, the cab partition offset and the staircase and low-floor heights from the vehicle specification. Short platforms use these openings for queues even before a vehicle arrives. The Valmet starts without extra standing alighters. Its boarders keep their hands free. Seated occupancy remains with Fleet.

## Checks

Build with npm run build. Run node --test tests/virta.test.mjs tests/pysakki.test.mjs for both frame rates, door reversal, side changes, short stops, stairs, grip and reset. Run node qa/virta.mjs for the X54 geometry sweep. Run qa/virta.py for repeatable X54 views at 08:30 from the cab, platform and aisle. The close platform view looks from 3.34 m off the centre line towards the front double doors. The camera moves independently of the driver.

The exchange has one standing place per opening. Alighters wait on the platform after leaving. Hands and shoes approximate contact. Backpacks may approach seats and the end door partition. The Valmet stair heights change discretely and the standing passengers do not have a modelled rail grip. Check moving feet and luggage in close views after changes to the vehicle interior.
