# Elielinaukio 5

The west entrance to the [station yard](yard.md) runs beneath the hotel and offices at Elielinaukio 5. The station, trusses, columns, rail tops and platforms use a common coordinate frame with origin (−200, 0, −100) and yaw 0.052 radians. Elevations are N2000 metres. See [the integrated scene](../src/landmarks/terminus.ts).

## Evidence

- [Elielinaukio 5](https://elielinaukio5.fi/) shows the glass frontage, paired window panes, bronze canopy and roof lettering. The building identity is set as individual letters. The lamp rhythm, café furniture, interior lighting, flags and blinds are artistic interpretations.
- [NCC project record](https://www.ncc.fi/projektit/elielinaukio-5-helsinki/) and the [site history](https://www.schnitzler.fi/schnitzler/wp-content/uploads/2020/08/asema-ja-elielinaukio-yhs_pieni.pdf#page=8) describe the block over the western platforms. The [permit register](https://paatokset.hel.fi/sites/default/files/pdf-minutes/34-LLUPTK_07.10.-11.10.pdf#page=10) links the two street addresses. The older photographic survey contains branding that has since changed.
- Helsinki City Survey Services [3D building layer](https://kartta.hel.fi/paikkatietohakemisto/pth/?id=457), RATU 47206, city ID b739969. The mesh provided the massing and roof heights. No projected image, photography or other third-party artwork ships in this model.

The high frontage is about 48.33 m long at local z −182.3. The parapet reaches +33.4 m. The secondary prism measures about 83.4 × 37.4 m and ends at +25.86 m, with two recessed courts and two service blocks above. Both courts open towards the tracks above the low connecting storey at +14.45 m. Its west end contains the lift shafts. The northern façade crosses tracks 12 through 19. The southern ground floor recedes to make a glazed arcade.

Nine supports are positioned between tracks. Their spacing follows the mapped decks. The exact column footprint, soffit profile and sill positions are estimates. The terrain solver replaces an apparent lower-level depression between the public entrance and the terminal road with a shallow grade, then reserves a route between the arcade and the west wing of the station. The entrance mat is set down on the corrected threshold. The doors are closed.

## Verification

Run the following from the project root after a full city build.

```sh
.venv/bin/python qa/station.py
.venv/bin/python qa/stage.py eliel eliel-door eliel-top eliel-rush eliel-sign eliel-arches western platforms platform7 platforms-evening asema national
```

The first command finds a route through loaded world surfaces to each of the 19 boarding areas, then replays those paths at 15 and 60 steps per second. It also checks the track troughs, the paths around station fixtures and the forecourt materials. The first run exposed a rotated building corner where the slower simulation clipped the west wing. The production walk reserves the player's radius there and avoids a second test against the parent building on the upper floor. The static train models block track access. Passenger circulation is illustrative, and no mainline train departure is advertised.

At the northern boundary of the current station scene the detailed track beds stop at local z −500. Extending the rail approaches to Pasila requires the next area of mapped track, platforms and overpasses.
