"""Station bridge and rail yard. Local frame shared with the Tripla façades."""
import numpy as np
import shapely as sh

from .landings import Patch, ease
from .underpasses import ahead

ORIGIN = np.array([-700., -3133.])
C, S = np.cos(.233), np.sin(.233)
ROT = np.array([[C, S], [-S, C]])
BRIDGE = 'w155457229'
WALL = ([-100,-42,25,60],[-35,-29,-21,-19])
CROSSINGS = ('w733312746','w1024814762','w729234419')
# East to west, with continuations beyond the way split at the bridge.
TRACKS = (
    (388620976,1338699845,991584544,790964433,991584547),
    (388620968,790964432,991584548), (30817590,790964431,388620974),
    (790964430,137230579,388620966), (790964429,388620980,1118864368),
    (790964428,388620970), (790964427,30714640,900772379),
    (790964426,388620973,388620950), (388620967,991584549,388620945),
    (388620969,388620955), (378474361,790964420,991584550,1118864373,388620964),
    (790964421,1118864372,574637014))
ROADS = ((158034027,623018549), (158034032,623018551), (158033990,))
PATHS = ((623018547,), (623018555,), (1108024535,), (1118866222,))
ISLANDS = ((483390435,483390436,1134268916), (484424546,484424547,1134268915),
           (484424548,484424549,1134254928), (484424550,484424551,1134268913),
           (483390443,483390444,1134268914))
TUNNEL = ((623018542,158034020), (623018545,158034015))
RAMP = 4.5  # Half the width of the open street before a mouth, with its side walls


def local(xz):
    return (np.asarray(xz)-ORIGIN) @ ROT


def world(uv):
    return np.asarray(uv) @ ROT.T + ORIGIN


def way(city, ids, kind):
    keys = ['w'+str(i) for i in ids]
    line = sh.line_merge(sh.MultiLineString([city.ways.by_id[k].g for k in keys]))
    uv = sh.LineString(local(line.coords)).intersection(sh.box(-140,-98,90,63 if ids==ROADS[-1] else 60))
    pts = np.array(uv.coords)
    if pts[0,1] > pts[-1,1]:
        pts = pts[::-1]
    if kind=='rail' or ids==PATHS[2]:
        y = 22.80-.003*pts[:,1]
    elif kind=='tunnel':
        y = np.interp(pts[:,1],[-98,12,60],[10.4,10.5,11.3])
    else:
        y = np.interp(pts[:,0],[-130,-102],[15.6,17.05])
    return dict(ids=keys, kind=kind, points=np.column_stack((pts[:,0],y,pts[:,1])).round(3).tolist())


def islands(city):
    for ids in ISLANDS:
        keys = ['w'+str(i) for i in ids]
        areas = [sh.Polygon(local(city.ways.by_id[k].g.coords)) for k in keys]
        shape = sh.union_all(areas).intersection(sh.box(-40,-98,72,48))
        for poly in sh.get_parts(shape):
            if poly.area>1:
                yield dict(ids=keys,plane=[23.56,-.003],outline=np.array(poly.exterior.coords).round(3).tolist())


def profile(r, u):
    x,z = local(r.xy).T
    take = (x > -235) & (x < 85) & (abs(z-1)<5)
    order = np.argsort(x[take])
    return [np.interp(u,x[take][order],a[take][order]) for a in (z,r.h)]


def sections(rails, turnout=None):
    # v boundaries follow the road, boarding islands and cycle paths on
    # w155457229. The northern paved forecourt continues to the door sills.
    # Carry the east lip over the full width of the cycle passage.
    u = np.arange(-228.,80. if turnout is None else 83.)
    a,b = [profile(r,u) for r in rails]
    h = (a[1]+b[1])*.5-.035
    def across(values):
        return np.interp(u,[-228,-160,-45,-25,4,54,79],values)
    # Keep the cycle tunnel mouth under the lip. The apron returns
    # along its skew toward Ratapihantie at the lower street level.
    end,level = (-16,h[-1]) if turnout is None else (-24,29.61)
    north = np.interp(u,[-228,-215,-175,-151,-30,-11,60,76,u[-1]],
                      [-16,-44,-44,-46,-46,-62,-62,-41,end])
    sill = np.interp(u,[-228,-215,-175,-144,-43,-29,-11,60,77 if turnout is None else 76,u[-1]],
                     [h[0],27.23,27.23,32.3,32.3,31.85,31.94,31.94,31.85,level])
    cycle = across([-10.5,-10.3,-10.3,-11.5,-15.3,-15.1,-9.2])
    south = across([14.8,15.1,15.3,19.3,27,27.1,27.1])
    road = across([9,9,9,11.8,15,15,14])
    island = np.interp(u,[-228,-36,-13,64,79],[0,0,1,1,.65])
    # Column 0 is u, 1..13 are v, 14..26 are heights and 27 ends the flat apron.
    vs = np.array([north,cycle-1.28,cycle+1.28,-2.05-island*2.85,
                   a[0]-1.51,a[0],b[0],b[0]+1.51,4.35+island*4.8,
                   road,south-6.1,south-3.5,south])
    vs[3] = np.minimum(vs[3],vs[4]-.14)
    vs[8] = np.maximum(vs[8],vs[7]+.14)
    vs[10] = np.maximum(vs[10],road+.12)
    vs[11] = np.maximum(vs[11],vs[10]+2.25)
    hs = h + np.array([0,.09,.09,0,0,0,0,0,0,0,.09,.09,.09])[:,None]
    hs[0] = sill
    hs[4:6] = a[1]-.035
    hs[6:8] = b[1]-.035
    if turnout is not None:
        # w729373321 joins from the north on a steeper grade. Fit the
        # approach paving to its tangent plane while retaining the two
        # original running lines and the station sill.
        from .terrain import project_rail
        for k in range(1,5):
            xy = world(np.column_stack((u,vs[k])))
            _,_,y = project_rail(turnout,xy)
            hs[k] += ease((u-61)/12)*np.minimum(y-.045-hs[k],0)
    assert np.all(np.diff(vs,axis=0)>0)
    # Keep a level threshold under hotel columns and hall canopies.
    apron = np.minimum(vs[0]+5.6,(vs[0]+vs[1])*.5)
    return np.column_stack((u,vs.T,hs.T,apron)).round(3)


def deck_heights(land,r,ground):
    rows = getattr(land,'pasila_rows',None)
    if rows is None:
        return ground
    out = ground.copy()
    u,v = local(r.xy).T
    # The entering curve occupies the northern roadway before it merges.
    inside = abs(v)<6
    if r.key == '2-1' and rows[-1,0] >= 82:
        inside |= (u>61) & (v>-12) & (v<0)
    for i in np.flatnonzero((u>=rows[0,0]) & (u<=rows[-1,0]) & inside):
        d = u[i]-rows[0,0]
        j = min(int(d),len(rows)-2)
        row = rows[j]+(rows[j+1]-rows[j])*(d-j)
        # Follow the same diagonal as the two mesh triangles. On the
        # skewed approach a bilinear sample can miss the sloping kerb.
        k = np.searchsorted(row[1:14],v[i])
        t = d-j
        a,b = rows[j:j+2]
        diagonal = (1-t)*a[k]+t*b[k+1]
        edge = a if v[i]>diagonal else b
        crossfall = (edge[k+14]-edge[k+13])/(edge[k+1]-edge[k])
        out[i] = (1-t)*a[k+13]+t*b[k+14]+(v[i]-diagonal)*crossfall
    return out


def ramps(ways):
    """The open street in front of each mouth of the tunnel of Veturitie."""
    for ids in TUNNEL:
        tunnel = ways.by_id['w'+str(ids[-1])]
        for end in (0,1):
            line = ahead(ways,tunnel,end)
            # The other end goes on below the ground.
            if line and not ways.by_id['w'+str(ids[0])].g.distance(sh.Point(line[0]))<1:
                yield sh.LineString([tunnel.g.coords[-end],*line]).buffer(RAMP,cap_style='flat')


def terrain(land,rows,turnout=None,ramps=()):
    patch = Patch(land,(-975,-3290,-562,-2990))
    u,v = local(patch.pts).T.reshape(2,*patch.h.shape)
    # Retaining wall between Veturitie and the higher rail yard fans west.
    wall = np.interp(v,*WALL)
    lower = np.interp(u,[-218,-130,-102],[15.6,15.6,17.05])
    bed = np.where(u>wall,22.80-.003*v,lower)
    # Blend back to street grade before the bridge ends, clear of the tracks.
    east = np.interp(v,[-100,-20,20,60],[73,78,70,56])
    weight = ease((u+227)/6)*ease((east+5-u)/5)*ease((v+111)/12)*ease((79-v)/12)
    weight *= np.where(u < -102,ease((v+48)/10)*ease((32-v)/14),1)
    for ramp in ramps:
        # The hill ends at the mouth. Fading out beyond it, it closed the street.
        weight *= ease(patch.distance(ramp)/2)
    patch.blend(bed,weight)
    grade = np.interp(u,rows[:,0],rows[:,19])
    tie = np.maximum(ease((-u-223)/4),ease((u-75)/3))
    # Retain the bicycle underpass at the eastern return, under the tie.
    east_path = np.interp(v,[-20,-8,25,27],[77.2,75,66,65])
    throat = ease((abs(u-east_path)-1.65)/1.5)*ease((u-74)/3)
    tie = np.where(u>74,np.maximum(throat,ease((u-77)/2)),tie)
    edge = np.where(u>0,ease((v+18)/4)*ease((29-v)/3),ease((17-abs(v))/3))
    patch.blend(grade-.025,tie*ease((u+233)/4)*ease((84-u)/4)*edge)
    if turnout is not None:
        from .terrain import project_rail
        d,_,y = project_rail(turnout,patch.pts)
        approach = ease((6-d.reshape(u.shape))/3)*ease((u-77)/3)*ease((90-u)/5)
        approach *= ease((v+36)/9)*ease((9-v)/5)
        patch.blend(y.reshape(u.shape)-.035,approach)
        # Recess the buried terrain below the slab, tapering into the
        # street a metre before the east joint. Leave the yard underneath.
        ceiling = np.interp(u,rows[:,0],rows[:,19])-.12
        covered = ease((u-66)/5)*ease((82-u)/1.5)*ease((v+24)/4)*ease((27-v)/3)
        patch.blend(np.minimum(patch.h,ceiling),covered)
        # Meet the outer pavements and cycle lanes without introducing a
        # step at the asphalt joint. The centre already follows the rails.
        end = rows[-1]
        lip = np.interp(v,np.r_[end[27],end[2:14]],end[14:27])
        shoulders = np.maximum(ease((-v-10)/3),ease((v-9)/5))
        joint = ease((u-80)/1.2)*ease((86-u)/3)*ease((v+25)/4)*ease((31-v)/4)
        patch.blend(lip-.012,shoulders*joint)
        # Keep every terrain triangle beneath the 3.06 m wide cycleway
        # at yard grade, including the vertices along its eastern edge.
        cut = ease((4-abs(u-east_path))/1.1)*ease((v+26)/5)*ease((33-v)/5)
        patch.blend(bed,cut)


def prepare(city):
    city.pasila,city.pasila_blocks,city.pasila_outline = None,[],None
    routes = {r.key:r for r in city.routes}
    pair = next(([routes[k+'-0'],routes[k+'-1']] for k in ('13','11')
                 if k+'-0' in routes and k+'-1' in routes),None)
    if not pair:
        return
    turnout = routes.get('2-1')
    rows = sections(pair,turnout)
    lines = [way(city,ids,kind) for kind,group in
             [('rail',TRACKS),('road',ROADS),('path',PATHS),('tunnel',TUNNEL)] for ids in group]
    rim = np.vstack((rows[:,[0,1]],rows[::-1][:,[0,13]]))
    city.pasila_outline = sh.Polygon(world(rim))
    city.land.pasila_rows = rows
    terrain(city.land,rows,turnout,list(ramps(city.ways)))
    # Keep column faces out of all lower axes, including curved platform ends.
    ways = [(sh.LineString(np.array(f['points'])[:,::2]),dict(rail=2.35,road=5,path=2.25)[f['kind']])
            for f in lines if f['kind']!='tunnel']
    piers = []
    for u in (-208,-181,-151,-122,-96,-61,-34,-9,5,25,42,57):
        for v in (-35,-9,10):
            if any(g.distance(sh.Point(u,v))<gap for g,gap in ways):
                continue
            x,z = world([u,v])
            base = city.land.at(x,z)
            row = rows[u+228]
            top = np.interp(v,row[1:14],row[14:27])-.84
            if top-base<3:
                continue
            piers.append([u,v,round(base-.4,3),round(top,3)])
            city.pasila_blocks.append(sh.Point(x,z).buffer(1.05))
    v = np.unique(np.r_[np.arange(-98,61,4),-42,25,60])
    wall = np.column_stack((np.interp(v,*WALL)-1.12,22.80-.003*v,v))
    city.pasila_blocks.append(sh.LineString(world(wall[:,::2])).buffer(.42))
    crossings = {key:local(city.ways.by_id[key].g.coords).round(3).tolist() for key in CROSSINGS}
    city.pasila = dict(way=BRIDGE,rows=rows.tolist(),lines=lines,piers=piers,
                       islands=list(islands(city)),crossings=crossings,wall=wall.round(3).tolist())
