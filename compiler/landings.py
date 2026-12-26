"""Condition the common metre lattice. Higher priority work stays above the DEM."""
import numpy as np
from shapely.ops import split
import shapely as sh
from .geo import Feature, X0, Z0, X1, Z1, parts


def shore(ways, source):
    """Choose portions of surveyed coastline instead of a construction-era inlet."""
    water=source.g
    # The city model includes a rectangular notch through the Finkensilta
    # junction. Both mapped shoreline and YLRE road s650078 cross that notch.
    # Select the actual landward half of w892348107 west of the bridge face.
    coast=ways.by_id['w892348107']
    window=sh.box(1714,-960.7,1744,-936.7)
    body,=[p for p in split(window,coast.g).geoms if p.contains(sh.Point(1716,-949))]
    patch=water.intersection(body)
    if coast.get('natural')!='coastline' or not 150<patch.area<310:
        raise ValueError('Recheck Finkensilta street, sea and track support against this source edition')
    # Preserve the southern skerry. Remove only the part of the eastern shelf
    # on the seaward side of w1064047152 north of the rock's channel.
    island=ways.by_id['w1064047152']
    frame=sh.box(2590,-750,2710,-627)
    if island.get('natural')!='coastline' or not island.g.is_ring:
        raise ValueError('Check the new Palosaari shore outline')
    voids=frame.difference(water).difference(sh.Polygon(island.g))
    shelf,=[g for g in parts(voids) if g.area>490 and not g.intersects(frame.boundary)]
    exposed=shelf.intersection(sh.box(2590,-750,2710,-672.7))
    if not 290<exposed.area<590:
        raise ValueError('Reconsider Palosaari reclamation and south skerry for new shoreline')
    result=water.difference(patch).union(exposed)
    if not result.is_valid:
        raise ValueError('Broken restoration of sea polygon')
    return Feature(source.id,result,source.p)


def ease(u):
    v=np.clip(u,0.,1.)
    return v*v*(3.-2*v)


class Patch:
    """World-coordinate view into one shared lattice, including dry mask."""
    def __init__(self,land,region):
        a,b,c,d=np.rint(region).astype(int)
        a,b,c,d=max(a,X0),max(b,Z0),min(c,X1+1),min(d,Z1+1)
        subset=np.s_[b-Z0:d-Z0,a-X0:c-X0]
        self.area=subset
        self.h=land.h[subset]
        self.dry=~land.water[subset]
        self.x,self.z=np.meshgrid(np.arange(a,c),np.arange(b,d))
        self.pts=np.column_stack((self.x.ravel(),self.z.ravel()))
        self.land=land

    def blend(self,target,w):
        w=np.clip(w,0.,1.)*self.dry
        self.put(self.h+w*(target-self.h))

    def put(self,heights):
        self.land.put(self.area,heights)

    def distance(self,line):
        return sh.distance(sh.points(self.pts),line).reshape(self.h.shape)

    def clearance(self):
        dist=np.full(len(self.pts),1.e4)
        for route in self.land.routes:
            dist=np.minimum(dist,route.tree.query(self.pts)[0])
        return dist.reshape(self.h.shape)


def prep(land):
    """Remove obsolete supports, set the shore grade, then derive corridors."""
    p=Patch(land,(554,-964,767,-837))
    x,z=p.x,p.z
    # Old bridge and ramp removed. Reconstruct the common terrace first, then
    # add the surveyed, higher road ribbon over the lower promenade.
    dry=ease((x-558)/36)*ease((766-x)/44)*ease((z+965)/43)
    p.blend(2.77+.07*np.cos((x-660)/55),dry)
    p=Patch(land,(590,-799,697,-705))
    x,z=p.x,p.z
    lower=ease((x-590)/25)*ease((694-x)/28)*ease((-z-705)/32)
    p.blend(1.86+.038*(z+750).clip(0,30),lower)
    # The high strip here is the demolished bridge, perpendicular to the
    # current tramway. A single extrapolated survey ridge cuts all four lanes.
    p=Patch(land,(548,-1067,749,-926))
    x,z=p.x,p.z
    w=ease((x-548)/43)*ease((748-x)/39)*ease((z+1067)/70)
    p.blend(4.22+.43*ease((z+1032)/85)-.0037*np.abs(x-654),w)
    # Replace the stockpile topography left between the two quays at Nihti.
    # Preserve the measured channel edges, separate high land and new rails.
    p=Patch(land,(1340,-1160,1746,-754))
    x,z=p.x,p.z
    w=ease((x-1341)/38)*ease((z+1160)/44)*ease((-z-754)/48)*ease((1746-x)/21)
    wharf=3.38+.0014*(x-1400)+.0018*(z+965).clip(-138,44)
    p.blend(wharf,w)
    # At-grade portions of the new island approach. Use a plane tied to the
    # measured running grade. It ends at the revised water mask.
    p=Patch(land,(1680,-999,1745,-911))
    p.blend(4.235+.013*(p.x-1720)+.006*(p.z+949),
            ease((p.x-1680)/24)*ease((p.z+999)/29)*ease((-p.z-911)/26))


def primary(land):
    """Meet each outer walking strip without raising the passage underneath."""
    for b in land.bridges:
        for end in (0,-1):
            if (b['kind']=='cable' and not end or
                b['kind']=='passage' and b['left']<5 and end):
                continue  # shared Palosaari / main-span seam
            x,y,z,u,v=b['points'][end]
            p=Patch(land,(x-32,z-32,x+33,z+33))
            d=((p.x-x)*u+(p.z-z)*v)*(1 if end else -1)
            across=(p.z-z)*u-(p.x-x)*v
            width=np.where(across>0,b['right'],b['left'])
            # Full height on the abutment and a feathered approach. Blend only
            # outside the running bed. In the first metre use the deck datum.
            w=ease((18-d)/16)*ease((d+2.6)/1.45)
            w*=ease((np.abs(across)-4.5)/3)*ease((width+4-np.abs(across))/3)
            w*=ease((p.clearance()-1.6)/1.25)
            p.blend(y-.035,w)


def canal(land,ways):
    # The smooth Nihdinkanava footway is 1–3 m from a vertical quay.
    # The previous DEM put some of its walkable surface below sea level.
    axis=ways.by_id['w1277881301'].g
    p=Patch(land,axis.buffer(13).bounds)
    d=p.distance(axis)
    along=(p.x-1530)*.833+(p.z+1150)*.553
    crown=3.325+.00021*along
    p.blend(crown,ease((10-d)/6.7))


def finish(city):
    canal(city.land,city.ways)
    primary(city.land)
    from .secondary import approaches
    approaches(city)
