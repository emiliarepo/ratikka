"""Find short transverse interruptions in finished material rasters."""
import numpy as np
import shapely as sh

from .geo import Feature, Layer, T, cells
from .robust import square
from .spread import spread
from .layout import (GROUND, GRASS, WOOD, SHRUB, ROAD, ROADSETTS, CAST_ROAD,
                     PAVE, ASPHALT_WALK, CYCLE, ASPHALT_CYCLE)

MODES = {ROAD:'road', ROADSETTS:'road', CAST_ROAD:'road', PAVE:'walk',
         ASPHALT_WALK:'walk', CYCLE:'cycle', ASPHALT_CYCLE:'cycle'}
F = 3
HALO = 12


def sections(grid, x, z):
    """Report maximal equal spans with one metre of matching banks."""
    for axis, a in [('x', grid), ('z', grid.T)]:
        bare = np.isin(a, [GROUND, GRASS, WOOD, SHRUB])
        paved = np.isin(a, list(MODES))
        rows, cols = np.nonzero(paved[:, :-1] & bare[:, 1:])
        spans = {}
        for r, c in zip(rows.tolist(), cols.tolist()):
            if c < F-1 or c+10 >= a.shape[1]:
                continue
            end = c+1
            while end <= c+6 and bare[r,end]:
                end += 1
            m = int(a[r,c])
            mode = MODES[m]
            if end > c+6 or MODES.get(int(a[r,end])) != mode:
                continue
            same_left = all(MODES.get(int(v)) == mode for v in a[r,c-F+1:c])
            same_right = all(MODES.get(int(v)) == mode for v in a[r,end+1:end+F])
            if not (same_left and same_right):
                continue
            spans.setdefault((c+1,end,m), []).append(r)
        for (start,end,m), lines in spans.items():
            min_rows = 6 if MODES[m] == 'road' else 4
            if MODES[m] == 'walk' and end-start <= 2:
                min_rows = F
            first = last = lines[0]
            for r in [*lines[1:], lines[-1]+2]:
                if r > last+1:
                    if first > 0 and last+1 < len(a) and last-first+1 >= min_rows:
                        lo, hi = first, last+1
                        b = (start,lo,end,hi) if axis=='x' else (lo,start,hi,end)
                        bounds = tuple(v/F+origin for v,origin in zip(b,(x,z,x,z)))
                        yield axis, m, bounds
                    first = r
                last = r


def samples(axis, bounds):
    x,z,u,v = (round(t*F) for t in bounds)
    dx,dz = (F,0) if axis=='x' else (0,F)
    return np.array([((i+.5)/F,(j+.5)/F)
                     for i in range(x-dx,u+dx) for j in range(z-dz,v+dz)])


def level_ok(xy, heights):
    # A long cross-section can slope steadily. Reject a step anywhere within it.
    grid = np.asarray(heights).reshape(len(np.unique(xy[:,0])), -1)
    return (np.isfinite(grid).all() and np.ptp(grid) <= .55 and
            all((np.abs(np.diff(grid,axis=i)) <= .12/F).all() for i in (0,1)))


def protected(f):
    return (any(f.get(key) not in (None,'no') for key in
                ('barrier','bridge','tunnel','covered','indoor','construction','railway'))
            or any(f.get(key,'0')!='0' for key in ('layer','level'))
            or f.get('highway') in ('steps','construction','elevator')
            or f.get('natural')=='water' or f.get('waterway'))


def tpr_support(city, gap, m):
    """Return matching step-free TPR accessibility route IDs with supported level evidence."""
    if MODES.get(m) not in ('walk', 'cycle'):
        return []
    routes = getattr(city, 'accessibility_routes', None)
    if routes is None:
        return []
    matched = []
    for route in routes.near(gap, 1.5):
        if (route.get('step_free') is True and route.get('level_supported') is True
                and not route.get('steps') and not route.get('barrier')
                and route.g.intersects(gap.buffer(1.0))):
            matched.append(route.id)
    return sorted(matched)


def classify_gap(city, axis, m, bounds):
    """Evaluate a candidate gap and return (status, reason, feature_or_none).

    Ambiguous or unsupported off-route cases are flagged as 'unknown' rather than
    inventing geometry.
    """
    x,z,u,v = bounds
    length,width = (u-x,v-z) if axis=='x' else (v-z,u-x)
    mode = MODES[m]
    max_len = (5/F if mode in ('walk', 'cycle') else 1/F) + 1e-6
    narrow_walk = mode == 'walk' and width < 4/F - 1e-6
    if narrow_walk:
        max_len = 2/F + 1e-6
    if length > max_len or width > 7 or (narrow_walk and width < 1 - 1e-6):
        return 'unknown', 'span_out_of_bounds', None
    gap = sh.box(*bounds)
    nearby = city.surfaces.near(gap,.5)
    # Require both surveyed edges along the whole span, not just at its midpoint.
    xy = samples(axis,bounds)
    coord = xy[:,0 if axis=='x' else 1]
    lo,hi = (x,u) if axis=='x' else (z,v)
    ends = [xy[coord<lo],xy[coord>hi]]
    banks = []
    for side in ends:
        choices = [f for f in nearby if (MODES.get(f.get('material'))==mode if mode in ('walk','cycle') else f.get('material')==m) and
                   (f.id in city.streets.by_id or f.get('source') in city.ways.by_id)
                   and sh.contains_xy(f.g,*side.T).all()]
        if len(choices)!=1:
            return 'unknown', 'missing_or_ambiguous_bank', None
        bank = choices[0]
        if protected(city.ways.by_id.get(bank.get('source'),bank)):
            return 'rejected', 'protected_bank', None
        banks.append(bank)
    if banks[0].id==banks[1].id:
        return 'rejected', 'same_bank', None
    if narrow_walk and not all(f.id in city.streets.by_id for f in banks):
        return 'unknown', 'missing_municipal_bank', None
    has_street = any(f.id in city.streets.by_id for f in banks)
    tpr_ids = tpr_support(city, gap, m) if not has_street else []
    if not has_street and not tpr_ids:
        return 'unknown', 'no_municipal_or_tpr_support', None
    for f in nearby:
        if f.get('priority')>0 and (MODES.get(f.get('material'))!=mode if mode in ('walk','cycle') else f.get('material')!=m) and f.g.intersects(gap):
            return 'rejected', 'higher_priority_surface', None
    for layer,margin in ((city.tracks,4),(city.platforms,1),(city.crossings,1),
                         (city.bridges,2),(city.buildings,1),(city.trees,1),
                         (city.grass_beds,1),(city.land.sea,1)):
        if layer.near(gap,margin):
            return 'rejected', 'hazard_nearby', None
    if any(protected(f) for layer in (city.nodes,city.ways) for f in layer.near(gap,3)):
        return 'rejected', 'protected_feature_nearby', None
    if any(f.get('alatyyppi') in ('Portaat','Tukimuuri') or f.get('paatyyppi')=='Silta'
           for f in city.streets.near(gap,1)):
        return 'rejected', 'street_structure_nearby', None
    heights = city.land.height(xy)
    if not level_ok(xy,heights):
        return 'unknown', 'unsupported_level', None
    if city.land.in_water(xy).any():
        return 'rejected', 'in_water', None
    ids = sorted(f.id for f in banks)
    key = ':'.join([*ids,axis,*(str(round(t*F)) for t in bounds)])
    props = dict(material=m,priority=.5,sources=ids)
    if tpr_ids:
        props['tpr_routes'] = tpr_ids
    return 'repaired', 'ok', Feature('path-gap:'+key,gap,props)


def repair(city, axis, m, bounds):
    """Close supported gaps between mapped edges."""
    _, _, patch = classify_gap(city, axis, m, bounds)
    return patch


def additions(city, workers=1):
    from rasterio.transform import Affine
    from .space import paint
    n = T*F+2*HALO

    def one(cell):
        i,k,area = cell
        x,z = i*T-HALO/F,k*T-HALO/F
        layers = sorted(city.surfaces.near(area,6),key=lambda f:f.get('priority'))
        if not any(f.get('material') in MODES for f in layers):
            return []
        grid = paint(layers,(n,n),Affine.translation(x,z) @ Affine.scale(1/F))
        patches = []
        for axis,m,b in sections(grid,x,z):
            cx,cz = (b[0]+b[2])/2,(b[1]+b[3])/2
            if (int(cx//T),int(cz//T))!=(i,k):
                continue
            patch = repair(city,axis,m,b)
            if patch:
                patches.append(patch)
        return patches
    for patches in spread(one,cells(),workers,chunk=16,lost=[],at=square):
        yield from patches


def complete(city, workers=1):
    patches = sorted(additions(city,workers),key=lambda f:f.id)
    city.surfaces = Layer([*city.surfaces,*patches])
    city.counts['path_gaps'] = len(patches)
    city.counts['surfaces'] = len(city.surfaces)
