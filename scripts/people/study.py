"""Render the actual triangles, without textures or subdivision.

Blender -b --factory-startup -t 2 -P scripts/people/study.py -- .local/clay
"""
import argparse
from dataclasses import fields
import json
from pathlib import Path
import sys
import math

import bpy
from mathutils import Vector
from bpy_extras.object_utils import world_to_camera_view

sys.path.insert(0, str(Path(__file__).parent))
from sculpt import Shape, head, neck


def model(name, make):
    rest = make(Shape())
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(rest.vertices, [], rest.faces)
    assert not mesh.validate(), name
    mesh.update()
    mesh.shade_smooth()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.shape_key_add(name='Basis')
    for key in fields(Shape):
        shape = make(Shape(**{key.name: 1}))
        assert shape.faces == rest.faces
        block = obj.shape_key_add(name=key.name, from_mix=False)
        block.slider_min = -1
        for pt, xyz in zip(block.data, shape.vertices):
            pt.co = xyz
    print(name, len(mesh.vertices), 'points', sum(len(p.vertices)-2 for p in mesh.polygons), 'triangles')
    return obj, rest


def light(name, location, size, power):
    data = bpy.data.lights.new(name, 'AREA')
    data.energy = power
    data.shape = 'DISK'
    data.size = size
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    obj.location = location
    obj.rotation_euler = (-Vector(location)).to_track_quat('-Z', 'Y').to_euler()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('out', type=Path)
    parser.add_argument('--size', type=int, default=312)
    parser.add_argument('--samples', type=int, default=4)
    args = parser.parse_args(sys.argv[sys.argv.index('--')+1:])
    args.out.mkdir(exist_ok=True, parents=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = args.samples
    scene.cycles.max_bounces = 2
    scene.view_settings.exposure = -.94
    scene.cycles.use_denoising = True
    scene.render.resolution_percentage = 100
    scene.render.resolution_x = args.size*3
    scene.render.resolution_y = args.size*2
    world = bpy.data.worlds.new('Studio')
    world.color = (.19, .19, .19)
    scene.world = world
    light('Window', (-1810, -2250, 1830), 1450, 121000000)
    light('Fill', (1570, -1490, 180), 1680, 12500000)
    light('Edge', (970, 1400, 1490), 1500, 98000000)
    camera = bpy.data.cameras.new('Elevation')
    camera.type = 'ORTHO'
    camera.ortho_scale = 3*390
    camera.clip_end = 4500
    camera.clip_start = 1
    scene.camera = bpy.data.objects.new('Camera', camera)
    bpy.context.collection.objects.link(scene.camera)
    scene.camera.location = (0, -2000, 0)
    scene.camera.rotation_euler = (math.pi/2, 0, 0)
    clay = bpy.data.materials.new('Clay')
    clay.diffuse_color = (.5, .5, .5, 1)
    clay.roughness = .72
    projections = {}
    for j, (name, keys) in enumerate([
        ('Woman', Shape(feminine=1, cheek=.28, bridge=-.08, weight=.23)),
        ('Man', Shape(age=.37, breadth=.26, bridge=.28, weight=.25))
    ]):
        for make in [neck, head]:
            obj, rest = model(name+make.__name__, make)
            obj.data.materials.append(clay)
            for key in fields(Shape):
                obj.data.shape_keys.key_blocks[key.name].value = getattr(keys, key.name)
            for i, angle in enumerate([0, -38, -90]):
                view = obj if i == 0 else obj.copy()
                if i:
                    bpy.context.collection.objects.link(view)
                view.rotation_euler.z = math.radians(angle)
                view.location = ((i-1)*390, (0.5-j)*300, (0.5-j)*390-52)
        bpy.context.view_layer.update()
        model_view = obj.evaluated_get(bpy.context.evaluated_depsgraph_get())
        projections[name] = {}
        for label, index in rest.landmarks.items():
            v = model_view.matrix_world @ model_view.data.vertices[index].co
            u, v, _ = world_to_camera_view(scene, scene.camera, v)
            projections[name][label] = (u*scene.render.resolution_x, (1-v)*scene.render.resolution_y)
    (args.out/'landmarks.json').write_text(json.dumps(projections))
    scene.render.filepath = str((args.out/'study.png').resolve())
    bpy.ops.render.render(write_still=True)


if __name__ == '__main__':
    main()
