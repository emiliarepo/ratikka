"""Carry both Vuosaari tracks under the Mellunmäki line east of Itäkeskus."""
import json

# The flat Puotila berth is at -2 m. Reach it before the crossings at 275 and 306 m
# from the junction. Ease the descent over 30 m at each end for a peak grade below 3.2%.
LEVEL = -2.
RUN, EASE = 265., 30.


def height(distance, start):
    """Rail level at metres from the end of the common line."""
    if distance >= RUN:
        return LEVEL
    slope = (start-LEVEL)/(RUN-EASE)
    if distance < EASE:
        return start-slope*distance**2/(2*EASE)
    if distance > RUN-EASE:
        return LEVEL+slope*(RUN-distance)**2/(2*EASE)
    return start-slope*(distance-EASE/2)


def fit(points, joint, reverse):
    """The station lead runs in opposite directions on the two tracks."""
    index = next(n for n, p in enumerate(points) if p[1:4] == joint[1:4])
    origin = points[index][0]
    step = -1 if reverse else 1
    for n in range(index+step, len(points) if step == 1 else -1, step):
        p = points[n]
        if p[1] >= 8050:  # Start of Puotila's level stretch in the eastern profile.
            break
        p[2] = round(height(abs(p[0]-origin), joint[2]), 6)


def supplement(raw, trunk):
    """Bring a saved supplement up to the same profile as a newly compiled one."""
    branch = json.loads(raw)
    for row in branch['directions']:
        line = trunk['directions'][row['id']]
        fit(row['points'], line['points'][0 if row['id'] else -1], row['id'])
    return json.dumps(branch, ensure_ascii=False, separators=(',', ':')).encode()
