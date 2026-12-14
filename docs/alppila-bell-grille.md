# Alppila bell grille

This visual-only overlay keeps the packed shell for Alppilan kirkko (Kotkankatu 2 / Viipurinkatu 13–15, building `b740750`, municipal RATU 2673, tile `-2_-13`). It does not replace the walls, roof, foundation, collision, entrance or nearby street trees. It draws the dark backing and eight slim fins on the upper street face of the parish wing. The fins are approximate, inferred from the photographed proportions, not surveyed. Use only after a render confirms placement and eliminates ground-level clipping concerns around the separate entrance. No photograph is bundled.

[City of Helsinki Alppiharju character study, p. 53](https://www.hel.fi/hel2/ksv/liitteet/2021_kaava/4464_2_Ominaispiirteet_01_alppiharju.pdf#page=53) documents this 1957 white-painted masonry complex and the bell screen on the parish-hall façade. Page 89 shows it from across the tram street. Page 88 also documents the surrounding lamella blocks and corner planting; leave their surveyed geometry and planting intact.

## Fit and playback check

The exact public [packed tile](https://ratikka.emialis.chatgpt.site/city/tiles/-2_-13.rc) had SHA-256 `7486702d1a4597dee29a8d169a86cec5fdfe9bc34fef896c0bf201b942edb9e8`. The two triangles spanning the selected wall rise from 18.43 m N2000 to 25.06 and 29.15 m at the respective endpoints. The overlay spans only 23.18–27.25 m, reaches at most 0.24 m beyond the wall, and leaves the rest of the packed envelope unchanged. Geometry QA asserts contact with the face plane, clearance below its sloping upper edge, bounded triangle counts for both detail levels and disposal. A cloud Chromium run of the public game stopped at renderer startup, so actual visual QA is pending.

Check line 3 between Alppila and Linnanmäki (pohj.) in both directions. Use a cab pass and one pavement view from across Viipurinkatu, approximately `[-262,20,-2371]` toward `[-264,25,-2387]` in city metres. Inspect the low and high detail transition: read the fins as one architectural feature without fencing off the street, covering the separate raised entrance, creating duplicate wall flicker, or borrowing decorative features from other churches.
