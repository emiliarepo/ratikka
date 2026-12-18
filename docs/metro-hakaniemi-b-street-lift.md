# Hakaniemi B: north entrance step-free layout, first car only

Do not advertise a step-free walk from the street to the train using this
one car. It serves the **Porthaninkatu vestibule and north ticket hall**.
The frozen private stage has the regular B stair and lower platform route,
but falls short of the authentic second lift bank. No southern doors, lifts
or retail-only areas are opened here.

## What the real station does

- The [7 November 2026 HSL cutaway](https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/metroasemat/hakaniemi_1730x1180_07112026_10kpl.pdf)
  shows a short lift beside the open north B stairs, then a separate deeper
  lift bank. The [1 October works notice](https://kaupunkiliikenne.fi/uutisartikkelit/hakaniemen-metroaseman-torin-puolen-kulkuyhteys-metron-ja-katutason-valilla-poissa-kaytosta-1-10-alkaen/)
  keeps north A/B for Metro, market-side D/E for shops only, and closes C,
  F, the old market connection and the southern platform lift. Use the
  selected December operational snapshot, not a forecast inferred from
  an old station drawing.
- The [City/HKL dimensioned 2020 drawings, sheets 9 and 10](https://www.hel.fi/static/public/hela/Kaupunginhallitus/Suomi/Paatos/2021/Keha_2021-02-15_Khs_8_Pk/989E2CDA-0B8B-C8F0-9729-75F437000000/Liite.pdf#page=9)
  give the +0.660m shared Lippuhalli K1 floor and an adjacent fitted
  delivery/service area, not an accessible route there. The plans show
  a +5.660m designed outer floor; the exact loaded B sill and the tested
  arcade are around +5.92m, retained here without manufacturing a step
  at the city threshold. The +5.920m B lift upper landing and cabinet
  width/depth are physical game fits, not a certified lift survey.
- The operator [opened the refurbished B and lifts on 1 December 2023](https://kaupunkiliikenne.fi/metroasemat/hakaniemen-metroaseman-pohjoinen-lippuhalli-valmistuu/).
  [Lasse Keskinen's B photograph, 25 January 2024](https://commons.wikimedia.org/wiki/File:Hakaniemi_metro_station_(Helsinki,_Finland)_northern_(B)_entrance_stairs_and_elevator_Jan_25,_2024.jpg)
  shows the brushed stainless lift face and head sign immediately right of
  the fixed stairs, tactile paving and the perforated white roof. The
  [architect's rebuilt hall photos/spec](https://www.arco.fi/projektit/hakaniemen-lippuhalli-ja-metroasema/)
  give pale stone, brushed trim, copper-toned acoustic slats and patterned
  light. The photo is not a game texture. Controls and labels belong at the
  existing public B vestibule and hall, not on a different street portal.
- [OSM's November 16 update 192045177](https://www.openstreetmap.org/changeset/192045177)
  gives the first public through-car n11230259883 (OSM levels 0 and −1).
  Its centre is (220.1341, −1278.9383) in the packed local plane. The
  street approach w1212157942 is on its south face, the +0.660 hall
  approach w1212157941 on its north face. The sibling fixed stair is
  n10719145719; it remains the same public B threshold.
- The second ride is via either n14384364966 at (222.5427, −1279.0367)
  or n3044136850 at (224.3685, −1279.1022). These separate through-cars
  serve −1 and −3, not the −2 landing of the monitored public stair route.
  Their bottom links w1580250903 and w300327913 join the paved transverse
  gallery w560325309, adjacent to both H0022/H0023 boarding strips.
  The authentic path transfers at the upper hall; there is no sloping
  accessible ramp, south shortcut, or single direct B shaft to −21m.

## Physical fit and hold points

The private switch is available only on the pinned 94502ad0 release under
loopback QA with both hakaniemi-north and hakaniemi-b-street-lift. It modifies
neither public entry inventory nor the permanent packed city.

The raw b879253 underside runs through the short shaft at +5.500m. The
digest-guarded fit splits just that plate within the car's own rectangle,
leaving the rest of the Lyyra building, original terrain/wall collision
bytes and both known street thresholds unchanged. The nearest corridor floor
and roof are opened with their own matching geometry; removing the authored
ceiling from the shaft is necessary even after the raw plate is gone. Local
terrain shading is cut under the authored upper compartment only. Through
doors are on opposite sides and interlocked, top at +5.920 and bottom
at +0.660. Carriage y uses the physical cabin clock; the passenger keeps
position horizontally, bearing and pitch and cannot save inside the car.
Timing is a fitted game value.

At the far end the actual −21m native floor is unsupported from the surveyed
lift stems to the old deck for most of the 7m north approach. A native
end wall obstructs the last 4.55m sampled segment, even though the preceding
aisle is clear. The closest checked rail axis from the proposed narrow
central walking centreline is about 4.85m, but that is not the clearance
of a full future gallery and moving train. At the −1 hall, the transfer
route toward the western deep car is already flat and unobstructed;
neither deep car has its corresponding deep corridor or operation in
this pilot. A measured narrower gallery, documented deck-end junction,
localized station-room cut and dynamic second-cab hardware are required
before counting a full step-free route. Keep the terminal's existing stair
mouth and unrelated public accesses untouched.

## Checks

    npm run build
    npm run typecheck
    HAKANIEMI_PACK=/path/to/exact-private-release/city/metro.rc node --test tests/metro-hakaniemi-{b-street-lift,north-fit,access}.test.mjs
    node qa/hakaniemi_b_lift_boundary.mjs /path/to/exact-private-release
    node qa/hakaniemi_b_lift_boundary.mjs /path/to/exact-private-release --fitted

The diagnostic reads the real tiles, station model and calculated tunnel
triangles with exact byte hashes, then reports body, floor and shaft
witnesses at actual source/fit coordinates. Model checks use both High and
Light, actual interlocked gate mesh rays, static volume rays and occupied
car movement both ways. They are not public accessibility or hardware
compliance tests.

The representative Chromium/Metal run started from **Explore on foot**,
selected the existing B entry, and used only ordinary arrow/W and E inputs.
It walked through the outside sill to the right-hand car, rode from +5.920
m to +0.660 m, then walked out through the opposite doors to the native
north hall. Recorded 498 ride frames, exact x/z/bearing/pitch throughout,
and a largest vertical frame increment of 2.64 cm. The one street seam
measured 3.67 cm of normal walking with zero yaw/pitch change. Original
Stage, city, scene, surface camera, fleet, roads and Metro service stayed
in place; no loading screen, main-frame depth clear or page/shader error
was observed. The CPU suite passed 10 tests, including the reverse ride
and empty call; this browser check intentionally did not duplicate them.
The screenshots confirm physical openings and a fitted brushed-steel cabin,
not final signage/interior fidelity or access to the island platform.
