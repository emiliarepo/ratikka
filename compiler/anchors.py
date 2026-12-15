"""Seat ground-only RC instances on the same triangles used for walking."""
import numpy as np

from .geo import T
from .perustus import triangle_height


FURNITURE = {'light', 'signal', 'seat', 'rack', 'bin'}


def seat_anchors(i, k, terrain, plants, props):
    """Use final horizontal positions. Preserve independent elevated placements."""
    furniture = [p for p in props if p[0] in FURNITURE]
    points = [(p[0], p[2]) for p in plants] + [(p[1], p[3]) for p in furniture]
    if not points:
        return
    x, z = (np.asarray(points) - np.array([i, k])*T).T
    # Positions can round to the last vertex on an east or south border.
    u, v = np.minimum([x, z], T-1).astype(int)
    a, b, c, d = np.rint(np.array([terrain[v,u], terrain[v,u+1],
                                  terrain[v+1,u], terrain[v+1,u+1]])*100)
    # Ground placements originally sampled these four vertices bilinearly.
    # An anchor outside their range may belong to a separate deck.
    old = np.array([p[1] for p in plants] + [p[2] for p in furniture])*100
    ground = (old >= np.minimum.reduce([a,b,c,d])-1) & (old <= np.maximum.reduce([a,b,c,d])+1)
    cm = triangle_height(a, b, c, d, x-u, z-v)
    for n in np.flatnonzero(ground):
        y = round(float(cm[n]))/100
        if n < len(plants):
            plants[n][1] = y
        else:
            furniture[n-len(plants)][2] = y
