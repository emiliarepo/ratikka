# Local walking catchment

Run against the same packed city as the [lane screen](packed-lanes.md). Pass a start and optional named targets as **local X Y Z metres** (EPSG:3879 offset and N2000 height). Quote target names containing spaces. Use points on the intended **walking surface**, not an entire building's centroid.

    python3 -m qa.walk_catchment web/city --start 5650 6.78 -643 \
      --radius 40 --target "Next street" 5680 5.93 -643
    python3 -m unittest discover -s tests -p test_walk_catchment.py

This draws a square of one-metre terrain vertices around the start and follows unblocked pedestrian-type materials using cardinal steps. It excludes general carriageways and allows marked crossing materials, rather than treating a short walk through traffic as street access. Adjacent sampled heights must differ by no more than 35 cm. Start and targets snap to the nearest vertex and must be within 60 cm vertically of the packed ground; wrong-level points, missing tiles and targets outside the square are reported separately. Inspect the reported snapped vertices when reproducing a lead.

Use the reachable vertex count, furthest distance and named target results to compare the same start/radius across revisions. **Not reached in this window** means only that this terrain mask has no connecting chain inside this square; a finite window, basemap material, a sub-metre path, a separate deck, or an adjacent junction may explain it. Reaching the edge suggests the search window should be expanded, not that a route is proven. The screen does not certify accessibility, crossings, player collision, actual paths or whether an area is interesting. Review a small isolated pocket or failed expected link in the game before changing geometry. Don't promote a terrain-mask lead to a defect without a reproducible view.

## Public-corpus spot check

On the public manifest beginning `3ee20f59e2ee05b46`, the 40 m window in the eastern line 12 area checked 6,561 ground vertices, of which 1,957 had candidate surfaces and 207 were connected to the start. Both comparison pavement points at local (5640, 6.61, −643) and (5680, 5.93, −643) were reached. The lane audit's nearby lead at (5656, 8.17, −661) was on a non-candidate material. That helps distinguish a single questionable walking lane sample from a whole neighbourhood being disconnected; it does not prove a continuous player route or establish that a path is missing.
