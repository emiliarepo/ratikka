# Central Q lower gate visual comparison, local only

Mechanics remain the separately accepted `6fe64139` Q donor. The option
`110298574e9f3ad43354e5c44e68b562233d8794` puts lower bronze frames,
glazed panels, ribbed soffits, linear lights and the exit blade over the
actual same fit and current K1. It does not stand in for a fitted whole
original station, the west R stair or the mall entrance P.

The [City's photographed lower Q gate](https://www.hel.fi/hel2/ksv/liitteet/2019_kaava/5066_9_Maanalainen_kavely_ymparisto_LOPPURAPORTTI.pdf#page=27)
provides the bilingual wording and the dark glazed frame/soffit.
[Sponda's exterior](https://sponda.fi/en/property/helsinki-kluuvi-kaivokatu-8-a-b/)
suggests the low brushed lip; the rest of Kaivokatu and Citycenter were
not changed. The old projecting rail ends remain rough in the exterior
frame, and the surrounding K1 finish is still an approximation. The
lower entrance reads as an actual public gate now rather than an opening
behind a floating bar. This is not a whole-station art sign-off.

High Chromium on M1 Max, 1320px, ordinary Explore movement from exact
Kaivokatu pavement in both cases, on the same pinned `94502ad0…` archive.
All 794 baseline and 807 reference-fit observed frames kept the original
Stage and High depth. No detached renders, actor suppression, framebuffer
depth clears, object/load/clock resets or camera pitch changes. The lower
photographed positions differ by 8.7 cm and 0.27 degrees yaw, at identical
height/pitch; these are near-matched ordinary movement positions, not
camera setters. CPU 28/28: existing contacts and gate regressions pass;
more than 1,500 tread/actor-contact samples and the underlying vertex
positions are identical with/without the visual layer.

Private images `.local/q-visual-073723Z/screenshots`:
`baseline-gate.png`, `reference-fit-gate.png`, `baseline-street.png`,
`reference-fit-street.png`. Comparison exit 0; private log SHA256
`59bd15b19e9eb4de392310b67693ac23d549aefa183dc020458b64ff00391c36`.
No remote branch, production route, publication, or approval.
