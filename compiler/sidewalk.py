"""OSM sidewalk finish for the ground layer after bridge and tunnel filtering."""
from .geo import Feature


def asphalt_sidewalk(way: Feature) -> bool:
    return (way.get('highway') == 'footway' and way.get('footway') == 'sidewalk'
            and way.get('surface') == 'asphalt'
            and way.get('level', '0') == '0' and way.get('layer', '0') == '0'
            and way.get('indoor', 'no') == 'no' and way.get('covered', 'no') == 'no')
