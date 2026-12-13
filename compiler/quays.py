"""Line 12 waterfront. Attach finishes to the municipal sea edge in local metres."""
from collections import defaultdict

import numpy as np
import shapely as sh
from scipy.ndimage import gaussian_filter1d

from .geo import CACHE, Feature, Layer, parts, xz
from .layout import ROAD, ROADSETTS, TRAM, CYCLE, ASPHALT_CYCLE, CAST_ROAD
from .space import tile_key

# Rounded municipal water coordinates used as selection guides, not replacement alignments. These
# engineered sections of water w0 lack complete YLRE / retaining-wall coverage.
_GUIDES = {
    'Hakaniemenranta': [(577,-851),(642,-859),(646,-855),(648,-846),(674,-849),
                        (673,-863),(833,-883),(838,-881),(905,-891),(916,-896),(974,-898),(973,-949)],
    'Nihti-southwest': [(1373,-921),(1490,-853),(1474,-780)],
    'Nihti-west': [(1385,-973),(1381,-973),(1373,-921)],
    'Nihti-east': [(1706,-845),(1727,-939),(1718,-944),(1729,-960),(1732,-958)],
    'Nihdinkanava': [(1732,-958),(1738,-984),(1721,-1000),(1530,-1129),(1491,-1153)],
    'Hiekkasilta-north': [(1725,-1020),(1745,-1005)],
    'Kruunuvuorenranta': [(3733,224),(3779,153),(3790,154),(3823,188)],
}
_ZONES = sh.union_all([sh.box(-100,-1150,995,-660), sh.box(1350,-1510,1900,-727),
                       sh.box(1960,-850,2131,-812), sh.box(3725,144,3830,226)])


def _fixtures():
    # The common OSM extract intentionally discards emergency tags.
    import osmium
    from pyproj import Transformer
    project = Transformer.from_crs(4326,3879,always_xy=True)
    stream = osmium.FileProcessor(CACHE/'osm/Helsinki.osm.pbf',osmium.osm.NODE)
    for node in stream.with_filter(osmium.filter.KeyFilter('emergency','man_made','seamark:type')):
        tag = node.tags.get('emergency')
        if node.tags.get('man_made') == 'mooring_bollard' or node.tags.get('seamark:mooring:category') == 'bollard':
            tag = 'bollard'
        if tag in ('life_ring','rescue_ladder','bollard'):
            p = sh.Point(xz(project.transform(node.location.lon,node.location.lat)))
            if _ZONES.contains(p):
                yield Feature('n'+str(node.id),p,dict(kind=tag))


def _sources(city):
    walls = Layer(f for f in city.surfaces if f.get('alatyyppi')=='Rantamuurit')
    retaining = Layer(f for f in city.ways if f.get('barrier')=='retaining_wall')
    guides = Layer(Feature('w0/'+name,sh.LineString(coords),{}) for name,coords in _GUIDES.items())
    fences = Layer(f for f in city.ways if f.get('barrier')=='fence' and not f.get('bridge')
                   and not f.get('layer') and f.get('height') in (None,'1'))
    roads = Layer(f for f in city.surfaces if f.get('material') in (ROAD,ROADSETTS,TRAM,CYCLE,ASPHALT_CYCLE,CAST_ROAD))
    return walls,retaining,guides,fences,roads


def under_bridges(city,xy,cap):
    """Keep the entire projecting coping underneath a primary road deck.

    The stonework is located on the sea polygon and its cap spans 1.62 m
    inshore to 0.42 m out. The road surface may pass above this lip.
    Constrain shared knots, never individual tile segments.
    """
    for b in city.bridges.near(sh.LineString(xy),4):
        axis=np.asarray(b.get('points'))
        line=sh.LineString(axis[:,[0,2]])
        s=sh.line_locate_point(line,sh.points(xy))
        ref=np.r_[0.,np.cumsum(np.linalg.norm(np.diff(axis[:,[0,2]],axis=0),axis=1))]
        limit=np.interp(s,ref,axis[:,1])-.24
        near=sh.dwithin(b.g,sh.points(xy),3.7)
        cap=np.where(near,np.minimum(cap,limit),cap)
    return cap


def _edge(city,line,sources):
    walls,retaining,guides,fences,roads = sources
    # Retain bends and insert samples on long runs. Positive left normal
    # points into water for both exteriors and holes of oriented polygons.
    xy = sh.get_coordinates(sh.remove_repeated_points(line).segmentize(2.4))
    delta = np.diff(xy,axis=0)
    length = np.linalg.norm(delta,axis=1)
    normal = np.column_stack((-delta[:,1],delta[:,0])) / length[:,None]
    n = np.vstack((normal[0],normal[:-1]+normal[1:],normal[-1]))
    if line.is_ring:
        n[0] = n[-1] = normal[-1]+normal[0]
    n /= np.maximum(.8,(n*n).sum(axis=1,keepdims=True)*.5)
    if not line.is_ring:
        n[0],n[-1] = normal[0],normal[-1]
    # Sample the dry apron beyond the DEM's one-cell shore transition.
    samples = np.stack([city.land.height(xy-n*d) for d in (1.65,2.25,3,3.8,4.6)],axis=1)
    height = np.maximum(.56,np.median(samples,axis=1))
    # Smooth in metres, independent of digitising density.
    station = np.r_[0,length.cumsum()]
    grid = np.linspace(0,line.length,int(np.ceil(line.length))+1)
    trend = gaussian_filter1d(np.interp(grid,station,height),3.7,mode='wrap' if line.is_ring else 'nearest')
    height = np.interp(station,grid,trend)
    if line.is_ring:
        height[0] = height[-1] = (height[0]+height[-1])/2
    top = under_bridges(city,xy,height+.055)
    vertices = np.column_stack((xy[:,0],top,xy[:,1],n,station)).round(3).tolist()
    decks = [city.bridges]
    if hasattr(city,'crossings'):
        decks.append(city.crossings)
    for j,mid in enumerate(xy[:-1]+delta*.5):
        if length[j]<.01 or max(height[j:j+2])>6:
            continue
        p = sh.Point(mid)
        src = None
        for layer,radius in ((walls,1.8),(retaining,2.2),(guides,1.7)):
            nearby = layer.near(p,radius)
            if nearby:
                src = min(nearby,key=lambda f:(f.g.distance(p),f.id))
                break
        # Siltavuorenranta's surveyed wall is a chord while the water
        # edge bows ~4 m seaward. Keep the hydrographic plan throughout.
        if not src and 310<mid[0]<361 and 's231812' in walls.by_id:
            candidate = walls.by_id['s231812']
            if candidate.g.distance(p)<5:
                src = candidate
        if not src:
            continue
        edge = sh.LineString(xy[j:j+2])
        if city.buildings.touches(edge,1.7):
            continue
        material = src.get('materiaali') or src.get('material') or ''
        stone = material.startswith(('Graniitti','Luonnonkivi','stone')) or (
            not material and mid[0]<610 and mid[1]>-930)
        rail = None
        if (not any(layer.touches(edge,2) for layer in decks) and not city.tracks.touches(edge,3)
                and not roads.touches(edge,.45)):
            for f in fences.near(p,1.25):
                if all(f.g.distance(sh.Point(a))<1.4 for a in xy[j:j+2]):
                    rail = f.id
                    break
        yield edge,[src.id,int(stone),vertices[j],vertices[j+1],rail,[]]


def make_quays(space):
    city = space.city
    sources = _sources(city)
    sea = sh.orient_polygons(sh.union_all([f.g for f in city.land.sea]))
    tiles = defaultdict(list)
    segments = []
    for line in parts(sea.boundary.intersection(_ZONES)):
        if line.geom_type!='LineString' or line.length<3:
            continue
        for edge,row in _edge(city,line,sources):
            tiles[tile_key(*edge.centroid.coords[0])].append(row)
            segments.append(Feature(str(len(segments)),edge,dict(row=row)))
    if not segments:
        return {}
    index = Layer(segments)
    occupied = [city.buildings,city.tracks,city.bridges,city.platforms]
    if hasattr(city,'crossings'):
        occupied.append(city.crossings)
    for f in _fixtures():
        seg = index.nearest(f.g)
        if seg.g.distance(f.g)>2.3:
            continue
        row = seg.get('row')
        u = seg.g.project(f.g,normalized=True)
        a,b = np.array(row[2]),np.array(row[3])
        x,y,z,nx,nz,_ = a+(b-a)*u
        p = sh.Point(x-.34*nx,z-.34*nz)
        if any(layer.touches(p,2) for layer in occupied):
            continue
        if sources[-1].touches(p,.45):
            continue
        if f.get('kind')=='rescue_ladder':
            row[4] = None
        row[-1].append([f.id,f.get('kind'),round(u,4)])
    return dict(tiles)
