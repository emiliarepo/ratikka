"""Street-level shell at Laivurinkatu 29. Use from walls.building_walls."""
from shapely import Polygon

HOSPITAL = 'b744793'


def hospital_base(footprint):
    # The registry follows the elevated passage right up to b750684.
    # Return to the east abutment at street level. Both extended endpoints
    # are on the same line as the wall at (-221.879,1328.114)–(-220.31,1335.18).
    x, z = -221.879, 1328.114
    dx, dz = 1.569, 7.066
    east = Polygon([(x-dx, z-dz), (x+2*dx, z+2*dz), (-210, 1343), (-210, 1321)])
    return footprint.difference(east)
