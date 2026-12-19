# Metro incident remediation at the time of the incident

This page records the earlier release. The [current Metro client](../src/metro/client.ts) uses separate cab practice only when the released eastern service has no shared Metro network.

Scheduled Metro service still uses the same exact public timetable and normal
Ride along between **Tapiola and Itäkeskus**, all 16 calls in either direction.
M1 and M2 continue to use their actual respective trip patterns; both tram
directions of Line 15, other trams, and Explore remain. The existing separate
Metro Cab Practice still has its real controls and distinct save slot. It is
labeled as a separate mode, not same-world Manual Drive. This revision does
not activate same-world Manual or change the timetable, maps, or city assets.

Staged **street Explore** invitation pending final production-format
verification:
- Central Railway Station: A (Asema-aukio), K and L use the original city and
  their physically mounted original station rooms. Kaivokatu B is outward-
  only and unlisted as an entrance. The tram-island O stair is unavailable
  in both directions and gives no route or threshold prompt. Its structural
  room stays in place so Central's proven shared gallery remains intact.
- Kalasatama: the existing Hermannin rantatie north and south public lift
  entrances use the original Stage, actual hall/lifts and their own thresholds.
- The only permitted street-origin train transfer in this initial scope is
  the physically verified Central A to Kalasatama South M1 doorway path;
  other scheduled trains still run and can be ridden using Ride along.
  Do not offer a street-origin rider Step off at an unconnected stop. If
  they miss the supported stop, Pause, return to the main menu, then use
  Continue from the original outdoor checkpoint. No silent disembark.
- Unlisted street entrances are temporarily unavailable. The city's Explore
  map only marks verified incoming doors. There is no legacy teleport,
  menu skip, or scene-switch fallback from a closed street entrance. Existing
  unsupported indoor Explore checkpoints are not overwritten or loaded into
  an isolated room; the last genuine outdoor checkpoint remains separate.
  Reopen more entrances only after ordinary street-to-platform-to-street
  acceptance on their real retainable geometry.

Compared with the previous public programmatic door set (38 unique packed
approach IDs), this is a material reduction in advertised street access:
five inward links and six usable physical thresholds at two stations. Some
verified modeled doors were absent in the old index; there is no claim that
33 actual doors previously worked. There is no Sörnäinen apron rollout in
this scope. Its optional source remains separately quarantined until the
physical comb and upper gate can share ownership. No older approval,
loopback key, speculative published receipt or altered service can qualify
this release.

## Shared tram and Metro behavior

No new loading screen, input handlers, save format, timetable engine or player
movement loop is introduced here. On the reopened doors, Explore retains the
existing city Stage and the same Session walker, camera, clock and movement
through the native street threshold. The proven M1 transfer uses the existing
train door, boarding and ride implementation. Filtering the actual Metro
approaches is station data and a release guard, not separate walking behavior.
The existing separate Metro driving mode and scheduled menu ride still use
their prior scene paths. That is legacy integration debt, not a new way to
implement ordinary Explore or a claim of full tram/Metro parity.

## Exact release discipline

The public app uses the genuine V2 companion check and the frozen native
contract; wrong mode, app, city, signature, geometry, missing historic roles
or borrowed contact decline. A fresh independently confirmed maintainer
decision on the precise prepared core is required to make the V2 companion,
then pin the dependent city manifest. Finish one outward/inward, in-station
and no-teleport check on the one normal, production-format paired artifact
before public approval. Verify protected Ride/M1/M2, Line 15, no cross-prefix
asset fallback, and inspect the actual exits rather than selecting an
unbound map pin. Roll back as a whole app/R2 pair, never only the HTML.
