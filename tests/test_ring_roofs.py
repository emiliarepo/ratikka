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
