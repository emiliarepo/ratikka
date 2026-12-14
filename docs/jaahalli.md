# Helsinki Ice Hall northern entrance glazing

Helsinki's [building history survey](https://www.hel.fi/hel2/ksv/liitteet/2018_kaava/0789_6_Helsingin_Jaahallin_rakennushistoriallinen_selvitys_2018.pdf#page=6) identifies the curved, tall aluminium-framed glazing under the exposed concrete arch as the main street-facing composition. The overlay models that material contrast along a short upper-entry stretch. It does not replace the concrete shell or copy any artwork.

The positions follow the packed 3D shell `b739655` (`ratu 3073`, tile `-7_-12`). The glazing uses survey façade crown heights from 26.17 down to 21.61 m N2000, and a 13.22 m sill where the raised entrance pavement sampled 12.88–13.19 m. It does not span the lower pavement farther west. The overlay extends up to 0.121 m from the wall. Existing roof, ground, public entry stairs, walls and pedestrian blocking stay unchanged. Panel divisions are stylised, not a reconstruction of every doorway.

Lines 2, 3 and 7 pass about 63–66 m from the anchor. Run `node --test tests/jaahalli.test.mjs` after building; set `RATIKKA_JAAHALLI_CITY` to a matching city containing `paths.rc` and `tiles/-7_-12.rc` for packed footprint and all six rail checks. This distance does not establish an unobstructed view; moving-camera verification belongs to the registration pass.
