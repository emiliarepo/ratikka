"""Add retaining walls to the tiles of a finished stage. See compiler/retaining.py.

It runs last, on the heights that every other pass has left behind. A tile gets
`shift` (sideways moves of ground points), `retaining` (the walls to draw) and an
outline per wall that stops walkers. A wall has an opening where a mapped street, path or
stair goes through it. The survey is a slope there, and people walk on that.

    python scripts/retaining_walls.py STAGE TILE...      # or --all
"""
from base64 import b64decode, b64encode
from concurrent.futures import ProcessPoolExecutor
from copy import copy
from functools import lru_cache
import gzip
import hashlib
import json
from multiprocessing import get_context
import os
from pathlib import Path
import sys

import numpy as np
from rasterio.features import rasterize
from rasterio.transform import Affine
from scipy.ndimage import (binary_closing, binary_opening, distance_transform_edt, grey_opening, label, map_coordinates,
                           maximum_filter, maximum_filter1d, minimum_filter)
from scipy.spatial import cKDTree
import shapely as sh
import shapely.affinity
from shapely.ops import substring

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
os.environ.setdefault('RATIKKA_LINES', '12,13,11,2,3,5,7,9,1,1T,5T,4,10,6,8,15')

from compiler.edges import repaint  # noqa: E402
from compiler.crossings import grade  # noqa: E402
from compiler.geo import GEODATA  # noqa: E402
from compiler.layout import (ASPHALT_CYCLE, ASPHALT_WALK, CROSSING, CURB, CYCLE, GRASS, PATH_WIDTH, PAVE, QUAY, TRAM, ROAD_WIDTH, ROCK,  # noqa: E402
                             ROADSETTS, SETT, STONE, STOP, width)
from compiler.pasilansilta import world as pasila  # noqa: E402
from compiler.platform_sides import mapped, terminal, zones  # noqa: E402
from compiler.rail_profile import BANK  # noqa: E402
from compiler.regional_ground import move  # noqa: E402
from compiler.retaining import (GAP, TRIANGLES, HALO, LIP, PAVED, SUNK, Lines, align_face, bank_cover, build, clear_houses,  # noqa: E402
                                cut_teeth, distinct_points, face, flatten_specks, ledges, pull_teeth, rail_verge,
                                straighten, trim, tuck_corners, whole_drop, within)
from compiler.relief import lawn_banks, quay_apron, quay_walks  # noqa: E402
from compiler.steps import ground_way  # noqa: E402
from compiler.tunnel_mouths import MODELLED  # noqa: E402
from compiler.sornainen import world  # noqa: E402
from compiler.under_tracks import ROOM as HEADROOM  # noqa: E402
from scripts.city_release_v3 import marker  # noqa: E402
from scripts.compact_tiles import put_heights, unpack_heights  # noqa: E402
from scripts.remember import Near, code, default, keys, reuse  # noqa: E402

T = 192
STAGE = None
SIZE = T+1+2*HALO
CUT = 25.     # A railway cutting can leave fins of ground this far from a track
SKIRT = 2.    # Include the slope just outside the bridge outline
TRACKSIDE = 2.6  # Beside a track the cutting or the platform has a face of its own
FRONT, BACK = .3, .3  # The body of a wall, from its line
WET = -160
STAIR = 2.5   # Ground beside a stair that belongs to it
UNDER = .2    # A wall that runs under a deck ends this far below its surface
DROP = .7     # A mapped fence above a drop of this much is a guard. Nobody falls off a lower step
OVER = 1.1    # A deck this far above the top still meets a railing
SILL = .3     # A top that stands out of the road by less ends below it
FOOT = 1.     # A walkway without one has a guard above this much
WHEEL = 2.    # and a street or a yard above this much
TRENCH = 1.9  # and a concrete parapet where a street runs in a trench below it
RAILING, PARAPET, PAINTED = 1, 2, 3
PATH, FENCE, RAIL = 1, 2, 4  # What the map has along the top of a wall
WALKED = ASPHALT_CYCLE, ASPHALT_WALK, CROSSING, CYCLE, PAVE, SETT, STONE, STOP
ACROSS = .2   # Sine of the angle from which a way goes through a wall and not along it
REACH = 4.    # An opening takes this much of the way to both sides of a wall
TRACK = 2.6   # Half a tram with room on both sides
CLEAR = .6    # and this much room beside the way
AWAY = 9.     # The way itself keeps its ground this far from the wall
HIGH = 6.5    # No way climbs a wall this high. It goes into a tunnel that the map leaves out
MIDDLE = .6   # Nobody gets past a wall this close to the middle of a way
MOUTH = 10.   # A tunnel stays open this far in
CUTBACK = 6.  # Sample beyond a short restored ridge on a path
LOST = .25    # Nobody meets a smaller change of the ground on a way
EVEN = .6     # A way that climbs less than this in a metre can be walked
EASY = .3     # A path comes down this much a metre where a wall took the earth off it
DEEP = 2.5    # unless that is more than this
NARROW = 2.   # Half the width of a way that is a path
LAND = 1.5    # The end of a bridge has its wall this far below the deck, so that the way reaches it on the ground
CARS = 2.6    # A wall stands this far from the middle of a street, for a lorry that keeps to one side
CLIMB = 2.    # and people get up this much where no wall stands
ALOFT = .6    # Share of a mapped stair that its flight covers, see compiler/bridge_stairs.py
SURE = 5.8    # A finished wall can be lower than that below a deck
BESIDE = {'rail': 2.2, 'subway': 2.2, 'tram': 1.6, 'light_rail': 1.6}  # Half the width of a track on a bridge
EAST_PASILA = sh.box(-600, -3640, -80, -2950)  # Handrails in the colour of each block


def read(path):
    return json.loads(gzip.decompress(path.read_bytes()))


def packed(data):
    return gzip.compress(json.dumps(data, ensure_ascii=False, separators=(',', ':'), allow_nan=False).encode(),
                         compresslevel=7, mtime=0)


def encode(dx, dz):
    """Moves of a tile as (point, east, south) in centimetres, four bytes each."""
    a, b = (np.rint(np.asarray(v)*100).astype('i1') for v in (dx, dz))
    n = np.flatnonzero((a != 0) | (b != 0))
    out = np.zeros(len(n), dtype=[('n', '<u2'), ('x', 'i1'), ('z', 'i1')])
    out['n'], out['x'], out['z'] = n, a.flat[n], b.flat[n]
    return b64encode(out.tobytes()).decode()


class Ways:
    """Streets, paths and stairs on the ground with half their width, and the retaining walls and railings of the map.

    Its fields are plain numbers, lists, arrays and trees, so that a digest can tell whether any of it changed."""
    # The arrays that have one value for each shape of a tree.
    EACH = {'tree': ('half', 'stairs', 'uphill'), 'walls': ('wall_ids',), 'open': ('wide', 'modelled'),
            'paths': ('on_ground',)}

    def __init__(self, lines=(), half=(), walls=(), paths=(), fences=(), rails=(), stairs=(), tunnels=None, mouths=()):
        self.uphill = np.full(len(half), 0, dtype='i8')
        self.wall_ids = np.zeros(len(walls), dtype='i8')
        self.stairs = np.zeros(len(half), bool)  # Whether each of the lines is a stair
        self.stairs[list(stairs)] = True
        self.tunnels = [(name, *row) for name, row in (tunnels or {}).items()]  # Name, line and half width
        self.mouths = mouths
        self.open = sh.STRtree([*lines, *(line for _, line, _ in self.tunnels)])
        self.wide = np.array([*half, *(wide for *_, wide in self.tunnels)], float)
        # Stations and other models draw these tunnels, whatever the ground shows.
        self.modelled = np.array([*[False]*len(half), *(name in MODELLED for name, *_ in self.tunnels)], bool)
        self.half, self.tree, self.walls = np.asarray(half, float), sh.STRtree(list(lines)), sh.STRtree(list(walls))
        self.widest = self.wide.max(initial=0)
        self.on_ground = np.zeros(len(paths), bool)
        self.paths, self.fences, self.rails = (sh.STRtree(list(rows)) for rows in (paths, fences, rails))

    def near(self, area):
        """The ground of the ways in an area."""
        return [self.tree.geometries[n].intersection(area).buffer(self.half[n], cap_style='flat')
                for n in np.sort(self.tree.query(area, predicate='intersects'))]

    def corridors(self, area, reach):
        """Ground paths, stairs and tunnel mouths. Leave the buried stretch to the bank above."""
        for n in sorted(self.open.query(area, predicate='dwithin', distance=reach)):
            line = self.open.geometries[n]
            if n < len(self.half):
                yield line, self.wide[n], self.stairs[n]
            else:
                for end in (line, line.reverse()):
                    mouth = substring(end, 0, MOUTH)
                    if mouth.dwithin(area, reach):
                        yield mouth, self.wide[n], True

    def openings(self, wall):
        """A wall body can cover a way's last point even when the two centre lines miss."""
        line = sh.LineString(wall[:, :2])
        gaps = []
        for way, half, entrance in self.corridors(line, MIDDLE):
            # A high cutting may carry another way above this one. Stairs and tunnel mouths
            # are explicit connections. Ordinary crossings obey the same limit as through().
            if not entrance:
                # through() already handles the interior, including a wall running
                # alongside a footway. Extend only the ends that the body touches.
                ends = [sh.Point(way.coords[n]) for n in (0, -1) if line.dwithin(sh.Point(way.coords[n]), MIDDLE)]
                if not ends:
                    continue
                way = way.intersection(sh.union_all([p.buffer(REACH+half) for p in ends]))
                here = sh.shortest_line(line, way)
                at = line.project(sh.Point(here.coords[0]))
                along = np.r_[0, np.cumsum(np.hypot(*np.diff(wall[:, :2], axis=0).T))]
                if np.interp(at, along, wall[:, 3]-wall[:, 2]) > SURE:
                    continue
            gaps.append(way.buffer(half+CLEAR, cap_style='square'))
        return gaps

    def protected(self, i, k):
        """Survey points under a mapped way keep their height when the bank is fitted."""
        x, z = i*T-HALO, k*T-HALO
        area = sh.box(x, z, x+SIZE, z+SIZE)
        return burned([way.intersection(area).buffer(half) for way, half, _ in self.corridors(area, self.widest)], i, k)

    def stair_edges(self, i, k, h, free):
        """Keep the sides of a straight flight level with the climb down its middle."""
        origin = np.array([i*T-HALO, k*T-HALO])
        area = sh.box(*origin, *(origin+SIZE-1))
        out = h.copy()
        for n in self.tree.query(area, predicate='intersects'):
            if not self.stairs[n]:
                continue
            line = self.tree.geometries[n]
            if len(line.coords) != 2 or line.length <= 2*LAND:
                continue
            # Stay off the landings and any other way that shares this ground.
            half = self.half[n]
            strip = substring(line, LAND, line.length-LAND).buffer(half+CLEAR, cap_style='flat')
            if self.walls.query(strip, predicate='intersects').size:
                continue
            other = [self.open.geometries[m].buffer(self.wide[m]) for m in
                     self.open.query(strip, predicate='dwithin', distance=self.widest) if m != n]
            z, x = np.nonzero(free & burned([strip.difference(sh.union_all(other))], i, k))
            if not len(x):
                continue
            dots = sh.points(np.column_stack((x, z))+origin)
            along = sh.line_locate_point(line, dots)
            at = sh.get_coordinates(sh.line_interpolate_point(line, along[:, None]+[-LAND, 0, LAND]))-origin
            before, middle, after = map_coordinates(h, at[:, ::-1].T, order=1, mode='nearest').reshape(-1, 3).T
            level = (before+after)/2
            # A fold on either side twists the whole flight. A regular
            # hillside has no such fold and keeps its original grade.
            difference = level-h[z, x]
            if not (np.abs(difference) > EVEN).any():
                continue
            safe = ((np.abs(after-before) < 2*LAND) & (np.abs(middle-level) < EVEN)
                    & (np.abs(difference) < DEEP))
            distance = sh.distance(dots, line)
            # A drop outside a level flight belongs to the neighbouring bank.
            if (np.abs(difference[safe & (distance <= half)]) > LOST).any():
                blend = np.clip((half+CLEAR-distance)/CLEAR, 0, 1)
                out[z[safe], x[safe]] = (h[z, x]+difference*blend)[safe]
        return out

    def stair_beds(self, i, k):
        """Ground stairs still present after removing flights on independent decks."""
        x, z = i*T-HALO, k*T-HALO
        area = sh.box(x, z, x+SIZE, z+SIZE)
        return burned([self.tree.geometries[n].buffer(self.half[n], cap_style='square') for n in
                       self.tree.query(area, predicate='dwithin', distance=self.widest) if self.stairs[n]], i, k)

    def clear_humps(self, i, k, survey, fitted, protected):
        """A short bank across an otherwise level way can be the top of a wall in the survey.
        Keep the cut only where it rejoins the same way on both sides, without a step."""
        high = protected & (survey-fitted > EVEN)
        z, x = np.nonzero(high)
        if not len(x):
            return
        points = sh.points(x+i*T-HALO, z+k*T-HALO)
        _, lines = self.tree.query(points, predicate='dwithin', distance=self.widest)
        clear = []
        for n in np.unique(lines):
            if self.stairs[n]:
                continue
            way, half = self.tree.geometries[n], self.half[n]
            s, rows = self.steps(i, k, way, half, survey, fitted)
            if len(s) < 3:
                continue
            (was, _, _), (now, step, _) = rows
            down = was-now > LOST
            for run in np.split(np.arange(len(s)), np.flatnonzero(np.diff(down))+1):
                a, b = run[0], run[-1]
                if not down[a] or not a or b+1 == len(s) or s[b]-s[a] > REACH:
                    continue
                if (step[run].max() <= EASY and (was-now)[run].max() > EVEN and
                        np.abs(was[[a-1, b+1]]-now[[a-1, b+1]]).max() <= LOST):
                    clear.append(substring(way, s[a-1], s[b+1]).buffer(half, cap_style='flat'))
        if clear:
            area = sh.union_all(clear)
            entrances = [way.buffer(half) for way, half, entrance in
                         self.corridors(area, self.widest) if entrance]
            protected[burned(clear, i, k) & (survey > fitted) & ~burned(entrances, i, k)] = False

    def keep_surface(self, i, k, survey, fitted, protected):
        """Keep the way through a cut without putting the tip of a removed bank back beside it."""
        joined = np.where(protected, survey, fitted)
        raised = protected & (survey-fitted > EVEN) & (fitted > WET/100)
        if not raised.any():
            return joined
        # A ledge has a square of ground at its height. A narrower ridge can still
        # carry a way, so keep the highest crossing profile through each point.
        support = np.maximum(fitted, grey_opening(joined, size=2))
        tips = raised & (joined-support > EVEN)
        # A tip can trail into a ridge along the path. Only take its
        # neighbours where the fitted bank and both approaches agree.
        nearby = maximum_filter(tips, 5) & protected & (survey-fitted > LOST)
        z, x = np.nonzero(nearby)
        if not len(x):
            return joined
        origin = np.array([i*T-HALO, k*T-HALO])
        points = sh.points(np.column_stack((x, z))+origin)
        cap = support[z, x]
        across = fitted[z, x].copy()
        linked = np.zeros(len(x), bool)
        for way, half, entrance in self.corridors(sh.MultiPoint(points), self.widest):
            on = sh.dwithin(points, way, half)
            if not on.any():
                continue
            if entrance:
                cap[on] = across[on] = joined[z[on], x[on]]
                continue
            along = sh.line_locate_point(way, points[on])
            # A metre each way includes the approach to a landing or the end of a ramp.
            samples = np.clip(along[:, None]+[-1, 0, 1], 0, way.length)
            at = sh.get_coordinates(sh.line_interpolate_point(way, samples))-origin
            middle = map_coordinates(joined, at[:, ::-1].T, order=1, mode='nearest')
            heights = middle.reshape(-1, 3)
            # On gentle ground interpolate across the tip. On a steep approach
            # preserve the upper landing even if it is only a metre long.
            profile = np.where(np.ptp(heights, axis=1) <= EVEN,
                               (heights[:, 0]+heights[:, 2])/2, heights.max(axis=1))
            cap[on] = np.maximum(cap[on], profile)
            ends = along[:, None]+[-CUTBACK, CUTBACK]
            at = sh.get_coordinates(sh.line_interpolate_point(way, np.maximum(ends, 0)))-origin
            sides = map_coordinates(joined, at[:, ::-1].T, order=1, mode='nearest').reshape(-1, 2)
            level = sides.mean(axis=1)
            clear = ((ends[:, 0] >= 0) & (ends[:, 1] <= way.length)
                     & (np.ptp(sides, axis=1) < EASY) & (abs(level-fitted[z[on], x[on]]) < LOST))
            across[on] = np.maximum(across[on], np.where(clear, level, joined[z[on], x[on]]))
            linked[on] = True
        cap = np.where(linked, np.minimum(cap, across), cap)
        cap = np.where(tips[z, x] | (linked & (across < joined[z, x])), cap, joined[z, x])
        joined[z, x] = np.where(joined[z, x]-cap > LOST, cap, joined[z, x])
        return joined

    def streets(self, area):
        """The ground that cars need in an area. A wall stands beside it."""
        return [self.tree.geometries[n].intersection(area).buffer(CARS, cap_style='flat')
                for n in self.tree.query(area, predicate='intersects') if self.half[n] >= NARROW]

    def landings(self, decks):
        """Bridge ends and the parts of their approach streets that need a bank."""
        out, approaches = [], []
        for line, half in zip(self.tree.geometries, self.half):
            p = sh.get_coordinates(line)
            for end, previous in ((0, 1), (-1, -2)):
                tip, back = p[end], p[previous]
                u = (tip-back)/max(np.hypot(*(tip-back)), 1e-6)
                if not len(decks.query(sh.Point(tip-u*LAND), predicate='intersects')) and len(decks.query(sh.Point(tip+u*LAND), predicate='intersects')):
                    out.append(sh.LineString([tip-u*LAND, tip+u*LAND]).buffer(half, cap_style='flat'))
                    # Only the street that meets this end needs its bank.
                    # A different road can run alongside on lower ground.
                    # Two grid cells can reach almost three metres on a diagonal.
                    approaches.append(substring(line if end == 0 else line.reverse(), 0, LAND+3).buffer(half))
        return out, approaches

    def steps(self, i, k, way, half, *grounds):
        """Distances along a way inside the window of a tile, and for each ground the heights of its middle there, the
        climb within a metre or two, and the same on the best line. People on a path can keep to a side of it, cars
        need the middle."""
        s = np.linspace(0, way.length, max(2, int(way.length)+1))
        p = sh.get_coordinates(sh.line_interpolate_point(way, s))-(i*T-HALO, k*T-HALO)
        inside = ((p >= 1) & (p <= SIZE-2)).all(axis=1)
        p, s = p[inside], s[inside]
        if len(p) < 2:
            return s[:0], ()
        u = np.gradient(p, axis=0)
        side = np.column_stack((-u[:, 1], u[:, 0]))/np.maximum(np.hypot(*u.T), 1e-6)[:, None]*(half+.3)
        lanes = (p, p+side, p-side) if half < NARROW else (p,)
        out = []
        for h in grounds:
            rows = [map_coordinates(h, q[:, ::-1].T, order=1, mode='nearest') for q in lanes]
            climbs = [np.abs(np.diff(y)) for y in rows]
            climbs = [maximum_filter1d(np.maximum(np.r_[c, 0], np.r_[0, c]), 3) for c in climbs]
            out.append((rows[0], climbs[0], np.min(climbs, axis=0)))
        return s, out

    def cuts(self, n, lines):
        """Where lines cross a way, away from its ends."""
        way = self.open.geometries[n]
        at = sh.line_locate_point(way, sh.points(sh.get_coordinates(way.intersection(lines))))
        return [d for d in at if MIDDLE < d < way.length-MIDDLE]

    def around(self, n, at):
        """The ground of a way around a point on it."""
        way = self.open.geometries[n]
        return substring(way, max(0, at-REACH/2), min(way.length, at+REACH/2)).buffer(self.wide[n]+CLEAR, cap_style='flat')

    def lost(self, i, k, before, after, walls=(), fitted=()):
        """The parts of ways that people could walk along before, and where new ground or a wall now stops them."""
        x, z = i*T-HALO, k*T-HALO
        lines, out = sh.MultiLineString([wall[:, :2] for wall in walls]), []
        for n in np.sort(self.open.query(sh.box(x+2, z+2, x+SIZE-3, z+SIZE-3), predicate='intersects')):
            # The stairs have a walking surface above their bed.
            if fitted and n < len(self.uphill) and abs(self.uphill[n]) in fitted:
                continue
            s, rows = self.steps(i, k, self.open.geometries[n], self.wide[n], before, after)
            if not len(s):
                continue
            (was, slope, _), (now, step, best) = rows
            passed = (slope < CLIMB) & (was > WET/100+.1)
            moved, tunnel = np.abs(now-was) > LOST, n >= len(self.half)
            # Earth that a wall takes off a path is no loss.
            worse = passed & (np.where(now < was, best, step) > np.maximum(EVEN, slope+LOST))
            # The next way starts on the old ground.
            worse |= passed & (now-was > EVEN) & ((s == 0) | (s == self.open.geometries[n].length))
            runs = np.split(np.arange(len(s)), np.flatnonzero(np.diff(moved))+1)
            spots = [at for run in runs if moved[run[0]] and (tunnel or worse[max(0, run[0]-1):run[-1]+2].any())
                     and (tunnel or not 0 < (was-now)[run].min() < (was-now)[run].max() < DEEP) for at in s[run][passed[run]]]
            for at in self.cuts(n, lines):
                near = np.abs(s-at) < 2
                if near.any() and (self.modelled[n] or passed[near].all() and best[near].max() > EVEN):
                    spots.append(at)
            out += [self.around(n, at) for at in spots]
        return out

    def slopes(self, i, k, before, after):
        """New ground where a way comes down to the level that a wall gave it, so that no step stands at the end."""
        x, z = i*T-HALO, k*T-HALO
        after = after.copy()
        for n in np.sort(self.tree.query(sh.box(x+2, z+2, x+SIZE-3, z+SIZE-3), predicate='intersects')):
            way = self.tree.geometries[n]
            s, rows = self.steps(i, k, way, self.half[n], before, after)
            if len(s) < 3:
                continue
            (was, slope, _), (now, step, _) = rows
            down = (was-now > LOST) & (was > WET/100+.1)
            want = now.copy()
            for run in np.split(np.arange(len(s)), np.flatnonzero(np.diff(down))+1):
                a, b = run[0], run[-1]
                if not down[a] or (was-now)[run].max() > DEEP:
                    continue
                for end, on in ((a, a > 0), (b, b < len(s)-1)):
                    near = np.s_[max(0, end-1):end+2]
                    if on and step[near].max() > EASY and slope[near].max() < CLIMB:
                        want[run] = np.maximum(want[run], was[run]-EASY*np.abs(s[run]-s[end]))
            if (want > now+.05).any():
                part = way.intersection(sh.box(x, z, x+SIZE, z+SIZE)).buffer(self.half[n]+CLEAR, cap_style='flat')
                r, c = np.nonzero(burned([part], i, k) & (after < before))
                y = np.interp(sh.line_locate_point(way, sh.points(c+x, r+z)), s, want)
                raised = np.interp(sh.line_locate_point(way, sh.points(c+x, r+z)), s, want > now+.05) > .5
                after[r, c] = np.where(raised, np.clip(y, after[r, c], before[r, c]), after[r, c])
        return after

    def freed(self, i, k, area, before, after):
        """Whether the ways in an area run even on the ground of a finished wall, and no better on the survey. Then the
        wall took leaning earth off them."""
        found = False
        for n in self.tree.query(area, predicate='intersects'):
            for part in sh.get_parts(self.tree.geometries[n].intersection(area.buffer(REACH/2))):
                s, rows = self.steps(i, k, part, self.half[n], before, after)
                if len(s) < 3 or rows[1][2].max() > max(EVEN, rows[0][1].max()):
                    return False
                found = True
        return found

    def level(self, i, k, ground, wall):
        """The parts of ways that go through a wall on even ground."""
        line, out = sh.LineString(wall[:, :2]), []
        for n in np.sort(self.open.query(line, predicate='intersects')):
            s, rows = self.steps(i, k, self.open.geometries[n], self.wide[n], ground)
            for at in self.cuts(n, line):
                near = np.abs(s-at) < 2
                if near.any() and (self.modelled[n] or rows[0][2][near].max() < EVEN):
                    out.append(self.around(n, at))
        return out

    @classmethod
    def mapped(cls, source):
        lines, half, walls, paths, stairs, tunnels = [], [], [], [], [], {}
        on_ground = []
        uphill, wall_ids = {}, []
        railings = {'fence': [], 'handrail': [], 'guard_rail': []}

        def local(points):
            return sh.LineString((np.asarray(points)-(25497000, 6673000))*(1, -1))
        with source.open() as rows:
            for row in rows:
                if row[2] != 'w' or '"highway"' not in row and '"barrier"' not in row:
                    continue
                name, tags, points = json.loads(row)
                if tags.get('barrier') == 'retaining_wall' and len(points) > 1:
                    walls.append(local(points))
                    wall_ids.append(int(name[1:]))
                    continue
                if tags.get('barrier') in railings and len(points) > 1:
                    railings[tags['barrier']].append(local(points))
                    continue
                kind = tags.get('highway', '').removesuffix('_link')
                if tags.get('tunnel', 'no') != 'no' and len(points) > 1 and (kind in PATH_WIDTH or kind in ROAD_WIDTH):
                    tunnels[name] = local(points), width(tags, kind)/2
                if (len(points) < 2 or kind not in PATH_WIDTH and kind not in ROAD_WIDTH and kind != 'bridleway' or tags.get('area') == 'yes' or
                        (tags.get('layer', '0') != '0' and not (kind in PATH_WIDTH and tags['layer'] == '1')) or
                        tags.get('bridge', 'no') != 'no' or tags.get('indoor', 'no') != 'no' or
                        tags.get('tunnel', 'no') not in ('no', 'building_passage')):
                    continue
                lines.append(local(points))
                half.append(width(tags, kind)/2)
                if kind in PATH_WIDTH:
                    paths.append(lines[-1])
                    on_ground.append(kind in ('footway', 'cycleway', 'path', 'pedestrian') and
                                     tags.get('layer', '0') == '0' and tags.get('level', '0') == '0' and
                                     tags.get('tunnel', 'no') == tags.get('covered', 'no') == 'no')
                if kind == 'steps':
                    stairs.append(len(lines)-1)
                    if ground_way(tags) and len(points) == 2:
                        uphill[len(lines)-1] = int(name[1:]) * (1 if tags['incline'] == 'up' else -1)
        ways = cls(lines, half, walls, paths, railings['fence']+railings['handrail'], railings['guard_rail'], stairs, tunnels)
        ways.wall_ids = np.array(wall_ids, dtype='i8')
        for n, way in uphill.items():
            ways.uphill[n] = way
        ways.on_ground = np.asarray(on_ground, bool)
        return ways

    def above(self, wall):
        """What the map has along the top of a wall, as bits for each of its points."""
        ahead = np.gradient(wall[:, :2], axis=0)
        up = np.column_stack((ahead[:, 1], -ahead[:, 0]))/np.maximum(np.hypot(*ahead.T), 1e-6)[:, None]
        out = np.zeros(len(wall), 'u1')
        for bit, reach, tree in ((PATH, 3., self.paths), (FENCE, 2., self.fences), (RAIL, 2., self.rails)):
            # A path runs behind the edge, a railing on it.
            at = wall[:, :2]+up*2 if bit == PATH else wall[:, :2]
            out[np.unique(tree.query(sh.points(at), predicate='dwithin', distance=reach)[0])] |= bit
        return out

    def known(self, i, k):
        """Mapped walls in the window of a tile, on its lattice."""
        x, z = i*T-HALO, k*T-HALO
        area = sh.box(x, z, x+SIZE-1, z+SIZE-1)
        found = [self.walls.geometries[n].intersection(area) for n in sorted(self.walls.query(area, predicate='intersects'))]
        return [sh.get_coordinates(part)-(x, z) for g in found for part in sh.get_parts(sh.line_merge(g))
                if part.geom_type == 'LineString']

    @classmethod
    def bridges(cls, source):
        """Streets, paths and tracks on a bridge."""
        lines, half = [], []
        with source.open() as rows:
            for row in rows:
                if row[2] != 'w' or '"bridge"' not in row:
                    continue
                _, tags, points = json.loads(row)
                kind = tags.get('highway', '').removesuffix('_link')
                on = width(tags, kind)/2 if kind in PATH_WIDTH or kind in ROAD_WIDTH else BESIDE.get(tags.get('railway'))
                if (len(points) < 2 or not on or tags.get('bridge') == 'no' or tags.get('layer', '0').startswith('-') or
                        tags.get('indoor', 'no') != 'no'):
                    continue
                lines.append(sh.LineString((np.asarray(points)-(25497000, 6673000))*(1, -1)))
                half.append(on)
        return cls(lines, half)

    def entered(self, decks):
        """The same ways, with the entrances of the tunnels that have a roof among the decks, and without the stairs that
        climb through the air on a flight of their own. The walls below those stay whole."""
        mouths, tunnels = [], {name: row for name, *row in self.tunnels}
        for deck in decks:
            name, _, end = str(deck.get('way')).partition('-mouth-')
            if end in ('0', '1') and name in tunnels:
                line, half = tunnels[name]
                line = line if end == '0' else line.reverse()
                # A wall closes the far end of the room that is dug here.
                mouths.append((substring(line, 0, min(MOUTH, line.length/2)), half))
            elif end and name in tunnels:
                # The rest of the tunnel is open too, see compiler/tunnel_rest.py.
                mouths.append(tuple(tunnels[name]))
        out = copy(self)
        out.mouths = mouths
        flights = sh.union_all([sh.Polygon(deck['outline']) for deck in decks
                                if deck.get('source') == 'stair' and not deck.get('onBank')])
        landings = sh.union_all([sh.Polygon(deck['outline']).buffer(.02) for deck in decks
                                 if deck.get('source') == 'stair' and not deck.get('meshLevels') and not deck.get('onBank')])
        lines = self.tree.geometries
        gone = np.zeros(len(lines), bool)
        for n in self.tree.query(flights, predicate='intersects') if not flights.is_empty else ():
            gone[n] = (self.stairs[n] and lines[n].intersection(flights).length > ALOFT*lines[n].length or
                       landings.covers(lines[n]))
        if gone.any():
            # The tunnels follow the lines in `open`.
            kept = np.r_[~gone, np.ones(len(self.open.geometries)-len(gone), bool)]
            out.uphill = self.uphill[~gone]
            out.tree, out.half, out.stairs = sh.STRtree(lines[~gone]), self.half[~gone], self.stairs[~gone]
            out.open, out.wide, out.modelled = sh.STRtree(self.open.geometries[kept]), self.wide[kept], self.modelled[kept]
        return out

    def through(self, wall, high=HIGH):
        """The parts of ways that go through a wall, or that one of its ends stands in."""
        line = sh.LineString(wall[:, :2])
        # The walls beside an entrance stay, those across it go.
        out = [way.intersection(way.intersection(line).buffer(2)).buffer(half, cap_style='square')
               for way, half in self.mouths if way.intersects(line)]
        along = np.r_[0, np.cumsum(np.hypot(*np.diff(wall[:, :2], axis=0).T))]

        def heading(way, p):
            at = way.project(p)
            u = np.subtract(way.interpolate(at+.5).coords[0], way.interpolate(max(0, at-.5)).coords[0])
            return u/max(np.hypot(*u), 1e-6)
        # In the order of the map, so that far ways change nothing here.
        for n in np.sort(self.tree.query(line, predicate='dwithin', distance=self.widest)):
            way = self.tree.geometries[n]
            places = [p.centroid for p in sh.get_parts(way.intersection(line)) if not p.is_empty]
            # Where the way itself ends, a wall may stand behind it.
            places = places or [p for p in map(sh.Point, (line.coords[0], line.coords[-1])) if
                                way.distance(p) < self.half[n] and .5 < way.project(p) < way.length-.5]
            before = len(out)
            for p in places:
                if np.interp(line.project(p), along, wall[:, 3]-wall[:, 2]) > high:
                    continue
                # A wall can run along a street and touch it, but never up the middle of a stair.
                if self.stairs[n] or abs(np.cross(np.r_[heading(way, p), 0], np.r_[heading(line, p), 0])[2]) > ACROSS:
                    near = way.intersection(p.buffer(REACH+self.half[n]))
                    out.append(near.buffer(self.half[n]+CLEAR, cap_style='flat'))
            if len(out) > before or way.length < 2*MIDDLE+.1:
                continue
            # A wall that runs in a way without crossing its line. One across the end of the way closes a dead end.
            for part in sh.get_parts(line.intersection(substring(way, MIDDLE, way.length-MIDDLE).buffer(MIDDLE, cap_style='flat'))):
                p = part.centroid
                if part.length < .1 or np.interp(line.project(p), along, wall[:, 3]-wall[:, 2]) > high:
                    continue
                near = way.intersection(part.buffer(REACH))
                out.append(near.buffer(self.half[n]+CLEAR, cap_style='flat'))
        return out


def ahead(wall):
    """The points of a wall moved a metre to its open side."""
    u = np.gradient(wall[:, :2], axis=0)
    out = wall.copy()
    out[:, :2] += np.column_stack((-u[:, 1], u[:, 0]))/np.maximum(np.hypot(*u.T), 1e-6)[:, None]
    return out


def surfaces(paths):
    """The decks of a city as pieces that slope one way, each with its outline and axis."""
    return [(sh.Polygon(c['outline']), c['axis']) for c in paths['crossings']
            if len(c.get('outline') or ()) > 2 and not c.get('meshLevels')]+modelled(paths)


def modelled(paths):
    """Decks that the client builds from sections of its own, as (outline, axis) for each stretch."""
    strips = []
    for bridge in paths.get('bridges', ()):
        p = np.asarray(bridge['points'], float)
        right = np.column_stack((-p[:, 4], p[:, 3]))
        mid = p[:, [0, 2]]
        strips.append((mid-right*bridge['left'], mid+right*bridge['right'], p[:, 1]))
    for name in ('road', 'ramp', 'spur'):
        # Each row has the way along, the height and the offsets across.
        rows = np.asarray(paths.get('junatie', {}).get(name, ()), float)
        if len(rows):
            strips.append((world(rows[:, [0, 2]]), world(rows[:, [0, -1]]), rows[:, 1]))
    # The way along, then fourteen offsets across and their heights.
    rows = np.asarray(paths.get('pasila', {}).get('rows', ()), float)
    if len(rows):
        strips += [(pasila(rows[:, [0, n]]), pasila(rows[:, [0, n+1]]), (rows[:, n+13]+rows[:, n+14])/2) for n in range(1, 13)]
    out = []
    for deck in paths['crossings']:
        # A wide deck bends in ways that its axis does not tell.
        for shape in np.concatenate([np.reshape(f[2], (-1, 3, 3)) for f in deck['faces']]) if deck.get('meshLevels') else ():
            up = np.cross(shape[1]-shape[0], shape[2]-shape[0])
            if abs(up[1]) > .9*np.linalg.norm(up) > 0:
                fall = -up[[0, 2]]/up[1]
                slope = np.hypot(*fall)
                u = fall/slope if slope > 1e-9 else np.array([1., 0.])
                t = (shape[:, [0, 2]]-shape[0, [0, 2]]) @ u
                low, high = t.min(), t.max()
                out.append((sh.Polygon(shape[:, [0, 2]]), [*(shape[0, [0, 2]]+u*low), *u, high-low,
                                                           shape[0, 1]+slope*low, shape[0, 1]+slope*high, 0]))
    for a, b, y in strips:
        mid = (a+b)/2
        for n, step in enumerate(np.diff(mid, axis=0)):
            length = np.hypot(*step)
            if length > 1e-6:
                out.append((sh.Polygon([a[n], a[n+1], b[n+1], b[n]]).convex_hull,
                            [*mid[n], *step/length, length, y[n], y[n+1], 0]))
    return out


class Stage:
    def __init__(self, city, keep=(), doors=(), ways=None, railway=((), (), ()), bridges=None):
        self.city = Path(city)
        self.bridges = bridges or Ways()
        # Fitted station doors keep the ground around them, as (x, z, metres).
        self.doors = [sh.Point(x, z).buffer(r) for x, z, r in doors]
        # Tiles that must stay as they are, and the strip beside them where a change would reach over.
        self.keep = {(i, k): sh.box(i*T, k*T, i*T+T, k*T+T).buffer(6, join_style='mitre') for i, k in keep}
        self.tile = lru_cache(maxsize=60)(self.load)
        paths = read(self.city/'paths.rc')
        self.ways = (ways or Ways()).entered(paths['crossings'])
        rails = [sh.LineString(np.asarray(q['points'])[:, [0, 2]])
                 for q in paths.get('rata', {}).get('lines', []) if len(q['points']) > 1]
        # A train that runs only part of a line refers to the whole one.
        self.trams = np.concatenate([np.asarray(q['points'])[:, :3] for q in paths['routes'].values() if 'of' not in q])
        self.tram = cKDTree(self.trams[:, [0, 2]])
        self.rails = sh.STRtree([line.buffer(TRACKSIDE) for line in rails])
        self.tracks = sh.STRtree([*rails, *railway[0]])
        # No wall comes between a platform and its track, nor beside a track that the lines leave out.
        self.berths = sh.STRtree([*zones(paths, *railway), *(line.buffer(TRACKSIDE) for line in (*terminal(paths), *railway[0]))])
        decks = surfaces(paths)
        self.decks = sh.STRtree([shape for shape, _ in decks])
        self.axes = [np.asarray(axis, float) for _, axis in decks]
        # The lowest step of a flight already lies on the ground.
        ends = surfaces({**paths, 'crossings': [c for c in paths['crossings'] if c.get('source') != 'stair']})
        landings, approaches = self.ways.landings(sh.STRtree([shape for shape, _ in ends]))
        self.landings = sh.STRtree(landings)
        self.approaches = sh.STRtree(approaches)

        # A footway on a railway span can run under another bridge. Keep the
        # last step onto it when trimming the bank below the higher bridge.
        tips, spans, self.soffits = [], [], []
        for span in paths.get('rata', {}).get('spans', []):
            if not span.get('id'):
                continue
            deck = sh.Polygon(np.asarray(span['points'])[:, ::2])
            spans.append(deck)
            self.soffits.append(min(p[1] for p in span['points']))
            for n in self.bridges.tree.query(deck, predicate='covers'):
                for tip in self.bridges.tree.geometries[n].boundary.geoms:
                    if self.ways.tree.query(tip, predicate='touches').size:
                        tips.append(tip.buffer(self.bridges.half[n]))
        self.rail_landings = sh.STRtree(tips)
        self.spans = sh.STRtree(spans)

    def around(self):
        """What counts for the tiles near it, and all else that this knows, which counts for every tile."""
        layers, rest = [], []
        for owner in (self, self.ways, self.bridges):
            each = {} if owner is self else owner.EACH
            values = {'decks': self.axes, 'spans': self.soffits}
            for tree, names in each.items():
                values[tree] = list(zip(*(getattr(owner, name).tolist() for name in names)))
            told = {name for names in each.values() for name in names}
            for name, value in sorted(vars(owner).items()):
                if isinstance(value, sh.STRtree):
                    layers.append((value.geometries, values.get(name)))
                elif name == 'keep':
                    layers.append((list(value.values()), None))
                elif name == 'doors':
                    layers.append((value, None))
                elif name not in ('city', 'tile', 'ways', 'bridges', 'axes', 'soffits', 'tram', *told):
                    rest.append((name, value))
        return Near(layers, CUT), rest

    def load(self, i, k):
        path = self.city/f'tiles/{i}_{k}.rc'
        if not path.exists():
            return None
        tile = read(path)
        f = tile['factor']
        n = f*T+2
        paint = np.frombuffer(b64decode(tile['ground']), 'u1').reshape(n, n)[1+f//2:-1:f, 1+f//2:-1:f]
        houses = [(sh.Polygon(poly[0]).buffer(0), b['base']) for b in tile['buildings'] for poly in b.get('rings') or ()
                  if len(poly[0]) > 2]
        solid = [shape for shape, _ in houses]
        # A stair is drawn on the ground it was fitted to.
        solid += [sh.LineString([s['axis'][:2], s['axis'][2:4]]).buffer(s['axis'][4]/2, cap_style='flat').buffer(STAIR)
                  for s in tile.get('steps') or ()]
        # Quay masonry excludes new retaining walls, but its own apron can meet it.
        quays = tile.get('quays') or ()
        protected = solid.copy()
        solid += [sh.LineString([(a[0], a[2]), (b[0], b[2])]).buffer(2.5) for _, _, a, b, *_ in quays]
        return unpack_heights(tile['hPlanes']), np.pad(paint, ((0, 1), (0, 1)), 'edge'), solid, houses, quays, protected

    def over(self, wall, reach, low=1):
        """Points of a wall near a deck that carries on from its top, with the height of the deck there."""
        at, deck = self.decks.query(sh.points(wall[:, :2]), predicate='dwithin', distance=reach)
        for n in np.unique(deck):
            p = at[deck == n]
            y = grade(self.axes[n], wall[p, :2])
            near = (y-wall[p, 3] > -low) & (y-wall[p, 3] < OVER)
            yield p[near], y[near]

    def onward(self, wall):
        """Points of a wall where a deck carries on in front of its top, with the height of the deck there."""
        return self.over(ahead(wall), .05, DROP)

    def crossed(self, wall):
        """Points of a wall where a deck carries on from its top."""
        out = np.zeros(len(wall), bool)
        for p, _ in (*self.over(wall, .6), *self.onward(wall)):
            out[p] = True
        d, n = self.tram.query(wall[:, :2], distance_upper_bound=TRACK)
        near = np.isfinite(d)
        out[near] |= np.abs(self.trams[n[near], 1]-wall[near, 3]) < 1.5
        # Some bridges are modelled on their own, so only the map tells where they go.
        line = sh.LineString(wall[:, :2])
        for n in self.bridges.tree.query(line, predicate='intersects'):
            way = self.bridges.tree.geometries[n]
            at = way.intersection(line)
            if not len(self.decks.query(at, predicate='intersects')):
                near = way.intersection(at.buffer(REACH+self.bridges.half[n]))
                out |= sh.dwithin(sh.points(wall[:, :2]), near, self.bridges.half[n]+.3)
        return out

    def window(self, i, k):
        """Heights in metres, paint and the points that a wall may use, for a tile with a rim from its neighbours."""
        h = np.full((SIZE, SIZE), WET)
        paint = np.zeros(h.shape, 'u1')
        solid, kept, houses, quays, protected = [], [], [], [], []
        for b in (-1, 0, 1):
            for a in (-1, 0, 1):
                if (i+a, k+b) in self.keep:
                    kept.append(self.keep[i+a, k+b])
                found = self.tile(i+a, k+b)
                if found is None:
                    continue
                x, z = a*T+HALO, b*T+HALO
                x0, z0, x1, z1 = max(0, x), max(0, z), min(SIZE, x+T+1), min(SIZE, z+T+1)
                h[z0:z1, x0:x1] = found[0][z0-z:z1-z, x0-x:x1-x]
                # Shared edge points take the tile that paints them, so both neighbours agree.
                x1, z1 = min(SIZE, x+T), min(SIZE, z+T)
                paint[z0:z1, x0:x1] = found[1][z0-z:z1-z, x0-x:x1-x]
                solid += found[2]
                houses += found[3]
                quays.extend(found[4])
                protected.extend(found[5])
        if (i, k) in self.keep:
            return h/100, paint, np.zeros_like(h, bool)
        x, z = i*T-HALO, k*T-HALO
        survey = h.copy()
        area = sh.box(x, z, x+SIZE, z+SIZE)
        kept += [d for d in self.doors if d.intersects(area)]
        # Most houses of the tiles around lie outside the window.
        solid = [solid[n] for n in np.flatnonzero(sh.intersects(solid, area))] if solid else solid

        def burn(shapes):
            return burned(shapes, i, k)
        if quays:
            protected.extend(kept)
            for tree in (self.decks, self.berths, self.rails, self.landings):
                protected.extend(tree.geometries[n] for n in tree.query(area, predicate='intersects'))
            apron = quay_apron(h/100, paint, quays, x, z)
            h = np.where(burn(protected), h, apron*100)
        cut = [self.rails.geometries[n].buffer(CUT-TRACKSIDE) for n in self.rails.query(area, predicate='dwithin', distance=CUT)]
        if cut:
            near = burn(cut) & ~maximum_filter(h == WET, 15)
            if solid:
                near &= ~burn(solid)
            if kept:
                near &= ~burn(kept)
            near &= ~burn(self.rail_landings.geometries[self.rail_landings.query(area)])
            # Trimming a fin takes two more cells around it. The approach
            # needs those cells to reach the deck without a step.
            ends = self.landings.geometries[self.landings.query(area)]
            if len(ends):
                approaches = self.approaches.geometries[self.approaches.query(area)]
                near &= ~(maximum_filter(burn(ends), 5) & burn(approaches))
            spans = []
            for deck in self.decks.geometries[self.decks.query(area, predicate='intersects')]:
                # Rounded edges can cross. Keep both lobes when clipping the footprint to this window.
                if not deck.is_valid:
                    deck = sh.make_valid(deck)
                if len(self.rails.query(deck.intersection(area), predicate='intersects')):
                    spans.append(deck.buffer(SKIRT))
            below = None
            if spans:
                protected = [tree.geometries[n] for tree in (self.rails, self.berths, self.landings)
                             for n in tree.query(area, predicate='intersects')]
                below = burn(spans) & ~burn([*protected, *self.ways.near(area)])
            h = trim(h/100, near, paint, below)*100
        # The lowest floor wins, so the highest is burnt first.
        houses = [q for q in sorted(houses, key=lambda q: -q[1]) if not q[0].is_empty and q[0].intersects(area)]
        if houses:
            floor = rasterize(houses, out_shape=h.shape, transform=Affine.translation(x-.5, z-.5), fill=np.inf,
                              dtype='f4')
            # A path can lead through a house or up to its door.
            still = burn([*kept, *self.ways.near(area)])
            h = np.where(still, h, clear_houses(h/100, floor)*100)
        # The ground beneath a span can carry a lower street right across
        # the railway. Follow its bank only where there is room above it.
        held = burn([*solid, *kept, *(self.landings.geometries[n] for n in self.landings.query(area, predicate='intersects'))])
        rail = burn([tree.geometries[n] for tree in (self.rails, self.berths) for n in tree.query(area, predicate='intersects')])
        below = np.zeros_like(held)
        for n in self.spans.query(area, predicate='intersects'):
            below |= burn([self.spans.geometries[n]]) & (h/100 < self.soffits[n]-HEADROOM)
        if below.any() or (rail.any() and np.any(h < survey)):
            ways = self.ways.protected(i, k)
            fixed = held | burn(self.rail_landings.geometries[self.rail_landings.query(area)])
            if below.any():
                h = rail_verge(h/100, ways, below & ~fixed & (paint != ROCK))*100
            # A cutting or a station wall can leave a tooth in the track
            # or platform margin, where the later wall pass stops.
            level = cut_teeth(survey/100, h/100)
            tooth = (level < h/100) & maximum_filter(rail, 3) & ~fixed & ~ways
            row, col = np.nonzero(tooth)
            if len(row):
                at, _ = self.tracks.query(sh.points(col+x, row+z), predicate='dwithin', distance=BANK)
                take = row[at], col[at]
                h[take] = level[take]*100
        fresh = flatten_specks(h/100, paint)*100
        h = np.where(burn(kept), h, fresh) if kept else fresh
        # A path on a narrow bank is no fin.
        h = np.where(burn(self.ways.lost(i, k, survey/100, h/100)), survey, h)
        free = (h != WET) & ~maximum_filter(paint == ROCK, 5) & ~burn(self.ways.streets(area))
        free &= ~held & ~rail
        return lawn_banks(h/100, paint, free), paint, free


def burned(shapes, i, k):
    """Points in the window of a tile that lie in one of the shapes."""
    shapes = [q for q in shapes if not q.is_empty]
    if not shapes:
        return np.zeros((SIZE, SIZE), bool)
    return rasterize(shapes, out_shape=(SIZE, SIZE), transform=Affine.translation(i*T-HALO-.5, k*T-HALO-.5), fill=0,
                     default_value=1, dtype='u1') > 0


def patches(raised, lost):
    """The rest of raised ground that lies on lost ways. A part of it would stand around them as a rim."""
    if not (raised & lost).any():
        return np.zeros(raised.shape, bool)
    area, _ = label(raised & (distance_transform_edt(~lost) < AWAY))
    return np.isin(area, np.unique(area[raised & lost])) & raised


def parted(wall, gaps):
    """The stretches of a wall outside the gaps."""
    line = sh.LineString(wall[:, :2])
    rest = sh.line_merge(line.difference(sh.union_all(gaps)))
    along = np.r_[0, np.cumsum(np.hypot(*np.diff(wall[:, :2], axis=0).T))]
    out = []
    for part in sh.get_parts(rest):
        if part.length > .5:
            xz = np.array(part.coords)
            at = line.project(sh.points(xz))
            out.append(np.column_stack((xz, np.interp(at, along, wall[:, 2]), np.interp(at, along, wall[:, 3]))))
    return out


def clear_faces(stage, wall, solid):
    """Leave room for crossings, track beds, doors and all ways through a paved bank."""
    line = sh.LineString(wall[:, :2])
    if not line.is_simple:
        return
    ways = stage.ways
    gaps = [*ways.through(wall, np.inf), *ways.openings(wall)]
    for tree in (stage.rails, stage.berths, stage.decks, stage.landings, stage.bridges.tree):
        gaps += [tree.geometries[n].buffer(1.5) for n in tree.query(line, predicate='dwithin', distance=1.5)]
    gaps += [q.buffer(1.2) for q in solid if q.dwithin(line, 1.2)]
    for n in ways.open.query(line, predicate='dwithin', distance=max(ways.widest, CARS)+1):
        half = ways.wide[n]
        # The edge of a one-lane road is closer than the normal lorry buffer. Preserve
        # the running width instead of treating its entire shoulder as another lane.
        reach = min(half-FRONT, CARS) if half >= NARROW else half+.6
        way = ways.open.geometries[n]
        if way.dwithin(line, reach):
            gaps.append(way.buffer(reach))
    for part in parted(wall, gaps) if gaps else [wall]:
        if len(part) < 3 or np.linalg.norm(part[-1, :2]-part[0, :2]) < 6:
            continue
        if stage.crossed(part).any() or ways.through(part, np.inf) or ways.openings(part):
            continue
        yield part


def opened(stage, i, k, returns=None):
    """Walls and ground of a tile as `build` returns them, with openings for the ways through, and the paint."""
    h, paint, free = stage.window(i, k)
    plain = free
    origin = np.array([i*T-HALO, k*T-HALO, 0, 0])
    # The ends of a wall can move when it opens, so look again.
    ways = []
    known = stage.ways.known(i, k)
    lines = sh.MultiLineString([line[:, :2] for line in known])
    room = free
    for _ in range(4):
        found = build(h, paint, free, known, room, returns)
        gaps = [([g for g in stage.ways.through(wall+origin) if not stage.ways.freed(i, k, g, h, found[3])],
                 bool(known) and sh.distance(lines, sh.points(wall[:, :2])).max() < .05) for wall in found[0]]
        lost = stage.ways.lost(i, k, h, found[3], [wall+origin for wall in found[0]])
        if not lost and not any(g for g, _ in gaps):
            break
        open_ = [g for rows, _ in gaps for g in rows]
        ways += [q for g in open_ for q in stage.ways.near(g.centroid.buffer(AWAY))]+lost
        # A way beside a mapped wall can lose its level when the bank is fitted.
        # Keep the survey there. Only open the wall itself where it blocks the
        # original way, otherwise the cut can eat several metres of sound wall.
        if lost and known:
            blocked = stage.ways.lost(i, k, h, h, [wall+origin for wall in found[0]])
            gaps.append((blocked, True))
        open_ += lost
        free = free & ~burned(open_, i, k)
        # The way through a guessed wall says nothing about a mapped one beside it.
        own = [g for rows, mapped in gaps if mapped for g in rows]
        room = room & ~burned(own, i, k) if own else room
    else:
        # A steep bank keeps bringing the wall back. Then the wall alone opens.
        walls = []
        for wall in found[0]:
            gaps = [*stage.ways.through(wall+origin), *stage.ways.lost(i, k, h, h, [wall+origin])]
            gaps = [sh.affinity.translate(g, *-origin[:2]) for g in gaps]
            walls += parted(wall, gaps) if gaps else [wall]
        found = walls, *found[1:]
    walls, dx, dz, fresh = found
    lost = burned(stage.ways.lost(i, k, h, fresh), i, k)
    # Where a way climbs through, it keeps the slope of the survey. Elsewhere the wall makes that slope a step.
    # Nor does the ground beside a wall come up over a way.
    x, z = origin[:2]
    over = (fresh-h > EVEN) & (h > WET/100+.1) & burned(stage.ways.near(sh.box(x, z, x+SIZE, z+SIZE)), i, k)
    calm = burned(ways, i, k) | lost | patches(fresh-h > LOST, lost | over)
    calm &= (dx == 0) & (dz == 0)
    fresh = stage.ways.slopes(i, k, h, np.where(calm, h, fresh))
    # All these rules choose point by point, so look at what they left together. Cars and bridge ends lose no ground.
    # A way that climbs through a wall is narrow too, and keeps its slope.
    area = sh.box(x, z, x+SIZE, z+SIZE)
    streets = burned([*stage.ways.streets(area), *(stage.landings.geometries[n] for n in stage.landings.query(area, predicate='intersects'))], i, k)
    climbs = burned(ways, i, k) | lost
    even = pull_teeth(h, fresh, paint, (plain | streets) & ~climbs, plain & ~climbs)
    dx, dz = (np.where(even == fresh, v, 0) for v in (dx, dz))
    protected = stage.ways.protected(i, k)
    stage.ways.clear_humps(i, k, h, even, protected)
    even = stage.ways.keep_surface(i, k, h, even, protected)
    dx[protected] = dz[protected] = 0
    # A path keeps its heights, but the steep triangles beside it must
    # still meet the face of the wall instead of projecting through it.
    if known and climbs.any():
        for wall in walls:
            x, z = np.rint(wall[:, :2]).astype(int).T
            if climbs[z, x].any() and sh.distance(lines, sh.points(wall[:, :2])).max() < .05:
                align_face(wall, even, dx, dz, mapped=True)
    # A face beside a flight can pull its vertices sideways and fold a
    # triangle across the steps even when no height has changed.
    stairs = stage.ways.stair_beds(i, k)
    dx[stairs] = dz[stairs] = 0
    if stairs.any():
        even = stage.ways.stair_edges(i, k, even, plain & np.isin(paint, (*WALKED, GRASS)))
    return h, paint, (walls, dx, dz, even)


def guards(wall, paint, open_=None, above=None):
    """Stretches of a wall as (points, guard). The guard keeps people from falling off, 0 where there is no reason for one.

    `open_` marks points where a bridge or a stair carries on over the wall, `above` what the map has along the top."""
    u = np.gradient(wall[:, :2], axis=0)
    n = np.column_stack((-u[:, 1], u[:, 0]))/np.maximum(np.hypot(*u.T), 1e-6)[:, None]
    above = np.zeros(len(wall), 'u1') if above is None else above

    def paved(out, kinds=PAVED):
        at = np.clip(np.rint(wall[:, :2]+n*out).astype(int), 0, SIZE-1)
        return np.isin(paint[at[:, 1], at[:, 0]], kinds)
    drop = wall[:, 3]-wall[:, 2]-LIP-SUNK
    room = paved(-1.) & paved(-1.8)
    least = np.where(room, WHEEL, np.inf)
    least[above & PATH > 0] = FOOT
    least[room & (paved(-1., WALKED) | paved(-1.8, WALKED))] = FOOT
    least[above & FENCE > 0] = DROP
    # The road builder draws the guard rails of the map.
    least[above & RAIL > 0] = np.inf
    on = drop > least
    on = binary_opening(binary_closing(np.pad(on, 9, 'edge'), np.ones(7)), np.ones(5))[9:-9]
    on &= above & RAIL == 0
    if open_ is not None:
        on &= ~open_
    # Two metres of railing between two openings hold nobody back.
    on = binary_opening(np.pad(on, 5, 'edge'), np.ones(5))[5:-5]
    kind = PARAPET if np.median(drop) > TRENCH and paved(1.2).mean() > .5 else RAILING
    cut = np.r_[0, np.flatnonzero(on[1:] != on[:-1])+1, len(wall)-1]
    return [(wall[a:b+1], kind if on[a] else 0) for a, b in zip(cut, cut[1:]) if b > a]


def outline(points):
    """The body of a wall in plan."""
    line = sh.LineString(points)
    body = sh.union_all([line.buffer(FRONT, cap_style='flat', join_style='mitre', single_sided=True),
                         line.buffer(-BACK, cap_style='flat', join_style='mitre', single_sided=True)]).buffer(.01)
    return body if body.geom_type == 'Polygon' else None


def finish(stage, i, k, returns=None):
    """`shift`, `retaining`, the outlines of a tile, and its ground in centimetres where that changes."""
    h, paint, (walls, dx, dz, fresh) = opened(stage, i, k, returns)
    inner = np.s_[HALO:-HALO, HALO:-HALO]
    origin = np.array([i*T-HALO, k*T-HALO, 0, 0])
    rows, blocks = [], []
    stone = np.isin(paint, (SETT, ROADSETTS))
    for wall in walls:
        # A coping stays below the floor of a tram that runs over it.
        d, n = stage.tram.query(wall[:, :2]+origin[:2], distance_upper_bound=1.8)
        close = np.isfinite(d)
        rail = stage.trams[n[close], 1]
        wall[close, 3] = np.where(np.abs(rail-wall[close, 3]) < 1.5, np.minimum(wall[close, 3], rail-.2), wall[close, 3])
        # Nor does it lie across the path on a deck.
        crossed = stage.crossed(wall+origin)
        for p, y in stage.over(wall+origin, BACK):
            wall[p, 3] = np.minimum(wall[p, 3], y-UNDER)
        for p, y in stage.onward(wall+origin):
            wall[p, 3] = np.where(wall[p, 3]-y < SILL, np.minimum(wall[p, 3], y-UNDER), wall[p, 3])
        # Granite goes with setts, concrete with the rest. The whole wall decides, so it is one material.
        at = np.clip(np.rint(wall[:, :2]).astype(int), 1, SIZE-2)
        kind = int(np.mean([stone[z-1:z+2, x-1:x+2].any() for x, z in at]) > .5)
        painted = EAST_PASILA.contains(sh.Point(wall[0, :2]+origin[:2]))

        def cleared(piece, looks=12):
            """A wall without its openings. What is left can end in the next way."""
            gaps = [*stage.ways.openings(piece), *stage.ways.through(piece, SURE),
                    *stage.ways.level(i, k, fresh, piece)] if looks else ()
            return [q for rest in parted(piece, gaps) for q in cleared(rest, looks-1)] if gaps else [piece]

        def pieces(part):
            for piece in within(part, T):
                piece = straighten(piece, .06)
                # Several little mitres inside one wall thickness give the rail
                # teeth. Use the same centre line for its body and its guard.
                if returns and len(piece) > 3 and (np.linalg.norm(np.diff(piece[:, :2], axis=0), axis=1) < FRONT*2).sum() > 1:
                    if any(np.linalg.norm(line[:, :2]-piece[0, :2], axis=1).min() < FRONT for line in returns):
                        piece = straighten(piece, FRONT-.06)
                piece = piece+origin
                for clear in cleared(piece):
                    if returns:
                        # Some broad flights run only a couple of metres. Their
                        # ends can meet a return even far from the stair axis.
                        ways = stage.ways
                        near = ways.tree.query(sh.LineString(clear[:, :2]), predicate='dwithin', distance=ways.widest+CLEAR)
                        gaps = [ways.tree.geometries[n].buffer(ways.half[n]+CLEAR, cap_style='flat')
                                for n in near if ways.stairs[n] and ways.half[n] > ways.tree.geometries[n].length]
                        if gaps:
                            yield from parted(clear, gaps)
                            continue
                    yield clear
        for part, fence in guards(wall, paint, crossed, stage.ways.above(wall+origin)):
            fence = PAINTED if fence == PARAPET and painted else fence
            for piece in pieces(part):
                rows.append([kind, [round(float(v), 2) for v in piece.ravel()], *([fence] if fence else [])])
        # Outlines have no height, so a wall below a deck may not stop those on the deck.
        cut = np.r_[0, np.flatnonzero(crossed[1:] != crossed[:-1])+1, len(wall)]
        for piece in (q for a, b in zip(cut, cut[1:]) if not crossed[a] and b-a > 1 for q in pieces(wall[a:b])):
            body = outline(piece[:, :2])
            if body is not None and not len(stage.decks.query(body, predicate='intersects')):
                ring = [[round(x, 2), round(z, 2)] for x, z in body.exterior.coords[:-1]]
                blocks.append([f'rw{i}_{k}_{len(blocks)}', [ring]])
    fresh = quay_walks(fresh, paint, stage.ways.paths, stage.ways.on_ground, *origin[:2])
    # Nothing rises over a tram track.
    z, x = np.nonzero(fresh > h)
    if len(z):
        by = np.isfinite(stage.tram.query(np.column_stack((x, z))+origin[:2], distance_upper_bound=2)[0])
        fresh[z[by], x[by]] = h[z[by], x[by]]
    ground = np.rint(fresh[inner]*100).astype('<i2')
    if np.array_equal(ground, stage.tile(i, k)[0]):
        ground = None
    return encode(dx[inner], dz[inner]), rows, blocks, ground, fresh[HALO-2:2-HALO, HALO-2:2-HALO]


def deck_levels(stage, points, reach):
    """Lowest deck within reach of each point, or infinity in the open."""
    at, pieces = stage.decks.query(sh.points(points), predicate='dwithin', distance=reach)
    ceiling = np.full(len(points), np.inf)
    for n in np.unique(pieces):
        ids = at[pieces == n]
        ceiling[ids] = np.minimum(ceiling[ids], grade(stage.axes[n], points[ids]))
    return ceiling


def meet_paving(stage, tile):
    """Fit the ground to the finished wall pieces, after the openings have been cut."""
    i, k = tile['i'], tile['k']
    origin = np.array([i*T, k*T, 0, 0])
    walls = [np.reshape(row[1], (-1, 4))-origin for row in tile['retaining']]
    area = sh.box(i*T, k*T, (i+1)*T, (k+1)*T)
    shapes = [g for g in (*stage.doors, *stage.keep.values()) if g.intersects(area)]
    # A bridge drawn by a station may have no deck in the crossing inventory.
    for n in stage.bridges.tree.query(area, predicate='intersects'):
        line = stage.bridges.tree.geometries[n]
        shapes.extend(sh.Point(line.coords[end]).buffer(stage.bridges.half[n]+STAIR) for end in (0, -1))
    shapes.extend(stage.landings.geometries[n].buffer(1.5) for n in stage.landings.query(area, predicate='intersects'))
    shapes.extend(sh.Polygon(q[0]).buffer(1) for b in tile['buildings'] for q in b.get('rings') or () if len(q[0]) > 2)
    fixed = (burned(shapes, i, k) | stage.ways.stair_beds(i, k))[HALO:-HALO, HALO:-HALO]
    f = tile['factor']
    paint = np.frombuffer(b64decode(tile['ground']), 'u1').reshape((T*f+2,)*2)[1+f//2:-1:f, 1+f//2:-1:f]
    paved = np.pad(np.isin(paint, (*PAVED, QUAY)) & ~np.isin(paint, (CURB, TRAM)), ((0, 1), (0, 1)))
    z, x = np.nonzero(paved)
    fixed[z, x] |= np.isfinite(stage.tram.query(np.column_stack((x, z))+origin[:2], distance_upper_bound=3)[0])
    grid = layers(tile)
    h, dx, dz = grid.transpose(2, 0, 1)/100
    # Keep heights beside tracks and decks. A path below the bridge can
    # still meet its wall if every deck clears a person and the slab above.
    def margin(tree):
        return burned([tree.geometries[n].buffer(1.5) for n in tree.query(area, predicate='intersects')],
                      i, k)[HALO:-HALO, HALO:-HALO]

    rail = margin(stage.rails) | margin(stage.berths)
    deck = margin(stage.decks)
    slide = np.zeros_like(h)
    z, x = np.nonzero((deck | (rail & ((dx != 0) | (dz != 0)))) & ~fixed)
    if len(x):
        points = np.column_stack((x, z))+origin[:2]
        ceiling = deck_levels(stage, points, 1.5)
        # The first fit already moved some points out of the rail margin.
        # Limit the next move to the spare distance at their actual position.
        moved = points+np.column_stack((dx[z, x], dz[z, x]))
        spare = np.full(len(x), np.inf)
        for tree in (stage.rails, stage.berths):
            (ids, _), distance = tree.query_nearest(sh.points(moved), max_distance=4.5, return_distance=True, all_matches=False)
            spare[ids] = np.minimum(spare[ids], distance-1.5)
        slide[z, x] = np.where(ceiling-h[z, x] >= 2.5, spare, 0)
    tuck_corners(walls, h, dx, dz, paved, fixed | rail | deck, slide=slide)
    if (paint == QUAY).any():
        shore = quay_walks(h, np.pad(paint, ((0, 1), (0, 1)), mode='edge'), stage.ways.paths,
                           stage.ways.on_ground, *origin[:2], shift=(dx, dz))
        free = ~(fixed | rail | deck)
        h[free] = shore[free]
    ground = np.rint(h*100).astype('<i2')
    if not np.array_equal(ground, grid[..., 0]):
        move(tile, ground)
    if shift := encode(dx, dz):
        tile['shift'] = shift
    else:
        tile.pop('shift', None)


def shift_corners(points, x, z, h, dx, dz):
    """Fit the low corner outside both arms of the return."""
    for left, turn, right in zip(points, points[1:], points[2:]):
        u, v = (left-turn)[:2], (right-turn)[:2]
        if min(np.linalg.norm(u), np.linalg.norm(v)) < 2:
            continue
        u, v = u/np.linalg.norm(u), v/np.linalg.norm(v)
        if np.dot(u, v) < -.5:
            continue
        sign = np.sign(u[0]*v[1]-u[1]*v[0])
        q = turn[:2]-(u+v)*sign*LIP
        near = (np.hypot(x-turn[0], z-turn[1]) < 1.15) & ((h-turn[2:].mean())*sign < 0)
        tx, tz = q[0]-x+dx, q[1]-z+dz
        use = near & ((dx != 0) | (dz != 0)) & (abs(tx) <= 1) & (abs(tz) <= 1)
        dx[use], dz[use] = tx[use], tz[use]


def tie_paving(row, points, x, z, h, b, length, low, high):
    """Meet an existing entrance level along the paved return."""
    left, right = points[:2, :2]
    span = np.linalg.norm(right-left)
    if 3 < span < 8 and np.linalg.norm(left-b) > length:
        ax = (right-left)/span
        along = (x-left[0])*ax[0]+(z-left[1])*ax[1]
        inside = (x-left[0])*ax[1]-(z-left[1])*ax[0]
        ties = (along > -2.5) & (along < -1) & (inside > 0) & (inside < 1.5)
        shelf = (along >= -2.2) & (along < span) & (inside >= 0) & (inside < 6) & (h > low+.75)
        if ties.any() and low+.75 < np.median(h[ties]) < high:
            y = max(high-span*.14, np.median(h[ties]))
            target = np.minimum(high, y+(high-y)/span*along)
            weight = np.clip((6-inside)/3, 0, 1)*np.clip(along+2.25, 0, 1)
            h[shelf] += weight[shelf]*(target[shelf]-h[shelf])
            points[0, 3] = y+LIP
            row[1] = points.ravel().round(2).tolist()


def grade_stair(h, s, r, length, half, low, high, side):
    """Set the bed under the treads and round off the shoulder opposite the wall."""
    bed = low+np.clip(s/length, 0, 1)*(high-low)-.1
    take = (r < half+.5) & (s > -.8) & (s < length+1.15)
    spine = (r < half-.5) & (s > 0) & (s < length)
    h[take] = np.where(s[take] > length-.45, bed[take], np.minimum(h[take], bed[take]))
    apron = (r < half+1.15) & (s > -.8) & (s < length-.75) & (abs(h-low) < .5)
    h[apron] = low
    h[spine] = bed[spine]
    # Grade the narrow shoulder opposite the wall down to the toe.
    shoulder = (side < -.6) & (side > -half-3) & (s > 0) & (s < length+3)
    for _ in range(10):
        for i, j in [(0, 1), (1, 0), (1, -1), (0, -1), (-1, 0), (-1, 1)]:
            delta = np.roll(h, (j, i), axis=(0, 1))-h
            rough = shoulder & (abs(delta) > EVEN)
            h[rough] += np.clip(delta[rough], -1, 1)*.25


def yard_steps(stage, tile):
    """Where the public street inventory stops at the gate, look for a mapped stair
    running beside the return of a wall. The return fixes its width and the two
    shelves fix its rise. Leave other ways, existing stairs and tile edges alone."""
    ways = stage.ways
    if tile.get('steps'):
        return
    origin = np.array([tile['i'], tile['k']])*T
    for row in tile['retaining']:
        points = np.reshape(row[1], (-1, 4))
        if len(points) < 3 or np.ptp(points[:, 2:], axis=0).max() > .1:
            continue
        wall = sh.LineString(points[:, :2])
        ids = ways.walls.query(wall, predicate='dwithin', distance=.15)
        if len(ids) != 1:
            continue
        n = ids[0]
        if not ways.wall_ids[n]:
            continue
        mapped = ways.walls.geometries[n]
        for j in sorted(ways.tree.query(mapped, predicate='dwithin', distance=3)):
            way = ways.uphill[j]
            if not way:
                continue
            stair = ways.tree.geometries[j]
            a, b = sh.get_coordinates(stair)[::1 if way > 0 else -1]
            length = stair.length
            low, high = points[0, 2]+SUNK, points[0, 3]-LIP
            count = round((high-low)/.165)
            if high-low < 1 or not .27 <= length/count <= 1.1:
                continue
            # A parallel arm along most of the stair, and a cross wall at its head.
            u = (b-a)/length
            across = np.array([u[1], -u[0]])
            ends = sh.get_coordinates(mapped)-a
            run, side = ends@u, ends@across
            arms = (abs(np.diff(side)) < .2) & (abs(np.diff(run)) > .65*length)
            arms &= (np.minimum(run[1:], run[:-1]) < .25*length) & (np.maximum(run[1:], run[:-1]) > .75*length)
            if arms.sum() != 1:
                continue
            half = abs(side[:-1][arms][0])-BACK/2
            if not .75 <= half <= 3.5 or abs(half-ways.half[j]) > 1:
                continue
            if min(np.linalg.norm(points[[0, -1], :2]-b, axis=1)) > half+1:
                continue
            area = stair.buffer(half+1)
            if not sh.box(*(origin+3), *(origin+T-3)).contains(area):
                continue
            if any(tree.query(area, predicate='intersects').size for tree in
                   (stage.decks, stage.berths, stage.rails, stage.landings)):
                continue
            if any(k != j for k in ways.tree.query(substring(stair, .5, length-.5).buffer(half, cap_style='flat'),
                                                    predicate='intersects')):
                continue
            if any(area.intersects(sh.LineString(np.reshape(w[1], (-1, 4))[:, :2]))
                   for w in tile['retaining'] if w is not row):
                continue
            h, dx, dz = layers(tile).astype(float).transpose(2, 0, 1)/100
            z, x = np.indices(h.shape)
            x, z = x+dx+origin[0], z+dz+origin[1]
            s = (x-a[0])*u[0]+(z-a[1])*u[1]
            offset = (x-a[0])*u[1]-(z-a[1])*u[0]
            r = abs(offset)
            toe = (r < half) & (s < 0) & (s > -2)
            head = (r < half) & (s > length) & (s < length+2)
            if not toe.any() or not head.any() or abs(np.median(h[toe])-low) > .3 or abs(np.median(h[head])-high) > .3:
                continue
            grade_stair(h, s, r, length, half, low, high, offset*np.sign(side[:-1][arms][0]))
            tie_paving(row, points, x, z, h, b, length, low, high)
            if len(row) > 2 and row[2] == PARAPET:
                row[2] = RAILING
            move(tile, np.rint(h*100).astype('<i2'))
            shift_corners(points, x, z, h, dx, dz)
            if shift := encode(dx, dz):
                tile['shift'] = shift
            tile['steps'] = [dict(source=[f'w{ways.wall_ids[n]}', f'w{abs(way)}'],
                                  axis=np.round([*a, *b, 2*half, low, high, count], 4).tolist(), bed=[], landing=.6)]
            return


def rough_ground(tile, grid, z, x):
    """New teeth on either shelf, long steep faces and exposed steps. Use the same
    two-metre ring as the street scan and the diagonal that the client draws."""
    h, dx, dz = grid.transpose(2, 0, 1)/100
    high, low = np.zeros(h.shape, 'u1'), np.zeros(h.shape, 'u1')
    for a in range(-2, 3):
        for b in range(-2, 3):
            if max(abs(a), abs(b)) == 2:
                other = np.roll(h, (a, b), axis=(0, 1))
                high += h > other+.4
                low += h < other-.4
    zz, xx = np.indices(h.shape)
    p = np.stack((xx+dx+T*tile['i'], zz+dz+T*tile['k'], h), axis=-1)
    triangles = np.concatenate([np.stack([p[z+a, x+b] for a, b in tri], axis=1) for tri in TRIANGLES])
    edges = np.roll(triangles, 1, axis=1)-triangles
    normal = np.cross(edges[:, 0], edges[:, 1])
    steep = np.linalg.norm(normal[:, :2], axis=1) > abs(normal[:, 2])*np.tan(np.deg2rad(35))
    # A moved metre can be twice its old length, but no longer.
    long = np.linalg.norm(edges[:, :, :2], axis=2).max(1) > 2.1
    step = np.ptp(triangles[:, :, 2], axis=1) > 1
    risk = steep & (long | step)
    if risk.any():
        # A steep triangle fully inside the masonry is the intended joint.
        cover = [sh.LineString(np.reshape(w[1], (-1, 4))[:, :2]).buffer(BACK, cap_style='flat')
                 for w in tile.get('retaining', ())]
        for flight in tile.get('steps', ()):
            a, b, c, e, width = flight['axis'][:5]
            cover.append(sh.LineString([[a, b], [c, e]]).buffer(width/2))
        visible = sh.difference(sh.polygons(triangles[risk, :, :2]), sh.union_all(cover))
        # Clip away the part hidden in the wall before measuring the step.
        parts, owners = sh.get_parts(visible, return_index=True)
        xy, part = sh.get_coordinates(parts, return_index=True)
        coeff = normal[risk]
        gradient = coeff[:, :2]/np.where(abs(coeff[:, 2:]) < 1e-8, 1e-8, coeff[:, 2:])
        y = (xy*gradient[owners[part]]).sum(1)
        bottom, top = np.full(len(parts), np.inf), np.full(len(parts), -np.inf)
        np.minimum.at(bottom, part, y)
        np.maximum.at(top, part, y)
        exposed = np.zeros(len(visible), bool)
        np.logical_or.at(exposed, owners, (sh.area(parts) > GAP) & ((top-bottom > 1) | long[risk][owners]))
        risk[risk] = exposed
    return high >= 12, low >= 12, risk


def staggered_walk(wall, ground, origin):
    """Two opposing turns can be the sides of an unmapped stair. Preserve the
    existing climb where a path fits on each side of the middle arm."""
    points = wall[:, :2]-origin
    for a, b, c, d in zip(points, points[1:], points[2:], points[3:]):
        length = np.linalg.norm(c-b)
        if length < STAIR:
            continue
        along = (c-b)/length
        across = np.array([-along[1], along[0]])
        left, right = (a-b)@across, (d-c)@across
        if left*right >= 0 or min(abs(left), abs(right)) < 2*(FRONT+CLEAR):
            continue
        run = b+np.arange(-2, length+2)[:, None]*along
        for side in (-1, 1):
            line = run+side*across*(FRONT+CLEAR)
            h = map_coordinates(ground, line[:, ::-1].T, order=1, mode='nearest')
            if np.abs(np.diff(h)).max() <= EASY and abs(h[0]-h[-1]) > LOST:
                return True
    return False


def clear_return(ways, before, after):
    """Keep the original tile if sharpening a return breaks an approach or its ground."""
    old, new = layers(before), layers(after)
    moved = np.any(old != new, axis=2)
    if moved[[0, -1]].any() or moved[:, [0, -1]].any():
        return False
    z, x = np.nonzero(moved[:-1, :-1] | moved[1:, 1:] | moved[:-1, 1:] | moved[1:, :-1])
    if not len(x):
        return False
    was = rough_ground(before, old, z, x)
    now = rough_ground(after, new, z, x)
    if any((b & ~a).any() for a, b in zip(was, now)):
        return False
    walls = [np.reshape(w[1], (-1, 4)) for w in after.get('retaining', ()) if w not in before.get('retaining', ())]
    if any(staggered_walk(w, old[..., 0]/100, np.array([after['i'], after['k']])*T) for w in walls):
        return False
    flights = {int(f['source'][1][1:]) for f in after.get('steps', ()) if f['source'][0].startswith('w')}
    return not ways.lost(after['i'], after['k'], np.pad(old[..., 0]/100, HALO, mode='edge'),
                         np.pad(new[..., 0]/100, HALO, mode='edge'), walls, flights)


def taper_ends(old, tile):
    """Meet the old ground past each end. Allow a longer slope for a taller wall."""
    a, b = layers(old), layers(tile)
    changed = np.any(a != b, axis=2)
    if not changed.any():
        return
    z, x = np.nonzero(changed)
    p = np.column_stack((x, z))+np.array([tile['i'], tile['k']])*T
    share = np.ones(len(x))
    for row in tile.get('retaining', ()):
        if row in old.get('retaining', ()):
            continue
        wall = np.reshape(row[1], (-1, 4))
        for end in wall[[0, -1]]:
            reach = max(2, (end[3]-end[2]-SUNK-LIP)*1.5)
            share = np.minimum(share, np.clip((np.linalg.norm(p-end[:2], axis=1)-.5)/reach, 0, 1))
    b[z, x] = np.rint(a[z, x]+(b[z, x]-a[z, x])*share[:, None])
    h, dx, dz = b.transpose(2, 0, 1)
    move(tile, h)
    if shift := encode(dx/100, dz/100):
        tile['shift'] = shift
    else:
        tile.pop('shift', None)


def side_of(line, point):
    """Signed distance, positive on the high side, and distance along the wall."""
    s = line.project(sh.Point(point))
    tangent = np.subtract(line.interpolate(min(s+.01, line.length)).coords[0],
                          line.interpolate(max(s-.01, 0)).coords[0])
    normal = np.array([tangent[1], -tangent[0]])/np.linalg.norm(tangent)
    return (point-line.interpolate(s).coords[0])@normal, s


def cut_ground(line, h, grid, level):
    """Replace only the triangles the wall crosses. The two sides share x and z
    at the cut but have their own heights. At each end they meet again."""
    x0, z0, x1, z1 = np.rint(line.bounds).astype(int)
    out = []
    for z in range(max(z0-2, 0), min(z1+3, T)):
        for x in range(max(x0-2, 0), min(x1+3, T)):
            for t, tri in enumerate(TRIANGLES):
                coords = np.array([grid[z+a, x+b] for a, b in tri])
                poly = sh.Polygon(coords)
                if not line.intersects(poly):
                    continue
                section = line.intersection(poly)
                if section.length < 1e-8:
                    continue
                if poly.area < 1e-6 or section.geom_type not in ('LineString', 'MultiLineString'):
                    return
                # A cut coinciding with a grid vertex needs all incident faces.
                if sh.distance(line, sh.points(coords)).min() < 1e-5:
                    return
                ys = [h[z+a, x+b] for a, b in tri]
                plane = np.linalg.solve(np.column_stack([coords, np.ones(3)]), ys)
                faces = []
                for piece in sh.delaunay_triangles(sh.GeometryCollection([poly, section])).geoms:
                    if piece.area < 1e-9:
                        continue
                    # A diagonal must never cross the bend of a return.
                    if piece.buffer(-1e-7).intersects(section):
                        return
                    sign = np.sign(side_of(line, np.array(piece.centroid.coords[0]))[0])
                    for point in np.array(sh.orient_polygons(piece).exterior.coords)[2::-1]:
                        y = np.r_[point, 1]@plane
                        if line.distance(sh.Point(point)) < 1e-7:
                            y = level(point, y, sign)
                        faces.extend([*np.round(point, 5), round(float(y), 3)])
                if not faces:
                    return
                out.append([2*(z*T+x)+t, *faces])
    return out


def split_return(ways, before, tile):
    """Keep the original grid along streets and through tile edges. A separate
    surface at a short return can avoid pulling a whole grid cell over a drop."""
    if before.get('steps') or tile.get('steps'):
        return False
    old = before.get('retaining', ())
    if any(w not in tile.get('retaining', ()) for w in old):
        return False
    rows = [np.reshape(w[1], (-1, 4)) for w in tile.get('retaining', ()) if w not in old]
    # Adjacent pieces can have different railings on the same continuous wall.
    if not rows or any(not np.array_equal(a[-1], b[0]) for a, b in zip(rows, rows[1:])):
        return False
    origin = np.array([tile['i'], tile['k']])*T
    wall = np.vstack([rows[0], *(row[1:] for row in rows[1:])])
    line = sh.LineString(wall[:, :2]-origin)
    ground = layers(before)/100
    h, dx, dz = ground.transpose(2, 0, 1)
    if line.length < 4 or not line.is_simple or staggered_walk(wall, h, origin) or np.ptp(wall[:, 2:], axis=0).max() > .1:
        return False
    world = sh.LineString(wall[:, :2])
    near = ways.tree.query(world, predicate='dwithin', distance=ways.widest+5)
    if any(ways.stairs[n] and world.distance(ways.tree.geometries[n]) < ways.half[n]+FRONT
           for n in near):
        return False
    paths = sh.union_all([ways.tree.geometries[n].buffer(ways.half[n]+CLEAR) for n in near])
    lo, hi = wall[0, 2:]+[SUNK, -LIP]

    def level(point, prior, side=0):
        distance, s = side_of(line, point)
        # Leave one metre of shelf on either side, blending back over two.
        weight = np.clip((3-abs(distance))/2, 0, 1)
        weight *= np.clip(min(s, line.length-s, point.min(), T-point.max())/max(1.5, hi-lo), 0, 1)
        if not paths.is_empty:
            weight *= min(1., paths.distance(sh.Point(point+origin))/1.5)
        return prior+weight*((hi if (side or distance) > 0 else lo)-prior)

    z, x = np.indices(h.shape)
    grid = np.stack((x+dx, z+dz), axis=2)
    x0, z0, x1, z1 = np.rint(line.bounds).astype(int)
    for j in range(max(z0-4, 1), min(z1+5, T)):
        for i in range(max(x0-4, 1), min(x1+5, T)):
            y = round(level(grid[j, i], h[j, i]), 2)
            if abs(y-h[j, i]) > 1:
                return False
            h[j, i] = y
    faces = cut_ground(line, h, grid, level)
    if not faces:
        return False
    # Retain the old paint, shifts and props outside the cut.
    walls = tile['retaining']
    tile.clear()
    tile.update(before, retaining=walls, splitGround=faces)
    move(tile, np.rint(h*100).astype('<i2'))
    return True


def face_heights(tile, points):
    """Sample the triangles used for walking, including moved vertices and cuts."""
    grid = layers(tile)/100
    z, x = np.indices(grid.shape[:2])
    vertices = np.stack((grid[..., 1]+x, grid[..., 2]+z, grid[..., 0]), axis=-1)
    cuts = {n: np.reshape(rows, (-1, 3, 3)) for n, *rows in tile.get('splitGround', ())}
    points = points-np.array([tile['i'], tile['k']])*T
    # A vertex may move a metre from the grid. Include its neighbours.
    return np.concatenate([ground_samples(vertices, cuts, batch) for batch in np.array_split(points, (len(points)+99)//100)])


def ground_samples(vertices, cuts, points):
    """The barycentric height of each sample on the triangle that contains it."""
    cells = np.floor(points).astype(int)
    offsets = np.indices((3, 3)).reshape(2, -1).T-1
    cells = np.unique(np.clip(cells[:, None]+offsets, 0, T-1).reshape(-1, 2), axis=0)
    faces = []
    for i, j in cells:
        for t, tri in enumerate(TRIANGLES):
            index = 2*(j*T+i)+t
            if index in cuts:
                faces.extend(cuts[index])
            else:
                faces.append([vertices[j+a, i+b] for a, b in tri])
    faces = np.array(faces)
    delta = faces[None, :, :, :2]-points[:, None, None, :]
    a, b = np.moveaxis(delta, -1, 0)
    cross = a*np.roll(b, -1, axis=2)-b*np.roll(a, -1, axis=2)
    area = cross.sum(axis=2)
    weights = np.roll(cross, 2, axis=2)/np.where(abs(area) < 1e-9, 1, area)[:, :, None]
    best = np.where(abs(area) < 1e-9, -np.inf, weights.min(axis=2)).argmax(axis=1)
    w = weights[np.arange(len(points)), best].clip(min=0)
    return (faces[best, :, 2]*w).sum(axis=1)/w.sum(axis=1)


def wall_samples(rows):
    """Pairs of points either side of the wall and the coping between them."""
    points, tops = [], []
    for row in rows:
        wall = np.reshape(row[1], (-1, 4))
        for a, b in zip(wall, wall[1:]):
            d = b[:2]-a[:2]
            length = np.linalg.norm(d)
            if length < .01:
                continue
            count = max(1, round(length/.1))
            along = (np.arange(count)+.5)/count
            tops.extend(a[3]+(b[3]-a[3])*along)
            p = a[:2]+along[:, None]*d
            normal = np.array([d[1], -d[0]])/length
            points.extend(np.stack([p-normal*FRONT, p+normal*BACK], axis=1))
    return np.array(points), np.array(tops)


def supported_wall(before, tile):
    """Measure the rise that the finished ground actually leaves at both faces."""
    if tile.get('steps'):
        return True
    rows = [r for r in tile.get('retaining', ()) if r not in before.get('retaining', ())]
    if not rows:
        return False
    points, tops = wall_samples(rows)
    if not len(points):
        return False
    front, back = face_heights(tile, points.reshape(-1, 2)).reshape(-1, 2).T
    rise = np.median(back-front)
    if not np.isfinite(rise) or rise < .3:
        return False
    # When the measured crest is far behind a shallow bank, keep a smooth
    # coping just above its actual shelf. A rail needs a drop, not a high cap.
    if rise < DROP:
        for row in rows:
            del row[2:]
        if np.median(tops-back) <= .3:
            return True
        rear = points[:, 1]
        for row in rows:
            wall = np.array(row[1], dtype=float).reshape(-1, 4)
            fitted = []
            for a, b in zip(wall, wall[1:]):
                count = max(1, int(np.ceil(np.linalg.norm(b[:2]-a[:2]))))
                fitted.extend(np.linspace(a, b, count, endpoint=False))
            wall = np.vstack([*fitted, wall[-1]])
            for point in wall:
                distance = np.linalg.norm(rear-point[:2], axis=1)
                point[3] = min(point[3], np.max(back-EASY*np.maximum(distance-BACK, 0))+LIP)
            if (wall[:, 3]-wall[:, 2] < SUNK+LIP).any():
                return False
            row[1] = wall.ravel().round(5).tolist()
        points, tops = wall_samples(rows)
        if np.median(tops-face_heights(tile, points[:, 1])) > .3:
            return False
    return True


def trim_low_tips(before, tile, blocks):
    """Stop a low wall where only its coping would show above the paving."""
    if tile.get('steps'):
        return False
    rows = [r for r in tile.get('retaining', ()) if r not in before.get('retaining', ())]
    changed = False
    for row in rows:
        if len(row) > 2:
            continue
        for direction in (1, -1):
            wall = np.reshape(row[1], (-1, 4))[::direction]
            start = wall[0, :2]
            if any(r is not row and np.linalg.norm(np.reshape(r[1], (-1, 4))[[0, -1], :2]-start, axis=1).min() < .05
                   for r in tile['retaining']):
                continue
            line = sh.LineString(wall[:, :2])
            distance = np.arange(.05, min(2., line.length-.2), .1)
            if not len(distance):
                continue
            xy = sh.get_coordinates(line.interpolate(distance))
            tangent = (sh.get_coordinates(line.interpolate(distance+.01))-xy)/.01
            front = xy+direction*FRONT*tangent[:, ::-1]*[-1, 1]
            along = np.r_[0, np.cumsum(np.linalg.norm(np.diff(wall[:, :2], axis=0), axis=1))]
            face = np.interp(distance, along, wall[:, 3])-face_heights(tile, front)
            visible = np.flatnonzero(face >= .3)
            if not len(visible) or visible[0] < 3:
                continue
            end = distance[visible[0]]-.05
            a = np.array([np.interp(end, along, col) for col in wall.T])
            # Shorten the same end of the collision outline, leaving neighbours alone.
            for block in blocks:
                body = sh.Polygon(block[1][0])
                if not body.is_valid or body.exterior.distance(sh.Point(start)) > .03:
                    continue
                remove = sh.LineString([*wall[along < end, :2], a[:2]])
                body = body.difference(remove.buffer(.36, cap_style='flat').union(sh.Point(start).buffer(.32)))
                if body.geom_type != 'Polygon' or body.is_empty:
                    continue
                block[1] = [[[round(x, 2), round(z, 2)] for x, z in body.exterior.coords[:-1]]]
            row[1] = np.vstack([a, wall[along > end+.001]])[::direction].ravel().round(5).tolist()
            changed = True
    return changed


def convert(names, *, recover=True):
    """For each tile its new bytes and metres of wall, or none if it stays."""
    stage, out = STAGE, []
    for name in names:
        key = tuple(map(int, name.split('_')))
        tile = read(stage.city/f'tiles/{name}.rc')
        if key in stage.keep:
            # Fitted station rooms depend on the exact ground and walls. Only the surface may change.
            heights = stage.window(*key)[0][HALO-2:2-HALO, HALO-2:2-HALO]
            cover = bank_cover(tile, heights, stage.ways, tile.get('retaining', []), EASY)
            if cover is None:
                out.append(None)
            else:
                repaint(tile, cover)
                out.append((packed(tile), 0.))
            continue
        returns = [] if recover else None
        shift, rows, blocks, ground, heights = finish(stage, *key, returns)
        cover = bank_cover(tile, heights, stage.ways, rows, EASY)
        if cover is not None:
            repaint(tile, cover)
        elif not shift and not rows and ground is None and 'shift' not in tile:
            out.append(None)
            continue
        for key, value in (('shift', shift), ('retaining', rows)):
            tile.pop(key, None)
            if value:
                tile[key] = value
        if ground is not None:
            move(tile, ground)
        if rows:
            meet_paving(stage, tile)
        if returns:
            previous = convert([name], recover=False)[0]
            before = json.loads(gzip.decompress(previous[0])) if previous else read(stage.city/f'tiles/{name}.rc')
            if rows:
                yard_steps(stage, tile)
            if not clear_return(stage.ways, before, tile):
                if not tile.get('steps'):
                    taper_ends(before, tile)
                if tile.get('steps') or not (clear_return(stage.ways, before, tile) or split_return(stage.ways, before, tile)):
                    out.append(previous)
                    continue
            survey = [r[1][3] for r in rows]
            if not supported_wall(before, tile):
                out.append(previous)
                continue
            if trim_low_tips(before, tile, blocks) and tile.get('splitGround'):
                # Repeat the cut at the new endpoints, using the surveyed shelf
                # rather than the lowered coping to set the bank height.
                for r, crest in zip(rows, survey):
                    if r not in before.get('retaining', ()):
                        r[1][3::4] = [crest]*(len(r[1])//4)
                if not (split_return(stage.ways, before, tile) and supported_wall(before, tile)):
                    out.append(previous)
                    continue
        tile['walls'] = [w for w in tile.get('walls', []) if not w[0].startswith('rw')]+blocks
        length = sum(np.hypot(*np.diff(np.reshape(r[1], (-1, 4))[:, :2], axis=0).T).sum() for r in rows)
        out.append((packed(tile), float(length)))
    return out


# Read with the modules, so that an edit during a long stage cannot put old results under the key of new code.
RULES = code(__file__, 'convert', 'Stage')


def layers(tile):
    """Heights and sideways moves of a tile, both in centimetres, as one grid of three values."""
    out = np.zeros((T+1, T+1, 3), '<i2')
    out[..., 0] = unpack_heights(tile['hPlanes'])
    moves = np.frombuffer(b64decode(tile.get('shift') or ''), dtype=[('n', '<u2'), ('x', 'i1'), ('z', 'i1')])
    out.reshape(-1, 3)[moves['n'], 1:] = np.column_stack((moves['x'], moves['z']))
    return out


def edges(job):
    """The four edges of tiles, as (north, west, south, east)."""
    city, names = job
    found = ((name, layers(read(city/f'tiles/{name}.rc'))) for name in names)
    return {name: (g[0].copy(), g[:, 0].copy(), g[-1].copy(), g[:, -1].copy()) for name, g in found}


def seams(city, names, jobs, keep=()):
    """New bytes of the tiles whose south or east edge differs from the next tile.

    Two tiles can round a wall differently at a shared point. The tile that paints the point decides."""
    names = sorted(names)
    with ProcessPoolExecutor(jobs) as pool:
        found = {}
        for part in pool.map(edges, [(city, names[n:n+200]) for n in range(0, len(names), 200)]):
            found.update(part)
    out = {}
    for name, (_, _, south, east) in found.items():
        i, k = map(int, name.split('_'))
        below, right, corner = (found.get(f'{i+a}_{k+b}') for a, b in ((0, 1), (1, 0), (1, 1)))
        want = [below[0].copy() if below else south.copy(), right[1].copy() if right else east.copy()]
        for edge in want:
            edge[-1] = corner[0][0] if corner else below[3][0] if below else right[2][0] if right else edge[-1]
        if (i, k) in keep or (np.array_equal(want[0], south) and np.array_equal(want[1], east)):
            continue
        tile = read(city/f'tiles/{name}.rc')
        grid = layers(tile)
        grid[-1], grid[:, -1] = want
        put_heights(tile, grid[..., 0])
        tile['shift'] = encode(grid[..., 1]/100, grid[..., 2]/100)
        if not tile['shift']:
            del tile['shift']
        out[name] = packed(tile)
    return out


def path_fins(stage, h, free, origin, old):
    """A narrow finger between two paths can survive both of their ground fits.

    Look for one or two rows without a shelf of their own. Follow a finger
    from a path at the lower level, never through an approach or a wall.
    """
    low = grey_opening(h, size=3)
    z, x = np.nonzero(free & (h-low > EVEN) & (h-low < REACH))
    if not len(x):
        return
    pts = np.column_stack((x, z))+origin
    points = sh.points(pts)
    ways = stage.ways
    path, lines = ways.tree.query(points, predicate='dwithin', distance=NARROW+SKIRT)
    touch = np.zeros(len(x), bool)
    for n in np.unique(lines):
        if ways.stairs[n] or ways.half[n] >= NARROW:
            continue
        ids = path[lines == n]
        line = ways.tree.geometries[n]
        p = sh.get_coordinates(line.interpolate(line.project(points[ids])))-origin
        at = map_coordinates(h, p.T[::-1], order=1, mode='nearest')
        touch[ids] |= (sh.distance(points[ids], line) <= ways.half[n]+SKIRT) & (abs(at-low[z[ids], x[ids]]) < EVEN)
    # Keep the ground where it meets a deck and at the back of a real wall.
    ceiling = deck_levels(stage, pts, REACH)
    take = (ceiling-h[z, x] >= DEEP) | ((h[z, x]-ceiling > EVEN) & (abs(ceiling-low[z, x]) < 1.))
    take &= ~np.isfinite(stage.tram.query(pts, distance_upper_bound=TRACK)[0])
    if not old.is_empty:
        take &= ~sh.dwithin(points, old, FRONT+BACK)
    tips = np.zeros_like(free)
    tips[z, x] = touch & take & (h[z, x]-low[z, x] > LAND)
    if not tips.any():
        return
    # Include the rest of that same finger, leaving other ridges alone.
    connected = np.zeros_like(free)
    connected[z, x] = take
    groups, _ = label(connected, np.ones((3, 3), bool))
    take &= np.isin(groups[z, x], groups[tips]) & maximum_filter(tips, 5)[z, x]
    h[z[take], x[take]] = low[z[take], x[take]]


def under_faces(stage, h, fixed, deck, origin, old):
    """An abrupt step beside a way below a bridge can have turf at the top.

    Follow the two rows of the actual drop. Only the lower path can give
    the wall its extent. A deck by itself says nothing about the bank.
    """
    ways = stage.ways
    for wall in ledges(h, None, ~fixed):
        world = wall[:, :2]+origin
        x, z = np.rint(wall[:, :2]).astype(int).T
        # A continuous drop can run out from beneath the abutment.
        # Stop at the end of the step or an opening.
        if not deck[z, x].any():
            continue
        above = deck_levels(stage, world, REACH)
        below = (above-wall[:, 2] > DEEP+SUNK) & (abs(above-wall[:, 3]) < DEEP)
        use = (below | ~np.isfinite(above)) & (wall[:, 3]-wall[:, 2] > LAND+SUNK+LIP)
        points = sh.points(world)
        if not old.is_empty:
            use &= ~sh.dwithin(points, old, .65)
        if not use.any():
            continue
        beside = np.zeros(len(points), bool)
        for way, half, entrance in ways.corridors(sh.LineString(world), ways.widest+SKIRT):
            distance = sh.distance(points, way)
            use &= distance > max(MIDDLE, half-FRONT)
            if not entrance:
                near = np.flatnonzero(distance < half+SKIRT)
                if len(near):
                    at = sh.get_coordinates(way.interpolate(way.project(points[near])))-origin
                    ground = map_coordinates(h, at.T[::-1], order=1, mode='nearest')
                    beside[near] |= abs(ground-wall[near, 2]-SUNK) < EVEN
        use &= beside & ~np.isfinite(stage.tram.query(world, distance_upper_bound=TRACK)[0])
        wall[:, 3] = np.minimum(wall[:, 3], above-UNDER)
        keep = np.flatnonzero(use)
        for ids in np.split(keep, np.flatnonzero(np.diff(keep) > 1)+1):
            if len(ids) < 3 or np.linalg.norm(world[ids[-1]]-world[ids[0]]) < 5:
                continue
            part = wall[ids]
            if np.max(abs(np.diff(part[:, 2]))) > EVEN:
                continue
            placed = part+[*origin, 0, 0]
            if not stage.decks.query(sh.LineString(world[ids]), predicate='intersects').size:
                continue
            if not ways.through(placed, np.inf) and not ways.openings(placed):
                yield part


def under_corners(stage, walls, h, free, origin):
    """Close the gap where two arms of a wall end in the same cell under a deck."""
    if len(walls) < 2:
        return
    ends = cKDTree([row[0, :2] for row in walls])
    for left in walls:
        a = left[-1]
        for n in ends.query_ball_point(a[:2], 1):
            right = walls[n]
            b = right[0]
            gap = b[:2]-a[:2]
            if np.linalg.norm(gap) <= FRONT or np.max(abs(a[2:]-b[2:])) > EVEN or a[3]-a[2] < DEEP:
                continue
            if gap@(a-left[-2])[:2] <= 0 or gap@(right[1]-b)[:2] <= 0:
                continue
            # The lone intermediate vertex in front of the joint belongs
            # to the lower shelf. Back both triangles up to the new face.
            x, z = np.rint((a[:2]+b[:2])/2).astype(int)
            if not (0 < x < T and 0 < z < T and free[z, x] and a[2]+1 < h[z, x] < a[3]-1):
                continue
            if (np.array([x, z])-a[:2])@np.array([gap[1], -gap[0]]) >= 0:
                continue
            line = sh.LineString([a[:2]+origin, b[:2]+origin])
            if not stage.decks.query(line, predicate='intersects').size or stage.ways.open.query(line, predicate='dwithin', distance=STAIR).size:
                continue
            shelf = h[z-1:z+2, x-1:x+2]
            below = shelf[abs(shelf-a[2]-SUNK) < EVEN]
            if len(below) >= 3:
                h[z, x] = np.median(below)
                yield np.stack((a, b))


def bridge_edges(stage, walls, h, dx, dz, origin, paint, free, verge):
    """Keep the two shelves behind the masonry where a bridge passes close by."""
    if not walls:
        return
    lines = Lines([r[:, :2] for r in walls])
    levels = np.concatenate(walls)
    # A moved upper corner can stick out over the coping. Keep a supported
    # shelf or a landing. A lone tip outside the deck can meet the coping.
    rise = h-minimum_filter(h, 3)
    z, x = np.nonzero(verge & ((dx != 0) | (dz != 0)) & (rise > DEEP))
    if len(x):
        p = np.column_stack((x+dx[z, x], z+dz[z, x]))
        _, _, at, distance = lines.nearest(p)
        lip = levels[at, 3]
        gap = h[z, x]-lip
        close = (distance < FRONT) & (gap > LIP) & (gap < EVEN)
        points = sh.points(p+origin)
        close[stage.decks.query(points, predicate='dwithin', distance=FRONT)[0]] = False
        for line, half, _ in stage.ways.corridors(sh.MultiPoint(points), stage.ways.widest+CLEAR):
            close &= ~sh.dwithin(points, line, half+CLEAR)
        close &= ~np.isfinite(stage.tram.query(p+origin, distance_upper_bound=TRACK)[0])
        if close.any():
            shelf = grey_opening(h, size=2)[z, x]
            level = np.maximum(shelf, lip-LIP)
            close &= h[z, x]-level > LOST
            h[z[close], x[close]] = level[close]

    # A diagonal can still reach across the path in the last interior cell.
    drop = maximum_filter(h, 3)-h
    rise = h-minimum_filter(h, 3)
    feet = free & (drop > 1) & (rise < EVEN)
    z, x = np.nonzero(feet & maximum_filter(np.isin(paint, WALKED), 3))
    if not len(x):
        return
    pts = np.column_stack((x, z))
    above = deck_levels(stage, pts+origin, LAND)-h[z, x]
    _, _, at, distance = lines.nearest(pts)
    foot, top = levels[at, 2:].T
    near = (distance < 1.65) & np.isfinite(above)
    near &= ~np.isfinite(stage.tram.query(pts+origin, distance_upper_bound=TRACK)[0])
    low = near & (above >= DEEP) & (top-foot >= SURE) & (drop[z, x] > SURE) & (rise[z, x] < EASY)
    # A cycle ramp can meet its deck at the foot of the wall. Close a
    # short gap in an existing row only where the paving meets that foot.
    gap = near & ((above >= DEEP) | (abs(above) < EVEN)) & (abs(h[z, x]-foot-SUNK) < EVEN)
    gap &= maximum_filter(paint == CYCLE, 5)[z, x] & maximum_filter((dx != 0) | (dz != 0), 3)[z, x]
    if not (low | gap).any():
        return
    slide = np.zeros_like(h)
    slide[z, x] = np.where(low | gap, 1.5, 0)
    tuck_corners(walls, h, dx, dz, free, np.ones_like(free), slide=slide, margin=0)
    # A corner or a pair can belong to a turn across the path.
    moved = free & ((dx != 0) | (dz != 0))
    groups, _ = label(moved, np.ones((3, 3), bool))
    short = moved & (np.bincount(groups.ravel())[groups] < 3)
    short[z[gap], x[gap]] = False
    dx[short] = dz[short] = 0


def bridge_banks(stage, tile):
    """Fit the lower shelf beside a bridge without moving its upper approach."""
    i, k = tile['i'], tile['k']
    origin = np.array([i*T, k*T])
    area = sh.box(i*T, k*T, i*T+T, k*T+T)
    spans = stage.decks.query(area, predicate='intersects')
    if not len(spans) or tile.get('splitGround') or (i, k) in stage.keep:
        return
    grid = layers(tile)
    h, dx, dz = grid.transpose(2, 0, 1)/100
    _, paint, solid, *_ = stage.tile(i, k)
    block = [*stage.doors, *stage.keep.values(), *solid]
    for tree in (stage.rails, stage.berths, stage.rail_landings):
        block.extend(tree.geometries[n] for n in tree.query(area, predicate='intersects'))
    block.extend(w.buffer(half) for w, half, end in stage.ways.corridors(area, STAIR) if end)

    def mask(shapes):
        return burned(shapes, i, k)[HALO:-HALO, HALO:-HALO]

    fixed = mask([q.buffer(1.5) for q in block if q.dwithin(area, 1.5)])
    fixed |= np.isin(paint, (QUAY, ROCK, TRAM)) | (h <= 0)
    fixed[[0, -1]] = fixed[:, [0, -1]] = True
    deck = mask([stage.decks.geometries[n].buffer(REACH) for n in spans])
    landings = mask([stage.landings.geometries[n].buffer(1.5) for n in stage.landings.query(area)])
    free = ~fixed & (dx == 0) & (dz == 0)
    fixed[:3] = fixed[-3:] = fixed[:, :3] = fixed[:, -3:] = True
    clear = deck & free & ~fixed
    rows = [np.reshape(r[1], (-1, 4)) for r in tile.get('retaining', ())]
    old = sh.MultiLineString([r[:, :2] for r in rows])
    offset = np.r_[origin, 0, 0]
    local = [r-offset for r in distinct_points(rows)]
    path_fins(stage, h, clear & ~landings, origin, old)
    bridge_edges(stage, local, h, dx, dz, origin, paint, free & deck, deck & ~fixed & ~landings)
    walls = list(under_faces(stage, h, fixed, deck, origin, old))
    walls.extend(under_corners(stage, local, h, clear & ~landings, origin))
    ground = np.rint(h*100).astype('<i2')
    # Only the foot can draw back. A collision outline here would also
    # block the way on the deck above.
    tuck_corners(walls, h, dx, dz, free, np.ones_like(deck), slide=free*1.5)
    shift = encode(dx, dz)
    if not np.array_equal(ground, grid[..., 0]):
        move(tile, ground)
    elif not walls and shift == (tile.get('shift') or ''):
        return
    if shift:
        tile['shift'] = shift
    length = 0.
    for wall in walls:
        part = straighten(wall, .08)+offset
        tile.setdefault('retaining', []).append([0, part.round(2).ravel().tolist()])
        length += sh.LineString(part[:, :2]).length
    return length


def walk_diagonals(tile, ways):
    """Keep the steep triangle inside the wall when a cell spans a narrow walk."""
    if tile.get('splitGround') or not tile.get('shift') or len(tile.get('retaining', ())) < 2:
        return False
    h, dx, dz = layers(tile).transpose(2, 0, 1)/100
    # The usual NE–SW diagonal can join the top of one wall to the foot of
    # the opposite wall. Only flip where the other three corners form a shelf.
    nw, ne, sw, se = h[:-1, :-1], h[:-1, 1:], h[1:, :-1], h[1:, 1:]
    shelf = np.stack((nw, se, np.minimum(ne, sw)))
    z, x = np.nonzero((abs(ne-sw) > 1) & (np.ptp(shelf, axis=0) < .2))
    if not len(x):
        return False
    origin = np.array([tile['i'], tile['k']])*T
    walls = [sh.LineString(np.reshape(w[1], (-1, 4))[:, :2]-origin) for w in tile['retaining']]
    tree = sh.STRtree(walls)
    faces = []
    for j, i in zip(z, x):
        a, b = np.array([j, j, j+1, j+1]), np.array([i, i+1, i+1, i])
        p, q, r, s = np.column_stack((b+dx[a, b], a+dz[a, b], h[a, b]))
        high, low = (q, s) if q[2] > s[2] else (s, q)
        edge = sh.LineString([high[:2], low[:2]])
        if edge.length <= np.sqrt(2):
            continue
        crossings = ways.paths.query(sh.affinity.translate(edge, *origin), predicate='crosses')
        if not ways.on_ground[crossings].any():
            continue
        # Both new triangles must face up. The high corner and the entire
        # replacement diagonal must fit within one 30 cm wall face.
        triangles = np.array([[p, r, q], [p, s, r]])
        if (np.cross(triangles[:, 1]-p, triangles[:, 2]-p)[:, 2] >= -.015).any():
            continue
        near = tree.query(sh.Point(high[:2]), predicate='dwithin', distance=.3)
        far = tree.query(sh.Point(low[:2]), predicate='dwithin', distance=.3)
        bank = sh.Polygon([p[:2], high[:2], r[:2]])
        if not any((far != n).any() and walls[n].buffer(.3).covers(bank) for n in near):
            continue
        for side, tri in enumerate(triangles):
            faces.append([int(2*(T*j+i)+side), *tri.round(2).ravel().tolist()])
    if faces:
        tile['splitGround'] = faces
    return bool(faces)


def paved_faces(stage, names):
    """Catch the paved drops whose upper row was too near a road for the bank fitter.

    Read the finished ground including its earlier walls. Choose each continuous line once,
    then send the same vertices to every tile it touches before writing any changes.
    """
    @lru_cache(maxsize=96)
    def load(i, k):
        path = stage.city/f'tiles/{i}_{k}.rc'
        if not path.exists():
            return None
        tile = read(path)
        grid = layers(tile)
        f = tile['factor']
        paint = np.frombuffer(b64decode(tile['ground']), 'u1').reshape((f*T+2,)*2)[1+f//2:-1:f, 1+f//2:-1:f]
        old = [sh.LineString(np.reshape(r[1], (-1, 4))[:, :2]) for r in tile.get('retaining', ())]
        return grid[..., 0], paint, (grid[..., 1:] != 0).any(2), old

    bridges, walks = set(), set()

    def candidates(i, k):
        tile = load(i, k)
        if tile is None or (i, k) in stage.keep:
            return
        y = tile[0].astype(int)
        if max(np.abs(np.diff(y, axis=n)).max() for n in (0, 1)) <= 100:
            return
        if stage.decks.query(sh.box(i*T, k*T, i*T+T, k*T+T), predicate='intersects').size:
            bridges.add((i, k))
        if len(tile[3]) >= 2 and tile[2].any():
            walks.add((i, k))
        h = np.full((SIZE, SIZE), WET, '<i2')
        paint = np.zeros_like(h, 'u1')
        occupied = np.zeros_like(h, bool)
        solid = [*stage.doors, *stage.keep.values()]
        around = []
        for a in range(-1, 2):
            for b in range(-1, 2):
                other = load(i+a, k+b)
                if other is None:
                    continue
                x, z = HALO+a*T, HALO+b*T
                here = np.s_[max(0, z):min(z+T, SIZE), max(0, x):min(x+T, SIZE)]
                there = np.s_[max(0, -z):min(T, SIZE-z), max(0, -x):min(T, SIZE-x)]
                h[here], paint[here], occupied[here] = (q[there] for q in other[:3])
                if (i+a, k+b) in stage.keep:
                    occupied[here] = True
                solid.extend(other[3])
                around.append((i+a, k+b))
        free = ~maximum_filter((paint == ROCK) | (h <= WET) | occupied, 5)
        shore = maximum_filter(h <= WET+10, HALO+1)
        origin = np.array([i*T-HALO, k*T-HALO, 0, 0])
        obstacles = None
        for line in ledges(h/100, paint, free):
            x, z = np.rint(line[:, :2]).astype(int).T
            if shore[z, x].any() or not ((line[:, :2] >= HALO) & (line[:, :2] <= HALO+T)).all(1).any():
                continue
            if obstacles is None:
                for key in around:
                    solid.extend(stage.tile(*key)[2])
                obstacles = sh.STRtree(solid)
            wall = line+origin
            close = obstacles.query(sh.LineString(wall[:, :2]), predicate='dwithin', distance=1.2)
            for part in clear_faces(stage, wall, obstacles.geometries[close]):
                if whole_drop(part-origin, h/100, paint):
                    yield part

    stage.tile.cache_clear()
    cells = {tuple(map(int, name.split('_'))) for name in names}
    rows = (wall for key in sorted(cells, key=lambda p: (p[0]//8, p[1]//8, *p)) for wall in candidates(*key))
    chosen, parts = [], {}
    for wall in sorted(rows, key=lambda w: -len(w)):
        line = sh.LineString(wall[:, :2])
        if any(line.dwithin(other, FRONT) for other in chosen):
            continue
        x, z, end, bottom = line.buffer(1.1).bounds
        tiles = [(i, k) for i in range(int(x//T), int(end//T)+1) for k in range(int(z//T), int(bottom//T)+1)]
        if any(key not in cells or key in stage.keep for key in tiles):
            continue
        chosen.append(line)
        for key in tiles:
            parts.setdefault(key, []).append(wall)
    for i, k in sorted(parts.keys() | bridges | walks):
        name = f'{i}_{k}'
        tile = read(stage.city/f'tiles/{name}.rc')
        length = fit_faces(tile, parts[i, k]) if (i, k) in parts else 0.
        more = bridge_banks(stage, tile) if (i, k) in bridges else None
        flipped = walk_diagonals(tile, stage.ways)
        if flipped or (i, k) in parts or more is not None:
            yield name, packed(tile), length+(more or 0.)


def fit_faces(tile, walls):
    """Use one centre line for the coping, the wall body and the shifted walking surface."""
    i, k = tile['i'], tile['k']
    origin = np.array([i*T, k*T, 0, 0])
    offset = np.array([HALO, HALO, 0, 0])
    grid = layers(tile)/100
    dx, dz = grid[..., 1], grid[..., 2]
    length = 0.
    for wall in walls:
        rows = face(wall-origin, grid[..., 0], dx, dz)
        # Keep a full half-metre of tangent for the crossing test on both sides of a seam.
        for piece in within(rows+offset, T, extra=3):
            piece = straighten(piece, .04)+origin-offset
            body = outline(piece[:, :2])
            if body is None:
                continue
            length += np.hypot(*np.diff(piece[:, :2], axis=0).T).sum()
            tile.setdefault('retaining', []).append([0, piece.round(2).ravel().tolist()])
            ring = np.asarray(body.exterior.coords)[:-1].round(2).tolist()
            blocks = tile.setdefault('walls', [])
            blocks.append([f'rw{i}_{k}_{len(blocks)}', [ring]])
    if shift := encode(dx, dz):
        tile['shift'] = shift
    return length


def write(path, data):
    """Replace a tile. A trial shares its files with the stage, so never write into one."""
    part = path.with_suffix('.part')
    part.write_bytes(data)
    os.replace(part, path)


def apply(stage, names, jobs=2, keep=(), doors=(), source=GEODATA/'osm/features.jsonl'):
    """Write the walls of the named tiles into a stage. Returns metres of wall and bytes added.

    Walls stay clear of the tiles in `keep`, where only bank cover may change, and of `doors` as (x, z, metres)."""
    global STAGE
    stage = Path(stage)
    # The workers fork, so they share what is built here.
    STAGE = Stage(stage/'city', keep, doors, Ways.mapped(source), mapped(source), Ways.bridges(source))
    near, rest = STAGE.around()
    release = json.loads((stage/'release.json').read_bytes())
    names = sorted(names, key=lambda n: tuple(int(v)//8 for v in n.split('_')))
    known = keys(stage/'city', [[tuple(map(int, n.split('_')))] for n in names], near, RULES, rest)

    def compute(order):
        blocks = [[names[n] for n in order[a:a+64]] for a in range(0, len(order), 64)]
        with ProcessPoolExecutor(min(jobs, len(blocks) or 1), mp_context=get_context('fork')) as pool:
            for out in pool.map(convert, blocks):
                yield from out
    length = size = 0
    # Read everything before the first write, since tiles read their neighbours.
    results = reuse(default(), 'Retaining walls', known, compute)
    for name, row in zip(names, results):
        if row is None:
            continue
        data, metres = row
        path = stage/f'city/tiles/{name}.rc'
        size += len(data)-path.stat().st_size
        length += metres
        write(path, data)
        release['files'][f'tiles/{name}.rc'] = hashlib.sha256(data).hexdigest()
    for name, data, metres in paved_faces(STAGE, names):
        path = stage/f'city/tiles/{name}.rc'
        size += len(data)-path.stat().st_size
        length += metres
        write(path, data)
        release['files'][f'tiles/{name}.rc'] = hashlib.sha256(data).hexdigest()
    beside = {f'{i+a}_{k+b}' for i, k in (map(int, n.split('_')) for n in names) for a in (-1, 0, 1) for b in (-1, 0, 1)}
    beside = {n for n in beside if (stage/f'city/tiles/{n}.rc').exists()}
    for name, data in seams(stage/'city', beside, jobs, keep).items():
        write(stage/f'city/tiles/{name}.rc', data)
        release['files'][f'tiles/{name}.rc'] = hashlib.sha256(data).hexdigest()
    part = stage/'release.part'
    part.write_bytes(marker(release['files']))
    os.replace(part, stage/'release.json')
    return length, size


def main():
    stage, names = Path(sys.argv[1]), sys.argv[2:]
    if names == ['--all']:
        names = json.loads((stage/'city/city.json').read_bytes())['cells']
    length, size = apply(stage, names)
    print(f'{len(names)} tiles, {length:.0f} m of wall, {size/1024:.1f} kB more')


if __name__ == '__main__':
    main()
