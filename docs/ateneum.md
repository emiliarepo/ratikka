# Ateneum, Rautatientori

[The landmark module](../web/landmarks/ateneum/index.js) exports `replacedIds` (compiler building `b739940`, tile `-1_-1`) and `createAteneum()`. Add its group once to the landmarks layer, pass the current sky context to `update(ctx)` before rendering, remove the group and call `dispose()` on teardown. Integration must exclude both the ordinary building at all distances and the RATU 401 survey scene. Retain the compiler's ground and collision data. The live renderer now uses the new model at every drawing distance.

## Measurements and references

Helsingin kaupunki, Kaupunkimittauspalvelut, [Helsinki 3D textured LoD2 buildings](https://kartta.hel.fi/3d/), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). RATU 401, BID_617da3a9-943e-4292-9a4e-b5c2d46dab25. Selected, reprojected and measured for an original simplified architectural model. Keep the city credit and licence visible when distributing. [Extraction procedure](textured.md).

- [Municipal tile](https://kartta.hel.fi/3d/datasource-data/e5e7158a-52df-45a1-9be0-1be8f2828abd/18/149235/75878.glb) SHA-256 `3e091b780f3b0ad5c8ed23ca7a2faffa775adfc6db01199cb1e434f750077f14`.
- Local 401.glb SHA-256 `db5a1fa0fd2d5b897f1b030e7e9ae66ec73c88ab151acaa0f7b6006738a09be9`. Its EPSG:3879 origin is (25496800, 6673100) m. Subtract (200, 0, 100) from GLB positions for the game's east/up/south frame at (25497000, 6673000). Survey bounds are E 25496855.145–25496934.777, N 6672989.367–6673044.568, N2000 1.967–30.591 m.
- [Ateneum main facade, Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Ateneum_main_facade.jpg), viewed for bay count, ornament, lettering and proportions. Reference JPEG SHA-256 `8a3d308501ddf6896b0b2575c7908cc79da86830b613b31ece89a3534843fb2f`. No photograph, survey mesh or downloaded texture ships in this module.

The north ridge projects to game x,z (−105.62, −43.35). The frontage runs approximately 0.046 radians north of east. In that frame the survey has end bays near depth 1.1 m, recessed wings near 1.7 m, a centre projecting to −0.9 m and a rear wall near 51.1 m. The model regularises the footprint to 78 m across. It uses a common cornice, a recessed high ridge and seven arched bays per wing. The granite plinth reaches down to 1.96 m under pavement sampled between 2.03 and 2.48 m. The aperture reveals, carved figures and pediments are original geometry. A small generated canvas supplies the inscription.

## Integrated inspection

Playwright Chromium on Apple M1 Max via ANGLE Metal, 1500 × 940, quality 1, resolution 1, shadows and reflections on, summer clouds, FOV setting 66. The local harness serves the Helsinki worktree, loads the real stage, waits for monuments, and removes only the loaded 401 scene for the after pass, preserving the game's suppression of the underlying shell. Use these repeatable views with in-game times 12:00, 17:32, 22:00 and 01:00.

- Cab at 12-0 stop 0, eye (−53.005, 3.990, −153.100). Also inspect 12-1 at the last stop and 94 m before it at 17:32. The earlier approach faces away from the gallery. Both terminal views tested at 0.066 s per frame as well as a 0.016 s outbound check. These are simulation steps, not measured frame rates.
- Walk at x,z (−108, −95), bearing 3.093, pitch 0.182 radians. Eye height was 3.817 m. The close entrance view uses eye (−99, 4.6, −64), target (−106, 13, −43), vertical FOV 64°. For sculpture use (−106, 4, −70) towards (−106, 19, −44), 32°.
- Local comparison command from the project root, with the ignored harness present, is `.venv/bin/python .local/ateneum/check.py after cab cab-43200 cab-79200 cab-3600 slow arrival return walk walk-43200 walk-79200 walk-3600 door relief`. Substitute `before` for the survey. All captures remain under the ignored scratch directory.

The final geometry has 24,309 triangles including the two inscription triangles, four meshes and finite positions. The facade stays readable in afternoon shade. At dusk the cornices catch light while the central window warms. Trees still mask the central entrance from the departing cab. Up close, the sculpture is faceted, portraits are symbolic, and the glazing uses gradients with emissive panes. There is no modelled interior. The park and rear ranges use simplified regular windows and omit courtyard recesses. The building is intended for street views, with the higher ridge set back to keep the stone pediment visible.
