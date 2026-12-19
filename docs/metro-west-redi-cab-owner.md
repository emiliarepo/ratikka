# Original westbound REDI rail (private Manual owner study)

This source-only helper covers the original REDI westbound deck from
6572.020267755598 to 6857.020108561481 m, including the actual H0026
Kalasatama north platform, right-hand doors at 6792.02011 m. The eastern
neighbor is the existing Kulosaaren metrosilta; the western neighbor is
the existing Sörnäisten metrosilta. It does not qualify either neighbor
beyond the rail join, authorize walking/alighting, or enable the native
cab in the menu. Nothing changes height, mesh art, timetable, culling,
Street/Explore/Ride, or the existing player camera/renderer.

The study reads the locally signed archive's original paths, real fitted
rail identities, station data and four exact tiles: 10_-10, 9_-10, 9_-11
and 8_-11. The retained bridge/approach and REDI far/near/place meshes
must still occupy their original Stage roots. A second copy, wrong
direction/line/run/offset, a branch/tail, wrong next stop, or any door
movement outside the physically sampled berth is not accepted. Range
is finite, with original roles retained across each joint for the
complete original 88.22 m consist, not just its reference point.

The bridge-to-REDI heads switch −3/+4 mm about the nominal entry. The
REDI-to-Sörnäinen heads switch −4/+6 mm about the nominal exit. At the
exit's +.762 m head a scan at 5.0 mm finds no top triangle; adjacent
0.1 mm samples either side are present. Other deformations were not
introduced to close this existing sub-millimetre seam. Both original
roles are retained in the finite join; hardware optics are still held.
2,280 quarter-metre rail/ground checks on the REDI span found a rail
height difference no greater than 0.46 mm and at least 2.670 m packed
terrain clearance below tested running steel. 6,936 shell/rolling
envelope probes and 36 right-door floor/clearance probes found no
obstruction in their tested scope. These are not global art/traffic or
a browser claim.

The older upward ray at REDI local (−4.4, 3.8, −20) still hits Valonauhat
at +10.375 m, more than 1.8 m below the actual +12.2 m running rail.
It does not intersect this cab/rail envelope; leave it unchanged.

App cff04ac86495c9a5d8af48e14a8da3c083addba3, city
ec841819bebac417d9de74f83fb80dee6fa148341d15fd22a06ee2602c7a0c9d:
ordinary CPU traction and brakes on the existing H0028 departures
(15 Hz M1 and 60 Hz M2), a genuine H0026 full door open/close while
traction is inhibited, and continuation through the original western
seam. The same Stage and Session clock/fleet stayed present in 494
qualified draw callbacks (not GPU frames). No wrong-side, moving,
off-berth or synthetic terminal door was accepted. Each active frame
reused the same scheduled train and retained static objects under the
existing renderer root. Before any activation, the exact cumulative
build still needs matched hardware optic checks and every other
ordinary cab contract, including the separate terminal alight.

The optional archive-backed test is selected by RATIKKA_WEST_REDI_PACKAGE;
it consumes already sealed data with no separate runnable build or
published route.
