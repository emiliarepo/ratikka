"""Pack Blender rest positions, shape offsets and triangle winding for WebGPU.

Blender -b --factory-startup -t 2 -P scripts/people/pack.py -- web/people.mesh
"""
from dataclasses import fields
from math import ceil
from pathlib import Path
from struct import pack
import sys

import bpy

sys.path.insert(0, str(Path(__file__).parent))
from body import facing, hands, scarf, shoes, sweater, trousers
from groom import beanie, brows, hair
from sculpt import Shape, head, neck
from study import model


def xyz(v):
    return v.x, v.z, v.y


def encode(make):
    obj, mesh = model(make.__name__, make)
    data = obj.data
    data.calc_loop_triangles()
    poses = obj.data.shape_keys.key_blocks
    part = bytearray()

    def label(name):
        encoded = name.encode('ascii')
        part.extend(pack('<B', len(encoded))+encoded)

    label(make.__name__)
    marks = mesh.parts or {make.__name__: 0}
    part.extend(pack('<HHH', len(data.vertices), len(data.loop_triangles), len(marks)))
    for key, start in marks.items():
        label(key)
        part.extend(pack('<H', start))
    for v in data.vertices:
        part.extend(pack('<hhh', *(round(c*16) for c in xyz(v.co))))
    for field in fields(Shape):
        delta = [c for point, base in zip(poses[field.name].data, data.vertices)
                 for c in xyz(point.co-base.co)]
        largest = max(map(abs, delta))
        extent = ceil(largest)
        if extent > 255:
            raise ValueError(f'{make.__name__} {field.name} offset {largest}')
        part.extend(pack('<B', extent))
        if extent:
            part.extend(pack(f'<{len(delta)}b', *(round(v*127/extent) for v in delta)))
    for triangle in data.loop_triangles:
        a, b, c = triangle.vertices
        part.extend(pack('<HHH', a, c, b))
    return part


if __name__ == '__main__':
    bpy.ops.wm.read_factory_settings(use_empty=True)
    out = Path(sys.argv[sys.argv.index('--')+1])
    payload = bytearray(b'RAT2')
    for make in [head, neck, brows, hair, beanie, sweater, facing, trousers, hands, shoes, scarf]:
        payload.extend(encode(make))
    out.write_bytes(payload)
    print(out, len(payload), 'bytes')
