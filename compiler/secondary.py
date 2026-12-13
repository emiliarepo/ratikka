"""Local exceptions to the single-profile bridge model. See docs/secondary.md."""
import numpy as np
import shapely as sh

from .geo import Feature
from .layout import PAVE

METRO = 'w731943690'
BRYGA = ('w631518600', 'w1095467434')
SAUNA = 'b874238'


def bryga(ways):
    """Two separate mapped spans over the metro and their roof paths."""
    from .crossings import triangles
    for outline, member, south, north, low, high in (
        ('w1095467437', BRYGA[0], 'w1095467432', 'w1450016903', 22.92, 26.34),
        ('w1095467436', BRYGA[1], 'w1075172468', 'w1075172467', 22.24, 25.78),
    ):
        span = sh.Polygon(ways.by_id[outline].g)
        line = ways.by_id[member].g
        a, b = np.array(line.coords)[[0,-1]]
        u = (b-a)/np.linalg.norm(b-a)
        if ways.by_id[member].get('level') != '5' or not span.buffer(.05).covers(line):
            raise ValueError(f'Recheck Bryga deck {outline}')
        # At either abutment the roof mesh has a sharp vertical wall.
        # Reach the measured upper plane before the wall.
        def height(xz):
            return low+(high-low)*np.clip(((xz-a)@u-1)/(line.length-2),0,1)
        patches = [(outline,span)]
        for key in (south,north):
            g = ways.by_id[key].g
            patches.append((key,sh.Polygon(g) if g.is_ring else g.buffer(1.55)))
        area = sh.union_all([g for _,g in patches])
        coords = np.array(area.exterior.coords)
        s = (coords-a)@u
        axis = [*(a+s.min()*u),*u,np.ptp(s),low,high,0.]
        faces = []
        rest = area
        for key,g in patches:
            faces.append([PAVE,key,triangles(rest.intersection(g),axis,height)])
            rest = rest.difference(g)
        edge = np.array(area.exterior.segmentize(1.4).coords)
        mid = (edge[1:]+edge[:-1])*.5
        # Only the spans have parapets. Keep park approaches open.
        rail = sh.dwithin(sh.points(mid),span.boundary,.01)
        rim = np.column_stack((edge[:,0],height(edge),edge[:,1],np.r_[rail,False]))
        members = [member] if member == BRYGA[0] else [member,'w1450016886']
        yield Feature(outline,area,dict(way=outline,name='Bryga',source='outline',
            axis=axis,outline=coords[:-1].round(3).tolist(),meshLevels=True,
            depth=.39,rim=rim.round(3).tolist(),supports=[],members=members,
            faces=faces,kinds=[PAVE],ties=True))


def kulosaari(model):
    """Lower the detached northern cycle approach to Capellan puistotie."""
    # The slit in the bridge outline separates this ramp from the road.
    # It runs between municipal s580975/s614527 and the upper path.
    def lower(xyz):
        x,y,z = xyz.T
        side = z+1881.66-.226*(x-2028.4)
        use = (x>2025)&(x<2155)&(side<2.8)
        t = np.clip((x[use]-2028.4)/126.6,0,1)
        y[use] = 3.83+(y[use]-3.83)*t
    for _,_,values in model.p['faces']:
        xyz = np.asarray(values).reshape(-1,3)
        lower(xyz)
        values[:] = xyz.round(3).ravel().tolist()
    rim = np.array(model.p['rim'])
    lower(rim[:,:3])
    model.p.update(rim=rim.round(3).tolist(),meshLevels=True)


def approaches(city):
    """Restore the lower cross street after general deck reconciliation."""
    from .landings import Patch, ease
    from scipy.ndimage import distance_transform_edt
    # The DEM carries both neighbouring viaducts down to the shore as
    # solid banks. Lower only their dry footprints and the strip between.
    p = Patch(city.land,(1970,-1925,2130,-1810))
    side = p.z+1881.66-.226*(p.x-2028.4)
    across = ease((side+23)/7)*ease((42-side)/6)
    along = ease((p.x-1973)/29)*ease((2127-p.x)/27)
    bank = np.minimum(3.80+.012*(p.z+1882),.65+.15*distance_transform_edt(p.dry))
    p.blend(np.minimum(p.h,bank),across*along)
    g = city.ways.by_id['w792635991'].g
    road = sh.LineString([city.ways.by_id[k].g.coords[i] for k,i in
                         [('w1228248169',0),('w1161085125',0),('w1161085125',-1)]])
    patch = Patch(city.land,(1989,-1912,2042,-1840))
    d = np.minimum(patch.distance(g),patch.distance(road))
    w = ease((12-d)/7)*ease((patch.z+1911)/9)*ease((-1841-patch.z)/12)
    patch.blend(3.80+.012*(patch.z+1882),w)


def sauna_base(feature):
    """West retaining wall beneath Portus. The promenade is on the east."""
    if feature.id != SAUNA:
        return feature.g
    if feature.get('ratu') != 66382 or feature.get('tyyppi') != 'Sauna':
        raise ValueError('Recheck Portus sauna')
    return feature.g.intersection(sh.Polygon([(2135,-2040),(2155,-2040),
                                              (2149,-2015),(2135,-2015)]))


def sauna_mesh(feature, mesh):
    """Keep the original roof and upper walls, add the supporting podium."""
    from .objects import prism
    upper = mesh.copy()
    upper[:,:,1] = np.maximum(upper[:,:,1],7.28)
    base = prism(sh.orient_polygons(sauna_base(feature)),mesh[:,:,1].min(),7.28)
    # Omit the internal podium lid, leaving the original soffit intact.
    return np.concatenate([upper,base[~(base[:,:,1]==7.28).all(axis=1)]])
