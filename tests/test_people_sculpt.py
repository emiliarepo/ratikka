"""Geometry checks for the original close passengers, without Blender."""
from collections import Counter
from dataclasses import fields
from math import dist

from scripts.people.sculpt import Shape, head


def test_closed_heads():
    base = head(Shape())
    assert 5500 <= sum(len(face)-2 for face in base.faces) <= 6500
    edges = Counter((a, b) for face in base.faces for a, b in zip(face, face[1:]+face[:1]))
    assert all(n == 1 and edges[b, a] == 1 for (a, b), n in edges.items())
    assert set(a for a, _ in edges) == set(range(len(base.vertices)))
    for field in fields(Shape):
        changed = head(Shape(**{field.name: 1}))
        assert changed.faces == base.faces and changed.landmarks == base.landmarks
        assert changed.vertices != base.vertices


def test_head_landmarks():
    for shape in [Shape(), Shape(feminine=1), Shape(age=1), Shape(weight=1)]:
        mesh = head(shape)
        p = {mark: (mesh.vertices[i][0], mesh.vertices[i][2]) for mark, i in mesh.landmarks.items()}
        height = dist(p['crown'], p['chin'])
        gap = dist(p['inner-1'], p['inner1'])
        for side in (-1, 1):
            width = dist(p[f'inner{side}'], p[f'outer{side}'])
            pupil = p[f'pupil{side}']
            assert .46 < (pupil[1]-p['chin'][1])/height < .54
            assert .88 < gap/width < 1.15
            assert abs(pupil[0]-p[f'mouth{side}'][0]) < .16*width
