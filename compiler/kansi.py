"""Double-level streets in East Pasila. See docs/bridges.md for tie assumptions."""
import numpy as np
import shapely as sh
from scipy.ndimage import gaussian_filter

from .crossings import grade
from .geo import Layer
from .landings import Patch, ease
from .layout import PAVE, ROAD, STONE
from .terrain import project_rail
from .vallila import frame, span

# Along each YLRE span, from north to south (west to east on Opastinsilta).
# End levels, crown and construction depth are estimates, all in metres.
SPANS = (
    ('Topparikuja', 'w1082290886', (24424812,), (43449, 43454), 20.82, 20.74, .19, .36),
    ('Opastinsilta', 'w26345620', (26345620, 16361025, 26345622, 26345623, 26345624),
     (43489, 113416, 113413, 113414, 113415), 29.36, 29.28, .10, .39),
    ('Kirjurinkatu', 'w24424772', (24424772,), (43364,), 35.30, 35.25, .06, .65),
    ('Junailijankuja', 'w24552448', (24552448, 24552812, 26345577, 157257776, 1196126956),
     (43318, 570758, 570759), 35.19, 35.27, .16, .37),
)


def geometry(key, streets, ways):
    # The two paired walks have open light wells. Join the narrow drainage
    # joints to the outer lanes and leave the larger holes open to the road.
    shapes = [f.g for f in streets]
    if key == 'w1082290886':
        poly = sh.Polygon(ways[key].g)
    elif key == 'w24552448':
        # The western leg continues uphill from a lower plaza. End the
        # elevated part at the stair head and grade that leg on the lattice.
        a, u, n, length = frame(shapes[0], [.2276, .97376])
        end = a+length*u
        clip = sh.Polygon([end+s*u+t*n for s,t in
                           ((-39.94,-9),(-39.94,9),(0,9),(0,-9))])
        poly = shapes[0].intersection(clip)
        for link in shapes[1:]:
            poly = poly.union(link.buffer(.55, join_style='mitre').intersection(clip))
    elif key == 'w26345620':
        poly = sh.union_all(shapes[:2])
        for link in shapes[2:]:
            poly = poly.union(sh.Polygon(link.exterior).buffer(.52, join_style='mitre').intersection(poly.convex_hull))
    else:
        poly = shapes[0]
    poly = poly.simplify(.045)
    if not poly.is_valid or len(poly.interiors) != (2 if len(shapes) > 2 else 0):
        raise ValueError(f'Check East Pasila bridge inventory for {key}')
    return poly


# Outward from each abutment: source, transverse limits, run, end level,
# tread count. Lengths include level thresholds. Use the existing bridge axis
# for wire clearance, and an independent walking mesh for each approach.
APPROACHES = {
    'w1082290886': (
        (('s43439', -2.08, 2.34, 16, 20.30, 0),),
        (('s43453', -2.00, 2.27, 21, 20.50, 0),)),
    'w26345620': (
        (('s43486', -5.95, -2.38, 24, 28.45, 0),
         ('s43488', 2.38, 5.95, 24, 28.45, 0)),
        (('s571363', -5.95, -2.38, 32, 26.65, 0),
         ('s43493', 2.38, 5.95, 32, 26.65, 0))),
    'w24424772': (
        (('s533163', -1.42, 1.36, 16, 27.86, 42),),
        (('w26345576', -1.40, 1.32, 55, 33.85, 0),)),
    'w24552448': (
        (('s43313', -5.93, -3.32, 14, 30.15, 29),
         ('s43318', .10, 5.95, 46, 30.68, 0)),
        (('s639514', -5.95, 5.95, 18, 35.05, 0),)),
}


def bank_steps(city, deck, patch, s, t):
    """Lower flights alongside the elevated paths. Keep the street ends level."""
    x,z,ux,uz,length = deck.get('axis')[:5]
    u = np.array([ux,uz])
    n = u[::-1]*(-1,1)
    # YLRE 121988–90, 113424 and 113389. Start the southern Topparikuja
    # flight behind the level cycle path, retaining its original upper tie.
    flights = {
        'w1082290886': [(length+3, length+17, 4.12, 1.53, 15.55, 20.43, 29)],
        'w26345620': [(-7.1, -22, 0, 1.65, 24.36, 28.41, 24),
                      (44.1, 54.7, 0, 1.65, 24.05, 26.60, 16)],
    }
    for foot,head,offset,half,low,high,count in flights.get(deck.id,()):
        q = (s-foot)/(head-foot)
        side = ease((half+2.7-abs(t-offset))/2.1)
        ends = ease((np.minimum(q,1-q)*abs(head-foot)+3)/2)
        patch.blend(low+(high-low)*np.clip(q,0,1), side*ends)
        centres = [x,z]+np.outer(np.linspace(head,foot,count+1),u)
        pair = centres[:,None,:]+np.outer([offset-half,offset+half],n)
        levels = np.linspace(high,low,count+1)
        steps = np.stack((pair[:,:,0],np.broadcast_to(levels[:,None],pair.shape[:2]),
                          pair[:,:,1]),axis=2).round(3)
        deck.p.setdefault('bankSteps',[]).append(steps.tolist())
        for edge in pair.transpose(1,0,2):
            city.kansi_blocks.append(sh.LineString(edge[[0,-1]]).buffer(.05,cap_style='flat'))


def condition(city, deck, rails):
    axis = deck.get('axis')
    a = np.array(axis[:2])
    u = np.array(axis[2:4])
    n = u[::-1]*(-1, 1)
    length = axis[4]
    p = Patch(city.land, deck.g.buffer(72).bounds)
    s = ((p.pts-a)@u).reshape(p.h.shape)
    t = ((p.pts-a)@n).reshape(p.h.shape)
    inside = np.minimum(s, length-s)
    samples = np.array([project_rail(r, p.pts) for r in rails])
    nearest = np.argmin(samples[:,0], axis=0)
    d, _, y = samples[nearest,:,np.arange(len(nearest))].T
    floor = y.reshape(p.h.shape)-.035
    # Carry the street grade through both footways. Beyond the buildings
    # and verges leave the original DEM intact. The Kirjurinkatu side road
    # runs down alongside the stair instead of climbing with the treads.
    reach = 33 if deck.id in ('w24424772','w24552448') else 24
    along = ease((reach+16-abs(t))/16)
    p.blend(floor, along*ease((inside+17)/14))
    panels = deck.p['kansi'] = []
    strips = []
    rails_at_end = []
    thresholds = []
    for end, sign, top, runs in zip((0,length),(-1,1),axis[5:7],APPROACHES[deck.id]):
        origin = a+end*u
        r = (s-end)*sign
        # Close only exposed ends between the two elevated walks.
        # Leave the actual landing openings free of collision rails.
        if len(runs) == 2:
            cross = np.linspace(runs[0][2],runs[1][1],5)
            points = origin+np.outer(cross,n)
            rails_at_end.append(np.column_stack((points[:,0],np.full(5,top),
                                                 points[:,1],np.ones(5))).round(3).tolist())
        for source,lo,hi,run,toe,count in runs:
            # Drop the relief under the slab, then tie the far threshold
            # into the lattice. Keep the taper behind the lower sidewalk.
            stop = run-1 if count else run
            start = 1 if count else 0
            ramp = np.clip((r-start)/(stop-start),0,1)
            surface = top+(toe-top)*ramp
            side = np.maximum(lo-t,t-hi)
            mask = ease((run+12-r)/10)*ease((9-side)/7.5)
            p.blend(toe-.025, mask*ease((r-run+12)/10))
            thresholds.append((toe, ease((8-abs(r-run))/6)*ease((7-side)/5.5)))
            p.blend(np.minimum(p.h,surface-.035), mask*ease((r+1)/2))
            rows = np.linspace(start,stop,count+1) if count else np.linspace(0,run,int(np.ceil(run/1.6))+1)
            levels = np.linspace(top,toe,len(rows))
            if count:
                rows = np.r_[0,rows,run]
                levels = np.r_[top,levels,toe]
            # Cover independent millimetre rounding of the YLRE edges.
            rows[0] = -.004
            centres = origin+np.outer(rows,sign*u)
            sides = centres[:,None,:]+np.outer([lo,hi],n)
            xyz = np.stack((sides[:,:,0],np.broadcast_to(levels[:,None],sides.shape[:2]),
                            sides[:,:,1]),axis=2).round(3)
            if count:
                deck.p['kansiSteps'] = xyz[1:-1].tolist()
            # Same triangles for the concrete skin and the spatial index.
            pairs = np.concatenate((xyz[:-1],xyz[1:]),axis=1)
            order = [0,1,2,2,1,3] if sign>0 else [0,2,1,2,3,1]
            deck.p['faces'].append([PAVE,source,pairs[:,order].ravel().tolist()])
            strips.extend(sides[[0,-1]].reshape(-1,2))
            for rail in xyz.transpose(1,0,2):
                # The shared rail renderer subdivides each interval into
                # balusters. Keep the stair balustrade independent of tread count.
                if count:
                    rail = np.vstack((rail[0],rail[1:-1:4],rail[-2:]))
                    rail = rail[np.r_[True,np.any(np.diff(rail,axis=0),axis=1)]]
                rails_at_end.append(np.column_stack((rail,np.ones(len(rail)))).tolist())

            # The leading wall stands behind the through path. Return both
            # cheeks to the bank, closing the space under the sloping deck.
            front = 4 if not count else 2
            def section(distance):
                line = origin+sign*distance*u+np.outer([lo,hi],n)
                level = np.interp(distance,rows,levels)
                return np.column_stack((line[:,0],np.full(2,level),line[:,1])).round(3)
            face,back = section(front),section(stop)
            for left,right in (face,(face[0],back[0]),(back[1],face[1])):
                panels.append([left.tolist(),right.tolist(),float(min(top,toe)-8)])
            # Recess the buried end by more than the walker's capsule
            # radius so a ground step can enter the upper mesh.
            solid = np.vstack((face,section(run-1)[::-1]))[:,::2]
            city.kansi_blocks.append(sh.Polygon(solid).buffer(.04,join_style='mitre'))

    deck.p['flanks'].extend(rails_at_end)
    deck.p['kinds'] = sorted({kind for kind,_,_ in deck.p['faces']})
    # Diffuse residual DEM seams beside the banks without flattening
    # whole blocks. Pin the contact strips again after the filter.
    bank = ease((inside+35)/11)*ease((34-abs(t))/10)
    p.blend(gaussian_filter(p.h,3.8), bank)
    p.blend(floor, along*ease((inside+9)/7))
    for toe,weight in thresholds:
        p.blend(toe-.025,weight)
    if deck.id == 'w24424772':
        # YLRE s43365 and s43361 run alongside the upper walkway.
        # Sähköttäjänkatu returns to the DEM at the far end of this block.
        r = s-length
        road = np.interp(r,[0,20,40,56],[28.62,30.05,32.42,33.85])
        side = ease((18-t)/8)
        p.blend(road,side*ease((t+5)/6.5)*ease((r+1)/4)*ease((64-r)/8))
        side *= ease((t+1)/2.5)
        p.blend(28.55+.066*s,side*ease((2-s)/4)*ease((s+52)/8))

    # The outline is a broad phase only. The mesh lookup keeps the wells
    # and the gaps between the YLRE approach strips open.
    hull = sh.MultiPoint([*deck.p['outline'],*strips]).convex_hull
    deck.p['outline'] = list(hull.exterior.coords)[:-1]
    p.blend(floor, ease((4.4-d.reshape(p.h.shape))/1.8)*along)
    bank_steps(city,deck,p,s,t)
    # A sampled granite plinth follows each bank, including the side road.
    for panel in panels:
        left,right = np.array(panel[:2])
        count = int(np.ceil(np.linalg.norm((right-left)[::2])/1.85))
        xy = np.linspace(left,right,count+1)[:,::2]
        panel.append(city.land.height(xy).round(3).tolist())


def index_walls(walls, city):
    """Repeat the ground solids across tile boundaries for exact walk sweeps."""
    from .geo import T
    for i, shape in enumerate(city.kansi_blocks):
        x,z,right,bottom = shape.bounds
        ring = np.asarray(shape.exterior.coords)[:-1].round(3).tolist()
        for j in range(int((x-1)//T),int((right+1)//T)+1):
            for k in range(int((z-1)//T),int((bottom+1)//T)+1):
                walls[j,k].append([f'kansi-{i}',[ring]])


def prepare(city):
    rails = [r for r in city.routes if r.key in ('13-0','13-1','11-0','11-1')]
    city.kansi_blocks = []
    if not rails:
        return
    models = []
    ways = city.ways.by_id
    for name,key,ids,inventory,ya,yb,rise,depth in SPANS:
        streets = [city.streets.by_id[f's{k}'] for k in inventory]
        members = [ways[f'w{k}'] for k in ids]
        poly = geometry(key,streets,ways)
        direction = [.97376,-.2276] if key == 'w26345620' else [.2276,.97376]
        a,u,n,length = frame(poly,direction)
        axis = [*a,*u,length,ya,yb,rise]
        faces = []
        rest = poly
        for source in streets:
            kind = {'Asfalttibetoni':ROAD,'Betonikivi':STONE}.get(source.get('materiaali'),PAVE)
            faces.append((kind,source.id,rest.intersection(source.g)))
            rest = rest.difference(source.g)
        faces.append((faces[0][0],key,rest))
        deck = span(key,name,poly,axis,depth,faces,members,True,lambda xy: grade(axis,xy))
        deck.p['flanks'] = []
        for hole in poly.interiors:
            xy = sh.get_coordinates(hole.segmentize(1.7))
            deck.p['flanks'].append(np.column_stack((
                xy[:,0],grade(axis,xy),xy[:,1],np.ones(len(xy)))).round(3).tolist())
        condition(city,deck,rails)
        models.append(deck)
    owned = {k for m in models for k in [m.id,*m.get('members')]}
    city.crossings = Layer([d for d in city.crossings if d.id not in owned
                            and owned.isdisjoint(d.get('members',()))]+models)
    for model in models:
        city.shore.by_way.update(dict.fromkeys(model.get('members'),model))
