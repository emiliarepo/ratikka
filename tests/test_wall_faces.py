"""Directed boundaries and conservative exclusions for survey wall fans."""
from collections import Counter

import numpy as np

from compiler.wall_faces import repair


def fan():
    # A 40 cm bend at the short end of a 50 m wall.
    a, b, c = [0, 0, 40], [300, 0, 0], [5000, 0, 0]
    u, v, w = np.array([a, b, c]) + [0, 1500, 0]
    return np.array([[c, b, w], [b, a, w], [a, u, v], [a, v, w]], dtype='<i2')


def boundary(tri):
    edges = Counter()
    for face in tri:
        a, b, c = map(tuple, face)
        edges.update(((a, b), (b, c), (c, a)))
    return edges - Counter({(b, a): n for (a, b), n in edges.items()})


def test_repair_preserves_courses_and_winding():
    tri = fan()
    fixed = tri.copy()
    for i, face in repair(tri).items():
        fixed[i] = face
    assert boundary(fixed) == boundary(tri)
    assert not repair(fixed)
    a, b, c = fixed.astype(int).transpose(1, 0, 2)
    n = np.cross(b-a, c-a)
    assert np.all(n[:, 1] == 0) and np.all(n[:, 2] < 0)
    # Cyclic starts, face order and tile origins do not inform the walk.
    shuffled = np.roll(tri[::-1], 1, axis=1) + np.array([100000, 0, -50000])
    for i, face in repair(shuffled).items():
        shuffled[i] = face
    np.testing.assert_array_equal(shuffled[::-1], fixed + np.array([100000, 0, -50000]))


def test_pitched_roof_overhang_and_gable():
    roof = fan()
    roof[:, :, 2] = np.where(roof[:, :, 1], 600, 0)
    # Sound roof normal |ny| = 0.371, inside the candidate interval.
    assert not repair(roof)
    overhang = fan()
    overhang[overhang[:, :, 1] > 0, 2] += 30
    assert not repair(overhang)
    gable = fan()
    gable[gable[:, :, 0] == 300, 1] += 200
    assert not repair(gable)


def test_partial_or_attached_fan():
    tri = fan()
    assert not repair(tri[1:])
    attached = [tri[1, 1], tri[1, 2], [40, 750, 300]]
    assert not repair(np.concatenate([tri, [attached]]))
    assert not repair(np.concatenate([tri, tri[:1]]))


def test_quantisation_tolerance():
    tri = fan()
    middle = (tri[:, :, 0] == 300) & (tri[:, :, 1] > 0)
    tri[middle, 0] += 1
    assert len(repair(tri)) == 4
    tri[middle, 0] += 1
    assert not repair(tri)
