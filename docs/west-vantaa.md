# West Vantaa station field notes

Local preview only. On 21 December 2026 the [HSL index](https://www.hsl.fi/matkustaminen/reitti_ja_asemakartat) returned a browser
challenge. Direct HSL downloads matched the July 2026 diagrams and SHA-256
values in [the station inventory](ring-stations.md).

| Diagram | Observations and photo references |
| --- | --- |
| [Myyrmäki](https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/juna-asemat/myyrmaki_700x1000_07_2026.pdf) | Separate west and east platforms. [Survey pp. 5–6](https://www.doria.fi/bitstream/handle/10024/186064/Liite_20_Myyrm%C3%A4ki.pdf?sequence=21#page=5), [Vantaa platform](https://www.vantaa.fi/fi/hankkeet/hanke/myyrmaen-asemanseudun-turvallisuutta-ja-viihtyisyytta-parannetaan), [painted retaining wall](https://images.squarespace-cdn.com/content/v1/56cc2db0746fb9f440cc1230/640fb348-4152-4c59-aa30-25e71c418de9/20230811_112232.jpg). |
| [Louhela](https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/juna-asemat/louhela_700x1000_07_2026.pdf) | Island, southern lift and Uomatie interchange. [Survey pp. 5–6](https://www.doria.fi/bitstream/handle/10024/186064/Liite_15_Louhela.pdf?sequence=16#page=5), [south stairs](https://dynamic-media-cdn.tripadvisor.com/media/photo-o/15/9c/57/ba/south-entrance.jpg), [east street frontage](https://dynamic-media-cdn.tripadvisor.com/media/photo-o/15/9c/57/cd/east-entrance-and-train.jpg). |
| [Martinlaakso](https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/juna-asemat/martinlaakso_700x1000_07_2026.pdf) | Island, southern lift and bus terminal to the east. [Survey pp. 5–6](https://www.doria.fi/bitstream/handle/10024/186064/Liite_18_Martinlaakso.pdf?sequence=19#page=5), [street view](https://www.kirkkojakaupunki.fi/documents/20147/0eb939ea-2cba-4829-6385-0cbf09cbf42e), [glazing and columns](https://www.kirkkojakaupunki.fi/documents/20147/7f61059f-8463-b65b-25e2-5d72d3d0e83d). |

## Local passenger routes

HSL marks two ramps toward Liesikuja at Myyrmäki, one toward Patotie
at Louhela and one toward Kivivuorenkuja at Martinlaakso. Each starts at
the northern edge of its packed platform. The lower ends follow sampled
terrain in the regional preview. At Louhela the handrails end before the
Patotie zebra crossing. At Martinlaakso the ramp meets the transverse path.
The Myyrmäki ramps reach terrain beside the track. The rest of the walk to
Liesikuja and the shopping centre still needs a site comparison.

Myyrmäki has an up and a down escalator beside each mapped stair.
The two banks face opposite ways. The moving treads and passenger use the
same speed and height profile. The lifts open onto separate landings above
the connecting passage. Follow the central opening south toward the buses.

The photos establish materials and colours. Mural patterns are original.
The ramp endpoints, grades, escalator widths and lift positions are fitted
to the preview. The diagrams do not establish these dimensions. The
model does not establish accessibility compliance. Check bus bays, facade
returns and planting against current site views before release. The regional client excludes overlapping crowns from the cross passages
and north ramps while these structures are active. Both Louhela signs
and the Myyrmäki west ramp were clear in the approach views. Leaves
still intersect the outer edge of the west facade at Louhela.

## Checks

Build and run `node --test tests/west-vantaa.test.mjs tests/rata.test.mjs`.
Run `python -m qa.west_vantaa PATH_TO_PRIVATE_PREVIEW` with the prepared
regional directory containing `city`, `trunk` and the four Metro overlays.
This uses the local Kivenlahti preview. No city build is required.

The check starts both directions of line 12 at 15 and 60 Hz. At each I
and P stop it alights, boards again and alights. Starting at that door,
it follows the north ramp, rides the lift both ways, visits the southern
entrance and returns to board. The order varies by station. Myyrmäki uses
both escalator lanes and the south pavement. The islands use both ends of
the southern passage and the northern cross path. The probe steps the
ground movement directly and uses the walking clock for lifts and moving
stairs. It holds the timetable during the walk so the original train is
available on return. It checks height, boarding, page errors, failed tiles
and WebGL errors. It does not simulate a timed transfer to the next service.
