"""Pack Blender rest positions, shape offsets and triangle winding for WebGPU.

Blender -b --factory-startup -t 2 -P scripts/people/pack.py -- web/people.mesh
"""
from bisect import bisect_left, bisect_right
from dataclasses import fields
from math import ceil
from pathlib import Path
from struct import pack
import json
import subprocess
import sys

import bpy

sys.path.insert(0, str(Path(__file__).parent))
from body import facing, hands, scarf, shoes, sweater, trousers
from groom import beanie, brows, hair
from sculpt import Shape, head, neck
from study import model


def xyz(v):
    return v.x, v.z, v.y


def source(make):
    name = make.__name__
    obj, mesh = model(name, make)
    data = obj.data
    data.calc_loop_triangles()
    poses = data.shape_keys.key_blocks
    groups = mesh.parts or {name: 0}
    indices = [v for tri in data.loop_triangles for v in reversed(tri.vertices)]
    points = [xyz(v.co) for v in data.vertices]
    keys = [[xyz(v.co-base.co) for v, base in zip(poses[key.name].data, data.vertices)]
            for key in fields(Shape)]
    return name, points, keys, indices, groups


def reduce_input(name, points, keys, indices, groups):
    locks = [0]*len(points)
    for group, start in groups.items():
        end = min((v for v in groups.values() if v > start), default=len(points))
        for i in range(start, end):
            x, h, back = points[i]
            # Preserve the openings of both eyes and the small changes
            # in relief under the nose and around the mouth.
            local = i-start
            if (group.startswith(('eye', 'globe', 'lace'))
                    or group == 'skin' and back < -60 and abs(x) < 27 and 39 < h < 87
                    or group == 'skin' and back < -60 and abs(x) < 35 and 140 < h < 161
                    or group == 'skin' and back < -34 and 44 < abs(x) < 63 and 66 < h < 91
                    or group == 'knit' and local//40 in (2, 4, 6)
                    or group.startswith('shoe') and local//18 in (0, 4, 6)
                    or group == 'fringe' or group == 'end' and (local-1)//16 in (0, 1, 2, 3, 4, 5)
                    or group.startswith('front') and local % 10 in (3, 4, 5, 6)):
                locks[i] = 1
    return dict(name=name, positions=[x for point in points for x in point], indices=indices,
                locks=locks, shape=[x for a, b in zip(keys[0], keys[2]) for x in (*a, *b)])


def encode(name, points, keys, triangles, groups):
    part = bytearray()

    def label(text):
        encoded = text.encode('ascii')
        part.extend(pack('<B', len(encoded))+encoded)

    keep = sorted(set(triangles))
    new = {old: i for i, old in enumerate(keep)}
    label(name)
    part.extend(pack('<HHH', len(keep), len(triangles)//3, len(groups)))
    for group, start in groups.items():
        label(group)
        part.extend(pack('<H', bisect_left(keep, start)))
    # Vertex ordinals within the original ring set the skin weights and trim.
    starts = list(groups.values())
    for i in keep:
        part.extend(pack('<H', i-starts[bisect_right(starts, i)-1]))
    for i in keep:
        part.extend(pack('<hhh', *(round(c*16) for c in points[i])))
    for field, pose in zip(fields(Shape), keys):
        delta = [c for i in keep for c in pose[i]]
        extent = ceil(max(map(abs, delta)))
        if extent > 255:
            raise ValueError(f'{name} {field.name} offset {extent}')
        part.extend(pack('<B', extent))
        if extent:
            part.extend(pack(f'<{len(delta)}b', *(round(v*127/extent) for v in delta)))
    part.extend(pack(f'<{len(triangles)}H', *(new[i] for i in triangles)))
    print('Packed', name, len(keep), 'points', len(triangles)//3, 'triangles')
    return part


if __name__ == '__main__':
    bpy.ops.wm.read_factory_settings(use_empty=True)
    out = Path(sys.argv[sys.argv.index('--')+1])
    payload = bytearray(b'RAT3')
    parts = [source(make) for make in [head, neck, brows, hair, beanie, sweater, facing, trousers, hands, shoes, scarf]]
    reduced = json.loads(subprocess.check_output(
        ['node', str(Path(__file__).with_name('reduce.mjs'))],
        input=json.dumps([reduce_input(*part) for part in parts]).encode()))
    for name, points, keys, triangles, groups in parts:
        payload.extend(encode(name, points, keys, reduced.get(name, triangles), groups))
    out.write_bytes(payload)
    print(out, len(payload), 'bytes')
