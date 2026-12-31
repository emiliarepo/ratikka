"""The light of a film from seat to seat changes gently."""
import pytest

pytest.importorskip('playwright')
from qa.above import uneven
from qa.flashes import leaps


def way(phases):
    return [dict(t=i/30, phase=phase, ms=40) for i, phase in enumerate(phases)]


def test_a_tenth_from_one_picture_to_the_next_is_the_most():
    assert leaps([.100, .109, .100, .091]) == []
    assert leaps([.1, .1, .083, .083]) == [(2, .17)]
    assert leaps([.05, .06]) == [(1, .167)]
    # A slow change may go as far as it likes.
    assert leaps([.2*.95**i for i in range(60)]) == []


def test_only_the_way_between_the_seats_counts_with_the_first_picture_in_the_new_one():
    rows = way(['seat', 'seat', 'rise', 'aloft', 'fall', 'board', 'seat', 'seat'])
    assert uneven([.1, .5, .1, .1, .1, .1, .1, .5], rows) == []
    assert [(row['picture'], row['phase']) for row in uneven([.1, .1, .1, .1, .2, .2, .1, .1], rows)] == [(4, 'fall'), (6, 'seat')]


def test_a_picture_that_went_black_in_the_landing_is_found():
    # Mean light of a landing through a roof and a dark cab.
    landing = [.1069, .1243, .0427, .0066, .0075, .0213, .0302, .0373, .0987, .0895]
    assert len(uneven(landing, way(['board']*len(landing)))) == 8
