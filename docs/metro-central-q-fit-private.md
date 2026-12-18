# Central Q east Citycenter stair fit (private)

**Gate:** this prototype is separate from the already tested A→island→B
and J donors. No release, public registry entry, remote branch, asset
replacement, or new station terrain is implied. Neither P nor R is added
or declared closed.

## Evidence before geometry

- [Current HSL guidance drawing, 7 Nov 2026](https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/metroasemat/rautatientori_1730x1180_7.11.2026.pdf):
  P/Q/R are distinct ways on the Citycenter side and converge in the existing
  −1 Asematunneli. Q is not the railway-hall J, not the north pavilion L,
  not R's separate opposite-facing well, and not a new escalator.
- [Citycenter owner street photograph](https://sponda.fi/en/property/helsinki-kluuvi-kaivokatu-8-a-b/):
  the two long low clear openings along the actual south sidewalk are
  independently visible, with their real shop front and railway curb.
- [Helsinki and K2S, 30 Sep 2025](https://www.hel.fi/static/ksv/kaava/ak13011_selostus.pdf#page=97):
  p.96 shows two opposed western/eastern street wells; p.97 prints
  *nykytilanne*, the existing K1 wing around the real retail islands.
  Neither the p.98 K1 proposal nor future tram street furniture was imported.
- [City's field report, PDF p.27](https://www.hel.fi/hel2/ksv/liitteet/2019_kaava/5066_9_Maanalainen_kavely_ymparisto_LOPPURAPORTTI.pdf#page=27)
  photographs Q's lower dark-glass gate, fixed stone steps, low ribbed soffit
  and the Kaivokatu/Brunnsgatan sign. The generic older-entrance closures on
  p.66 are not evidence to remove this currently mapped entry.
- [City WMS](https://kartta.hel.fi/avoindata/esimerkki_wms.html), layers
  `Ortoilmakuva_2026_5cm` and `Kantakartta`, EPSG:3879 at
  `25496750,6673037,25496790,6673050`. North is negative local z.
  2026 imagery resolves the approximate west cap and east sill. The old node
  `n4733960685` at (−224.319, −43.951) lies **inside** the enclosure; modeling
  it as the outdoor sill would drop a player into the middle of the flight.
  The fitted east sill (−217.48, +3.707, −44.22) meets the unblocked archive
  pavement. Neither the exact construction dimensions nor the interior
  altitude are surveyed; this is a source-backed game fit.

## Runtime and checks

Mount the narrow opening only on the existing K1 owner's group/contact and
only with the original A/B upper circulation attached, in browser QA on
loopback, on the exact private `94502ad0…` release. There is no second lounge,
pose assignment, ride-route switch, platform duplication or building
removal. The roof footprint is only the measured Q well. Keep the earlier
proxy column at (−230.08, −44.20); trim only the overlapping old proxy below
the fitted treads and keep all adjacent city meshes and other entries.
The previously qualified J and A/B donor checkouts and their default route behavior are unchanged. Q's open renderer
must remain the original Stage with original Metro and street actors.

- CPU: 27 checks with no skips: Q at 15 and 60 Hz, multiple lateral starting
  points, both directions and retained pose, exact archive street lip,
  full roughly 70m swept walk to the existing J-side K1 junction and back,
  and older A/K/L/J controls including the correct blocked wrong-floor case.
- Exact High hardware proof passed on Chromium/ANGLE Metal (M1 Max,
  1320px). Ordinary Explore walked the actual east Q physical plane, old
  K1 and Compass via the west bank, the original island at
  (−345.124, −22, −59.542), and out through the same Q sill to original
  city paving (−213.538, +3.662, −44.476). There were 58 marked steps
  across the route and 238.05 simulated seconds. The transition steps
  were 3.667cm in and 3.520cm out; yaw/pitch changes were both zero.
  All 14,857/14,857 sampled draws were original city Stage and its High
  optics depth pass; on all 14,461 interior draws the owning room and
  existing Metro actors rendered together. No separate Metro frames,
  hidden actor groups, framebuffer depth clears, loading, clock mismatch,
  or camera/city/scene/roads/fleet/Metro-service replacement. No other Q
  browser, Continue, service mode, or production archive is qualified.
  The current utilitarian finish still needs a proper visual pass against
  the real photographs; this receipt is a functionality, not art, gate.

```sh
python -B qa/metro_central_q_fit.py "$LOCAL_ORIGIN" --out private-q-captures
```

Reference file digests: close city orthophoto `0c68dca5…86c20`; city base map
`0405fff4…15ced`; landlord exterior `705e01f4…74ef5`; 2025 official plan
`6c1f39c8…d704e`; Q in 2019 field report `8ef93fcb…fbabac`; original
K1 sweep `5e7cdc76…fab8`. These are private analysis copies, not game assets.

Exact app stamp `6fe64139ae976237447496a7b28bf838b2095c26` and unchanged
archive `94502ad0b5e020614a641bb619455f70d4bdb2a607d143bacd3e9e990abdbfe7`.
Local output `.local/q-high-072828Z/browser.log` SHA256
`985649a9362061050bbf9fc4ae8448d558bdc9fb00c44bdead6706ffceeeb055` and
preflight SHA256 `db9c7b79261242e6f85330edeb8649d494ef554bda467ecb6b4f807bafae6f8e`.
Full test exit `0`. Original Q before/inside/return, ticket hall, platform
and same-source sidewalk screenshots are in the run’s private `screenshots`.

The cumulative local integration retained this donor's matched lower gate,
sign and soffit only. It did not take the exterior coping/guard dressing,
and the Q sidewalk rail still needs its separate art review. Same exact
original treads, threshold/collision/terrain and local admission. The
recorded lower matched proof is from the original donor, not a fresh
browser playthrough of the whole cumulative checkout.
