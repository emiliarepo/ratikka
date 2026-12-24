"""The floor of a mapped passage through a house, made of what lies at its ends."""
import shapely as sh

from . import house_tunnels
from .geo import Feature
from .layout import (ASPHALT_CYCLE, ASPHALT_WALK, CROSSING, CYCLE, GRAVEL, PATH_WIDTH, ROAD, ROADSETTS, ROAD_WIDTH, SETT,
                     osm_surface)

# People walk on these beside a road or a cycle path, without its markings.
ON_FOOT = {ROAD: ASPHALT_WALK, CYCLE: ASPHALT_WALK, ASPHALT_CYCLE: ASPHALT_WALK, ROADSETTS: SETT}


def passage(way):
    """Whether a mapped way leads through a house at street level."""
    kind = way.get('highway', '').removesuffix('_link')
    return (way.get('tunnel') == 'building_passage' and (kind in PATH_WIDTH or kind in ROAD_WIDTH) and
            way.get('area') != 'yes' and way.get('bridge', 'no') == 'no' and way.get('indoor', 'no') == 'no' and
            way.get('layer', '0') == '0' and way.get('level', '0') == '0' and not way.g.is_ring)


def floors(city):
    """One surface for each passage. Its own mapped surface comes first, then the hardest that it meets."""
    houses, out = getattr(city, 'buildings', None), []
    tunnels = {way.id for _, line, way in house_tunnels.joined((way, way.g, way) for way in city.ways)
               if houses is not None and house_tunnels.within(line, [b.g for b in houses.near(line, 0)])}
    for way in city.ways:
        if way.id in city.land.obsolete or way.id not in tunnels and not passage(way):
            continue
        floor = osm_surface(Feature(way.id, way.g, {k: v for k, v in way.p.items() if k not in ('tunnel', 'layer')}))
        if floor is None:
            continue
        material, car = floor.get('material'), floor.get('road')
        if not way.get('surface'):
            ends = sh.MultiPoint([way.g.coords[0], way.g.coords[-1]])
            met = [s.get('material') for w in city.ways.near(ends, .05)
                   if w.id != way.id and w.g.geom_type == 'LineString' and not w.g.is_ring and (s := osm_surface(w))]
            if not car:
                met = [ON_FOOT.get(m, m) for m in met]
            hard = [m for m in met if m not in (GRAVEL, CROSSING)]
            material = material if material in hard or not met else min(hard or met)
        out.append(Feature('floor-'+way.id, floor.g, dict(material=material, priority=floor.get('priority'), source=way.id)))
    return out
