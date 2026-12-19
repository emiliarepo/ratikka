# Kamppi D: Narinkka → E → the existing Metro island

This is an independent private route, not a change to the west A/B/C
bank, public station inventory or rail coordinates.

## Real layout and grade

- [HSL's 1 October 2026 map][hsl] shows D feeding the green E deck.
  M is the same island already served by A/B/C at the opposite end.
  K is the purple **1–35 intercity waiting deck**, not an intermediate
  landing on the Metro route. The separate exterior night approach
  near Salomonkatu is not D.
- [Terminal designers' section and plans, Betoni 2/2005, pp. 50–51][betoni]:
  E/upper (+9.80) is flush with Narinkka, the Metro bank is #5, the
  opposite intercity stair is #4, and the lower (+3.50) intercity floor
  continues around the enclosed Metro bank. [Madrid's transit authority
  interchange case study, printed p. 64][madrid] gives original datums
  +15.80 (old higher outdoor level), +9.80 (E/Narinkka), +3.50 (K),
  −1.00 (parking), −13.50 (M). Use the original levels to read the
  section, not to replace the running RATIKKA deck at −15.00. [Current
  Kamppi centre directions][arrival] identify the Gekko Metro bank across
  from the K terminal entry in front of the supermarket.
- The indoor path comes from OSM D n256267084 through w474617813,
  w23654320, w23654331 and w23654332 to the genuine head
  n249350774; it does not pass through retail walls in a straight line.
  The K escalator begins separately at n256272637 (w23654333).
  The archived x/z near Narinkka D is an OSM forecourt point about
  0.68 m outside the existing procedural facade. The actual aperture
  is fitted to its visible plane, not moved farther in.
- The Beta archive's old bottom proxy u≈−86.67 produces just 33.44 m of
  horizontal rise from the Gekko head u≈−53.23. With the archived deck
  and the ordinary start/end transitions that is nearly 39°. The
  designers' drawn section, taking the independently documented
  E–M rise (23.30 m) as its vertical scale, supports approximately
  **44–45 m** along the same horizontal axis. The [2022 lower photo][lower]
  was taken looking up from within the stepped bank and the horizontal
  geotag is on the same axis within 0.15 m, *past* the OSM bottom proxy
  at u≈−91.02. The old landing is therefore a route marker, not the comb.
  The game fit's toe at u≈−98.01 preserves the original rail deck and
  joins before the mapped below-bank corridor node u≈−101.42.
  These are section-based and pictorial fits, not as-built survey claims.
- [2025 head][head], [2022 inner bank][lower] and [street view][street]:
  a rounded concrete and glazed threshold, pale ceiling cove, full-width
  three-lane bank, a white-lined upper and lower tube, exposed rock in
  the middle, and the lower metallic apron. Use original plain ceramic
  colour and shape in the game, not a digital copy of the public artwork.
  Notice that the outside says KAMPPI over its retained glazed frontage.
- The real D system has separate lift routes. No live step-free route or
  full public bus terminal has been implemented or qualified here.

## Acceptance on the frozen private build

- On the 94502ad0 archived city, regular desktop Chromium/Metal Explore
  in High walked from Narinkka D through the real E hall and east bank to
  the existing −15 m island; moved across its clear aisle; and walked
  the same route in reverse to native Narinkka pavement. The temporary
  route never claimed K or a lift, or removed the original island benches.
- The in/out crossings advanced 1.83 cm and 3.78 cm at frame scale;
  neither changed pitch or bearing. The same Stage, City, scene, camera,
  street traffic, fleet, timetable and Metro service survived all four
  observations. Surface and Metro clocks advanced together for 139.204
  simulated seconds. No transition loading, depth clear, hidden street
  actor in 419 inspected native street frames, or WebGL error.
- Build, strict typecheck, and 119 frozen regression tests passed.
  The first attempted lateral witness met a real packed-platform bench:
  the exact existing obstruction is retained, and a new witness takes
  the adjacent clear aisle. The true D silhouette and adjacent fixed
  facade are checked separately. Shop displays and local stone finishes
  are stylised interpretations, not claims of a surveyed interior.

[hsl]: https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/metroasemat/Kamppi_1730x1180_01102026.pdf
[betoni]: https://betoni.com/wp-content/uploads/2015/10/BET0502_s48-57.pdf#page=3
[madrid]: https://crtm.es/media/ov4jdg02/promoteo_julio_2007.pdf#page=72
[arrival]: https://www.kamppihelsinki.fi/en/arrival
[lower]: https://commons.wikimedia.org/wiki/File:Kamppi_metro_station_escalators_to_shopping_centre.jpg
[head]: https://commons.wikimedia.org/wiki/File:Entrance_to_Kamppi_metro_station_on_an_afternoon_in_April_2025.jpg
[street]: https://commons.wikimedia.org/wiki/File:Narinkkatori_in_June_2024.jpg
