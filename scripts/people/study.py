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
from groom import hair, brows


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


def eye_material(centre, colour):
    eye = bpy.data.materials.new('Iris')
    eye.use_nodes = True
    nodes = eye.node_tree.nodes
    connect = eye.node_tree.links.new
    uv = nodes.new('ShaderNodeTexCoord')
    delta = nodes.new('ShaderNodeVectorMath')
    delta.operation = 'SUBTRACT'
    connect(uv.outputs['Object'], delta.inputs[0])
    delta.inputs[1].default_value = centre
    axes = nodes.new('ShaderNodeVectorMath')
    axes.operation = 'MULTIPLY'
    connect(delta.outputs[0], axes.inputs[0])
    axes.inputs[1].default_value = (.095, 0, .096)
    radius = nodes.new('ShaderNodeVectorMath')
    radius.operation = 'LENGTH'
    connect(axes.outputs[0], radius.inputs[0])
    pigment = nodes.new('ShaderNodeValToRGB')
    connect(radius.outputs['Value'], pigment.inputs[0])
    ramp = pigment.color_ramp.elements
    ramp[0].color = (.003, .003, .003, 1)
    ramp[1].color = (.35, .34, .325, 1)
    for r, rgb in [(.25, (.004, .004, .004)), (.3, colour), (.49, colour),
                   (.56, (.018, .016, .014)), (.63, (.295, .286, .27))]:
        ramp.new(r).color = (*rgb, 1)
    shader = nodes.get('Principled BSDF')
    shader.inputs['Roughness'].default_value = .31
    # A gentle falloff immediately under the upper lid.
    split = nodes.new('ShaderNodeSeparateXYZ')
    connect(delta.outputs[0], split.inputs[0])
    shade = nodes.new('ShaderNodeMapRange')
    connect(split.outputs['Z'], shade.inputs['Value'])
    for key, value in [('From Min', 0), ('From Max', 5), ('To Min', 1), ('To Max', .35)]:
        shade.inputs[key].default_value = value
    light = nodes.new('ShaderNodeVectorMath')
    light.operation = 'SCALE'
    connect(pigment.outputs['Color'], light.inputs[0])
    connect(shade.outputs[0], light.inputs['Scale'])
    connect(light.outputs[0], shader.inputs['Base Color'])
    return eye


def colour_eyes(obj, rest, evaluated, keys):
    for side in (-1, 1):
        centre = evaluated.vertices[rest.landmarks[f'pupil{side}']].co.copy()
        centre.x -= .8*side
        centre.z += .75
        colour = (.055, .106, .119) if keys.feminine else (.093, .052, .023)
        eye = eye_material(centre, colour)
        index = len(obj.data.materials)
        obj.data.materials.append(eye)
        for face in rest.sclera[side]:
            obj.data.polygons[face].material_index = index


def darken_roots(obj, evaluated, rest, keys):
    # The scalp can show between cards, especially where the hair parts.
    # A short layer of hair lies underneath the longer locks.
    roots = bpy.data.materials.new('Roots')
    roots.use_nodes = True
    shader = roots.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value = (.041, .023, .014, 1) if keys.feminine else (.053, .049, .045, 1)
    shader.inputs['Roughness'].default_value = .79
    index = len(obj.data.materials)
    obj.data.materials.append(roots)
    for face in evaluated.polygons:
        if max(face.vertices) >= rest.parts['eye -1']:
            continue
        x, y, z = face.center
        if z > 186 or z > 147 and y > -25 or z > 101 and y > 32:
            obj.data.polygons[face.index].material_index = index


def colour_hair(obj, keys, brow):
    base = (.085, .047, .027) if keys.feminine else (.116, .106, .095)
    obj.data.materials.clear()
    for shade in [.77, .89, 1, 1.17, 1.34]:
        mat = bpy.data.materials.new('Hair')
        mat.use_nodes = True
        shader = mat.node_tree.nodes.get('Principled BSDF')
        shader.inputs['Base Color'].default_value = (*(c*shade for c in base), 1)
        shader.inputs['Roughness'].default_value = .64
        obj.data.materials.append(mat)
    if not brow:
        for i, face in enumerate(obj.data.polygons):
            face.material_index = (i//16*19+i//48) % 5


def check_nose(mesh):
    mesh.calc_loop_triangles()
    nose = [t for t in mesh.loop_triangles if abs(t.center.x)<22 and t.center.y < -70 and 66<t.center.z<91]
    print('Nose', len(nose), 'triangles, min area', min(t.area for t in nose), 'reversed', sum(t.normal.y>=0 for t in nose))
    assert all(t.normal.y<0 and t.area>.4 for t in nose)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('out', type=Path)
    parser.add_argument('--size', type=int, default=312)
    parser.add_argument('--samples', type=int, default=4)
    parser.add_argument('--groom', action='store_true')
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
    light('Window', (-2420, -1940, 1240), 2270, 154000000)
    light('Fill', (1570, -1490, 280), 1800, 14600000)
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
        ('Woman', Shape(feminine=1, cheek=.56, breadth=-.32, bridge=-.14, weight=.31)),
        ('Man', Shape(age=.66, breadth=.44, bridge=.18, cheek=-.22, weight=.29))
    ]):
        for make in ([neck, hair, brows, head] if args.groom else [neck, head]):
            obj, rest = model(name+make.__name__, make)
            obj.data.materials.append(clay)
            if make in (hair, brows):
                colour_hair(obj, keys, make is brows)
            for key in fields(Shape):
                obj.data.shape_keys.key_blocks[key.name].value = getattr(keys, key.name)
            for i, angle in enumerate([0, -38, -90]):
                view = obj if i == 0 else obj.copy()
                if i:
                    bpy.context.collection.objects.link(view)
                view.rotation_euler.z = math.radians(angle)
                view.location = ((i-1)*390, (0.5-j)*300, (0.5-j)*390-65)
        bpy.context.view_layer.update()
        model_view = obj.evaluated_get(bpy.context.evaluated_depsgraph_get())
        check_nose(model_view.data)
        if args.groom:
            colour_eyes(obj, rest, model_view.data, keys)
            darken_roots(obj, model_view.data, rest, keys)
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
