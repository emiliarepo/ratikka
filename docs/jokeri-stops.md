# Line 15 station review

Local expanded 32-direction city, 15 December 2026. Client and compiler baseline `38f9925`, packed `paths.rc` SHA-256 `2f8cd73a3ecb3851cb9923b13e924cb27a4b956c9c3b374dcfba7016c8b8cc6a`. No release claim. Coordinates are local x, y, z metres. Easting is 25497000 + x, northing is 6673000 − z, y is N2000.

## Findings in priority order

1. **Huopalahti needs a visible way out.** On H0745 and H0744 the cab and window show the enclosed station and the walking strip fits beside the shelter. The standard street camera sees a cut wall or blank wall. Moving to reachable pavement still puts the viewer behind the striped tunnel wall. On H0745 a grey block also closes the sightline. The movement model accepted the 14.89 m walk from an outer door on each side via track surface to pavement. Check wall collision and station entrances against the tunnel geometry before treating this as a usable rail transfer. Neither the 38.22 m ramp-to-ramp connection including the door approaches nor the camera establishes a route upstairs.
2. **Five Espoo approaches need pedestrian surface review.** From both ramp ends, sampling every 15° at 3 m intervals through 36 m found no directly reachable pavement, asphalt pavement, granite, setts or crossing target at Linnoitustie E0765, Maari E0770/E0771 or Otaranta E0774/E0775. All five reached asphalt cycleway on a second search starting at 9 m. The Maari E0770 and Otaranta E0774 views show grass between the path and the platform edge. Linnoitustie shows a continuous grey path beside the stop. Check shared-use tagging and ramp joins before adding paving. This bounded probe can miss indirect paths.
3. **Changing direction can mean crossing a road.** Oulunkylän keskusta H0729 to H0728 has 130 m between middle landings. The shortest successful outer-door walk via two ramp toes was 99.44 m over several surfaces including asphalt and tracks. Kutomotie H0749 and Takomotie H0751 gave 63.10 m and 57.34 m over concrete roadway. The cab and street views show staggered islands. These walks test collision continuity only. Marked pedestrian routes, traffic conflicts and step-free access to external transit remain unverified.
4. **Compact stops lack full shelters.** The 2.85 m full-shelter threshold leaves Kauppamyllyntie H0714/H0715 (2.753/2.722 m), Hämeenlinnanväylä H0741 (2.810 m), Ravitie E0755 (2.805 m) and Keilaniemi E0776/E0777 (2.028/2.216 m) with sign fixtures. The walking views at Kauppamyllyntie and Ravitie show the exposed strip. H0741 sits under the road deck. Keilaniemi uses E0776 for both service calls and the street view includes adjacent furniture. Verify the source footprint before widening any strip.

No failed landing or recurring ramp obstruction justified a platform compiler change. The two terminal terrain measurements remain with the corridor lead.

## Reproduction and limits

After the offline client build, run `node qa/jokeri_boarding.mjs web/city` and `python3 qa/corridor_review.py --sections 0 --out .local/stations`. The latter also audits the whole alignment and exits nonzero for the two terrain findings. Inspect the stop results separately. The local menu audio request returned 404 during capture.

- Each direction had 34 calls. At both 15 and 60 Hz all five X54 door probes per call hit the intended berth, walking between doors succeeded and both ramp ends passed. The scheduled test starts a pedestrian at the departure, advances a frame, boards the offered trip, advances a frame, alights onto the expected berth and reboards the same vehicle. The two stub arrivals use the opposite departure at the shared berth. This tests 66 distinct departures and two reverse-departure checks, without a service-day simulation.
- For each direction, the local transfer probe paired stops in reverse order and tried all four combinations of ramp ends. It walked from the nearest outer landing via platform points at 1.83 m lateral offset to 1 m beyond the toe, then straight to the opposite toe and back up. At 3.8 m/s using Ground.move at both rates every nonterminal pair had at least one continuous path. Terminals share a berth. The separate approach search reached 26 sett, 21 asphalt pavement, 16 pavement and five cycleway endpoints.
- Two 544-frame passes used the same 800 × 450 noon summer clear setup. Each matched position, aim and field of view across rates for cab, passenger window, platform and street at every call. The default street camera chose platform on 49 calls. For the second local pass, toggle the cab doors and step the stationary cab two seconds at the selected rate before capture. Place the street eye 1.65 m above the walked endpoint, aim horizontally toward route pose s + 4 m with pitch −0.11 radians and 66° vertical field of view. The extra pass and transfer search were local probes. The standard command reproduces the first pass.

| Call | Route | s (m) | Second street eye (x, y, z) |
| --- | --- | ---: | --- |
| H0745 | 15-0 | 13040.760 | −2951.94, 18.69, −5459.99 |
| H0744 | 15-1 | 11436.030 | −2985.82, 18.44, −5382.18 |
| E0765 | 15-0 | 19258.633 | −7415.11, 29.43, −4547.51 |
| E0770 | 15-1 | 2182.529 | −7405.34, 3.97, −1963.62 |
| E0771 | 15-0 | 22332.548 | −7474.93, 4.48, −1975.32 |
| E0774 | 15-1 | 573.370 | −6177.65, 3.87, −1202.14 |
| E0775 | 15-0 | 23937.267 | −6201.60, 4.22, −1265.43 |
| H0729 | 15-0 | 7923.209 | 962.47, 22.23, −6630.55 |
| H0749 | 15-0 | 14314.422 | −3907.90, 13.61, −5077.78 |
| H0751 | 15-0 | 14710.457 | −4230.62, 16.00, −5301.72 |
