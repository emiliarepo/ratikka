# HKL 175 passenger saloon • 14 December 2026

See [the duty assignment and checks](sparakoff.md). The saloon uses a single rigid body. Both stairways, the gate, bar and seating areas use the same local coordinate frame as the moving vehicle.

The model retains the original blinds, materials, windows, lighting, four inward opening leaves and seating order. There is one deliberate fit change. The original full-height backing at z −4.927 extended to x +0.522 beside the pole at x +0.530, leaving no usable turn from the top step. The backing now ends at x +0.030. The existing wood gate and brass pull sit open against the WC. The driver’s seat, WC, poles, doors, steps, tables, benches and counter retain their original coordinates. This is a practical interpretation of the model, pending survey.

## Walk and camera geometry

The positive x side faces the platform. Forward is negative z. The two 1.15 m wells are centred at z ±5.245. The walking centre stays within ±0.17 m of the well centre on the stairs, leaving room for handrails, handles and the door sweep. Foot heights from the outside inward are 0.4415, 0.6055, 0.7695, 0.860 and 0.872 m above rail. The eye eases over the nosings and the shallow vestibule seam. The passenger can walk within 0.243 m of the brass counter lip at x −0.243, facing the taps around z 4.44. The rigid body's pitch and yaw apply to both standing and seated eyes.

Four table bays share one plan with the mesh. Each has two facing pairs on the left and two facing singles on the right. From the aisle, point down at the cushion to sit. A 2.08 m seated eye is 55 mm ahead of the seat centre, turned 0.72 radians toward the window for an outer place or 0.17 radians for an inner place. Standing returns the player beside the same cushion. The model's high and low detail counts remain 35,112 and 3,066 triangles respectively.

The open gate exposes the driver's seat at the front landing. The walk past it feels narrow. The rear approach shows the full counter, taps and glass row. At close range the glasses have little transparency contrast, the upper sign can leave the frame and the cab controls are blocky. The WC stays closed. The counter, taps and seat props have no ordering interaction. Seat changes and transfers across the outer sill still snap. The collision model constrains a first-person centre and does not simulate body parts or other customers. Independent wheel rotation and bogie yaw remain absent. The render fixture does not test selectable live service, timetable handoffs, HUD input, a physical phone or the two proposed circuits.

## Source inventory

Adapted the original local HKL 175 study from `.local/pubi/web/sparakoff/`. The following source hashes identify the inputs before adaptation.

| File | SHA-256 |
| --- | --- |
| index.ts | `370bd020936534158a6f082a549e012506afa420158267860c82594bc869a817` |
| inside.ts | `bcc773377b00a3d2f57d2b20188ff5211d54a4d139b77f8b6d2b35462876aff2` |
| kit.ts | `ff88b761a18de42371e27eac2bf5a2e6dc1b9fb90e0f9600076cc5779605df8f` |

The study's evidence notes follow. No new external assets were acquired for the passenger work.

- [Suomen Raitiotieseura, HKL 175](https://www.raitio.org/suomen-raitiotiet-ja-raitiovaunut/helsingin-raitiotiet/raitiovaunut-hkl/kalusto/mainosvaunut/koff/) identifies 1959 HM V car 15, builder number 2315. Karia built the body, Suomen Autoteollisuus (Sisu) supplied bogies and Strömberg the electrics. The 1995 conversion at Vallila removed the centre entrance, added two narrow panes and blanked a forward window for the WC. The article inventories blind choices, paired and single seats, recessed table settings, rear counter, left ventilation panes, brass poles, roof walks, trim and lighting. It records a later renovation.
- [Sinebrychoff's vehicle sheet](https://www.sinebrychoff.fi/uutiset/artikkelit/spaarakoff/) and [operator's hire sheet](https://www.raflaamo.fi/fi/ravintola/helsinki/sparakoff/sivu/varaa-sparakoff) give 2.30 m width, 3.60 m height, metre gauge and 24 seated plus six standing. [HM V class table](https://newikis.com/en/Karia_HM_V) and the [fleet list](https://fleets.alltrams.com/systems/Helsinki.php) give 13.50 m length. The latter was available as an indexed extract only.
- Inspected [right side and nose](https://www.sttinfo.fi/files/69819510/70873442/180359/fi), [opposite front quarter](https://www.sinebrychoff.fi/media/oyfhwfvq/05-spaarakoff.jpg) and [rear looking forward](https://files.venuu.se/attachments/000/176/579/10f7d9ed2667b21636a4d8020e2b2af96c805129.jpg) from [Venuu](https://venuu.fi/tilat/sparakoff). These informed the single-arm collector, PUB roll, black trim, projecting visor, central wiper, paired lamps, rounded backs, taps, curtain ties and overhead woodwork.
- The model combines early gold striping with later red upholstered backs. Geometry, material shaders and generated canvas layout are original. Generic system serif and sans fonts render the custom SPÅRA, city names, 175 and blind lettering. No imported photo, game mesh, commercial logo, brewery artwork, mascot or front-wall painting is included. Reference images remain with their rights holders. The historical name and visual association may have branding implications. No trademark permission, endorsement, image redistribution licence or public release clearance is claimed. Review identity and alcohol advertising before any public use.
