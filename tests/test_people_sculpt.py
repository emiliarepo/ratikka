"""Geometry checks for the original close passengers, without Blender."""
from collections import Counter
from dataclasses import fields
from math import dist
from pathlib import Path

from scripts.people.sculpt import Shape, head, skin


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


def test_ears_face_outwards():
    # A closed ear can still have every face turned towards the skull.
    # Each shell must enclose positive signed volume before packing.
    mesh = head(Shape())
    for side in (-1, 1):
        start = mesh.parts[f'ear {side}']
        end = min((i for i in mesh.parts.values() if i > start), default=len(mesh.vertices))
        volume = 0
        for face in mesh.faces:
            if not start <= face[0] < end:
                continue
            (x, y, z), *points = [mesh.vertices[v] for v in face]
            for (a, b, c), (d, e, f) in zip(points, points[1:]):
                volume += x*(b*f-c*e) + y*(c*d-a*f) + z*(a*e-b*d)
        assert volume > 0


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
            # In repose the corners sit near the inside of the iris.
            inner_iris = pupil[0]-side*5.8
            assert abs(inner_iris-p[f'mouth{side}'][0]) < 2.5
            assert abs(p['mouth1'][1]-p['mouth-1'][1]) < 1


def test_lids_and_folds_have_depth():
    young, old = head(Shape()), head(Shape(age=1))
    for side in (-1, 1):
        for mesh in (young, old):
            vertices = mesh.vertices
            start = mesh.parts[f'eye {side}']
            # Top of each loop, from the brow to the inside of the margin.
            brow, hood, crease, plate, edge, inside = [
                -vertices[start+32*i+8][1] for i in range(6)]
            assert brow > plate and hood > crease+2 and edge > inside+1
            pupil = vertices[mesh.landmarks[f'pupil{side}']]
            assert 3 < vertices[start+32*5+8][2]-pupil[2] < 5
        # The lower lid is fuller on the older head and the corners recede.
        bag = old.parts[f'eye {side}']+32+24
        corner = old.landmarks[f'mouth{side}']
        assert old.vertices[bag][1] < young.vertices[bag][1]-1
        assert old.vertices[corner][1] > young.vertices[corner][1]+1


def test_child_has_a_shallow_socket_and_a_full_cheek():
    child = Shape(child=1)
    # Projection from the orbit to the brow and from the cheek to
    # the tip of the nose, in millimetres on the unscaled head.
    assert 0 < skin(child, 31, 128)[1]-skin(child, 31, 112)[1] < 4
    assert 12 < skin(child, 0, 82)[1]-skin(child, 40, 82)[1] < 18
    assert skin(child, 40, 63)[1] > skin(Shape(), 40, 63)[1]+3
    mesh = head(child)
    for side in (-1, 1):
        i = mesh.parts[f'eye {side}']+8
        assert mesh.vertices[i+32*4][1] < mesh.vertices[i][1]


def test_no_folds_across_the_face():
    for shape in [Shape(), Shape(child=1), Shape(feminine=1), Shape(age=1), Shape(weight=1),
                  Shape(feminine=1, breadth=-.32, cheek=.56, weight=.31, bridge=-.14),
                  Shape(age=.66, breadth=.44, bridge=.18, cheek=-.22, weight=.29)]:
        mesh = head(shape)
        for face in mesh.faces:
            points = [mesh.vertices[v] for v in face]
            if any(z < 36 or y > -40 for x, y, z in points):
                continue
            # The face is turned towards -Y. Check both triangles under
            # the brow, at the inner eye and on the underside of the nose.
            x, _, z = points[0]
            for (bx, _, bz), (cx, _, cz) in zip(points[1:], points[2:]):
                assert (bx-x)*(cz-z) > (cx-x)*(bz-z), (shape, face)


def test_swept_hair_has_no_free_points(monkeypatch):
    monkeypatch.syspath_prepend(Path(__file__).resolve().parents[1] / 'scripts' / 'people')
    from scripts.people.groom import hair
    for shape in [Shape(), Shape(feminine=1), Shape(weight=1, breadth=.55)]:
        mesh = hair(shape)
        start = mesh.parts['wisps']
        shell = [face for face in mesh.faces if max(face) < start]
        edges = Counter((a, b) for face in shell for a, b in zip(face, face[1:]+face[:1]))
        assert all(n == 1 and edges[b, a] == 1 for (a, b), n in edges.items())
        # Both sides of every loose lock meet the main sweep, including at the ends.
        for point in mesh.vertices[start:]:
            assert min(dist(point, q) for q in mesh.vertices[:start]) < 8
