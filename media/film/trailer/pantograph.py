"""The opening macro: the game's own X54 raises its pantograph, in Blender Cycles.

.venv/bin/python media/film/trailer/pantograph.py [--web web] [--width 960] [--from 0] [--to 448] [--step 1]

The same file runs inside Blender. Frames that exist are kept, so it can be stopped and resumed.
"""
import json
import math
from pathlib import Path
import sys

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
OUT = ROOT/'.local/trailer/pantograph'
FRAMES, BEAT = 448, 28
# The score's own marks: carbon meets the wire, then three sparks.
CONTACT, SPARKS = 224, [(224, 130), (294, 34), (364, 40), (420, 70)]
HEIGHTS = 60


def export(web):
    """The tram as a model, with the moving parts named and their poses listed."""
    from base64 import b64decode
    sys.path[:0] = [str(ROOT/'qa'), str(ROOT/'media/film')]
    from browser import serve, chromium
    from export import EXPORT
    from graphics import IMPORTS
    poses = """
 const collectors=[]
 tram.group.traverse(o=>{if(o.isMesh&&o.parent.name==='Collector')collectors.push(o)})
 const set=h=>tram.update({speed:0,doors:0,night:.75,wireHeight:h})
 const read=o=>Array.from(o.geometry.attributes.position.array)
 set(3.98)
 const low=collectors.map(read)
 set(5.5)
 const moving=collectors.filter((o,i)=>read(o).some((v,j)=>Math.abs(v-low[i][j])>1e-6))
 if(moving.length!==1)throw Error('Expected one moving collector')
 const arm=moving[0]
 arm.name='pantograph'
 window.poses=Array.from({length:HEIGHTS},(_,k)=>{set(3.98+1.52*k/(HEIGHTS-1));return read(arm)})
""".replace('HEIGHTS', str(HEIGHTS))
    marker = ' tram.group.traverse(o=>{\n   if(!o.isMesh)return'
    assert marker in EXPORT
    OUT.mkdir(parents=True, exist_ok=True)
    with serve(web) as url, chromium() as browser:
        page = browser.new_page()
        page.route('**/studio.html', lambda r: r.fulfill(content_type='text/html', body=IMPORTS))
        page.route('**/exporter.js', lambda r: r.fulfill(content_type='text/javascript',
                                                         path=ROOT/'node_modules/three/examples/jsm/exporters/GLTFExporter.js'))
        page.goto(url+'/studio.html')
        (OUT/'x54.glb').write_bytes(b64decode(page.evaluate(EXPORT.replace(marker, poses+marker))))
        (OUT/'poses.json').write_text(json.dumps(page.evaluate('window.poses')))


def ease(x):
    x = min(1, max(0, x))
    return x*x*(3-2*x)


def scene(width, metal=True):
    import bpy
    from mathutils import Vector
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.render.resolution_x, sc.render.resolution_y = width, width*9//16
    sc.render.image_settings.file_format = 'JPEG'
    sc.render.image_settings.quality = 96
    sc.render.use_persistent_data = True
    sc.render.threads_mode, sc.render.threads = 'FIXED', 5
    cy = sc.cycles
    cy.samples, cy.max_bounces, cy.sample_clamp_indirect, cy.seed = 24, 4, 3, 7
    cy.use_denoising = cy.use_adaptive_sampling = True
    cy.adaptive_threshold = .06
    sc.view_settings.view_transform = 'AgX'
    sc.view_settings.look = 'AgX - Medium High Contrast'
    if metal:
        prefs = bpy.context.preferences.addons['cycles'].preferences
        prefs.compute_device_type = 'METAL'
        prefs.refresh_devices()
        for device in prefs.devices:
            device.use = device.type == 'METAL'
        if any(d.use for d in prefs.devices):
            cy.device = 'GPU'
    world = sc.world = bpy.data.worlds.new('Blue hour')
    world.use_nodes = True
    sky = world.node_tree.nodes['Background']
    # A last strip of light behind the end of the street.
    tree = world.node_tree
    where, parts, ramp = (tree.nodes.new('ShaderNode'+n) for n in ('TexCoord', 'SeparateXYZ', 'ValToRGB'))
    tree.links.new(where.outputs['Generated'], parts.inputs[0])
    tree.links.new(parts.outputs['Z'], ramp.inputs[0])
    tree.links.new(ramp.outputs[0], sky.inputs['Color'])
    ramp.color_ramp.elements[0].color, ramp.color_ramp.elements[1].color = (.5, .2, .16, 1), (.03, .07, .2, 1)
    ramp.color_ramp.elements[1].position = .32
    sky.inputs['Strength'].default_value = .55

    bpy.ops.import_scene.gltf(filepath=str(OUT/'x54.glb'))
    for mat in bpy.data.materials:
        paint = mat.use_nodes and next((n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
        if not paint:
            continue
        key = mat.name.split('.')[0]
        paint.inputs['Coat Weight'].default_value = .5
        if key == 'paint':
            paint.inputs['Metallic'].default_value = .45
            paint.inputs['Roughness'].default_value = .3
        if key == 'glass':
            paint.inputs['Roughness'].default_value = .08

    def material(name, color, rough=.4, metal=0, emit=0):
        mat = bpy.data.materials.new(name)
        mat.use_nodes = True
        p = mat.node_tree.nodes['Principled BSDF']
        p.inputs['Base Color'].default_value = (*color, 1)
        p.inputs['Roughness'].default_value = rough
        p.inputs['Metallic'].default_value = metal
        p.inputs['Emission Color'].default_value = (*color, 1)
        p.inputs['Emission Strength'].default_value = emit
        return mat

    def box(xyz, size, mat):
        bpy.ops.mesh.primitive_cube_add(size=1, location=xyz)
        ob = bpy.context.object
        ob.dimensions = size
        ob.data.materials.append(mat)
        return ob

    def rod(a, b, r, mat, cuts=0):
        a, b = Vector(a), Vector(b)
        bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=(b-a).length, location=(a+b)/2, vertices=12)
        ob = bpy.context.object
        ob.rotation_euler = (b-a).to_track_quat('Z', 'Y').to_euler()
        ob.data.materials.append(mat)
        return ob

    def lamp(kind, xyz, power, color, size=.3, aim=None):
        data = bpy.data.lights.new('Lamp', kind)
        data.energy, data.color = power, color
        if kind == 'AREA':
            data.size = size
        else:
            data.shadow_soft_size = size
        ob = bpy.data.objects.new('Lamp', data)
        sc.collection.objects.link(ob)
        ob.location = xyz
        if aim:
            ob.rotation_euler = (Vector(aim)-Vector(xyz)).to_track_quat('-Z', 'Y').to_euler()
        return ob

    # The shoe that slides on the wire is the part that ends up highest.
    poses = json.loads((OUT/'poses.json').read_text())

    arm = bpy.data.objects['pantograph']
    # glTF may reorder vertices. Match each to its raised position on import.
    def points(row):
        return [(x, -z, y) for x, y, z in zip(row[::3], row[1::3], row[2::3])]
    raised = points(poses[-1])
    index = {tuple(round(v, 5) for v in point): i for i, point in enumerate(raised)}
    vertices = arm.data.vertices
    order = [index[tuple(round(v, 5) for v in vertex.co)] for vertex in vertices]

    def raise_to(up):
        pose = points(poses[round(up*(HEIGHTS-1))])
        for vertex, i in zip(vertices, order):
            vertex.co = pose[i]
        arm.data.update()

    highest = [arm.matrix_world @ Vector(p) for p in raised if p[2] > 5.49]
    shoe = sum(highest, Vector()) / len(highest)
    along, top = shoe.y, max(p.z for p in highest)
    print('SHOE', tuple(shoe), flush=True)

    # The current itself: a glow at a moving point on the contact wire.
    wire = material('Contact wire', (.62, .36, .2), .25, .9)
    nodes, links = wire.node_tree.nodes, wire.node_tree.links
    paint = nodes['Principled BSDF']
    place, split = nodes.new('ShaderNodeNewGeometry'), nodes.new('ShaderNodeSeparateXYZ')
    links.new(place.outputs['Position'], split.inputs[0])
    away, near = nodes.new('ShaderNodeMath'), nodes.new('ShaderNodeMath')
    away.operation, near.operation = 'SUBTRACT', 'ABSOLUTE'
    links.new(split.outputs['Y'], away.inputs[0])
    links.new(away.outputs[0], near.inputs[0])
    shape = nodes.new('ShaderNodeMapRange')
    links.new(near.outputs[0], shape.inputs['Value'])
    shape.inputs['From Min'].default_value, shape.inputs['From Max'].default_value = 0, 2.2
    shape.inputs['To Min'].default_value, shape.inputs['To Max'].default_value = 60, 0
    links.new(shape.outputs[0], paint.inputs['Emission Strength'])
    paint.inputs['Emission Color'].default_value = (.35, .68, 1, 1)
    front = away.inputs[1]

    steel, dark = material('Steel', (.3, .33, .36), .35, .9), material('Mast', (.03, .035, .04), .5, .5)
    rod((0, -260, top), (0, 60, top), .011, wire)
    rod((0, -260, top+1.25), (0, 60, top+1.25), .009, steel)
    masts = []
    for k in range(-10, 3):
        y = along-13+k*26
        rod((3.4, y, 0), (3.4, y, 8), .11, dark)
        rod((3.4, y, 7.2), (0, y, top+1.25), .035, dark)
        rod((3.4, y, 6), (.2, y, top+.1), .025, dark)
        for j in (6, 13, 20):
            rod((0, y+j, top), (0, y+j, top+1.25), .005, steel)
        masts.append(y)
    road = material('Wet road', (.012, .015, .02), .16, .2)
    box((0, -80, -.3), (60, 400, .5), road)
    # Street windows and lamps wait for the current to pass.
    wall = material('Walls', (.085, .078, .095), .8)
    waiting = []
    for k in range(-14, 3):
        for side in (-1, 1):
            y, high = along+k*18, 11+(k*7+side*3) % 8
            box((side*17, y, high/2), (10, 17.4, high), wall)
            glow = material('Window', (1, .5+.08*((k+side) % 3), .2+.09*((k+side) % 3)), .5, 0, 0)
            for level in range(1, int(high//3)):
                for w in range(5):
                    if (k*5+w*3+level*7+side) % 4:
                        box((side*11.98, y-6.4+w*3.2, level*3+.4), (.06, 1.3, 1.6), glow)
            waiting.append((y, glow.node_tree.nodes['Principled BSDF'].inputs['Emission Strength'], 1.1+.9*((k*3+side) % 3)))
    for y in masts:
        light = lamp('POINT', (0, y, 7.2), 0, (1, .82, .6), .12)
        globe = material('Lamp', (1, .85, .62), .3)
        bpy.ops.mesh.primitive_uv_sphere_add(radius=.17, location=(0, y, 7.1), segments=16, ring_count=8)
        bpy.context.object.data.materials.append(globe)
        waiting += [(y, light.data, 420), (y, globe.node_tree.nodes['Principled BSDF'].inputs['Emission Strength'], 22)]
    lamp('AREA', (-4, along+3, 7.4), 420, (.35, .55, 1), 2.4, (0, along, 4.4))
    lamp('AREA', (3.4, along-4, 5.2), 700, (1, .64, .36), 1, (0, along, 4.6))
    # A low fill for the underside, which has to read on a phone.
    lamp('AREA', (4.2, along+.5, 3.9), 260, (.6, .74, 1), 1.6, (0, along, 4.9))
    arc = lamp('POINT', (0, along, top-.04), 0, (.55, .75, 1), .05)

    hot = material('Spark', (1, .42, .1), .5, 0, 16)
    sparks = []
    for n, (start, count) in enumerate(SPARKS):
        for i in range(count):
            a, b = math.sin(i*12.9898+n*78.233)*43758.5453 % 1, math.sin(i*39.425+n*11.135)*24634.6345 % 1
            turn = 2*math.pi*a
            speed = 1+3.4*b
            bpy.ops.mesh.primitive_uv_sphere_add(radius=1, segments=6, ring_count=4)
            ob = bpy.context.object
            ob.data.materials.append(hot)
            ob.hide_render = True
            sparks.append((ob, start+int(6*b), Vector((math.cos(turn)*speed, math.sin(turn)*speed*1.3, 1.2+2.2*a)),
                           .45+.5*b, (i % 2*2-1)*.2))
    bpy.ops.object.camera_add()
    cam = sc.camera = bpy.context.object
    cam.data.dof.use_dof = True
    cam.data.dof.aperture_fstop = 2.2
    cam.data.clip_start = .03

    # (beat, eye, look, lens), measured from the shoe. A new list is a cut.
    takes = [
        (0, [(0, (-.75, 7.5, 3.95), (0, .4, 4), 28), (4, (-.95, 2.7, 4.1), (0, .2, 4.25), 35)]),
        (4, [(4, (2.5, -1.9, 3.75), (0, .5, 4.35), 42), (7, (1.9, -2.4, 4.4), (0, .2, 5), 46)]),
        (7, [(7, (.55, -1.15, 5.28), (0, 0, 5.4), 50), (10.4, (.95, -1.5, 5.12), (0, 0, 5.42), 42)]),
        (10.4, [(10.4, (-1.7, 3.2, 4.6), (0, -3, 5.4), 24), (13, (-.7, 1.2, 5.9), (0, -14, 5.5), 24)]),
        (13, [(13, (.5, -3, 5.95), (0, -30, 5.3), 26), (16, (1.6, -120, 9.5), (0, -200, 6), 20)]),
    ]

    def pose(frame):
        beat = frame/BEAT
        up = ease(beat/8)*.82+.18*ease((beat-6.6)/1.4)
        raise_to(up)
        # The current sets off at contact and gathers speed.
        run = max(0, beat-8)
        front.default_value = along-(1.2*run+.19*run**3.2) if run else 1e4
        for y, value, power in waiting:
            lit = run and ease((y-front.default_value)/6)
            if hasattr(value, 'energy'):
                value.energy = power*lit
            else:
                value.default_value = power*lit
        arc.data.energy = sum(130*math.exp(-(frame-s)/5) for s, _ in SPARKS if frame >= s)
        for ob, start, v, life, side in sparks:
            t = (frame-start)/60
            ob.hide_render = not 0 <= t < life
            if not ob.hide_render:
                now = Vector((v.x, v.y, v.z-9.8*t))
                ob.location = (side+v.x*t, along+v.y*t, top-.03+v.z*t-4.9*t*t)
                ob.rotation_euler = now.to_track_quat('Z', 'Y').to_euler()
                thin = .0045*(1-t/life)+.001
                ob.scale = (thin, thin, thin+now.length*.008)
        keys = next(k for at, k in reversed(takes) if beat >= at)
        (a, e0, l0, f0), (b, e1, l1, f1) = keys
        q = (beat-a)/(b-a)
        q = .7*q+.3*ease(q) if b < 16 else q**2.1
        eye, look = Vector(e0).lerp(Vector(e1), q), Vector(l0).lerp(Vector(l1), q)
        eye.y += along
        look.y += along
        cam.location = eye
        cam.rotation_euler = (look-eye).to_track_quat('-Z', 'Y').to_euler()
        cam.data.lens = f0+(f1-f0)*q
        cam.data.dof.focus_distance = (Vector((0, along, 5.3))-eye).length if b < 13 else (look-eye).length
    return sc, pose


def inside():
    import bpy
    width, first, last, step = map(int, sys.argv[sys.argv.index('--')+1:])
    folder = OUT/str(width)
    folder.mkdir(parents=True, exist_ok=True)
    sc, pose = scene(width)
    for frame in range(first, last, step):
        path = folder/f'{frame:04}.jpg'
        if path.exists():
            continue
        pose(frame)
        part = folder/f'{frame:04}.part.jpg'
        sc.render.filepath = str(part)
        bpy.ops.render.render(write_still=True)
        part.replace(path)


def main():
    import argparse
    import shutil
    import subprocess
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--web', type=Path, default=ROOT/'web')
    parser.add_argument('--width', type=int, default=960)
    parser.add_argument('--from', dest='first', type=int, default=0)
    parser.add_argument('--to', type=int, default=FRAMES)
    parser.add_argument('--step', type=int, default=1)
    parser.add_argument('--blender', default=shutil.which('blender') or '/Applications/Blender.app/Contents/MacOS/Blender')
    parser.add_argument('--fresh', action='store_true', help='export the tram again and drop old frames')
    args = parser.parse_args()
    folder = OUT/str(args.width)
    if args.fresh:
        shutil.rmtree(folder, ignore_errors=True)
    if args.fresh or not (OUT/'poses.json').exists():
        export(args.web.resolve())
    subprocess.run([args.blender, '-b', '--python-exit-code', '1', '-P', __file__, '--',
                    *map(str, (args.width, args.first, args.to, args.step))], check=True)
    if all((folder/f'{f:04}.jpg').exists() for f in range(FRAMES)):
        sys.path.insert(0, str(HERE))
        import shoot
        clips = shoot.OUT/str(args.width)/'shots'
        clips.mkdir(parents=True, exist_ok=True)
        shoot.encode(folder, clips/'pantograph.mp4')
        shoot.sheet(clips/'pantograph.mp4', clips/'pantograph.jpg', FRAMES//24)


if __name__ == '__main__':
    inside() if 'bpy' in sys.modules else main()
