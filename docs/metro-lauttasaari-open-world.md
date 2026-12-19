# Lauttasaari: continuous A and B station entrances

This candidate is local-only behind `?qa&lauttasaari-street` on loopback,
with the verified 16-station archive. It does not change train paths, the
packed boarding island, timetables, new public map pins, or any release.

| Approach | Evidence and physical route |
| --- | --- |
| A · Gyldénintie 2a | A stand-alone zinc-and-glulam pavilion opens to a 27.1 m upper bank, then a −1 ticket hall that turns towards the different 25.5 m lower bank. The exit is at the west part of the shared island. |
| B · Otavantie 9 / Kauppaneuvoksentie 16 | The glazed cylinder and its water-tower-inspired canopy open to the B ticket hall. The main bank runs about 55.4 m directly to the east end of the same island. The mall side has a separate short bank and an interior landing. |

The [HSL 10 August 2026 station sheet](https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/metroasemat/lauttasaari_865x1180_10.8.2026.pdf)
shows A’s intermediate hall, B’s shopping-centre link, and the opposite
landings. [Länsimetro’s station page and photos](https://www.lansimetro.fi/asemat/lauttasaari/)
identify the two entrances, and [Helin & Co’s photos](https://helinco.fi/en/civic-identity/western-metro-lauttasaari-station)
show the curved glulam section, round window wall, concrete canopy,
perforated lining and layered ice glass. Horizontal lines follow mapped
[upper A](https://www.openstreetmap.org/way/489587032),
[lower A](https://www.openstreetmap.org/way/489587024),
[main B](https://www.openstreetmap.org/way/489587018), and
[mall bank](https://www.openstreetmap.org/way/457550642).
Heights and room profiles are game fits, not surveyed as-built values.

The west pavilion replaces exactly its packed shell. The east opening
retains the apartments and applies bounded local cuts to its matched mall
shell only. The stock-island joins use the same packed platform plane,
retain the original boarding aisles, and discard platform-room faces only
in two separately bounded end apertures. A small support overlap at each
comb and packed-island edge lets slow ordinary input cross the seam without
snapping or falling through. There is no scene-selected direction or
camera correction on ingress/egress.

### Upper Lauttis public paths (independently gated)

With an additional `&lauttis-upper-qa` on the exact loopback fixture only,
we can exercise the two independently mapped upper shopping-centre doors,
[west n4418310984](https://www.openstreetmap.org/node/4418310984) and
[east n3407718427](https://www.openstreetmap.org/node/3407718427), via the
[common hallway](https://www.openstreetmap.org/way/444344407) leading to
[the escalator landing](https://www.openstreetmap.org/way/579738089). These
are two additional mall approaches into the same B hall, not new official
station letters or two clones of the Metro passage. Their floor heights fit
the shipped terrain. The higher storeys of the exact matched mall shell
remain in place. The east approach includes a modeled glass vestibule
between the packed façade and the mapped door, not a teleport.

The shopping centre's [published hours](https://lauttis.fi/fi/missa/) are not
proof that either specific passage is always available. The private checks
run at noon; these connections are not offered in an ordinary game. The
separate Otavantie 9 tagged point `n14431253795` near a dead-end corridor
is not opened without contemporary connecting/availability evidence.
No lifts, parking access, restrooms, or staff paths are described as usable.

### Repeat the private gate

Build, typecheck, then run `node --test tests/metro-lauttasaari-street.test.mjs`.
Run `qa/metro_lauttasaari_public.py BASE A --cross` and the companion `B`
case against the same local 16-station archive. The 1320px A → B and 390px
High B → A keyboard walks passed 46 and 47 checkpoints, respectively.
Each used both sidewalks and the entire original island without nudging the
pose; net motion across a threshold was 18–40 mm per recorded frame, with
zero change to yaw or pitch at the handoff and zero depth clears.

`qa/metro_lauttis_local.py BASE west` and its companion `east --width 390`
passed 25 and 27 ordinary Explore checkpoints into the shared B hall and
back to each mapped pavement. Both held the original surface session and
recorded no depth clears, direction snaps or application errors. The
narrow viewport was tested with keyboard, not a physical touch device.
The fixture can still warn about an absent optional vehicle mark file.
