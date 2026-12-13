# RATIKKA travel prints

Three original, self-contained SVGs share a 1600 × 900 canvas. Use centred cover sizing. The bottom 15% carries foreground colour beneath the interface. The prints use local vector shapes, system monospace numerals and a tiled SVG turbulence filter for paper grain. No linked images, fonts or runtime data are required.

- [Ilma](../web/prints/ilma.svg) frames car 638 with summer birches. The white nose, rounded jade transition, yellow trim and five sections follow the local X54 front and side views (`.local/captures/city638/user.png` and `.local/dev/x54new.jpg`). The cathedral, boats and wooded bend form an imagined view. The rails and sleepers are graphic approximations.
- [Ilta](../web/prints/ilta.svg) places the tram against the sun on Kruunuvuorensilta. The [bridge notes](bridges.md) and local water view informed the longitudinal diamond and cable fan. In broadside projection each of the 17 stay pairs per side reads as one line. The sun, vehicle scale, islands and deck curvature are composed for the print. The shores obscure the approach spans.
- [Tori](../web/prints/tori.svg) sets the tram against the station at blue hour. The tower, arch and four lantern bearers are compressed into one elevation. The clock, window rhythm, wires and snow reflections are stylised. The tram uses the same drawing as Ilma with evening colours.

## Checking the crop

In Chromium, place each SVG in a single image element on a marginless page with `width: 100vw; height: 100vh; object-fit: cover; object-position: center`. Capture at device scale 1 with viewports 1600 × 900 and 390 × 844. Local review captures are in `.local/prints/`, named by print and viewport width, e.g. `tori390.png`.

At phone width the visible strip spans approximately x = 592–1008. Ilma loses the birch trunks, most boats and the rear sections. Ilta retains the tram and tower but cuts the outer stays. Tori keeps two lantern bearers, the clock and the front of the car while losing most of the arch. These checks cover the artwork alone. Check the final interface separately for contrast over the rails and wet street.
