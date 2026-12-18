# Helsingin yliopisto C/G: Fennia-pasaasi

Private exact-city candidate, behind the same University artwork gate and a separate `university-fennia` opt-in. No packed routes, timetable, rail paths, platform footprint, surrounding exterior shell or original Metro access are replaced.

| Approach | Verified identity and topology | Fitted implementation |
| --- | --- | --- |
| C, Vuorikatu 14, OSM n176233847 | Separate public street entrance, a down escalator to Ruoka & Mat. The 2023 renovation retains the link with the lower Fennia passage. | Door fits the real Halonen/retail corner facade, not the slightly exterior OSM marker. The real bank bends left into one lower lobby. 36 treads are a fit, not a survey. Escalator machinery is represented as walkable treads only. |
| G, Mikonkatu 17 B–C, OSM n317565814 | Separate street-level public arched/gated entrance. No invented steps at the street door. Continues to Fennia, not straight to a train. | Narrow arched reveal and separate original pavement. West passage floor heights and materials are approximate. The protected arcade, lower food-court connection and real hall link are playable; the adjacent restaurant interiors and any working lifts are not. |
| Shared | Public Fenniapasaasi through OSM 37777867 (west), 1259067273 and 219553247 (under the street) to the existing ticket hall. | One join and one original station. Fennia's retail level is pinned to +1.70 by the City's building-control decision; exact original grade between it and the fitted metro hall remains unmeasured, so the model grades the under-street connector within the available run. No permit is treated as proof of current opening hours. No extra crossover on the island, no library/office access, and no extension to Forum. |

Sources: [HSL 7 November 2026 station diagram](https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/metroasemat/helsingin_yliopisto_865x1180_07112026.pdf); [operator-linked City Service Map 57960](https://palvelukartta.hel.fi/fi/unit/57960); [Building Control LP-091-2016-00114, page 7](https://www.hel.fi/static/rakvv/VIPA/KKV/2016/10-KKVPTK.pdf#page=7); [landlord public entrances and map](https://fenniakortteli.fi/ruoka-mat/); [Olla as-built renovation vs early construction studies](https://olla.fi/tyot/fennia-kortteli/); [Helsinki City Museum: actual G threshold, 25 Aug 2024](https://hkm.finna.fi/Record/hkm.50f715c1-48e7-4c02-ab01-9adb21c9a709); [Helsinki City Museum: actual C escalator interior, 27 May 2023](https://hkm.finna.fi/Record/hkm.b9e3aa1d-82c8-41ac-a086-657cc908a941). Photos are references only, not included as assets. No current timed passage closure or end-to-end step-free route could be verified from these; do not infer either from restaurants' hours or the thresholdless street symbol.

## Joined private candidate, not a release

Fennia joins the exact 34-door Kamppi checkpoint through one University hall
component, taking it from five to **seven** University thresholds and the
registered total to **36**. This preserves the independent Itäkeskus/Keilaniemi
route-owned pilots and both original lift groups, rather than counting them
as new registry doors. The optional B render clip from the donor ancestry
was not brought in. The existing B shell `b741008` and E shell `b740978` keep
their prior render arrays byte-for-byte; D’s `b832798` proxy, ordinary
ground, wall collision, roof and all unrelated shell identities are
unchanged. Only `b741738` and `b744137` carry the exact C/G owner cuts and
the matched generated frontage trim. Default street rows, floors and
pavement heights are not rewritten. No lift or retail opening hours are
inferred.

The final donor source and donor tests are byte-identical in this candidate.
The earlier real full C→original −22 m island→G representative is
`c85123e`, not the revision of the later captures. The picture-only follow-on
does not replace that functional receipt: the final `4e1c290` donor has
actual ordinary inward probes and clearer exact doorway views at both C
and G; the separate short outward/depth witness is on `c8c3c86`. There was
no repeat long browser itinerary on the combined source. Minor distant G
trim and approximate fitted interiors are not certified finishes.

The full grouped suite passes **186/186** exact owner, contacts, source and
compatibility tests plus **26/26** ordinary controls, with no skips. The new
grouped mouth test ran C `n176233847` (280 native approach and 105 authored
return steps) and G `n317565814` (321 and 102) individually under the same
36-door registration, each with eight wrong-level/solid-side controls and
actual loaded public Ground overlap after the crossing. A/B/D/E/F were
checked against the previous combined identities and stock contact fixtures.

Run `sh qa/metro_joined_components.sh PRIVATE_PACK FORUM_STOCK_CITY ORDINARY_METRO_RC`.
If a future change warrants another representative, use the cheap
`qa/metro_relay_preflight.py` first; then
`python qa/metro_university_shared.py BASE --route c-g --fennia-joined`.
The two new paths share the same connection, so this is not a request to
rerun the same hall for each label.
