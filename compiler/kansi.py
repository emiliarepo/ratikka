"""Double-level streets in East Pasila. See docs/kansi.md for tie assumptions."""
import numpy as np
import shapely as sh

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


def condition(city, deck, rails):
    axis = deck.get('axis')
    a = np.array(axis[:2])
    u = np.array(axis[2:4])
    n = u[::-1]*(-1, 1)
    length = axis[4]
    width = np.ptp(sh.get_coordinates(deck.g)@n)/2
    junction = deck.id == 'w24552448'
    stair = deck.id == 'w24424772'
    p = Patch(city.land, deck.g.buffer(56 if junction else 24).bounds)
    s = ((p.pts-a)@u).reshape(p.h.shape)
    t = ((p.pts-a)@n).reshape(p.h.shape)
    inside = np.minimum(s, length-s)
    upper = grade(axis, p.pts).reshape(p.h.shape)
    samples = np.array([project_rail(r, p.pts) for r in rails])
    nearest = np.argmin(samples[:,0], axis=0)
    d, _, y = samples[nearest,:,np.arange(len(nearest))].T
    floor = y.reshape(p.h.shape)-.035
    # Remove the DEM's elevated imprint, including the gaps between lanes.
    # Retain the longitudinal tram grade across the whole street section.
    p.blend(floor, ease((width+10-abs(t))/7)*ease((inside+1)/2))
    landing = upper-.025
    if stair:
        # Kirjurinkatu YLRE s533163, descending towards the northern street.
        landing -= 5.85*np.clip((-s-1)/13,0,1)
    if junction:
        west = ease((t+1.5)/3)
        landing -= (1-west)*5.1*np.clip((-s-1)/13,0,1)+west*4.65*np.clip((-s-1)/46,0,1)
    reach = np.where((s<0) & (t>0), 54, 22) if junction else 22
    p.blend(landing, ease((reach+inside)/8)*ease((4.1-inside)/2.8)
            *ease((width+6-abs(t))/4.5))
    p.blend(floor, ease((4.4-d.reshape(p.h.shape))/1.8)*ease((width+16-abs(t))/5))

    if stair or junction:
        # Keep a continuous collision slope beneath the individual treads.
        # Move the eastern flight clear of the longer western ramp.
        offset, half, count = (-4.2,1.18,30) if junction else (0,1.36,34)
        flights = []
        for step in np.linspace(1,14,count+1):
            pair = a-step*u+np.outer([offset-half,offset+half],n)
            heights = city.land.height(pair)
            flights.append(np.column_stack((pair[:,0],heights,pair[:,1])).round(3).tolist())
        deck.p['kansiSteps'] = flights
        for rail in np.swapaxes(flights,0,1):
            city.kansi_blocks.append(sh.LineString(rail[:,::2]).buffer(.05))

    # A recessed face and short returns hide the metre-grid transition.
    # Keep the collision line below the deck, inside the walkable threshold.
    panels = []
    for end, sign in ((0,1),(length,-1)):
        c = a+u*(end+sign*3.65)
        for left,right in ((c-width*n,c+width*n),
                           *((c+k*width*n,c+k*width*n-sign*u*3.5) for k in (-1,1))):
            points = np.array([left,right])
            levels = grade(axis,points)
            panels.append([*np.column_stack((points[:,0],levels,points[:,1])).tolist(),
                           float(min(levels)-8)])
            city.kansi_blocks.append(sh.LineString(points).buffer(.24))
    deck.p['kansi'] = panels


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
