# Helsinki tram models

[createTram](../src/tram/index.ts) is a synchronous browser ES module. Map `three` to Three.js 0.187.0. All meshes and display textures are generated locally. The model uses a DOM canvas and the Three.js WebGL renderer.

```js
import { createTram } from './tram/index.js';

const tram = createTram({ line: '12', destination: 'Laajasalo', fleetNumber: 638 });
scene.add(tram.group);

// Set each section's position and quaternion from the track before this call.
tram.update({ time, speed, doors, night, reverse, wireHeight: 5.5 });
```

The root holds one direct child per section, ordered from the leading cab. Each entry in `tram.sections` has a `group` and a nominal `length` in metres including its share of each joint. The initial straight arrangement is centred on the root. Local +Y is up, −Z forward, +X right. Origins sit on the railhead at the longitudinal midpoint. Sample each section centre at half its length behind its leading end. For the 34 m X54 the centres are 4.4, 11.375, 17, 22.625 and 29.6 m behind the nose. Keep all section transforms relative to the same parent. The bellows interpolate between adjacent poses during `update`.

- Supply the complete frame state. Speed is in m/s. The high-detail dashboard displays absolute km/h. The optional time in seconds is accepted and unused. Door progress is supplied by the caller.
- Doors range from 0 to 1. Use doorSide = 1 for the right or −1 for the left. The X54 has moving doors on both sides. The standard Artic only has right doors. H0342 requires a bidirectional tram. Reverse swaps white and red lamps and changes the direction indicator. It preserves the model's right side, front camera and collector assignment.
- Night ranges from 0 to 1. It dims the procedural sky reflection and brightens the interior relative to the exterior. Supply ambient and directional scene lighting. Lamps are luminous surfaces and do not cast beams. Reflections approximate the sky and skyline.
- Wire height is measured above local rail level. The leading collector follows it and the second X54 collector stays folded.
- Call `tram.dispose()` to detach the instance and release its buffers, materials and textures. Create another instance to change the line, destination or fleet number.

## Fleets

The X54 on lines 11, 12 and 13 uses white ends, a green skirt, white operator lettering and a yellow belt above the windows. The separate line 15 uses turquoise on both bands with dark lettering. See [HSL’s announcement and diagrams](https://www.hsl.fi/hsl/uutiset/uutinen/2025/06/raitiovaunujen-varitys-uudistuu-helsingissa) and the [city fleet side elevation](https://www.sttinfo.fi/data/images/public/4396/71280958/5a059565-a73d-4e82-91a1-fcdd224bc2d7-w_960.jpg). Number 638 is the example city unit. The sRGB values are daylight approximations. `fleetFor(line, variant)` selects the palette independently of vehicle length, articulation, cab and door geometry. The optional `livery` override supports comparison renders. The older conventional Artic has a separate palette.

## Cameras

Both `tram.driverEye` and `tram.passengerEye` contain a zero-based `section`, a section-local `THREE.Vector3` named `position`, and `yaw` and `pitch` in radians. A near plane of 0.025 m and a vertical field of view around 74 degrees give a good view of the instruments and window frame. For a camera parented directly to the scene, with no scene transform, use:

```js
const eye = tram.driverEye;
const section = tram.sections[eye.section].group;
section.localToWorld(camera.position.copy(eye.position));
camera.rotation.set(eye.pitch, eye.yaw, 0, 'YXZ');
camera.quaternion.premultiply(section.getWorldQuaternion(sectionRotation));
```

Here `sectionRotation` is a reusable `THREE.Quaternion`. The passenger sits beside the right window in the leading module. Use high detail for either viewpoint.

## Evidence and approximations

The X54 uses the 34 m five-module configuration, 2.42 m body width, 1 m gauge, four two-axle bogies and 360 mm boarding floor in [Škoda's technical sheet, page 2](https://admin.skodagroup.com/wp-content/uploads/2024/09/TRAM-FORCITY-SMART-ARTIC-JOKERI_Produktovy-list_Skoda_A4_EN_PREVIEW.pdf). The 4 m nominal height includes folded equipment. Section lengths, door and wheel centres are estimates from the elevation. The cab contours and paint sweep were drawn from the factory photos and the [operator's fleet photograph](https://kaupunkiliikenne.fi/content/uploads/2021/10/Pikaratikka_raitiovaunu-2.jpg). [Raide-Jokeri's description](https://raidejokeri.info/pikaraitiolinjan-vaunut-ovat-kainuulaista-tekoa-penkit-okranvarista-kierratettya-kuitunahkaa/) informed the seat colour and accessible centre space. Seating, console graphics, equipment enclosures and badges are artistic approximations. The furnishings do not reproduce the full rated seating capacity. Bogies follow their section without independent steering.

The optional `variant: 'Artic'` is a simplified green and yellow, three-section, 27.6 m single-direction interpretation based on [Škoda's Helsinki model](https://www.skodagroup.com/reference/artic-helsinki). It shares the X54 nose, rear shell and many fittings. Choose a suitable fleet number and route when constructing it.

## Render checks

Standalone Playwright checks used Chromium with Metal, Three.js 0.187.0 and an isolated ground grid. One fully visible high-detail X54 took 83 vehicle draws and 60,070 triangles with both sets of moving door leaves present. The `detail: 'low'` model took 17 draws and 10,620 triangles. These counts exclude scene fixtures, shadow passes and postprocessing. Low detail uses fixed doors, opaque windows and a simplified roof without interior furnishings. The test covered both cab ends, daytime and night, right-side boarding, cab and window-seat views, the aisle, a 24 m radius curve and both optional model configurations.

### X54 cab and paint checks

The side paint boundary and the centres of the window dots follow the same circle in elevation. Its estimated radius is 1.395 m and its centre is 5.57 m aft of each nose and 1.53 m above rail level. The coloured circular panel faces forward into the white cab at both ends. The glazing carries 15 dots in high detail and 11 in low detail. These are visual estimates from the operator photograph.

For a straight tram centred at the origin, use a 1152 × 700 viewport with a 0.025 m near plane. The following cameras use world metres and vertical fields of view.

| View | Position | Target | FOV |
| --- | --- | --- | --- |
| Low three-quarter | (5.5, 1.05, −24) | (0, 1.66, −15.2) | 27° |
| Opposite end | (−5.5, 1.05, 24) | (0, 1.66, 15.2) | 27° |
| Side | (12, 1.68, −13) | (0, 1.68, −13) | 27° |
| Head-on | (0, 1.44, −24) | (0, 1.67, −16) | 34° |

The low view shows the swept pillars, recessed light band and raised cover. The dotted arc clears the side route number. The driver has a clear central view between the parked wipers. Compared with the photos, the cover still has a sharper shoulder, the bumper creases are angular and the lens rings look uniformly bright. Hard shadows can show faint striping on the pale nose. The door and direction checks used 1/15 s animation steps on the stand-alone model. They do not measure route performance.

## Local transport marking

The X54 test model can read the original eight-loop horizontal outline in [HSL's identity guide, page 3](https://www.hsl.fi/sites/default/files/tyyliopas/hsl_mainonnanilme_2019_v.1.0.pdf#page=3). For local vehicle comparison with PyMuPDF installed, run `python3 sources/hsl/mark.py` from the repository root. The command pins the source digest and writes contours to ignored `web/city/vehicle-mark.json`. Call `loadOperatorMark()` from the finishes module before instantiating the trams. The atlas stores ink coverage and the shader composites that ink into the body colour before lighting, keeping the native aspect ratio and differing HSL and HRT weights at distance. A clean checkout displays unbranded panels. Keep the saved guide and contours local. Confirm permission and the appropriate master with HSL before including any trademark artwork in distribution. The identity of RATIKKA itself is independent.
