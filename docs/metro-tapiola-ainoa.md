# AINOA interior gallery finishes

The [HSL station plan dated 11 August 2025](https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/metroasemat/tapiola_865x1180_11082025.pdf) separates the upper retail passages serving C/D and E/F/I from the bus level serving A and G. B reaches Sammonsilta above. H connects via the Helmakuja lift. The L ticket halls, connecting overlook and M island have their own finishes. [AINOA's arrival instructions](https://www.ainoatapiola.fi/saapuminen) call the bus level M, distinguish bays 1–7 from 10–11 and locate the latter escalators near Espresso House. Keep these level names separate.

## Visual controls

- [Sarc + Sigge's project gallery](https://sarcsigge.fi/projects/ainoa-shopping-center/) shows [wood fins, fascias and the level 1 sign](https://sarcsigge.fi/wp-content/uploads/2024/02/AINOA-Janne-Lainea-55-1024x683.jpg) and [the opposite approach through the planted ceiling and pendant lights](https://sarcsigge.fi/wp-content/uploads/2024/02/01_vaaka-1024x683.jpg).
- Compare [the kerbside glazing and timber canopy](https://sarcsigge.fi/wp-content/uploads/2025/12/Tapiolan-bussiterminaali-7-1024x683.jpg) with [the long terminal view](https://sarcsigge.fi/wp-content/uploads/2025/12/Tapiolan-bussiterminaali-4-1024x683.jpg) for the black slots across a white ceiling and dark wall opposite the bus doors.
- AINOA's [Fazer Café](https://www.ainoatapiola.fi/liikkeet-palvelut/koti-ja-ruoka/fazer-cafe-ainoa/-/88) and [Espresso House](https://www.ainoatapiola.fi/liikkeet-palvelut/koti-ja-ruoka/espresso-house/-/136) photographs show pale display plinths and contrasting dark joinery. The gallery uses generic Finnish retail categories. Photo dates, tenant boundaries, column centres and individual bay positions remain unverified. Wall-mounted fins keep the existing walking surface clear.

## Repeat the views

Use the public Tapiola station group in high quality with a 67° vertical field of view, 980 × 590 pixels and eye height 1.62 m above each room. Look along AINOA north from (−7925, −583.3) toward (+1, −0.46), then back from (−7895, −597) toward (−1, +0.1). Check bus north from (−7925, −594.5) toward (+1, −0.256). Verify both faces of the suspended signs, visibility through the glazing and open intersections. Run the public Tapiola route tests with the matching city fixture to check access.

## Merituulentori exterior

The structure immediately behind the F and I stairs is the ventilation
enclosure, OSM [713931445](https://www.openstreetmap.org/way/713931445).
[EMMA’s site photograph and account](https://emmamuseum.fi/merituulentorille-valmistunut-elina-aution-seinamaalaus-on-vuorovaikutuksessa-tapiolan-arkkitehtuurin-kanssa/)
show dark louvres and a light parapet. The game uses an original simplified
line pattern. The return wall treatment and the adjacent low service building
[1234020175](https://www.openstreetmap.org/way/1234020175) are estimates.
A single material covers the two fitted triangle sets without a second
coplanar wall. Compare the long elevations from both sides since their
surveyed directions differ slightly.

On geometry20, set the flight camera to (−7963, 29, −486), yaw 0,
pitch −0.392 radians, vertical field of view 48°. Drop to
(−7967, 6.1, −505), yaw 0.65, pitch −0.035 radians and 67° for the
street approach. Run the mesh and entrance tests after building.

```sh
RATIKKA_GEOMETRY_DIR="$PWD/.local/geometry20" node --test \
  tests/metro-merituulentori.test.mjs tests/metro-tapiola-public.test.mjs
```

### Retail elevations and roof

The three mall shells bw542372266, bw45768233 and bw713901958 follow the
[Sarc + Sigge photographs](https://sarcsigge.fi/projects/ainoa-shopping-center/)
and [Betoni construction account](https://betoni.com/wp-content/uploads/2016/05/BET1602_32-35.pdf).
Use the 3.6 by 1.8 metre panel rhythm across the fitted walls. The adjacent
Länsituuli shopping centre is separate. Sign positions and shop displays
are illustrative. The upper floor masks the bus ceiling and the terrace
outline is approximate. Kirjokansi planting and seats use the packed roof
at 26.6 m and stay off the apartment footprints. A changed roof skips the
garden until the fit is checked again. The five towers retain their packed
shells beneath glazed balconies and timber eaves. Balcony depths and roof
pitches are visual estimates.

Use the F/I orbit above and compare the view over the courtyard from
(-7925, 73, -564), bearing 1.1, pitch -0.82, vertical field 61 degrees.
Run the metro-kirjokansi and metro-tapiola-podium tests with the same
geometry directory to check clearance and preservation of the entrance cuts.
