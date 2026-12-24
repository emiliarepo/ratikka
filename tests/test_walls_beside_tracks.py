"""Walls beside tracks, compared between two cities."""
import shapely as sh

from qa.walls_beside_tracks import gone

TRACK = [sh.LineString([(0, 0), (100, 0)])]


def test_a_missing_stretch_beside_a_track_is_reported():
    wall = sh.LineString([(0, 4), (100, 4)])
    metres, rows = gone([wall], [sh.LineString([(0, 5), (60, 5)])], TRACK)
    assert metres == 100 and [r[0] for r in rows] == [37]
    assert not gone([wall], [wall], TRACK)[1]


def test_a_wall_away_from_tracks_does_not_count():
    metres, rows = gone([sh.LineString([(0, 40), (100, 40)])], [sh.LineString([(0, 90), (1, 90)])], TRACK)
    assert metres == 0 and not rows
