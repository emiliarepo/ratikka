# Helsingin yliopisto: public approaches

University station is part of the same city, not seven station scenes. This
work separates the **street doors**, the **shared ticket-hall level** and
the **shared platform landing**. The November 7, 2026
[HSL sheet](https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/metroasemat/helsingin_yliopisto_865x1180_07112026.pdf)
labels seven distinct doorways. The accessibility column describes the HSL
sheet, not working in-game lifts or opening hours.

| HSL | Actual approach | Step-free entrance marked |
| --- | --- | --- |
| A | Kaisaniemenkatu / Vuorikatu, beneath Kaisa House | Yes |
| B | Vilhonkatu, opposite end of the crossing, separate street lift | Yes |
| C | Kaisaniemenkatu into the Fennia-side passage | No |
| D | Yliopistonkatu, the long Opintoputki passage | Yes |
| E | Kaisaniemenkatu east-side stair, next to the surface stops | No |
| F | Separate Vuorikatu south stair near Kaisa House | No |
| G | Mikonkatu / Fennia retail link toward Railway Square | Yes |

[The operator reopened D on 31 January 2025](https://www.sttinfo.fi/tiedote/70861476/opintoputki-avataan-311?lang=fi&publisherId=17506758).
The [city's underground walking study](https://www.hel.fi/hel2/ksv/liitteet/2019_kaava/5066_9_Maanalainen_kavely_ymparisto_LOPPURAPORTTI.pdf)
describes the Fennia links as separate from the Asematunneli network: G
does not provide a tunnel into Rautatientori Metro's platform. Do not count
the [Kaisa library lift](https://www.helsinki.fi/en/helsinki-university-library/locations-and-premises/accessibility/accessibility-main-library-kaisa-house)
as one of the Metro's platform lifts. The unsigned proposed northern
entrance is not a public door on the HSL sheet.

The bent hall and common bank follow the HSL plan rather than selecting a
different “hall” for each entrance. Horizontal fit uses OSM corridor
323451511 and escalator way 35744433 (34.76 m between published anchors);
public data does not give survey-grade wall dimensions or elevations.
At the bottom both boarding strips are accessible from the west landing;
the existing spine remains solid further along. Do not add a midpoint
shortcut or move platform/timetable coordinates to meet the new hall.

Appearance references: [Inlook as-built retail fit-out](https://www.inlook.fi/referenssi/yliopiston-metroasema-helsinki/),
[2024 escalator head](https://commons.wikimedia.org/wiki/File:Entrance_to_University_of_Helsinki_metro_station_in_February_2024.jpg),
[2026 escalator foot](https://commons.wikimedia.org/wiki/File:Escalators_at_University_of_Helsinki_metro_station_empty_of_people_on_an_afternoon_in_June_2026.jpg).
These show the low but varied retail ceiling, panel shells, warm shop bays,
rail wraps and fluorescent flight. The HSL diagram controls topology; it is
not a source for materials.

## Private A/B walking pilot

B builds an estimated physical return under the Vilhonkatu shell, then an
enclosed descent into the shared hall. A opens the center pair of glazed
leaves in the recessed Vuorikatu façade, with both outside street stairways
and the upper promenade retained. The [City Service Map](https://palvelukartta.hel.fi/en/unit/55934)
and the [architecture photo, fig. 44](https://www.theseus.fi/bitstream/handle/10024/169804/2/S%C3%B6derstr%C3%B6m_Kai.pdf#page=26)
place A within the Vuorikatu stair ensemble; the HSL map and the
[operator’s alternate-route diagram](https://www.sttinfo.fi/tiedote/69901916/helsingin-yliopiston-metroaseman-opintoputki-remontoidaan)
distinguish the higher F stairs and A's lift. This is A's separate walking
route, not an implementation of that lift or a library shortcut.

Follow mapped A corridor [18378516](https://www.openstreetmap.org/way/18378516)
around the intermediate landing, then descend
[18378384](https://www.openstreetmap.org/way/18378384) to the hall-level return
[33187347](https://www.openstreetmap.org/way/33187347). The western stairs under
F use different mapped lines (303856353/303856356); do not make them another
label on A's doorway. Centerlines and turn bearings are mapped horizontally;
width, wall finish and both elevation fits remain reconstruction estimates.

Both portal mouths share one collision mesh, platform opening and station
instance. The main bank has three fixed stepped lanes, not a moving belt.
C/G and functioning lifts remain outside this pilot, and are not
presented as open walkable exits. Service geometry is unchanged. Loopback
QA checks B alone at `?qa&university-street` and both approaches with
`&university-kaisa`. No production route or file is enabled by these flags.


### Upper Vuorikatu F

F is the independently signed, stairs-only entry in the [operator's A/F
routing notice](https://www.sttinfo.fi/tiedote/69901916/helsingin-yliopiston-metroaseman-opintoputki-remontoidaan),
not an alias of A or its lift. [The mapped glass pavilion](https://www.openstreetmap.org/way/531021133)
and the Helsinki 2025 5 cm ortho show the narrow rounded cover between
the existing campus façades. [The mapped upper stairs](https://www.openstreetmap.org/way/303856353)
have 31 treads. At the intermediate junction F turns west along
[303856355](https://www.openstreetmap.org/way/303856355) and descends
[303856356](https://www.openstreetmap.org/way/303856356) to the same ticket
hall. A continues to its existing eastern descent. No boarding aisle,
platform or lift connects to F outside that common hall.

The gate `&university-vuori` additionally requires the known 17 legacy
cover fragments in the compiled campus paths. Those opaque fragments
are replaced by the traversable pavilion; adjacent retaining walls,
street, original university façades and the A doors remain present.

### D · covered Opintoputki approach

D is the separate covered approach from Yliopistonkatu via Opintoputki,
confirmed by the [City project decision](https://paatokset.hel.fi/fi/asia/hel-2022-011627/39143a38-524b-4f46-a707-f254d3a4b7dd).
The operator [reopened it on 31 January 2025](https://www.sttinfo.fi/tiedote/70861476/opintoputki-avataan-311?lang=fi&publisherId=17506758).
Mapped way [18378126](https://www.openstreetmap.org/way/18378126) gives three
bends, with the upper underpass continuing along
[323451511](https://www.openstreetmap.org/way/323451511) to A's lower junction.
The roof is separately mapped as [221732178](https://www.openstreetmap.org/way/221732178);
the exterior has individual [steps](https://www.openstreetmap.org/way/265517862)
and a [side approach](https://www.openstreetmap.org/way/265517863), not
a lift into the university building.

The [redesign elevation](https://www.sttinfo.fi/tiedote/69901916/helsingin-yliopiston-metroaseman-opintoputki-remontoidaan),
[Helsinki City Museum streetscape](https://www.finna.fi/Record/hkm.e9ebf2bd-af89-4f48-8486-a421fbed3760),
and [on-site covered-ramp photo](https://commons.wikimedia.org/wiki/File:Entrance_to_Opintoputki_on_an_evening_in_July_2024.jpg)
show the asymmetrical pavilion: the openable leaves are on the Vuorikatu
side, then west glazing with a low parapet beside the first long decline.
The other side is solid and the roof is ribbed with transverse lights.
The four steps lead to the same leaf as the separate east-side ramp;
those are not different station entrances or two different floors.

The 152 m source fit follows the photographed underground route with
light stone, cylindrical side columns and overhead lighting. The
operator's [2024 corridor photo](https://kaupunkiliikenne.fi/uutisartikkelit/metron-opintoputken-sisaankaynnilla-tyomaajarjestelyja-kulkureitti-pysyy-kaytossa/)
shows Kirsti Taiviola's [Kenno](https://research.aalto.fi/en/publications/kenno-installation/).
This study approximates the architecture and general lighting; it neither
copies the installation nor claims a fully faithful or surveyed route.
The northern floor meets A/F's existing shared hall at one bounded
aperture. Neither the service door, the parking lift nor the library lift
is advertised as a public shortcut to the platform.

Loopback only: enable D with `?qa&university-street&university-kaisa&university-opintoputki`
on the exact reviewed archive. This swaps only the fingerprinted
obsolete ten-face pavilion proxy, not Porthania or the roadway. The
real terrain and common station supply route continuity; the elevations
and finish are a game fit, not a survey or an accessibility certification.
Production remains unchanged.


### E · Kaisaniemenkatu east stairs

[Helsinki Service Map 57961](https://palvelukartta.hel.fi/en/unit/57961)
locates E at Kaisaniemenkatu 9–11. On the current HSL sheet it is the
short, stair-only opening on the south side of the street. It is not
a private lift in Kaisaniemenkatu 7 or the Kaisa House library lift.
The [City Museum street photo](https://www.finna.fi/Record/hkm.05A61F82-B59E-4B66-8CC9-55DDF93B1BA4)
establishes the subdued ground-floor reveals and bay materials of 9–11;
the [City 2025 orthophoto layer](https://kartta.hel.fi/ws/geoserver/avoindata/wms?service=WMS&request=GetCapabilities)
locates its faceted frontage. Neither is a survey of the recess or the
underground stairs.

The game cut follows [95846367](https://www.openstreetmap.org/way/95846367)
behind that frontage into the two-leg
[300629901](https://www.openstreetmap.org/way/300629901) stair. At hall
level [300629897](https://www.openstreetmap.org/way/300629897) reaches
the real eastern junction and [300629898](https://www.openstreetmap.org/way/300629898)
returns toward the common B hall. The independent route
[300629900](https://www.openstreetmap.org/way/300629900) toward the
bank head remains unbuilt pending clearance checks; do not cut
a fake shortcut into the stairs or the platform under it.

On the same exact 16-station archive, local opt-in
`?qa&university-street&university-kaisaniemenkatu-east` opens just E
and joins it to B's existing hall. Other University options can
coexist without duplicating the platform or changing metro service.
The fingerprint confirms building b740978 before opening this one
recess; the rest of the façade and its neighbours are retained.
Floors and the final joint are collidable. Nineteen treads per flight are
a fit to the game elevations, not a count from a construction survey.
