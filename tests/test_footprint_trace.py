import numpy as np
from shapely import box

from compiler.geo import Feature
from compiler.objects import building_data
from qa.footprint_trace import trace


def test_source_bend_and_straight_wall_survive_packing():
    feature = Feature('b1', box(-480, -96, -470, -86), {})
    origin = np.array([-480, 0, -96])
    source = origin + np.array([[[0, 0, 0], [10, 0, 0], [0, 20, 0]],
                                [[0, 0, 0], [10, 0, 0], [0, 20, 2]]])
    item = dict(id='b1', mesh=True, rings=[[[[-480, -96], [-470, -96], [-470, -86]]]],
                **building_data(source[:, ::-1], origin))
    tile = dict(i=-3, k=-1, buildings=[item])
    result = trace(feature, source, tile, [-475, -96], .1)
    assert result['leaningWallM2'] == {'source': 100.499, 'packed': 100.499}
    assert result['unmatchedPackedFaces'] == 0
    assert [face['projectedM2'] for face in result['faces']] == [0, 10]
    assert all(face['sourceParent'] and not face['cut'] for face in result['faces'])

    # Probe the middle of a wall with no nearby vertices. A render cut can
    # remove it entirely while its parent triangle remains in the tile.
    item['cuts'] = [[0], [1, 0, 0, 0, 1000, 0, 0, 0, 2000, 100]]
    result = trace(feature, source[:1], tile, [-475, -96], .1)
    assert result['unmatchedPackedFaces'] == 1
    assert len(result['faces']) == 1
    face = result['faces'][0]
    assert face['cut'] and not face['sourceParent'] and face['projectedM2'] == 5
