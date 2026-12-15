"""Repeatable views of changed platform ends in the staged city."""
from civic import capture

VIEWS = [
    ('simonkatu-window', '5-0', 3180.475, 19, [-571, 18, 131]),
    ('kaapelitehdas-cab', '5-1', 4403, -1, [-2111, 4, 810]),
    ('katajanokka-cab', '4-0', 337, -1, [1280, 5, 413]),
]
STREET = {
    'tahitinkatu': ([-2054, 9.5, 1906], [-2064, 5, 1888], 62, 13),
    'villat': ([-1041, 13, 475], [-1056, 9, 487], 62, 13),
    'kauppiaankatu': ([1029, 8, 337], [1042, 5, 348], 62, 13),
    'simonkatu-rear': ([-593, 19.5, 138], [-579, 16.7, 125], 64, 13),
    'kaapelitehdas': ([-2099, 14, 825], [-2113, 3.5, 797], 62, 13),
    'katajanokka': ([1303, 8, 412], [1283, 4.5, 413], 62, 13),
}

if __name__ == '__main__':
    capture('long-trams', VIEWS, STREET)
