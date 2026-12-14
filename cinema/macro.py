"""A short physical-lighting insert with the game's own X54, in Blender Cycles."""
import math
from pathlib import Path
import sys
import bpy
from mathutils import Vector

OUT = Path(__file__).resolve().parents[1] / '.local/dev/film'
frames=OUT / 'frames' / 'depot'
frames.mkdir(exist_ok=True,parents=True)
args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
proof='--proof' in args
bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene
sc.render.engine='CYCLES'
sc.render.resolution_x=1920
sc.render.resolution_y=1080
sc.render.resolution_percentage=42 if proof else 100
sc.render.fps=24
sc.render.image_settings.file_format='JPEG'
sc.render.image_settings.quality=98
sc.render.use_persistent_data=True
sc.render.use_file_extension=True
sc.render.threads_mode='FIXED'
sc.render.threads=6
sc.cycles.samples=6 if proof else 12
sc.cycles.max_bounces=4
sc.cycles.transparent_max_bounces=4
sc.cycles.sample_clamp_indirect=3
sc.cycles.use_denoising=True
sc.cycles.use_adaptive_sampling=True
sc.cycles.adaptive_threshold=.09
sc.cycles.seed=112
sc.view_settings.view_transform='AgX'
sc.view_settings.look='AgX - Medium High Contrast'
sc.view_settings.exposure=-.25
if '--metal' in args:
    prefs=bpy.context.preferences.addons['cycles'].preferences
    prefs.compute_device_type='METAL'
    prefs.refresh_devices()
    for device in prefs.devices:
        device.use=device.type=='METAL'
    if any(d.use for d in prefs.devices):
        sc.cycles.device='GPU'

sc.world=bpy.data.worlds.new('Before sunrise')
sc.world.use_nodes=True
sky=sc.world.node_tree.nodes.get('Background')
sky.inputs['Color'].default_value=(.105,.195,.34,1)
sky.inputs['Strength'].default_value=.29
bpy.ops.import_scene.gltf(filepath=str(OUT/'x54.glb'))
# Turn the exported train around so the warm leading lamps face our camera.
for root in tuple(sc.objects):
    if root.parent is None:
        root.rotation_mode='XYZ'
        root.rotation_euler.z+=math.pi
head=[]
for mat in bpy.data.materials:
    if not mat.use_nodes:continue
    paint=next((x for x in mat.node_tree.nodes if x.type=='BSDF_PRINCIPLED'),None)
    if not paint:continue
    key=mat.name.split('.')[0]
    paint.inputs['Coat Weight'].default_value=.55
    paint.inputs['Coat Roughness'].default_value=.17
    if key=='glass':
        paint.inputs['Alpha'].default_value=.64
        paint.inputs['Metallic'].default_value=.62
        paint.inputs['Roughness'].default_value=.075
    if key=='paint':
        paint.inputs['Metallic'].default_value=.27
        paint.inputs['Roughness'].default_value=.285
    if key in ['head','glow','tail','print']:
        socket=paint.inputs['Emission Color']
        color=paint.inputs['Base Color']
        if color.is_linked:mat.node_tree.links.new(color.links[0].from_socket,socket)
        else:socket.default_value=color.default_value
        strength=paint.inputs['Emission Strength']
        strength.default_value={'glow':2.1,'tail':3.5,'head':.012,'print':1.2}[key]
        if key=='head':head.append(strength)

def box(name,xyz,size,color,rough=.32,metal=0,emit=0):
    bpy.ops.mesh.primitive_cube_add(size=1,location=xyz)
    ob=bpy.context.object
    ob.dimensions=size
    mat=bpy.data.materials.new(name)
    mat.use_nodes=True
    p=mat.node_tree.nodes.get('Principled BSDF')
    p.inputs['Base Color'].default_value=(*color,1)
    p.inputs['Metallic'].default_value=metal
    p.inputs['Roughness'].default_value=rough
    if emit:
        p.inputs['Emission Strength'].default_value=emit
        p.inputs['Emission Color'].default_value=(*color,1)
    ob.data.materials.append(mat)
    return ob

def area(xyz,aim,power,color,size,height):
    light=bpy.data.lights.new('Depot strip','AREA')
    light.energy=power
    light.color=color
    light.shape='RECTANGLE'
    light.size=size
    light.size_y=height
    ob=bpy.data.objects.new(light.name,light)
    sc.collection.objects.link(ob)
    ob.location=xyz
    ob.rotation_euler=(Vector(aim)-Vector(xyz)).to_track_quat('-Z','Y').to_euler()
    return light

# glTF +Z is Blender -Y. The leading nose lies 17 m down the depot road.
box('Polished concrete',(0,0,-.17),(55,68,.22),(.027,.039,.05),.161,.32)
for sign in (-1,1):
    box('Rail',(sign*.535,0,-.023),(.071,68,.046),(.5,.53,.57),.22,.93)
    for i in range(-10,6):
        y=i*4+10
        box('Pillar',(sign*4.8,y,3.8),(.28,.28,7.6),(.07,.10,.15),.47,.38)
        box('Daylight',(sign*5.7,y,3.9),(.03,.16,7.3),(.48,.72,1),.18,0,3.7)
        box('Tube',(sign*2.9,y,5.8),(.07,3.25,.04),(1,.72,.44),.17,0,6.6)
area((-2.8,-19,4.4),(0,-16,1.9),480,(.38,.68,1),.42,5.8)
area((4.3,-13.6,3.7),(1,-16,1.4),650,(1,.57,.24),.32,5.5)
area((.54,-19.9,5),(0,-16,1.9),310,(.74,.88,1),4.3,.24)
area((3.3,-20,1.7),(0,-16,1),62,(.26,.56,.88),.14,3.3)
area((-2,2,4.7),(0,0,2),580,(1,.62,.34),4.5,2)
beams=[area((sign*.94,-16.92,.84),(sign*1.1,-21,-.35),0,(1,.94,.78),.245,.09) for sign in (-1,1)]
bpy.ops.object.camera_add()
cam=sc.camera=bpy.context.object
cam.data.dof.use_dof=True
cam.data.dof.aperture_fstop=2.6
cam.data.dof.aperture_blades=8
cam.data.lens=60.
cam.data.clip_start=.035

def smooth(x):
    x=min(1,max(0,x))
    return x*x*(3-2*x)

def render(frame):
    q=frame/95.
    u=.54*q+.46*smooth(q)
    cam.location=(1.87+1.52*u,-18.48-2.85*u,.705+.66*u)
    look=Vector((.885-.48*u,-16.63+.27*u,.88+.57*u))
    cam.rotation_euler=(look-cam.location).to_track_quat('-Z','Y').to_euler()
    cam.data.dof.focus_distance=(look-cam.location).length-.18+.32*smooth(q)
    strength=smooth((q-.135)/.06)
    for beam in beams:beam.energy=50*strength
    for p in head:p.default_value=.019+42*strength
    sc.render.filepath=str(frames/(('front' if proof else '')+'%04d.jpg'%frame))
    bpy.ops.render.render(write_still=True)

for frame in ([0,40,95] if proof else range(96)):
    render(frame)
