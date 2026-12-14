# Inner network crossing grades

Local CPU prototype for 1, 1T, 5T and 9. Apply CONTROLS in the joint fit,
register after 12 bridge_sections, then prepare after rata, kansi, ylitys,
seiska and kanava and before railhead protection. Exclude the last four
7-1 controls when 9 runs. Expect zero 7 crossings at Atlantinsilta in
that case, keeping the deck. Check one traversal per leg of 5T and 9.

Keep same-level tram ties. The paired layer 2 Hämeentie rails cross
Junatie traffic, not another tram service at the lower elevation.
The diamond at −1973.274, 1919.686 is at grade. No tram pair requiring
exclusion was found. Bind 5T to 5 across both kanava spans and 9 to 12
across Pitkäsilta. Keep 9 on the shared Pasila profile. Preserve ordinary
street elevations above the two Ruoholahdenkanava tunnels. Their water
axes are on layer −1. Do not cut a surface channel.

Rata owns the heavy rail slab, ylitys the Baana crossing and seiska the
Velodromi, Hämeentie and Atlantic decks. Kansi retains Kirjurinkatu and
Junailijankuja. Only running decks enter land.canals. New overhead decks
use YLRE panels and mapped bridge members with the existing lowered
wire envelope. End heights and depths are estimates. Wallininkatu DEM
returns 24.51–25.41 m along the upper road, versus 17.4 and 17.8 m
on the tram approaches. Helsinginkatu uses the lower 3.04 m street
from rata, not the 10 m railway raster. Check deck intersections every
0.1 m and use the physical triangles for final walking and vehicle checks.

Run pytest tests/test_etelataso.py with the kaari cache. The fixtures
exercise the control targets before network smoothing. Combined grades,
sidewalk landings, abutments, moving clearance and renders still need
integration review. No public release.

Kaari OSM features.jsonl SHA-256 939109309d010d8e8620cba2bdd2d761f7443e1d41048086f7c0be2a11c354c2
and municipal streets.geojson SHA-256 9bd18a207dc86bbbe1efaabc158a86e992dd912d036799b4f8c7f0ca418a98f8.
