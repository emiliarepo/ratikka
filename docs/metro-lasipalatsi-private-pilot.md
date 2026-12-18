# Lasipalatsi F: separate continuous access pilot

Rautatientori's F is the 1997 glass pavilion beside Lasipalatsi, not
the neighboring dark emergency stair/ventilation structure. The
[operator's 2025 survey, p. 74, photos 8 and 9](https://kaupunkiliikenne.fi/content/uploads/2026/01/RHS-Rautatientorin-metroasema_Arkbyroo2025_saavutettava_netti.pdf#page=74)
documents the distinction, material, sign and glazing. The public door,
stair and western path follow OSM n189438734, 28903127, 18379003 and
23648234 into the E/S spine (23653322). Street height is from the
pack. Underground grades fit this shared path; they aren't a survey.

The real door sits 0.58 m inside the exact packed, low-detail pavilion
box `b832738`, tile `-3_-1`. Its original wall sweep includes body
clearance and blocks movement until about 0.90 m outside. Verify the
one 10-face source hash, draw the authored pavilion instead of that
packed box, and keep the packed pavement walls. Only an authored,
height-gated apron within 0.95 m replaces the overlapping footing.
The rear pane and short matching paver cap conceal horizon/terrain
where the pavement otherwise intersects the enclosed stair. No
neighboring building or track is replaced.

F is disabled unless the exact private city is loaded on loopback and
Central A, B, O and the E/S Sokos branch are enabled. To test its separate
street seam against the loaded game:

```sh
python qa/metro_street_threshold.py "$LOCAL_ORIGIN" --preview --lasipalatsi \
  --joint --door n189438734 --require-depth --require-state --width 1320 --width 390
```

For a complete Platform plus same-door return check, add
`--waypoints qa/central-lasipalatsi-f-waypoints.json` to that command.
The test uses real keyboard controls, not direct coordinate edits.
It does not certify mobile-device performance or touch. No accessibility
lift, neighboring emergency door, or alternate Forum retail entrance
is implied. No city archive has been changed or published.

The full desktop route completed all 45 checkpoints, including the
physical K1-independent western splice, the −22 m platform and return
to the original F pavement. The doorway retained the surface separation
object across 434 street draws, with no draw suppression, default depth
clear or view-angle change. Movement steps at the doorway measured
3.667 cm in and 3.194 cm out. The desktop and 390 px tests also passed
the shorter two-way stairs gate. The subsequent rear glazing/paver
finish was validated separately with a desktop seam and matched
renders, not passed off as a fresh full 390 px route.
