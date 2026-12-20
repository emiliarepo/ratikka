# West Vantaa station field notes

Local preview only. On 20 December 2026 the HSL index returned a browser
challenge. Direct HSL downloads matched the July 2026 diagrams and SHA-256
values in [the station inventory](ring-stations.md).

| Diagram | Observations and photo references |
| --- | --- |
| [Myyrmäki](https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/juna-asemat/myyrmaki_700x1000_07_2026.pdf) | Separate west and east platforms. [Survey pp. 5–6](https://www.doria.fi/bitstream/handle/10024/186064/Liite_20_Myyrm%C3%A4ki.pdf?sequence=21#page=5), [Vantaa platform](https://www.vantaa.fi/fi/hankkeet/hanke/myyrmaen-asemanseudun-turvallisuutta-ja-viihtyisyytta-parannetaan), [painted retaining wall](https://images.squarespace-cdn.com/content/v1/56cc2db0746fb9f440cc1230/640fb348-4152-4c59-aa30-25e71c418de9/20230811_112232.jpg). |
| [Louhela](https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/juna-asemat/louhela_700x1000_07_2026.pdf) | Island, southern lift and Uomatie interchange. [Survey pp. 5–6](https://www.doria.fi/bitstream/handle/10024/186064/Liite_15_Louhela.pdf?sequence=16#page=5), [south stairs](https://dynamic-media-cdn.tripadvisor.com/media/photo-o/15/9c/57/ba/south-entrance.jpg), [east street frontage](https://dynamic-media-cdn.tripadvisor.com/media/photo-o/15/9c/57/cd/east-entrance-and-train.jpg). |
| [Martinlaakso](https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/juna-asemat/martinlaakso_700x1000_07_2026.pdf) | Island, southern lift and bus terminal to the east. [Survey pp. 5–6](https://www.doria.fi/bitstream/handle/10024/186064/Liite_18_Martinlaakso.pdf?sequence=19#page=5), [street view](https://www.kirkkojakaupunki.fi/documents/20147/0eb939ea-2cba-4829-6385-0cbf09cbf42e), [glazing and columns](https://www.kirkkojakaupunki.fi/documents/20147/7f61059f-8463-b65b-25e2-5d72d3d0e83d). |

The photos establish materials and colours. They do not establish current
conditions in every space. Mural patterns are original. Passage dimensions,
lift positions and entrance elevations are fitted to the preview. Check the
north exits, Myyrmäki escalators, individual bus bays, facade returns and
street planting against new site views before release.

## Checks

Build and run `node --test tests/west-vantaa.test.mjs tests/rata.test.mjs`.
In the Kivenlahti private preview, start both directions of line 12 and I/P
at 15 and 60 Hz. At each station alight, board again and alight. At Louhela
and Martinlaakso follow the southern steps to the east portal and return.
Check both faces of the entrance and the walk beyond the end of the apron.
At Myyrmäki follow track 1 stairs through the passage to track 2, making
a detour south through the central opening. Reverse the route. At each
lift enter the cabin, descend, step clear, re-enter and return. Check
the walker height and the WebGL error and failed tile counters.

The local Kivenlahti preview passed boarding, alighting and reboarding at all
six calls, the two southern stair walks to the east pavement and back, the
Myyrmäki stair transfer with a street detour, and four cabin round trips.
The stair walks began on the platforms separately from the boarding probes.
West portal elevations were sampled only. At Louhela tree trunks clear the
east walk, but foliage still intersects the facade. The current model does
not include all bus stops, secondary entrances or working escalators.
