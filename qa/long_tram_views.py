"""Repeatable views of changed platform ends in the staged city."""
from civic import capture

VIEWS = [
    ('simonkatu-window', '5-0', 3180.475, 19, [-589, 18, 134]),
    ('kaapelitehdas-cab', '5-1', 4403, -1, [-2111, 4, 810]),
    ('katajanokka-cab', '4-0', 337, -1, [1280, 5, 413]),
]
STREET = {
    'simonkatu-rear': ([-593, 19.5, 138], [-579, 16.7, 125], 64, 13),
    'kaapelitehdas': ([-2099, 14, 825], [-2113, 3.5, 797], 62, 13),
    'katajanokka': ([1303, 8, 412], [1283, 4.5, 413], 62, 13),
}

if __name__ == '__main__':
    capture('long-trams', VIEWS, STREET)
