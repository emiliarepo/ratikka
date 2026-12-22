"""Line 12 RC v1 coastal triage. All reports and photographic derivatives stay local."""
import base64
import csv
import gzip
import hashlib
import json
from pathlib import Path
import subprocess
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage as nd
import shapely as sh
from affine import Affine
from rasterio.features import rasterize, shapes

ROOT = Path(__file__).resolve().parents[3]
SRC = ROOT/'.local/sources'
A = SRC/'aerial'
OUT = ROOT/'.local/coastcheck'
OUT.mkdir(exist_ok=True, parents=True)
WEB = (Path(sys.argv[1]) if len(sys.argv)>1 else ROOT/'web').resolve()
CITY = WEB/'city'
sys.dont_write_bytecode = True
sys.path.insert(0,str(WEB.parent))
from compiler.geo import osm, registry
from palosaari import candidate
from compiler.layout import bridge_poly, main_surface, ROAD_WIDTH, PATH_WIDTH

hashes = {}
def checked(path):
    data = path.read_bytes()
    hashes[str(path)] = hashlib.sha256(data).hexdigest()
    return data

def rc(name):
    obj = json.loads(gzip.decompress(checked(CITY/(name+'.rc'))))
    assert obj['version']==1
    return obj

def write(name, rows):
    with (OUT/name).open('w',newline='') as f:
        writer = csv.DictWriter(f,fieldnames=list(dict.fromkeys(k for row in rows for k in row)))
        writer.writeheader()
        writer.writerows(rows)

def location(x,z):
    return dict(x=round(x,2),z=round(z,2),E=round(e+x,2),N=round(n-z,2),
                tile=f'{int(x//T)}_{int(z//T)}')

meta = json.loads(checked(CITY/'city.json'))
e,n = meta['origin']
T = meta['tileSize']
photo = json.loads(checked(A/'manifest.json'))
assert meta['version']==1 and meta['crs']==photo['crs']=='EPSG:3879' and photo['side_m']==T==192
paths = rc('paths')
routes = [sh.LineString(np.array(paths['routes'][key]['points'])[:,[0,2]]) for key in ('12-0','12-1')]
corridor = sh.union_all([r.simplify(.2).buffer(430) for r in routes])
decks = sh.union_all([bridge_poly(b) for b in paths['bridges']] +
                     [sh.Polygon(c['outline']).buffer(0) for c in paths['crossings']])
files = {Path(t['file']).stem:t for t in photo['tiles']}
extent = sh.union_all([sh.box(a-e,n-d,c-e,n-b) for a,b,c,d in (t['bbox'] for t in files.values())])
area = corridor.union(extent)
x0,z0,x1,z1 = [int(v//T)*T for v in area.bounds]
shape = z1-z0+T,x1-x0+T
transform = Affine.translation(x0,z0)
wet = np.ones(shape,bool)
cm = np.full(shape,-160,dtype='i2')
mat = np.zeros(shape,np.uint8)
seen = np.zeros(shape,bool)
rgb = np.zeros((*shape,3),np.uint8)
buildings, runs = [],[]
for key in sorted(set(meta['cells'])|set(files)):
    i,k = map(int,key.split('_'))
    x,z = i*T,k*T
    if not area.intersects(sh.box(x,z,x+T,z+T)) or not (x0<=x<=x1 and z0<=z<=z1):
        continue
    sl = np.s_[z-z0:z-z0+T,x-x0:x-x0+T]
    if key in files:
        t = files[key]
        assert t['bbox']==[e+x,n-z-T,e+x+T,n-z]
        path = A/t['file']
        checked(path)
        if hashes[str(path)]!=t['sha256']:
            raise ValueError(f'Changed aerial {key}')
        with Image.open(path) as im:
            rgb[sl] = im.resize((T,T),Image.Resampling.BOX)
        seen[sl] = True
    if key not in meta['cells']:
        continue  # Ground.surface treats absent RC cells as water
    tile = rc('tiles/'+key)
    assert (tile['i'],tile['k'])==(i,k)
    h = np.frombuffer(base64.b64decode(tile['h']),'<i2').reshape(T+1,T+1)
    cm[sl] = h[:-1,:-1]
    f = tile['factor']
    g = np.frombuffer(base64.b64decode(tile['ground']),'u1').reshape(T*f+2,T*f+2)
    mat[sl] = g[1+f//2:-1:f,1+f//2:-1:f]
    wet[sl] = (nd.uniform_filter(h.astype(float),2,origin=-1)[:-1,:-1] < (meta['sea']+.048)*100)|(mat[sl]==255)
    for b in tile['buildings']:
        geom = sh.union_all([sh.Polygon(a,holes).buffer(0) for a,*holes in b['rings']])
        buildings.append((b,geom))
    for kind in ('roads','paths'):
        for ident,pts in tile[kind]:
            runs.append((kind,ident,sh.LineString(np.array(pts)[:,[0,2]]),min(p[1] for p in pts)))

def burn(g):
    return rasterize([(g,1)],out_shape=shape,transform=transform).astype(bool)

inside = burn(area)
covered = burn(decks.buffer(.6))
sea = wet & inside & ~covered
# Broad, smooth, coloured open water. Shadows, floating objects and wave crests
# make brightness an asymmetric indicator. Never export this as a shore polygon.
r,g,b = rgb.astype('i2').transpose(2,0,1)
smooth = nd.maximum_filter(g,3)-nd.minimum_filter(g,3)<10
blue = (g>=40)&(g<=96)&(g-r>=-2)&(g-r<=19)&(g-b>=-5)&(g-b<=12)&smooth&seen
blue = nd.binary_propagation(blue & nd.binary_erosion(sea,iterations=3),mask=blue)
bright = (g>110)&seen
paint = np.isin(mat,[6,7,8,9,10,11,13,18,22])
candidates = []
def regions(kind,mask,minimum):
    labels,count = nd.label(mask,np.ones((3,3)))
    for i,sl in enumerate(nd.find_objects(labels),1):
        zz,xx = np.where(labels[sl]==i)
        if len(xx)<minimum:
            continue
        xx += sl[1].start
        zz += sl[0].start
        j = np.argmin((xx-xx.mean())**2+(zz-zz.mean())**2)
        x,z = xx[j]+x0+.5,zz[j]+z0+.5
        candidates.append(dict(kind=kind,area_m2=len(xx),**location(x,z),
            painted=int(paint[zz,xx].sum()),photo_water=int(blue[zz,xx].sum()),
            near_m=round(min(route.distance(sh.Point(x,z)) for route in routes),1)))
regions('bright over RC sea',bright & sea,12)
regions('photo water on RC land',blue & ~wet & ~covered,8)
regions('street paint under sea',sea & paint,5)
write('clusters.csv',sorted(candidates,key=lambda row:-row['area_m2']))

def polygons(mask):
    return sh.union_all([sh.geometry.shape(obj) for obj,v in shapes(mask.astype('u1'),mask=mask,transform=transform)])
water = polygons(sea)
sh.prepare(water)
hits = []
def check(kind,ident,geom,label,unit):
    if not water.intersects(geom):
        return
    cut = geom.intersection(water)
    amount = getattr(cut,unit)
    if amount<(.75 if unit=='length' else 2):
        return
    p = max(sh.get_parts(cut),key=lambda part:getattr(part,unit)).representative_point()
    hits.append(dict(layer=kind,id=ident,name=label,unit=unit,wet=round(amount,2),
        total=round(getattr(geom,unit),2),**location(p.x,p.y),
        near_m=round(min(route.distance(p) for route in routes),1),photo=extent.covers(p)))

for bld,geom in buildings:
    check('RC building',bld['id'],geom,bld.get('address'),'area')
for kind,ident,geom,y in runs:
    check('RC '+kind,ident,geom,f'min y {y}','length')
for name in ['osm/features.jsonl','helsinki/normalized/streets.geojson','helsinki/normalized/water.geojson']:
    path = SRC/name
    assert path.samefile(WEB.parent/'.local/sources'/name)
    checked(path)
ways,_ = osm()
streets = registry('streets')
# Quantify the dry minimum-height shelf left by a sea-valued elevation model.
zones = []
for ident in ['w1113132955','w1113132956','w1334554401','w122522041','w480191028']:
    way = ways.by_id[ident]
    assert way.g.is_ring
    zone = sh.Polygon(way.g).buffer(0)
    mask = burn(zone) & inside
    dry = mask & ~wet & ~covered
    zones.append(dict(id=ident,name=way.get('name',way.get('man_made')),area=int(mask.sum()),
        dry=int(dry.sum()),low=int((dry & (cm==34)).sum()),soil=int((dry & (mat==15)).sum()),
        water=int((mask & sea).sum()),deck=int((mask & covered).sum())))
write('zones.csv',zones)
# Evaluate the OSM/municipal disagreement independently against the photo.
try:
    _,proposed = candidate(registry('water').by_id['w0'].g,ways)
except ValueError as exc:
    print('Skipping source-sensitive proposal:',exc)
else:
    patch = burn(proposed) & ~wet & ~covered
    print('Palosaari non-deck dry / photo-water / 34 cm / painted / buildings',
          patch.sum(),(patch & blue).sum(),(patch & (cm==34)).sum(),(patch & paint).sum(),
          [b['id'] for b,geom in buildings if proposed.intersects(geom)])
for way in ways.near(area):
    tag = way.get('highway','')
    if main_surface(way) and tag.removesuffix('_link') in (ROAD_WIDTH|PATH_WIDTH) and way.get('area')!='yes':
        check(tag,way.id,way.g,way.get('name',''),'length')
for s in streets.near(area):
    if s.get('paatyyppi') in ('Ajorata','Kevyt liikenne'):
        check(s.get('paatyyppi'),s.id,s.g.buffer(0),s.get('alueen_nimi'),'area')
write('hits.csv',sorted(hits,key=lambda row:-row['wet']))
command = ['node',Path(__file__).with_name('joins.mjs'),WEB]
joins = json.loads(subprocess.check_output(command))
trial = json.loads(subprocess.check_output(command+['--trial']))
write('trial.csv',trial)
linework = {}
for row in hits:
    if row['id'] not in ways.by_id:
        continue
    line = ways.by_id[row['id']].g
    stations = np.linspace(0,line.length,1+int(np.ceil(line.length/.1)))
    linework[row['id']] = sh.get_coordinates(sh.line_interpolate_point(line,stations)).tolist()
# Follow every secondary member onto immediately connected, on-grade
# continuations of the same travel mode. Probe both directions at each joint.
continuations = {}
for crossing in paths['crossings']:
    for ident in crossing['members']:
        way = ways.by_id[ident]
        line = way.g
        linework[ident] = sh.get_coordinates(sh.line_interpolate_point(
            line,np.linspace(0,line.length,1+int(np.ceil(line.length/.1))))).tolist()
        for index in (0,-1):
            p = sh.Point(line.coords[index])
            for other in ways.near(p,.01):
                if (not main_surface(other) or not way.get('highway') or
                    other.get('highway')!=way.get('highway') or other.get('area')=='yes'):
                    continue
                ends = [i for i in [0,-1] if sh.Point(other.g.coords[i]).distance(p)<.01]
                if not ends:
                    continue
                def outward(g,i):
                    d = np.linspace(0,min(6,g.length),1+int(np.ceil(min(6,g.length)/.1)))
                    return sh.get_coordinates(sh.line_interpolate_point(g,d if i==0 else g.length-d))
                points = np.vstack([outward(line,index)[::-1],outward(other.g,ends[0])[1:]])
                key = '/'.join([crossing['way'],ident,other.id,str(index)])
                continuations[key] = points.tolist()
connections = json.loads(subprocess.check_output(command+['--walk'],input=json.dumps(continuations).encode()))
write('connections.csv',[{**r,**location(r['x'],r['z'])} for r in connections])
samples = json.loads(subprocess.check_output(command+['--lines'],input=json.dumps(linework).encode()))
write('samples.csv',samples)
write('joins.csv',[{**r,**location(r['x'],r['z'])} for r in joins])
summary = dict(aerial=len(files),dates=photo['capture'],crossings=len(paths['crossings']),
               buildings=len(buildings),runs=len(runs),hits=len(hits),clusters=len(candidates),
               join_tests=len(joins),trial_failed=sum(not r['ok'] for r in trial),failed=sum(not r['ok'] for r in joins))
print(summary,flush=True)
(OUT/'inputs.json').write_text(json.dumps(dict(summary=summary,sha256=hashes),indent=2))

# North-up contact maps. Camera anchors are inspection points in RC coordinates.
def sheet(name,cx,cz,width):
    scale = 1080/width
    left,top = cx-width/2,cz-width/3
    frame = sh.box(left,top,left+width,top+width*2/3)
    def xy(x,z):
        return round((x-left)*scale),round((z-top)*scale)
    im = Image.new('RGB',(1080,792),'#18202b')
    for key,t in files.items():
        a,_,_,d = t['bbox']
        x,z = a-e,n-d
        if not frame.intersects(sh.box(x,z,x+T,z+T)):
            continue
        l,u = xy(x,z)
        h,v = xy(x+T,z+T)
        with Image.open(A/t['file']) as src:
            im.paste(src.resize((h-l,v-u)),(l,u))
    draw = ImageDraw.Draw(im,'RGBA')
    def lines(geom,color,w=2):
        if geom.is_empty or not frame.intersects(geom):
            return
        if geom.geom_type=='Polygon':
            lines(geom.boundary,color,w)
        elif hasattr(geom,'geoms'):
            for sub in geom.geoms:
                lines(sub,color,w)
        elif geom.geom_type in ('LineString','LinearRing'):
            draw.line([xy(x,z) for x,z in geom.coords],color,width=w)
    sl = np.s_[max(0,int(top-z0)):int(top+width*2/3-z0)+2,
               max(0,int(left-x0)):int(left+width-x0)+2]
    offset = Affine.translation(x0+sl[1].start,z0+sl[0].start)
    for obj,v in shapes(wet[sl].astype('u1'),transform=offset):
        if v:
            lines(sh.geometry.shape(obj),'#ff3455')
    lines(decks,'#00edff')
    for bld,geom in buildings:
        if geom.intersects(frame):
            lines(geom,'#ffe770',2)
            if width<=460:
                draw.text(xy(*geom.centroid.coords[0]),bld['id'],anchor='mm',stroke_width=2,stroke_fill='black')
    for way in ways.near(frame):
        if way.get('highway') and main_surface(way):
            lines(way.g,'#a1ff9dbb',1)
    for row in hits:
        if row['id'] in streets.by_id:
            lines(streets.by_id[row['id']].g,'#ff93fc',2)
    for row in joins:
        if not row['ok'] and row['direction']==1 and row['step']==.1:
            x,y = xy(row['x'],row['z'])
            draw.ellipse((x-4,y-4,x+4,y+4),'#ff7b00','black')
    draw.rectangle((0,720,1080,792),'#18202b')
    for j,line in enumerate([f'{name}   N up   centre x,z {cx},{cz}   {width} m wide   RC shore red / decks cyan / buildings gold / failed steps orange',
        'OSM surface ways green / flagged municipal streets pink / dark blank = no photo   |   April 2026',
        photo['credit']+'   |   © OpenStreetMap contributors   |   RC v1']):
        draw.text((8,723+j*22),line,font=ImageFont.load_default(size=16))
    im.save(OUT/(name+'.jpg'),quality=94)
for args in [
    ('hak-path',644,-857,84),('pal-tip',2651,-688,97),
    ('pitka',226,-788,480),('saasto',46,-1040,165),('hakaniemi',442,-845,312),
    ('old-road',629,-798,156),('merihaka',939,-938,210),('meri',1170,-959,544),
    ('nihti',1550,-972,456),('channel',1570,-1116,160),('hiekka',1724,-1021,149),
    ('finken',1844,-884,391),('pier',1866,-591,126),('zoo',2120,-792,462),
    ('palosaari',2570,-720,334),('tower',3125,-489,245),('east',3590,-19,296),
    ('ferry',3542,79,146),('basin',3776,229,288),('forest',4654,174,287)]:
    sheet(*args)
