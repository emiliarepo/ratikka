"""No wall between a platform and its track."""
import shapely as sh

from compiler.platform_sides import zones


def covers(areas, *points):
    area = sh.union_all(areas)
    return [bool(area.intersects(sh.Point(p))) for p in points]


def test_the_edge_beside_a_track_is_free_and_the_back_can_have_a_wall():
    track = sh.LineString([(0, 0), (100, 0)])
    deck = sh.box(20, 1.7, 80, 5.7)
    areas = zones({}, rails=[track], platforms=[deck])
    # The edge of the platform, the platform itself and its back.
    assert covers(areas, (50, 1.7), (50, 3.5), (50, 5.7)) == [True, True, False]
    # The track beyond the platform has no zone.
    assert covers(areas, (5, 1.7)) == [False]


def test_a_platform_far_from_any_track_has_no_zone():
    assert not zones({}, rails=[sh.LineString([(0, 0), (100, 0)])], platforms=[sh.box(20, 12, 80, 16)])


def test_tracks_and_islands_of_the_finished_city_count():
    paths = dict(rata=dict(lines=[dict(points=[[0, 5, 0], [100, 5, 0]])],
                           islands=[dict(points=[[20, 5, 1.7], [80, 5, 1.7], [80, 5, 8], [20, 5, 8]])]))
    assert covers(zones(paths), (50, 1.7), (50, 8)) == [True, False]
