"""The fronts of houses by their age: doors, balconies, pipes and mouldings, for the game to set along its walls.

The middle of a door, its threshold and the face of the wall are at 0. X runs along the wall and Z out of it."""
import doors
import fittings
from fittings import LONG
from shape import put

AGES = ('jugend', 'classic', 'functional', 'modern', 'timber')
OLD = ('jugend', 'classic')
REACH = .22

LOOKS = {
    'door-'+age: dict(parts=['door-'+age] + ['surround-'+age] * (age in OLD), eye=(-1.8, 1.6, 3.6), aim=(0, 1.4, 0), fov=44) for age in AGES
} | {
    'balcony-'+age: dict(parts=['balcony-'+age], eye=(-2.4, -.5, 3.2), aim=(0, .3, .4), fov=46) for age in (*OLD, 'functional')
} | {
    'pipes': dict(parts=['shoe'], eye=(-.7, 1.1, 1.5), aim=(0, .8, .1), fov=52),
    'stones': dict(parts=['rock-1'], eye=(-1.2, 1.1, 1.7), aim=(0, .3, 0), fov=52),
}


def shapes():
    parts = {}
    for age in AGES:
        put(parts, 'door-'+age, doors.door(age), doors.door(age, 1))
    for age in OLD:
        put(parts, 'surround-'+age, doors.surround(age), doors.surround(age, 1))
        put(parts, 'balcony-'+age, fittings.balcony(age), fittings.balcony(age, 1))
    put(parts, 'balcony-functional', fittings.parapet(), fittings.parapet(1))
    for age in (*OLD, 'functional'):
        put(parts, 'lamp-'+age, fittings.lamp(age), fittings.lamp(age, 1))
    for name in LONG:
        put(parts, name, fittings.long(name), fittings.long(name, 1))
        for side in ('left', 'right'):
            put(parts, f'{name}-{side}', fittings.corner(name, side), fittings.corner(name, side, 1))
    for name in ('pipe', 'foot', 'shoe', 'hopper'):
        make = getattr(fittings, name)
        put(parts, name, make(), make(1))
    for i in range(len(fittings.COURSES)):
        put(parts, f'rock-{i}', fittings.stones(i), fittings.stones(i, 1))
        put(parts, f'slab-{i}', fittings.stones(i, rough=False), fittings.stones(i, 1, rough=False))
    put(parts, 'vent', fittings.vent())
    put(parts, 'flag', fittings.flag())
    return parts
