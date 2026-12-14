"""Re-triangulate bent, two-level survey wall strips in integer centimetres."""
from collections import Counter, defaultdict

import numpy as np


def column(a, b):
    return abs(a[0]-b[0]) <= 1 and abs(a[2]-b[2]) <= 1


def repair(tri):
    """Return replacement triangles keyed by input row, preserving boundary edges."""
    if not len(tri):
        return {}
    # Only investigate long, steep diagonals between two horizontal courses.
    t = np.asarray(tri, dtype=np.int64)
    y = np.sort(t[:, :, 1], axis=1)
    rows = np.flatnonzero(((y[:, 2]-y[:, 0]) >= 300) &
                          ((y[:, 0] == y[:, 1]) | (y[:, 1] == y[:, 2])))
    faces = t[rows]
    n = np.cross(faces[:, 1]-faces[:, 0], faces[:, 2]-faces[:, 0])
    length = np.linalg.norm(n, axis=1)
    seeds = rows[(abs(n[:, 1]) > .2*length) & (abs(n[:, 1]) < .6*length)]
    if not len(seeds):
        return {}

    # Each face advances one course by one edge. Traverse from the incoming
    # low-to-high diagonal to the outgoing high-to-low diagonal (in reverse).
    incoming, outgoing = defaultdict(list), defaultdict(list)
    steps = {}
    for i in rows.tolist():
        a, b, c = map(tuple, t[i].tolist())
        if a[1] != b[1]:
            a, b, c = (b, c, a) if b[1] == c[1] else (c, a, b)
        start, end = ((b, c), (a, c)) if a[1] < c[1] else ((c, a), (c, b))
        incoming[start].append(i)
        outgoing[end].append(i)
        steps[i] = start, end

    # A third face (e.g. an attached gable) may use a diagonal even if
    # it was ineligible for the two-level walk. Never detach that face.
    uses = Counter()
    for face in t.tolist():
        a, b, c = map(tuple, face)
        uses.update(((a, b), (b, c), (c, a)))

    result = {}
    seen = set()
    for seed in seeds.tolist():
        if seed in seen:
            continue
        group = set()
        todo = [seed]
        while todo:
            i = todo.pop()
            if i in group:
                continue
            group.add(i)
            for edge in steps[i]:
                if not column(*edge):
                    todo.extend(incoming[edge])
                    todo.extend(outgoing[edge])
        seen.update(group)
        if len(group) < 4:
            continue
        starts = [i for i in group if column(*steps[i][0])]
        if len(starts) != 1:
            continue
        edge = steps[starts[0]][0]
        low, high = [edge[0]], [edge[1]]
        bottom, top = [], []
        for _ in range(len(group)):
            if len(incoming[edge]) != 1:
                break
            i = incoming[edge][0]
            edge = steps[i][1]
            if edge[0] != low[-1]:
                low.append(edge[0])
                bottom.append(i)
            else:
                high.append(edge[1])
                top.append(i)
            if column(*edge) or len(outgoing[edge]) != 1:
                break
        if len(bottom) != len(top) or len(bottom)*2 != len(group):
            continue
        if any(uses[e] != 1 or uses[e[::-1]] != 1
               for i in group for e in steps[i] if not column(*e)):
            continue
        if not all(column(a, b) for a, b in zip(low, high)):
            continue

        # Reject folds, returns and short details. Both courses must progress
        # along one facade, with original faces facing the same way.
        d = np.diff(np.asarray(low)[:, [0, 2]], axis=0)
        axis = d.sum(axis=0)
        if np.linalg.norm(axis) < 1000 or np.min(np.linalg.norm(d, axis=1)) < 100:
            continue
        if np.any(d @ axis < .94*np.linalg.norm(d, axis=1)*np.linalg.norm(axis)):
            continue
        old = t[bottom+top]
        normals = np.cross(old[:, 1]-old[:, 0], old[:, 2]-old[:, 0])
        facing = normals @ [axis[1], 0, -axis[0]]
        if np.any(facing <= .8*np.linalg.norm(normals, axis=1)*np.linalg.norm(axis)):
            continue
        for j, (b, h) in enumerate(zip(bottom, top)):
            result[b] = np.array([low[j+1], low[j], high[j]])
            result[h] = np.array([high[j], high[j+1], low[j+1]])
    return result
