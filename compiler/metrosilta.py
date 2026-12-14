"""Kalasatama metro scenery. Survey ties and estimates in docs/metrosilta.md."""
import numpy as np
import shapely as sh
from scipy.interpolate import CubicSpline, PchipInterpolator

from .geo import Feature, Layer, T
from .landings import Patch, ease
from .layout import BALLAST
from .secondary import METRO
from .sornainen import BASIS, ORIGIN, world

WEST = 'w1069674561'
# Each pair runs from a tunnel mouth to a bridge and on to REDI.
TRACKS = {
    WEST: (('w18380572','w18382714'), ('w15454691','w18382716')),
    METRO: (('w17549805','w18382894'), ('w35467087','w35467086')),
}
TUNNELS = {WEST: ('w122595259','w35744552'), METRO: ('w17438067','w35467088')}
PEGS = (64665,64666,615257,615259,615261,615269,615267)


def curves(ways, key):
    """Sample both OSM axes on common normals. Keep independent bore elevations."""
    west = key == WEST
    rail = []
    for (approach, span), bore in zip(TRACKS[key], TUNNELS[key]):
        a,b,t = (ways[k] for k in (approach,span,bore))
        if (b.get('bridge')!='yes' or t.get('tunnel')!='yes' or
                any(f.get('railway')!='subway' for f in (a,b,t)) or
                not t.g.touches(a.g) or not a.g.touches(b.g)):
            raise ValueError(f'Recheck metro alignment {span}')
        line = sh.line_merge(sh.MultiLineString([a.g,b.g]))
        xy = np.array(line.coords)
        if xy[0,0]>xy[-1,0]:
            xy = xy[::-1]
        end = -1 if west else 0
        tie = world([-78 if west else 207, -12.1 if rail else -15.95])
        if np.linalg.norm(tie-xy[end]) > 1:
            raise ValueError(f'Recheck REDI tie {span}')
        xy[end] = tie
        rail.append(xy)

    # Fit the shared spine in local double precision. An explicit tangent gives
    # a butt joint with the open station slab, including both offset railheads.
    dock, mouth = (-1,0) if west else (0,-1)
    def midpoint(i):
        return (rail[0][i]+rail[1][i])*.5
    x = np.arange(midpoint(0)[0],midpoint(-1)[0]-2,4.)
    x = np.r_[x,midpoint(-1)[0]]
    splines = [CubicSpline(*xy.T,bc_type='natural') for xy in rail]
    z = np.mean([f(x) for f in splines],axis=0)
    z[[0,-1]] = [midpoint(i)[1] for i in (0,-1)]
    slope = (1,BASIS[0,1]/BASIS[0,0])
    spine = CubicSpline(x,z,bc_type=('natural',slope) if west else (slope,'natural'))
    x = np.linspace(x[0],x[-1],int(np.ptp(x))+1)
    xy = np.c_[x,spine(x)]
    s = np.r_[0,np.cumsum(np.linalg.norm(np.diff(xy,axis=0),axis=1))]
    tx = 1/np.hypot(1,spine(x,1))
    tz = tx*spine(x,1)
    offsets = []
    for f in splines:
        r = (f(x)-xy[:,1])*tx
        for _ in range(3):
            r -= (xy[:,1]+tx*r-f(x-tz*r))/(tx+tz*f(x-tz*r,1))
        offsets.append(r)
    half = (offsets[1]-offsets[0])*.5
    half[dock] = 1.925
    half[mouth] = np.linalg.norm(rail[0][mouth]-rail[1][mouth])*.5
    if half.min()<1.66 or half.max()>5.7:
        raise ValueError('Recheck metro separation')
    line = sh.LineString(xy)
    boundary = np.mean([np.array(ways[k].g.intersection(ways[b].g).coords[0])
                        for k,b in TRACKS[key]],axis=0)
    landing = line.project(sh.Point(boundary))
    if abs(landing-(195 if west else 387))>3:
        raise ValueError('Recheck metro abutments')
    if west:
        # The two western mouths are at different levels. The deck only
        # starts after the lines converge at Sörnäisten rantatie.
        knots = [0,55,120,165,landing,245,340,435,510,s[-1]]
        north = [3.03,4.71,6.91,8.48,9.52,10.22,10.47,11.18,12.05,12.2]
        south = [7.28,7.99,8.69,9.13,*north[4:]]
        yn,ys = [PchipInterpolator(knots,h)(s) for h in (north,south)]
    else:
        yn = ys = PchipInterpolator([0,72,151,226,320,landing,425,530,640,700,s[-1]],
                                    [12.2,12.62,13.07,12.46,10.17,8.53,7.86,6.14,4.38,4.,3.97])(s)
    # OSM span widths taper to the ordinary run, with a short local
    # widening only against the substantially wider station apron.
    apron = ease(1-abs(s-s[dock])/(21 if west else 27))
    radius = np.maximum(half+(2.92 if west else 2.45),4.98 if west else 4.45)
    left = -radius+(radius-8.575)*apron
    right = radius+(10.925-radius)*apron
    return line, s, landing, np.c_[xy,tx,tz,half,yn,ys,left,right]


def shoulder(s, landing):
    return np.interp(s,[0,45,95,142,171,landing],[13,12.58,11.89,11.6,11.4,11.2])


def terrain(land, key, line, chain, landing, rows):
    """Cut the two rail beds. Keep the lower street independent of the deck."""
    west = key == WEST
    patch = Patch(land,(1134,-2170,1706,-1940) if west else (2278,-1850,2678,-1775))
    s = sh.line_locate_point(line,sh.points(patch.pts))
    x,z,tx,tz,half,yn,ys = (np.interp(s,chain,col) for col in rows.T[:7])
    dx,dz = patch.pts.T-[x,z]
    r = dz*tx-dx*tz
    s += dx*tx+dz*tz
    h = patch.h.ravel()
    if west:
        u,v = ((patch.pts-ORIGIN)@BASIS.T).T
        # The DEM contains the viaduct and high returns from Junatie.
        # Share +4.00 at the west edge of the separate road correction.
        grade = np.interp(s,[195,236,375,465,518],[3.62,3.54,3.58,3.98,4.])
        weight = ease((s-landing+.8)/4.3)*ease((14-abs(r))/6)
        # On the station side the neighbouring patch already has the
        # shared level. West of its abutment ease into the raised bank.
        weight *= 1-ease((v+7.3)/2.3)*(1-ease((u+62)/6))
        # Leave the north flight of the Junatie steps (w37624660) on
        # its own rising base, just beyond the western bearing wall.
        weight *= 1-ease((-u-417)/4)*ease((v+55)/1.65)
        weight = np.where((u>=-53)|(v>=-5),0,weight)
        h = h+weight*(grade-h)
    else:
        # Keep the existing east bank supporting the deck. Remove the
        # old generic crossing ridge before it reaches the four rails.
        w = ease((s-350)/9)*ease((landing+8-s)/7)*ease((5.5-abs(r))/1.2)
        h = h-w*np.maximum(h-yn+1.,0.)
    # Seat the ballast in the open cut. Blend only in the shoulder and
    # behind each portal face. Do not lift adjacent pavements or the sea.
    bed = yn-.44+(ys-yn)*ease((r+.75)/1.5)
    inside = (s-landing) * (-1 if west else 1)
    mouth = s if west else chain[-1]-s
    w = ease((inside+4)/4)*ease((mouth+4.4)/1.8)*ease((half+3.5-abs(r))/.94)
    h = h+w*(bed-h)
    if west:
        # The base of this retained shoulder is discontinuous in the
        # raster. Restore the road-side crest behind the concrete return.
        top = shoulder(s,landing)
        w = ease((r-half-2.55)/1.02)*ease((half+5.25-r)/1.65)
        h += w*ease((s+2)/2)*ease((landing-s)/4)*(top-h)
    patch.blend(h.reshape(patch.h.shape),1.)


def piers(city, key, line):
    """Use concrete footprint centres, then divider bays and clear water spans."""
    if key==WEST:
        for i in PEGS:
            f = city.streets.by_id['s'+str(i)]
            if f.get('alatyyppi')!='Muu rakenne' or not 2.5<f.g.area<5 or f.g.distance(line)>1:
                raise ValueError(f'Recheck metro pier {f.id}')
            yield f.id,line.project(f.g.centroid),np.array(f.g.centroid.coords[0]),.87 if i<65000 else 1.10
        for i in (344372,344320,344319,344318):
            f = city.streets.by_id['s'+str(i)]
            if f.get('materiaali')!='Sepeli' or f.g.distance(line)>2:
                raise ValueError(f'Recheck metro divider {f.id}')
            yield f.id,line.project(f.g.centroid),None,.94
    else:
        # Leave Capellan puistotie, both kerbs, the detached cycle ramp
        # and a broad central navigation span free.
        yield METRO+'-apron',10,None,1.04
        for i,s in enumerate((34,93,128,165,202,256,293,330)):
            yield f'{key}-{i}',s,None,1.04


def lining(s, data, landing, blocks):
    """Crest of the west cut, then the retained bank beside the viaduct."""
    uv = (data[:,:2]-ORIGIN)@BASIS.T
    normal = data[:,[3,2]]*[-1,1]
    across = normal@BASIS[1]
    side = np.minimum(8.15,(-8.45-uv[:,1])/across)
    crest = np.interp(s,[330,365,393,435,480,525,552],[3.57,6.85,7.77,9.43,10.64,11.13,11.36])
    use = s>=330
    foot = data[use,:2]+normal[use]*side[use,None]
    # Continue behind the station fascia, then return into the Junatie bank.
    foot = np.vstack((foot,world([[-58,-8.45],[-56.4,-5.1]])))
    blocks.append(sh.LineString(foot).buffer(.14,cap_style='flat'))
    cut = s<=landing
    side[cut] = data[cut,4]+2.02
    crest[cut] = shoulder(s[cut],landing)+.22
    # Lautatarhankatu descends to meet the rising northbound bed.
    far = np.interp(s,[0,12,30,45,65,84,108,119],[13.2,12.25,11.2,10.25,8.75,7.77,6.69,6.4])
    far = np.maximum(0.,far-data[:,5])
    return np.c_[side,crest,far]


def approach(city, key, blocks, exclusions, surfaces):
    line, chain, landing, rows = curves(city.ways.by_id,key)
    terrain(city.land,key,line,chain,landing,rows)
    supports = list(piers(city,key,line))
    # Sample the actual bearing stations, avoiding short slivers in the sweep.
    anchors = sorted([0.,landing,chain[-1],*(q[1] for q in supports)])
    s = np.r_[np.concatenate([np.linspace(a,b,int(np.ceil((b-a)/4.5)),endpoint=False)
                               for a,b in zip(anchors,anchors[1:])]),chain[-1]]
    data = np.column_stack([np.interp(s,chain,col) for col in rows.T])
    data[:,2:4] /= np.linalg.norm(data[:,2:4],axis=1)[:,None]
    split = int(np.searchsorted(s,landing))
    columns = []
    for src,d,peg,radius in supports:
        i = int(np.searchsorted(s,d))
        x,z,tx,tz = data[i,:4]
        right = np.array([-tz,tx])
        shift = 0 if peg is None else float((peg-[x,z])@right)
        if src=='s344319':
            shift = 1.15  # south of the s344300 cycle path
        pt = [x,z]+shift*right
        if abs(shift)>1.35:
            raise ValueError(f'Recheck cap overhang {src}')
        footing = sh.Point(pt).buffer(radius+.07,quad_segs=4)
        blocks.append(footing)
        bottom = float(city.land.at(*pt))
        columns.append([src,i,round(shift,4),radius,round(bottom,3)])
    # Keep vegetation out of the rail envelope but leave the underpass
    # open to pedestrians. The closed track cutting is not a walking deck.
    xy = data[:,:2]
    n = data[:,[3,2]]*[-1,1]
    outline = sh.Polygon(np.vstack([xy+n*data[:,7,None],(xy+n*data[:,8,None])[::-1]]))
    exclusions.append(outline.buffer(.55))
    cut = slice(None,split+1) if key==WEST else slice(split,None)
    offset = n[cut]*(data[cut,4,None]+1.92)
    bed = sh.Polygon(np.vstack([xy[cut]+offset,(xy[cut]-offset)[::-1]]))
    blocks.append(bed)
    end = data[split]
    # The abutment and the covered end of the cutting are solid at grade.
    foot = end[:2]+np.array([-end[3],end[2]])*end[7:9,None]
    if key==WEST:
        # Wrap the three-metre raster transition in a vertical abutment.
        blocks.append(sh.Polygon(np.vstack((foot-.65*end[2:4],foot[::-1]+4.2*end[2:4]))))
    else:
        blocks.append(sh.LineString(foot).buffer(.73,cap_style='flat'))
    surfaces.append(Feature(key+'-ballast',bed,dict(material=BALLAST,priority=18)))
    if key==WEST:
        data = np.column_stack((data,lining(s,data,landing,blocks)))
    return dict(way=key,rows=data.round(6).tolist(),landing=split,piers=columns,
                members=[k for pair in TRACKS[key] for k in pair])


def prepare(city):
    """Return optional paths.rc payload. The older line 12 bake is unchanged."""
    if not any(r.key in ('13-0','11-0') for r in city.routes):
        return None
    city.metrosilta_blocks = []
    reserve, surfaces = [], []
    result = []
    for key in (WEST,METRO):
        if city.ways.by_id[key].get('man_made')!='bridge':
            raise ValueError(f'Recheck {key}')
        result.append(approach(city,key,city.metrosilta_blocks,reserve,surfaces))
    owned = {f.id for f in surfaces}
    city.surfaces = Layer([f for f in city.surfaces if f.id not in owned]+surfaces)
    city.counts['surfaces'] = len(city.surfaces)
    city.metrosilta_outline = sh.union_all(reserve)
    # Remove the old shore deck from walking queries as well as rendering.
    city.crossings = Layer(f for f in city.crossings if f.id!=METRO)
    city.shore.layer = Layer(f for f in city.shore.layer if f.id!=METRO)
    city.shore.by_way = {k:f for k,f in city.shore.by_way.items() if f.id!=METRO}
    city.counts['water_crossings'] = len(city.shore.layer)
    city.counts['crossing_members'] = len(city.shore.by_way)
    return result


def index_walls(walls,city):
    for i, shape in enumerate(getattr(city,'metrosilta_blocks',())):
        x,z,right,bottom = shape.bounds
        ring = np.asarray(shape.exterior.coords)[:-1].round(3).tolist()
        for j in range(int((x-1)//T),int((right+1)//T)+1):
            for k in range(int((z-1)//T),int((bottom+1)//T)+1):
                walls[j,k].append([f'metrosilta-{i}',[ring]])
