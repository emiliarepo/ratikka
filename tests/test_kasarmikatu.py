"""The path over the basement at Kasarmikatu 13."""
import numpy as np
import shapely as sh

from compiler.objects import building_data
from compiler.walls import compile_walls


def test_courtyard_over_basement_keeps_the_path_and_the_east_wing():
    # The basement and the occupied wing share the same floor 7 m below the path.
    a, b, c, d = (191.61, 892.08), (206.56, 891.18), (207.96, 914.18), (193.03, 915.31)
    e, f = (227.56, 889.92), (228.96, 912.92)
    floors = np.array([[a, b, c], [c, d, a], [b, e, f], [f, c, b]])
    mesh = np.insert(floors, 1, 19.66, axis=2)
    house = dict(id='b739707', mesh=True, refined=True, **building_data(mesh, [96, 0, 864]))
    blocks = {(0, 4): [house, dict(house, id='other')]}
    walls = compile_walls(blocks, lambda points: 27, {})
    path = sh.LineString([(205.46, 890.9), (205.8, 896.6), (206.1, 904), (205.5, 913.5)])

    def solid(key):
        return sh.union_all([sh.Polygon(rings[0], rings[1:]) for name, rings in walls[1, 4] if name == key])

    yard = solid(house['id'])
    assert yard.distance(path) > .4
    assert yard.contains(sh.Point(208, 895))
    assert solid('other').contains(sh.Point(206, 895))
