# Helsinki Central platform roof

Local model and scratch renders, 14 December 2026. The requested canopy covers tracks 4–11. The station, platform paving, trackwork, wires, signs, collision registration and distant culling belong to the host. This work has no main-branch or public release status.

## Placement

Import `createLaiturikatos` from `web/landmarks/laiturikatos/index.js`. Add its group beside Asema. Both use the world translation (−200, 0, −100) and yaw 0.052 radians. Feed the same daylight context to `update(ctx)` and call `dispose()` on removal. Each entry in `columns` gives the local x, local z and radius in metres. Apply the station transform once for world collision.

The roof runs from the south eaves at z −53.3 to z −218.3. The four barrel crowns reach +15.84 m N2000. The taller transverse glazing starts at the hall and ends at z −65. Including trim, the model spans x −81.968 to −13.232, z −218.506 to −53.232 and y +4.09 to +16.865. The feet bed 10 mm into the +4.10 m platform.

The 49 circular footprints have radius 0.46 m. The axes are x −79.6, −63.6, −47.6, −31.6 and −15.6. Rows run from z −65 to −209 in 16 m steps. A transfer truss omits the central foot at z −65 to open the entrance. The minimum nominal horizontal gap between a footprint and a 3.2 m wide Sm5 on the supplied straight axes is 3.31 m. Recheck routes at the final platform furniture and buffers.

## Evidence and interpretation

[Teräselementti's project description and photograph](https://teraselementti.fi/hankkeet/helsingin-rautatieasema/) establish the 165 m length, painted steel, tempered glass and the contrast between clear arches and closed service strips. See also [the manufacturer's catalogue, page 7](https://teraselementti.fi/wp-content/uploads/2024/11/Teraselementti-referenssit.pdf#page=7). [Helsinki's 2026 orthophoto](https://kartta.hel.fi/paikkatietohakemisto/pth/?id=690&l=fi) and the project platform survey informed orientation, footprint and bay spacing. Credit © Helsingin kaupunki, kaupunkimittauspalvelut. All geometry and shading are procedural. The section, steel sizes, bay rhythm, louvres, fittings and lighting are artistic estimates.

Scratch reference SHA-256 values follow. No reference imagery ships with the model.

| Input | SHA-256 |
| --- | --- |
| Project photograph | `47e48dc24a4837ce944a3f81908b8e29a35f3e1b17d6dbf644bb78b3206cfaaa` |
| Catalogue | `443433373795a989237246457968abe3695c173c35891546efcbcec8c0a63900` |
| Ortoilmakuva_2026_5cm south | `dfa6e6ba92b695ea50f1d86ee91c9b6e9b61aac975118b9a0b3db2d14e12533b` |
| Ortoilmakuva_2026_5cm north | `023253f643d59536073b85f462d741e0b5a834fb55032703b72129f5df6b6fc2` |

## Local checks

The target was fewer than eight draws and 85,000 triangles. Four meshes submit 57,232 triangles in the colour pass. The main frame contributes one further 20,148-triangle sun shadow draw. The scratch Node check tested finite attributes, index bounds, disposal, footprint count and nominal clearance.

Chromium with Metal, 1200 × 750, clear summer sky, Asema, three Sm5 sets and provisional platform slabs. Camera positions and targets use station-local metres and vertical fields of view.

| View | Eye | Target | FOV | Hour |
| --- | --- | --- | --- | --- |
| Entry | −47.6, 5.75, −58.1 | −47.6, 10.5, −84 | 68° | 14 |
| Train | −44.9, 5.75, −93 | −40, 9, −115 | 65° | 14 |
| North | −49, 9, −253 | −47, 11, −188 | 50° | 15 |
| Skyline | −152, 81, −267 | −45, 11, −121 | 47° | 15 |
| Evening | −60.9, 5.78, −133 | −65, 9, −100 | 64° | 23 |

The sky reflection is approximate and the glazing can look too clear from above. Fine ties still merge at the far end of the hall. Night light warms the steel locally and leaves the platform lighting to the host. The scratch scene shows grass between temporary slabs. Final yard integration, moving low-frame-rate views and line 12 regression checks remain open.
