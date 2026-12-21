"""Station structures tied to surveyed platform geometry in the local overlay."""
import numpy as np
import shapely as sh

# OSM height and min_height in metres. The bridge roof rises another
# three metres above its spring line, included in the tagged height.
DIXI = {
    'hall': (369130582, 10, 20),
    'shops': (395603996, 0, 18),
    'offices': (445291692, 0, 45),
    'north23': (395601987, 0, 20), 'north45': (395601806, 0, 20),
    'east6': (395603617, 0, 20), 'east': (395603388, 0, 20),
    'roof23': (322534936, 4, 4.5), 'roof45': (322534933, 4, 4.5),
    'roof6': (384000586, 4, 4.5),
    'link23': (395602461, 11, 15), 'link45': (395602364, 11, 15),
    'link6': (395603615, 11, 15), 'linkEast': (395603389, 11, 15),
}
PLATFORMS = [[395613886, 479885622], [91325243, 462157301, *range(479885624, 479885636)],
             [462157300, *range(479885610, 479885621, 2)]]
TRACKS = [[401430328], [1443907345, 401430322], [30743891], [401430285, 1325290839]]
ESCALATORS = [(322534946, 1361717940), (322534952, 1361717938), (327819449, 395601873)]
MYYRMAKI = {
    'hall': (332298826, 0, 5), 'west': (192403473, 0, 8), 'east': (332296679, 0, 8),
    'one': (333912004, 7.8, 8), 'two': (333912002, 7.8, 8),
}
WAYS = {ref for ref, _, _ in [*DIXI.values(), *MYYRMAKI.values()]} | {i for ids in PLATFORMS for i in ids}
LANDING = {460795981, 1106798966, 1106798967, 1592073539, 1592073540}
LINES = {i for ids in TRACKS+ESCALATORS for i in ids} | LANDING
LINES.update({332298824, 332298828, 332301133, 332298823, 332301132, 192403474, 332301134})


def structures(platforms, specs, datum):
    station = {}
    for name, (ref, bottom, top) in specs.items():
        outline = platforms[ref]
        if not outline.is_valid or outline.area < 10:
            raise ValueError(f'Check station footprint w{ref}')
        box = np.array(sh.oriented_envelope(outline).exterior.coords[:4])
        center = box.mean(axis=0)
        edges = np.diff(box[:3], axis=0)
        along, across = sorted(edges, key=lambda a: abs(a[1]), reverse=True)
        if along[1] > 0:
            along *= -1
        length = np.linalg.norm(along)
        station[name] = dict(id=f'w{ref}', center=[round(center[0], 3), datum, round(center[1], 3)],
                             dir=(along/length).round(7).tolist(), width=round(np.linalg.norm(across), 3),
                             length=round(length, 3), bottom=bottom, top=top)
    return station


def myyrmaki(platforms, railway, ways):
    # Local MML probes south and east of the building are +28.9 to +29.2.
    floor = 29.1
    station = structures(platforms, MYYRMAKI, floor)
    railway['myyrmaki'] = station
    paths = []
    for ref, stairs, landing, approach in [(92714796, 332298828, 332298823, 192403474),
                                          (92714792, 332301133, 332301132, 332301134)]:
        deck, = [i for i in railway['islands'] if f'w{ref}' in i['ids']]
        rim = np.array(deck['points'])
        flight = ways[stairs][0]
        top = ways[landing][0]
        start = ways[approach][0]
        if not np.allclose(top[-1], flight[0]) or not np.allclose(start[-1], top[0]):
            raise ValueError(f'Check Myyrmäki landing {landing}')
        height = rim[np.argmin(np.linalg.norm(rim[:, ::2]-start[0], axis=1)), 1]
        wing = station['west' if ref == 92714796 else 'east']
        wing['deck'] = height
        wing['stairs'] = np.round(flight, 3).tolist()
        paths.append(dict(id=f'w{stairs}', width=1.55, steps=34, covered=False,
                          points=[[round(x, 3), h, round(z, 3)] for (x,z),h in zip(flight[::-1], [floor,height])]))
        paths.append(dict(id=f'w{landing}', width=2.1, steps=0, covered=False,
                          points=[[round(x, 3), height, round(z, 3)] for x,z in [start[0],top[-1]]]))
    corridor = ways[332298824][0]
    paths.append(dict(id='w332298824', width=3.1, steps=0, covered=False,
                      points=[[round(x, 3), floor, round(z, 3)] for x,z in corridor[1:]]))
    railway['access'].extend(paths)


def tikkurila(platforms, railway, ways):
    deck, = [i for i in railway['islands'] if 'w479885611' in i['ids']]
    rim = np.array(deck['points'])
    center = np.array(platforms[369130582].centroid.coords[0])
    datum = rim[np.argmin(np.linalg.norm(rim[:, ::2]-center, axis=1)), 1]
    station = structures(platforms, DIXI, datum)
    railway['dixi'] = station
    # Carry the cross-section of the I platform across the parallel roads.
    tx, tz = station['hall']['dir']
    along = np.array([tx, tz])
    order = np.argsort(rim[:, ::2] @ along)

    def level(points):
        return np.interp(points @ along, rim[order, ::2] @ along, rim[order, 1])

    for ids in PLATFORMS:
        area = sh.union_all([platforms[ref] for ref in ids])
        if not isinstance(area, sh.Polygon) or area.interiors:
            raise ValueError(f'Check Tikkurila platform {ids}')
        coords = np.array(area.exterior.segmentize(5).coords)
        points = np.column_stack((coords[:, 0], level(coords), coords[:, 1]))
        railway['islands'].append(dict(ids=[f'w{i}' for i in ids], points=points.round(3).tolist()))
    for ids in TRACKS:
        line = sh.line_merge(sh.MultiLineString([ways[i][0] for i in ids]))
        if not isinstance(line, sh.LineString):
            raise ValueError(f'Disconnected Tikkurila tracks {ids}')
        coords = np.array(line.segmentize(4).coords)
        points = np.column_stack((coords[:, 0], level(coords)-.55, coords[:, 1]))
        railway['lines'].append(dict(points=points.round(3).tolist(),platformTrack=True))

    flights = []
    for up, down in ESCALATORS:
        first, second = ways[up][0], ways[down][0]
        if down == 395601873:
            second = second[::-1]
        if len(first) != 2 or len(second) != 2 or np.linalg.norm(first-second, axis=1).max() > 2:
            raise ValueError(f'Check escalator pair {up}, {down}')
        foot, head = (first+second)/2
        flights.append(dict(id=f'w{up}', width=3.1, steps=58, covered=False,
                            points=[[foot[0], round(level(foot), 3), foot[1]],
                                    [head[0], round(datum+10.84, 3), head[1]]]))
    # The east flights land outside platform 6. Follow the short paved
    # paths to the corner instead of crossing the unmapped ground.
    landing = ways[460795981][0][-3:]
    for i, (path, door) in enumerate([(1106798966, 1592073540), (1106798967, 1592073539)]):
        if not np.allclose(ways[path][0], [landing[i], ways[door][0][0]]):
            raise ValueError('Check east Dixi entrance')
    toe = np.array(flights[-1]['points'][0])[::2]
    junction = landing[:2].mean(axis=0)
    corner = landing[-1]
    end = corner+(corner-junction)/np.linalg.norm(corner-junction)
    path = np.array([toe, junction, corner, end])
    flights.append(dict(id='w460795981', width=2.95, steps=0, covered=False,
                        points=np.column_stack((path[:, 0], level(path), path[:, 1])).round(3).tolist()))
    railway['dixiFlights'] = flights
