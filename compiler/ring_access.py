"""Oulunkylä's northeast connection to the line 15 crossing."""
import numpy as np
import shapely as sh

# OSM paths in the HSL diagram. The two overlaid levels share x/z near
# the landing. N2000 heights come from the city terrain and fitted deck.
WAYS = {28867947, 30490639, 911332947, 1082632716, 26014759, 649750414,
        1082632713, 355544780, 28867942, 464957441, 464957442}


def compile_access(ways, railway):
    island, = [i for i in railway['islands'] if 'w34858640' in i['ids']]
    rim = np.array(island['points'])
    top = rim[np.argmin(np.linalg.norm(rim[:, ::2]-ways[30490639][0][-1], axis=1)), 1]
    result = []

    def path(ref, width, heights, section=slice(None), covered=False):
        points, steps = ways[ref]
        points = points[section]
        if len(points) != len(heights):
            raise ValueError(f'Update Oulunkylä access way {ref}')
        line = np.column_stack((points[:, 0], heights, points[:, 1]))
        result.append(dict(id=f'w{ref}', points=line.round(3).tolist(), width=width,
                           steps=steps, covered=covered))

    path(28867947, 4.4, [17.3, 17.1, 17.1], covered=True)
    path(911332947, 4.4, [17.1, 17.5], covered=True)
    path(30490639, 1.65, [17.1, top])
    path(1082632716, 3.2, [17.5, 17.5, 17.55, 17.6])
    path(26014759, 2, [17.5, 17.7])
    path(649750414, 2, [17.7, 21.5])
    path(1082632713, 2.2, [21.5, 21.5, 21.5])
    path(355544780, 3, [21.5, 21.5, 21.5], slice(2, 5))
    if [ways[i][1] for i in (30490639, 649750414)] != [34, 36]:
        raise ValueError('Check Oulunkylä stair counts')
    if not np.allclose(ways[355544780][0][4], ways[28867942][0][0]):
        raise ValueError('Disconnected tram crossing')
    # Through car n3273641436. Use the two mapped approaches to orient
    # its opposite doors. Stop the upper floor at the sill, outside the shaft.
    upper, lower = ways[464957442][0], ways[464957441][0]
    if not np.allclose(upper[-1], lower[0]) or not np.allclose(lower[-1], ways[911332947][0][0]):
        raise ValueError('Disconnected Oulunkylä lift')
    path(464957442, 1.55, [top, top])
    direction = upper[0]-upper[-1]
    direction /= np.linalg.norm(direction)
    sill = upper[-1]+direction*.89
    result[-1]['points'][-1] = [round(sill[0], 3), top, round(sill[1], 3)]
    railway['lift'] = dict(id='n3273641436', center=upper[-1].round(3).tolist(),
                           direction=direction.tolist(), levels=[top, 17.1],
                           width=1.19, depth=1.78, door=.89)
    railway['access'] = result
    return result


def carve(access, x, z, h):
    # Cut the copied heightfield beneath the paths. The stair treads and
    # crossing deck above the cut are owned by the station mesh.
    samples = None
    tile = sh.box(x.min(), z.min(), x.max(), z.max())
    for way in access:
        p = np.array(way['points'])
        axis = sh.LineString(p[:, ::2])
        if axis.distance(tile) > way['width']/2+1.6:
            continue
        if samples is None:
            samples = sh.points(x, z)
        distance = sh.distance(samples, axis)
        mask = distance < way['width']/2 + 1.6
        if not mask.any():
            continue
        chainage = sh.line_locate_point(axis, samples[mask])
        y = np.interp(chainage, sh.line_locate_point(axis, sh.points(p[:, ::2])), p[:, 1])
        slope = np.clip(distance[mask]-way['width']/2-.6, 0, 1)
        h[mask] = np.minimum(h[mask], y-(.42 if way['steps'] else .24)+slope*7)
