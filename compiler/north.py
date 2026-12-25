"""Continuous terminal rail and shared elevation profiles north of Nihti."""
import numpy as np
from scipy.interpolate import PchipInterpolator
from scipy.ndimage import gaussian_filter1d, minimum_filter1d
from shapely import LineString, Point, STRtree
from shapely.ops import substring

from . import nihti
from .geo import LINES, ROOT, read, xz
from .rail import Alignment, bounded
from .speeds import audit, capped


def blend(x):
    a=np.clip(x,0.,1.)
    return a*a*(3-2*a)


def joined(route, before=None, after=None):
    """The half-car beyond a terminal belongs to the continuing physical rail."""
    xyz=list(route.coords)
    if after:
        assert Point(route.coords[-1]).distance(Point(after.coords[0]))<.01
        xyz.extend(list(substring(after,0,45).coords)[1:])
    if before:
        assert Point(route.coords[0]).distance(Point(before.coords[-1]))<.01
        xyz=list(substring(before,before.length-65,before.length).coords)[:-1]+xyz
    return xyz


def pair(service,number):
    a,b=number+'-0',number+'-1'
    f,r=service[a],service[b]
    if f.get('fallback') or r.get('fallback'):
        raise ValueError(f'Both {number} tracks must be matched before grading')
    if number=='13':
        bounds=nihti.connect(r,f)
    out,back=(LineString(xz(p['points'])) for p in (f,r))
    # Asemapäällikönkatu has a pair of angular OSM joins in the middle
    # of one curve. Fit equally spaced samples with tangential entry and
    # exit, keeping the endpoints and maximum displacement under control.
    p=out.project(Point(-353.3,-3363.9))
    if out.interpolate(p).distance(Point(-353.3,-3363.9))>.7:
        raise ValueError('Resurvey Asemapäällikönkatu')
    u=np.arange(-33,33.01,.5)
    pts=np.array([out.interpolate(p+s).coords[0] for s in u])
    weight=blend((32-np.abs(u))/15)[:,None]
    smooth=gaussian_filter1d(pts,6,axis=0)
    curve=pts+weight*(smooth-pts)
    # Pin the fitted curve halfway back to the mapped turnout node.
    # A rigid shift through the curve preserves a smooth turn rate.
    switch=Point(-348.581,-3369.604)
    arc=LineString(curve)
    tip=arc.interpolate(arc.project(switch))
    curve+=weight*.5*(np.array(switch.coords[0])-np.array(tip.coords[0]))
    if np.max(np.linalg.norm(curve-pts,axis=1))>.4:
        raise ValueError('Review the Pasila curve against the track centre')
    out=LineString([*list(substring(out,0,p-33).coords)[:-1],*curve,
                    *list(substring(out,p+33,out.length).coords)[1:]])
    if number=='13':
        exterior=LineString(xz(nihti._tracks()[nihti.EXIT].coords))
        entry=exterior.project(Point(out.coords[0]))
        if entry<60:raise ValueError('Short Nihti departure')
        lead=list(substring(exterior,entry-60,entry).coords)[:-1]
        yield Alignment(a,f,lead+joined(out,after=back),60)
        route=Alignment(b,r,joined(back,before=out),65)
        route.loop=nihti.loop_mask(route.chain,bounds)
        yield route
    else:
        yield Alignment(a,f,joined(out,back,back),65)
        yield Alignment(b,r,joined(back,out,out),65)


def anchors(r):
    docs=[read(ROOT/'compiler/overrides/13.json')]
    if r.key.startswith('11'):docs.append(read(ROOT/'compiler/overrides/11-south.json'))
    rows=sorted(row for doc in docs for row in doc['projected'][r.key])
    s,x,z,y,*_=np.array([row[:4] for row in rows]).T
    # Guard the survey against later automatic rematching of GTFS.
    px,pz=[np.interp(s,r.chain,a) for a in r.xy.T]
    error=np.hypot(px-x,pz-z)
    if error.max()>1.5:
        raise ValueError(f'Reproject {r.key} controls at {s[np.argmax(error)]}, drift {error.max():.2f}')
    return s,y


def on_axis(r,xy):
    """Continuous station, distance to axis, smoothed profile elevation."""
    from .terrain import project_rail
    d,s,h=project_rail(r,xy)
    return s,d,h


def profile(r,base):
    s,h=anchors(r)
    raw=PchipInterpolator(s,h)(np.clip(r.chain,s[0],s[-1]))
    local=bounded(raw,.049*np.diff(r.station))
    # Prefer the same centre-line samples on shared roads, including bridge
    # gradients on line 12. Blend branches *before* changing binding.
    best=np.full_like(local,1e6)
    weight=np.zeros_like(local)
    target=local.copy()
    for ref in base:
        u,d,y=on_axis(ref,r.xy)
        take=d<best
        influence=blend((16-d)/13.8)
        weight[take]=influence[take]
        target[take]=y[take]
        best[take]=d[take]
    r.h=bounded(local*(1-weight)+target*weight,.0495*np.diff(r.station))
    # No vertical discontinuities between two lines using the same rail.
    r.h+=blend((best*-1+6)/4)*(target-r.h)
    r.finish()
    road_speeds(r,base)


def road_speeds(r,base):
    # Posted limits are incomplete. Use a conservative game profile on new
    # streets, with bends limited independently by their measured radii.
    theta=np.unwrap(np.arctan2(r.tangent[:,1],r.tangent[:,0]))
    curvature=np.abs(np.gradient(gaussian_filter1d(theta,4),r.station))
    speed=np.clip(np.sqrt(1.05/np.maximum(curvature,.0001))*3.6,15,45)
    speed=minimum_filter1d(speed,13)
    for stop in r.stops:
        near=abs(r.station-stop['s'])<30
        speed[near]=np.minimum(speed[near],30)
    speed[r.station<95]=20
    speed[r.station>r.line.length-90]=20
    r.limit=(np.floor(speed/5)*5).astype(int)
    for ref in base:
        u,d,_=on_axis(ref,r.xy)
        hit=d<.25
        r.limit[hit]=np.interp(u[hit],ref.station,ref.limit).round().astype(int)
    if hasattr(r,'loop'):
        r.limit[r.station>r.stops[-2]['s']]=15


def flat_join(a,b):
    # Refit the two redundant 45 m tails on one common profile through the
    # shared boarding area. This also ties the two vertical derivatives.
    delta=a.stops[-1]['s']-b.stops[0]['s']
    ta=a.station-delta
    left,right=0.,min(ta[-1],b.station[-1])
    knots=np.arange(-35.,right+40,.5)
    u=blend((knots-left)/(right-left))
    combined=np.interp(knots,ta,a.h)*(1-u)+np.interp(knots,b.station,b.h)*u
    curved=gaussian_filter1d(combined,12,mode='nearest')
    for axis,t in [(a,ta),(b,b.station)]:
        w=blend((t+23)/23)*blend((right+23-t)/23)
        axis.h+=w*(np.interp(t,knots,curved)-axis.h)
        axis.finish()


def paired_hill(a,b):
    """Fit the Haakoninlahdenkatu crest to one vertical section per cross street."""
    mask=(a.station>300)&(a.station<880)
    s=a.station[mask]
    t,d,h=on_axis(b,a.xy[mask])
    # Differing inside and outside curve lengths matter here. A grade that
    # fits the longer running line can be too steep for the shorter one.
    longitudinal=gaussian_filter1d(t,2.4)
    if np.any(np.diff(longitudinal)>=0) or d.max()>7:
        raise ValueError('Recheck the parallel tracks above Haakoninlahti')
    # The lower envelope is independent of route traversal order. Do not
    # reconstruct it from either line's one-sided gradient clamp.
    step=np.minimum(np.diff(s),-np.diff(longitudinal))
    total=np.r_[0,np.cumsum(step*.0486)]
    raw=.5*(a.h[mask]+h)
    lower=np.minimum.accumulate(raw-total)+total
    lower=np.minimum(lower,np.minimum.accumulate((raw+total)[::-1])[::-1]-total)
    target=gaussian_filter1d(lower,5)
    for r,along in ((a,a.station),(b,np.interp(b.station,longitudinal[::-1],s[::-1]))):
        w=blend((along-350)/95)*blend((843-along)/18)
        r.h+=w*(np.interp(along,s,target)-r.h)
        r.finish()


def extend(service,first):
    if '13' not in LINES:return []
    extra=[]
    for number in LINES[1:3]:
        a,b=pair(service,number)
        for r in (a,b):
            profile(r,[*first,*extra])
        # The two Asemapäällikönkatu tracks share a slab just 2.7 m
        # apart. Survey anchors on opposite approaches were rounded on
        # different longitudinal sections, raising one rail up to 20 cm.
        # Use the same along-slope coordinate across the running width.
        if number=='11':paired_hill(a,b)
        if number=='13':
            _,d,h=on_axis(b,a.xy)
            join=blend((a.station-4390)/42)*blend((4570-a.station)/38)
            joint=join*blend((7-d)/3)
            adjusted=bounded(a.h+joint*(h-a.h),.04925*np.diff(a.station))
            a.h+=blend((a.station-4350)/40)*blend((4590-a.station)/40)*(adjusted-a.h)
            a.xyz[:,1]=a.h
        # Pasila is a through platform on the same-direction turning loop.
        speed=(a.limit.copy(),b.limit.copy())
        flat_join(a,b)
        if number=='11':flat_join(b,a)
        a.limit,b.limit=speed
        extra.extend((a,b))
    checks=audit([r.key for r in extra])
    for r in extra:
        r.limit=capped(r.chain,r.limit,checks[r.key])
    return extra


def turns(table):
    for line in LINES[1:3]:
        for direction in (0,1):
            table[f'{line}-{direction}']=dict(to=f'{line}-{1-direction}',reverse=False)
    if '13' in LINES:table['13-1']['connector']=True
    if '2' in LINES:
        from .kierros import turns as link
        link(table)
    if '5' in LINES:
        from .central import turns as connect
        connect(table)
    return table


def register(land):
    """Project both extremities of a physical structure into each sharing service."""
    for bridge in land.bridges:
        for route in land.routes[2:]:
            if not route.key.startswith('11'):continue
            key,ref=('r',land.routes[1]) if route.key=='11-0' else ('s',land.routes[0])
            endpoints=ref.pose(np.array([bridge[key+str(i)] for i in [0,1]]))
            s,d,_=on_axis(route,endpoints[:,[0,2]])
            # The Nihti turnouts diverge inside the Finkensilta landing,
            # while the other end still runs on the same pair of rails.
            if min(d)>.05 or max(d)>.6: continue
            if max(d)>.18 and bridge['kind']!='finken':
                raise ValueError(f'Check turnout at {bridge["name"]} on {route.key}')
            if abs(abs(np.diff(s)[0])-abs(bridge[key+'0']-bridge[key+'1']))>.35:
                raise ValueError(f'Check full span at {bridge["name"]} on {route.key}')
            bridge.setdefault('ranges',{})[route.key]=sorted(s.round(4).tolist())


def bridge_mask(bridges,route):
    on=np.zeros(len(route.xy),dtype=bool)
    for br in bridges:
        if route.key=='12-0':a,b=br['s0'],br['s1']
        elif route.key=='12-1':a,b=br['r0'],br['r1']
        elif route.key in br.get('ranges',{}):
            a,b=br['ranges'][route.key]
        else:continue
        on|=(route.station>a-.25)&(route.station<b+.25)
    return on


def approaches(ways,routes):
    """Streets that lead onto a bridge over a tram line, as far as the bed beside the track reaches."""
    from .layout import width
    lines=STRtree([r.line for r in routes])
    out=[]
    for f in ways:
        if f.get('bridge') in (None,'no') or not f.get('highway') or f.g.geom_type!='LineString':continue
        if not len(lines.query(f.g,predicate='intersects')):continue
        for end in (f.g.coords[0],f.g.coords[-1]):
            p=Point(end)
            for o in ways.near(p,.02):
                if (o.get('highway') and o.get('bridge') in (None,'no') and o.get('tunnel') in (None,'no') and
                        o.g.geom_type=='LineString' and min(p.distance(Point(o.g.coords[k])) for k in (0,-1))<.02):
                    half=width(o,o.get('highway'))/2+1
                    out.append(o.g.intersection(p.buffer(45)).buffer(half,cap_style='flat'))
    return [g for g in out if not g.is_empty]


def sunken(ways,routes):
    """Paths that lead down into a tunnel beside a tram line, with the tunnel, as far as the bed beside the track reaches."""
    from .layout import width
    from .underpasses import PATHS,tunnel
    lines=STRtree([r.line for r in routes])
    out=[]
    for f in ways:
        if not tunnel(f) or f.get('highway') not in PATHS or f.g.geom_type!='LineString':continue
        # Below the line itself its own bridge decides.
        if not len(lines.query(f.g,predicate='dwithin',distance=45)) or len(lines.query(f.g,predicate='intersects')):continue
        for end in (f.g.coords[0],f.g.coords[-1]):
            p=Point(end)
            for o in ways.near(p,.02):
                if (o.get('highway') in PATHS and o.get('bridge') in (None,'no') and o.g.geom_type=='LineString' and
                        o.get('area')!='yes'):
                    out.append(o.g.intersection(p.buffer(45)).buffer(width(o,o.get('highway'))/2+1,cap_style='flat'))
    return [g for g in out if not g.is_empty]


def condition(land):
    """Blend the ground towards a single physical bed instead of stacking edits."""
    if len(land.routes)<3:return
    from .geo import X0,Z0
    from .terrain import stencil
    z,x=np.where(stencil([r.line.buffer(22) for r in land.routes[2:]]))
    coords=np.column_stack((x+X0,z+Z0))
    dist=np.full(len(x),1e5)
    y=np.zeros_like(dist)
    # A crossing shared with 12 must not project the deck onto the sea bed.
    other=dist.copy()
    from .geo import FULL
    for i,r in enumerate(land.routes):
        # The blend ends at 21 m. Query only the local portion of the
        # corridor, with room for the half-metre input samples and both rails.
        if FULL:
            near=np.flatnonzero(np.isfinite(r.tree.query(coords,distance_upper_bound=26)[0]))
        else:
            near=slice(None)
        section=coords[near]
        station,d,h=on_axis(r,section)
        if i==0:
            sx=np.full(len(x),-1e4)
            sx[near]=station
        closer=d<dist[near]
        if r.key.startswith('15-'):
            for section in land.jokeri_inventory[r.key]:
                if section['kind'] in ('bridge','lower','tunnel'):
                    closer &= (station<section['start']) | (station>section['end'])
        # The lower roads and valley must not take their height from a tram
        # crossing on the upper deck. The dedicated structure fits the ends.
        if r.key.split('-')[0] in ('6','8','7','1','1T'):
            dx,dz=section.T
            u=(dx-923)*.307-(dz+3456)*.952
            v=(dx-923)*.952+(dz+3456)*.307
            closer &= ~((abs(v)<22)&(u>-134)&(u<64))
            closer &= ~((abs(dx-1010)<30)&(abs(dz+2172)<20))
        hits=near[closer] if FULL else closer
        dist[hits]=d[closer]
        y[hits]=h[closer]
        if i==1:other=dist.copy()
    tie=blend((other-1.6)/1.8)
    h=land.h[z,x]
    cover=blend((21-dist)/16.7)*tie
    # The existing 12 terrain below engineered structures has priority.
    gap=np.zeros(len(x),dtype=bool)
    for b in land.bridges:
        if not b.get('ranges'):continue
        gap|=(sx>=b['s0']-1)&(sx<=b['s1']+1)&(other<19)
    cover[gap|land.water[z,x]]=0
    # A street that climbs to a bridge over the line keeps its own level beside the track.
    if getattr(land,'approaches',None):
        up=stencil(land.approaches)[z,x].astype(bool)
        cover[up&(dist>4.4)&(np.abs(h-y)>1.5)]=0
    # So does a path on its way down to a tunnel. It meets the bed where it is back at that level.
    if getattr(land,'sunken',None):
        down=stencil(land.sunken)[z,x].astype(bool)&(dist>2.4)
        cover[down]*=1-blend((y-h-.3)/.9)[down]
    land.put((z,x),h+(y-.035-h)*cover)


def canals(city):
    """Share the two canal bridge planes with the rail and its approaches."""
    if len(city.routes)<3:return
    from .crossings import grade
    from .geo import X0,Z0
    from shapely import contains_xy
    land=city.land
    land.canals=[city.crossings.by_id[k] for k in ('w1103242090','w637973481')]
    for r in city.routes:
        if r.key.split('-')[0] not in ('13','11'):continue
        for f in land.canals:
            hit=np.flatnonzero(contains_xy(f.g,*r.xy.T))
            if not len(hit):raise ValueError(f'Missing canal {f.id} on {r.key}')
            start,end=r.station[hit[[0,-1]]]
            weight=blend((np.minimum(r.station-start,end-r.station)+12)/10)
            target=grade(f.get('axis'),r.xy)+.035
            r.h+=(target-r.h)*weight
        r.xyz[:,1]=r.h
    for f in land.canals:
        margin=7
        a,b,c,d=np.asarray(f.g.buffer(margin).bounds).astype(int)
        x,z=np.meshgrid(np.arange(a,c+1),np.arange(b,d+1))
        p=np.stack([x,z],axis=-1)
        import shapely as sh
        ratio=blend((margin-sh.distance(sh.points(p),f.g))/(margin-1.6))
        local=np.s_[b-Z0:d-Z0+1,a-X0:c-X0+1]
        h=land.h[local]
        ratio[land.water[local]]=0
        land.put(local,h+(grade(f.get('axis'),p)-h)*ratio)


def supported(land,r):
    """Sample actual ground, canal, brook and Pasila decks at the running level."""
    from . import pasilansilta,vallila
    from .crossings import grade
    from shapely import contains_xy
    ground=land.height(r.xy)
    wet=land.in_water(r.xy)
    for f in getattr(land,'canals',[]):
        hit=contains_xy(f.g,*r.xy.T)
        ground[hit]=grade(f.get('axis'),r.xy[hit])
        wet[hit]=False
    ground=vallila.deck_heights(land,r,ground)
    ground=pasilansilta.deck_heights(land,r,ground)
    if hasattr(land,'arabia_decks'):
        from .arabia import supported as upper_roads
        ground=upper_roads(land,r,ground)
    if hasattr(land,'jokeri_decks'):
        from .jokeri_bridges import supported as light_rail
        ground,wet=light_rail(land,r,ground,wet)
    return ground,wet
