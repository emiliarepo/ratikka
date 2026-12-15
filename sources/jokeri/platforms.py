"""Read line 15 platform boundaries outside the central OSM feature clip."""
import osmium
from pyproj import Transformer


def boundaries(pbf, codes):
    project = Transformer.from_crs(4326, 3879, always_xy=True)
    stream = osmium.FileProcessor(pbf).with_locations().with_filter(
        osmium.filter.EntityFilter(osmium.osm.WAY)
    ).with_filter(osmium.filter.TagFilter(('railway', 'platform')))
    result = {}
    for way in stream:
        code = way.tags.get('ref:HSL') or way.tags.get('ref')
        if code not in codes:
            continue
        if code in result:
            raise ValueError(f'Ambiguous platform {code}')
        result[code] = (way.id, [project.transform(n.lon, n.lat) for n in way.nodes])
    return result
