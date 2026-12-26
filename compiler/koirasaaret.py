"""Line 11 south. Reconcile the road reserve and old reclamation heights."""
import numpy as np
import shapely as sh
from scipy.ndimage import gaussian_filter
from shapely.ops import substring

from .geo import Feature, Layer, X0, Z0
from .layout import ASPHALT_CYCLE, ASPHALT_WALK, CYCLE, PAVE, ROAD, SETT
from .terrain import project_rail, smooth


def _streets(city, routes):
    # Ordered OSM centre lines, in tram travel order. Split at the transition
    # from divided carriageways to a single 7 m street and at Mirandankatu.
    def axis(*ids):
        coords = []
        for ref in ids:
            way = city.ways.by_id[f'w{ref}']
            part = list(way.g.coords)
            if coords and coords[-1] != part[0]:
                raise ValueError(f'Recheck Koirasaaret road join at {way.id}')
            coords.extend(part[1:] if coords else part)
        return sh.LineString(coords)

    west = axis(1546914785,1217137533,1123372063,1069537190,1157504808)
    east = axis(1069537191,1069537189,1069537192,745470374,1546914786)
    trunk = axis(1133540803,980848748)
    loop = axis(1217137531,1292909327,754999583,1217137530,996658560,576084794)
    if (west.coords[-1] != trunk.coords[0] or east.coords[0] != trunk.coords[0]
            or trunk.coords[-1] != loop.coords[0] or not loop.is_ring):
        raise ValueError('Recheck Koirasaaret road network against current OSM')
    ramp = sh.union_all([p.g for p in city.platforms if p.id in ('H0878','H0879','H0880','H0881')])
    strips = []

    def add(key, geom, material, priority):
        strips.append(Feature('koirasaaret-'+key, geom, dict(
            priority=priority, material=material, road=material==ROAD,
            path=material in (PAVE, ASPHALT_WALK, CYCLE, ASPHALT_CYCLE))))

    # In local x,z a positive offset faces the right-hand pavement. Use
    # independent edges on the divided hill, then both sides of the trunk.
    def outer(key, line, road, cycle, width, walk):
        def band(distance):
            return line.buffer(distance,single_sided=True)
        add(key+'-margin',band(cycle),SETT,7.1)
        add(key+'-walk',band(cycle+width+walk).difference(band(cycle+width)),ASPHALT_WALK,7.4)
        lane = band(cycle+width).difference(band(cycle))
        add(key+'-cycle',lane,CYCLE,7.6)
        if key in ('west','east'):
            add(key+'-tie',lane.intersection(sh.box(4100,130,4230,170)),ASPHALT_CYCLE,7.7)
        add(key+'-road',line.buffer(road),ROAD,10)

    # Between the two one-way roads the bus/tram reserve is paved. The
    # latest Hopealaakso tie-in (31409/1) changes cycle surfacing to black.
    median = sh.Polygon([*west.coords,*list(east.coords)[1:]])
    add('median',median,SETT,7.05)
    outer('west',west,1.9,3.8,1.5,3)
    outer('east',east,1.9,3.8,1.5,3)
    outer('south',trunk,3.5,7,1.5,3)
    outer('north',sh.reverse(trunk),3.5,7,1.5,3)
    # Close the triangular joint at the divided-road nose.
    nose = sh.Point(trunk.coords[0])
    add('nose',nose.buffer(8.5),SETT,7.15)
    # The outer cycle strips terminate at the southern junctions. No
    # cycleway across the bottom of the loop or along Mirandankatu on 30094.
    add('loop-walk',loop.buffer(7.4),PAVE,7.2)
    add('loop-road',loop.buffer(4.375),ROAD,10)
    # Take the west cycleway behind H0880, whose island projects farther
    # out than the old plan. Return to the 7 m offset after the platform.
    haakon = substring(loop,0,loop.project(sh.Point(3848,772)))
    stansvik = substring(loop,loop.project(sh.Point(3931,822)),loop.project(sh.Point(3996,707)))
    along = np.linspace(0,haakon.length,80)
    island=city.platforms.by_id['H0880'].g
    vertices=sh.points(sh.get_coordinates(island))
    foot=sh.line_locate_point(haakon,vertices)
    start,end=foot.min(),foot.max()
    setback=max(0.,sh.distance(haakon,vertices).max()+.3-7.)
    offset = 7+setback*smooth(along/max(start-3,1))*smooth((end+24-along)/21)
    pos = sh.get_coordinates(sh.line_interpolate_point(haakon,along))
    direction = np.gradient(pos,axis=0)
    right = direction[:,::-1]*(-1,1)/np.linalg.norm(direction,axis=1)[:,None]
    west_cycle = sh.LineString(pos+right*(offset+.75)[:,None])
    add('haakon-walk',haakon.buffer(13.7,single_sided=True),ASPHALT_WALK,7.3)
    add('haakon-cycle',west_cycle.buffer(.75),CYCLE,7.6)
    add('inside-cycle',haakon.buffer(-8.5,single_sided=True).difference(
        haakon.buffer(-7,single_sided=True)),CYCLE,7.6)
    add('inside-walk',haakon.buffer(-11.5,single_sided=True),ASPHALT_WALK,7.3)
    add('stansvik-walk',stansvik.buffer(13,single_sided=True),ASPHALT_WALK,7.3)
    add('stansvik-cycle',stansvik.buffer(9,single_sided=True).difference(
        stansvik.buffer(7,single_sided=True)),CYCLE,7.6)

    # Mixed-running asphalt follows the actual swept rail through turns
    # where a road chord cuts the corner. Preserve the mapped side roads.
    reach = sh.box(3800,147,4210,855)
    track = sh.union_all([r.line.intersection(reach) for r in routes])
    add('rail',track.buffer(1.65),ROAD,10)
    if not ramp.is_empty:
        add('islands',ramp.buffer(.55).difference(track.buffer(1.35)),PAVE,11)
    return strips


def grade(city):
    """Call once with final route heights and platforms before Space paints."""
    routes = {r.key:r for r in city.routes}
    if '11-0' not in routes and '11-1' not in routes:
        return
    pair = routes['11-0'], routes['11-1']
    streets = _streets(city,pair)
    # Work in a local window, leaving coastline, bed and shared junction
    # untouched. Blend the projected rail heights across the central seam.
    west,north,east,south = 3780,142,4240,895
    window = np.s_[north-Z0:south-Z0,west-X0:east-X0]
    h = city.land.h[window]
    wet = city.land.water[window]
    z,x = np.mgrid[north:south,west:east]
    coords = np.column_stack((x.ravel(),z.ravel()))
    a,_,u = project_rail(pair[0],coords)
    b,_,v = project_rail(pair[1],coords)
    distance = np.minimum(a,b).reshape(h.shape)
    target = (u+(v-u)*smooth(.5+(a-b)/4)).reshape(h.shape)-.035
    # Smooth the bisectors between the three arms inside the old spoil
    # heaps, keeping exact rail contact and the natural hillside outside.
    target += (gaussian_filter(target,5)-target)*smooth((distance-3)/10)
    fill = smooth((z-630)/115)
    weight = smooth((26+fill*24-distance)/(12+fill*17))*smooth((z-north)/5)
    # The eastbound line 12 bend reaches z=153. Keep its bed and
    # shoulders intact even where both corridors share the same window.
    corner = (z<175)&(x>4150)
    for key in ('12-0','12-1'):
        if key in routes:
            d,_,_ = project_rail(routes[key],coords[corner.ravel()])
            weight[corner] *= smooth((d-4)/4)
    dry = (~wet) & (weight>0)
    city.land.put(window,np.where(dry,h+(target-h)*weight,h))
    city.surfaces = Layer([*city.surfaces,*streets])
    city.counts['surfaces'] = len(city.surfaces)
