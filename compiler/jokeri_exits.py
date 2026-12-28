"""Openings in the tunnel walls where a mapped path walks through them.

A tunnel is drawn as a closed box, 4.5 m wider than its lining. Paths beside the tracks
run through the sides of that box, so a platform could end at a blank wall.

Only walls near a platform open, and none beside the track. Elsewhere a door would lead people
in front of a tram.
"""
import numpy as np
import shapely as sh

PATHS = ('footway', 'steps', 'path', 'pedestrian', 'cycleway')
REACH = 2    # Half the width of an opening
HEAD = 3     # and its height
STEP = 1     # The ground on both sides may differ this much
NEAR = 60    # Furthest door from a platform
RADIUS = .32  # Walking clearance from the centre of a wall, as in the client
CLEAR = 4.5  # and nearest to the middle of a track


def doors(deck, ways, height):
    """Points where a path crosses a wall with walkable ground on both sides, as (x, floor, z)."""
    walls = sh.STRtree([sh.LineString([a[::2], b[::2]]) for a, b, _ in deck['walls']])
    found = []
    for f in ways.near(sh.box(*sh.total_bounds(walls.geometries))):
        # A path across the roof is a member of the deck.
        if f.get('highway') not in PATHS or f.get('area') == 'yes' or f.get('bridge') or f.id in deck['members']:
            continue
        for n in walls.query(f.g, predicate='intersects'):
            a, b, base = deck['walls'][n]
            for point in sh.get_parts(f.g.intersection(walls.geometries[n])):
                if point.geom_type != 'Point':
                    continue
                s = f.g.project(point)
                # A path may end against the lining or drift across it while
                # following it. At a real turn only one arm need go across.
                # A stair can run along the face on its way out to the street.
                if min(s, f.g.length-s) < RADIUS:
                    continue
                if f.get('highway') != 'steps':
                    ends = sh.get_coordinates([f.g.interpolate(max(0, s-REACH)), f.g.interpolate(s+REACH)])
                    dx, dz = np.subtract(b[::2], a[::2])
                    offset = (ends-point.coords[0]) @ [dz, -dx]
                    if np.max(np.abs(offset)) < RADIUS*walls.geometries[n].length:
                        continue
                floor = height(sh.get_coordinates([f.g.interpolate(max(0, s-1.5)), point, f.g.interpolate(s+1.5)]))
                if np.ptp(floor) <= STEP and base < floor.min() and min(a[1], b[1]) > floor.max()+2:
                    found.append((point.x, float(floor.max()), point.y))
    return found


def open_walls(deck, ways, height, platforms, tracks):
    """Cut the openings. Returns their number."""
    stops = sh.union_all([sh.LineString([(p[0], p[2]) for p in row['points']]) for row in platforms])
    found = [p for p in doors(deck, ways, height)
             if stops.distance(at := sh.Point(p[0], p[2])) <= NEAR and not tracks.near(at.buffer(CLEAR))]
    for x, floor, z in found:
        gap, walls = sh.Point(x, z).buffer(REACH), []
        for a, b, base in deck['walls']:
            line = sh.LineString([a[::2], b[::2]])
            if base >= floor+2 or not line.intersects(gap):
                walls.append([a, b, base])
                continue

            def panel(piece, foot, line=line, a=a, b=b):
                ends = [[u, a[1]+(b[1]-a[1])*line.project(sh.Point(u, v), normalized=True), v] for u, v in piece.coords]
                if piece.length > .01 and min(p[1] for p in ends) > foot:
                    walls.append([*ends, foot])
            for piece in sh.get_parts(line.difference(gap)):
                panel(piece, base)
            panel(line.intersection(gap), floor+HEAD)
        deck['walls'] = walls
    if found:
        gaps = sh.union_all(sh.points([(x, z) for x, _, z in found])).buffer(REACH)
        old = deck.setdefault('openings', [])
        for side, face in enumerate(deck['lining']):
            for i, (a, b) in enumerate(zip(face, face[1:])):
                if gaps.intersects(sh.LineString([a[::2], b[::2]])) and [side, i] not in old:
                    old.append([side, i])
    return len(found)
