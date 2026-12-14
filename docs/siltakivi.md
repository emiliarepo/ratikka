# Pasilansilta streetscape

Refine the bridge and forecourt at H0664/H0665 without changing the route, walking surface, station, stop assets or traffic. Inspect the integrated city in both directions at 15 and 60 Hz simulation steps, including weather and low quality. No release or main-branch change.

## Integration

In [CityView](../web/view/city.js) pass the existing sky kit with `createPasilansilta(paths,weather)`. This one call site is outside the patch scope. The one-argument form still works for the isolated bridge fixture and renders dry. The slab uses the same Lambert lighting, shadows, fog and shared grain texture as the rest of the city. Wet tint approximates reflected sky. Snow settles more on footways than traffic lanes. The shader does not issue reflection passes. The three existing batches and walking query are preserved.

## Sources and dimensions

- Helsinki [approved street plan 30171/2, §470, pp. 2–3](https://www.hel.fi/static/public/hela/Yleisten_toiden_lautakunta/Suomi/Paatos/2016/HKR_2016-11-29_Ytlk_38_Pk/7C6C0190-BFA9-CEA3-A5B5-58D932B00009/Pasilansilta_Pasilan_asema-aukion_kohta_katusuunni.pdf) gives 6.5 and 9.5 m carriageways, 5.5 m tram reservation, 3.5 m boarding and bus waiting strips, 2.5 m cycleways and 3 m pavements. It specifies black asphalt away from the eastern junction, two greys of natural stone, RAL 7021 furniture and a roughly 1 m black granite base with clear windscreen to at least 2 m. These are design widths. The compiled section at u=20 has 9.056 and 5.85 m carriageways, 5.658 m track strip, 2.56 and 2.60 m cycleways and 3.5 m outer footway. Paint follows the actual compiled widths. The separate [boarding models](../compiler/laiturit.py) retain their OSM-derived 79.53 × 3.10 and 78.91 × 3.40 m footprints.
- City of Helsinki [Kantakartta](https://kartta.hel.fi/), CC BY 4.0, local 13-0-5000 in the [survey inventory](../sources/pasila/maps.tsv), EPSG:3879 bounds 25496193,6676046 to 25496433,6676226, 6 pixels/m. SHA-256 `0298bd9f7d24db3c2fa2a2b7a2a330c6fcb821ce21873b704bdab8df2cb0cd44`. In the [Tripla frame](tripla.md), measured centre marks on the separator at v≈−34.6 are near u=13.5,29,44. Southern marks near (10,19.7) and (39,19.8) anchor the street lighting. The third lamp is pulled back from the east crossing. Positions are raster estimates with roughly half a metre uncertainty. No as-built pole height or paving survey was found.
- [2024 forecourt photograph](https://commons.wikimedia.org/wiki/File:Pasila_railway_station_(Pasila,_Helsinki,_Finland)_Aug_21,_2024.jpg) shows paired heads, blue P signs, stepped paving, linear grates and short bay marks. SHA-256 `7233e455284ce0782529d2dec88a2b48868377d61e43637e30bf3908e433c191`.
- [Inlook station project, street view](https://www.inlook.fi/wp-content/uploads/2019/11/Tripla-16.jpeg) shows narrow dark poles and swept luminaires, stone bus strip and utility covers. SHA-256 `10c7aa1396a2b85d790f442872b1bca6a983951122c01ee77d4d12fff13a76f7`. [Western approach photograph](https://upload.wikimedia.org/wikipedia/commons/6/64/Tripla_complex_and_Pasilansilta_in_Keski-Pasila%2C_Helsinki%2C_Finland%2C_2022_May_-_2.jpg) shows the lower open railing retained west of the station. SHA-256 `5c740931e1d59bcaa5b427eefe56c966a853d28564822f0610bc62b236643ba5`. All photographs are references only. The paving module, separator ends, bay widths, castings, lamp heights and paint spacing are artistic estimates. No photo data ships.

## Local checks and remaining gaps

The scratch copy used integrated paths SHA-256 `06279b03e80e9fc72ca7d3bdc4c6d3224ae00d8b75da5f48c1d60eb419b858d7`. Running the Node portion of [the deck fixture](../tests/test_pasilansilta.py) directly against this data passed the 307 m southern walk in both directions at 3 m/s, 15 and 60 Hz, mesh height tests, piers, door elevations and disposal. All geometry attributes are finite. Additional 15/60 Hz surface and Tripla occupancy sweeps along u=0 and 48 from v=16.6 to −61.4 and back passed. These checks cover the underlying deck and façade, outside the live passenger simulation.

All six lamp feet fall on surface 6. The nearest southern foot centre is 1.262 m from the cycle edge. Both signs and all forecourt lamp bases stay west of the station door approach. No new collision regions are introduced. A walker can pass through a lamp shaft and the narrow parking edging. The windscreen is represented by its frame, safety stripe and cap only. The giant white canopy over the western crossing, bus shelters, parked vehicles and taxi traffic remain outside this renderer. Retain the current landmark and stop owners for those interfaces. The eastern intersection needs its separate red cycle transition and lane turn arrows when the adjoining street geometry is settled.

Chromium 160 WebGL 2 on Apple M1 Max Metal passed seven 1000 × 625 captures with no reported GL errors or failed city tiles. The scratch capture harness supplied the CityView argument in the test browser only. The three batches now total 48,266 triangles against 55,236 in the input scene. The new slab shader adds fragment work. These are geometry counts and simulation steps, with no claim of measured frame rate.

Use [routebook](../qa/routebook.py) cameras tripla at low 15 Hz, pasila and station at high 60 Hz. For the other views use 55° vertical FOV and eight steps. Coordinates below are (u, N2000, v) in metres, decimal Helsinki time. Low disables optics, shadows and reflections.

| Scene | Route and metres | Eye → target | Weather and time | Tier and Hz |
| --- | --- | --- | --- | --- |
| court | 13-1 937 | (53,33.2,−22) → (15,36,−52) | summer clouds 13 | high 60 |
| rain | 13-1 937 | (4,33.4,−22) → (39,35,−45) | summer rain 18.3 | high 60 |
| snow | 13-0 5046 | (44,33.1,22) → (−13,34,15) | winter snow 13 | low 15 |
| eastward | 13-0 5046 | (−6,33.1,19) → (50,35,12) | summer clouds 13 | low 15 |

The renders show a legible foreground and clear rail edges. The forecourt still reads as empty without people or parked vehicles. The southern strip changes direction sharply near the western zebra, the freestanding stop tops remain pale, and the distant paving loses its pattern at shallow angles. Near the station the black plinth also ends abruptly where the open rail resumes. A change to the compiled approach or stop geometry is outside this patch.
