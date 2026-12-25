import shapely as sh
from compiler.ring_city import platform_roofs


def test_shelter_requires_supported_centre_and_mapped_platform():
    def deck(ref, left, right):
        return dict(ids=[ref], points=[[x, 20, z] for x, z in sh.box(left, 0, right, 100).exterior.coords])

    faces = [deck('w166810743', 0, 5), deck('w462170320', 5, 10)]
    roofs = {1: sh.box(1, 5, 9, 95), 2: sh.box(9, 10, 15, 80)}
    platform_roofs(faces, roofs)
    assert [i['canopy']['id'] for i in faces if 'canopy' in i] == ['w1']
    split = [deck('w166810743', 0, 4.95), deck('w462170320', 5.05, 10)]
    platform_roofs(split, roofs)
    assert not any('canopy' in i for i in split)


def test_a_straight_roof_ends_at_the_edge_of_a_curved_platform():
    curved = sh.Polygon([(0, 0), (4, 50), (0, 100), (10, 100), (14, 50), (10, 0)])
    faces = [dict(ids=['w166810743'], points=[[x, 20, z] for x, z in curved.exterior.coords])]
    platform_roofs(faces, {1: sh.box(2, 10, 12, 90)})
    canopy = faces[0]['canopy']
    roof = sh.LineString([(x, z) for x, _, z in canopy['axis']]).buffer(canopy['width']/2, cap_style='flat')
    assert canopy['width'] > 6 and curved.buffer(.11).covers(roof)
