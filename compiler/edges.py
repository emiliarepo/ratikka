"""Optional line-corridor decoration. Never changes the navigation raster."""
from base64 import b64decode
from itertools import product
from types import SimpleNamespace

import numpy as np
from rasterio.transform import Affine
from scipy.ndimage import distance_transform_edt
from shapely import box

from .geo import Layer, T
from .layout import GROUND, ROAD, ROADSETTS, PAVE, STONE, SETT, CURB, CYCLE, TRAM, ASPHALT_CYCLE, ASPHALT_WALK, CAST_ROAD, WATER
from .objects import encode
from .space import burned, floored, paint

# Odd subdivision keeps one scanline sample exactly on each RC texel centre.
_STEPS = 33
_ROADS = (ROAD, ROADSETTS, CAST_ROAD)
_WALKS = (PAVE, STONE, SETT, CURB, ASPHALT_WALK)


def _scan(space, x, z, factor, n, vertical):
    """Supersample along links only. Store the centre of a transition interval."""
    area = box(x-1,z-1,x+T+1,z+T+1)
    layers = sorted(space.city.surfaces.near(area), key=lambda f: f.get('priority'))
    beds = [(f.g,1) for f in space.trackbeds.near(area)]
    sx, sz = (1,_STEPS) if vertical else (_STEPS,1)
    transform = Affine.translation(x-2/factor,z-2/factor) @ Affine.scale(1/(factor*sx),1/(factor*sz))
    shape = n*sz,n*sx
    data = floored(paint(layers,shape,transform), space.city.buildings.near(area), transform)
    if beds:
        bed = burned(beds,shape,transform)
        keep = np.ones(256,dtype=bool)
        keep[[ROAD,ROADSETTS,SETT,STONE,PAVE,CYCLE,ASPHALT_WALK,ASPHALT_CYCLE,CAST_ROAD]] = False
        data[(bed>0) & keep[data]] = TRAM
    return data.T if vertical else data


def _cuts(data, ids):
    rows, cols = np.nonzero(ids[:, :-1] != ids[:, 1:])
    cuts = np.zeros_like(ids)
    samples = data[rows[:,None],cols[:,None]*_STEPS+_STEPS//2+np.arange(_STEPS+1)]
    samples[:,0] = ids[rows,cols]
    samples[:,-1] = ids[rows,cols+1]
    # An intervening sliver may be narrower than the navigation raster.
    # Split between the first departure and final arrival in that case.
    first = np.argmax(samples != samples[:,:1],axis=1)
    last = _STEPS - np.argmax(samples[:,::-1] != samples[:,-1:],axis=1)
    values = np.clip((first+last+1)//2,1,_STEPS)
    # When the road fills an unmarked margin, the cut belongs on the surveyed bed
    # edge. Averaging the two edges puts a kink where the margin disappears.
    plain = ((samples == GROUND) | (samples == samples[:, :1]) | (samples == samples[:, -1:])).all(axis=1)
    road = (*_ROADS, CURB)
    start = plain & (samples[:, 0] == TRAM) & np.isin(samples[:, -1], road)
    end = plain & (samples[:, -1] == TRAM) & np.isin(samples[:, 0], road)
    values[start] = first[start]
    values[end] = last[end]+1
    # A curb or exposed strip of rail bed may fit between two centres.
    # Reserve 10x10 pairs of subintervals for each kind of narrow strip.
    lo = ((first-.5)*10/_STEPS).astype(int)
    hi = ((last+.5)*10/_STEPS).astype(int)
    for material,base in ((TRAM,134),(CURB,34)):
        strip = ((samples[:,0]!=material)&(samples[:,-1]!=material)&
                 (samples==material).any(axis=1)&(last>=first))
        values[strip] = base+lo[strip]*10+hi[strip]
    cuts[rows,cols] = values
    return cuts


def _contact(space,i,k,factor,n):
    """Soft contact at footprints and registered point features, including neighbours."""
    x,z = i*T,k*T
    pad = 3*factor
    size = n+2*pad
    origin = np.array([x,z])-(pad+.5)/factor
    transform = Affine.translation(x-(pad+1)/factor,z-(pad+1)/factor) @ Affine.scale(1/factor)
    area = box(x-4,z-4,x+T+4,z+T+4)
    buildings = [(f.g,1) for f in space.city.buildings.near(area)]
    ao = np.zeros((size,size))
    if buildings:
        inside = burned(buildings,ao.shape,transform)
        d = np.maximum(0,(distance_transform_edt(inside==0)-.5)/factor)
        ao = .45*np.exp(-d/.76)
    # Work in small windows around point contacts, preserving fractional centres.
    for key in product(range(i-1,i+2),range(k-1,k+2)):
        props = ((p[1],p[3],.48 if p[0] in ('seat','rack') else .28)
                 for p in space.props.get(key,()) if p[0]!='zebra')
        trees = ((p[0],p[2],min(1.1,p[3]*.062)) for p in space.plants.get(key,()))
        for px,pz,r in (*props,*trees):
            u,v = (np.array([px,pz])-origin)*factor
            a,b = max(0,int(u)-2*factor),max(0,int(v)-2*factor)
            c,e = min(size,int(u)+2*factor+1),min(size,int(v)+2*factor+1)
            if a>=c or b>=e:
                continue
            d2 = (np.arange(a,c)-u)**2+(np.arange(b,e)[:,None]-v)**2
            patch = ao[b:e,a:c]
            np.maximum(patch,.38*np.exp(-d2/(r*factor)**2),out=patch)
    return np.rint(ao[pad:-pad,pad:-pad]*64).astype('uint8')


def _bevel(space,i,k,factor,ground,h,v):
    """Unsigned distance to simple road/walk segments, in metres. Zero code = absent."""
    x,z = i*T,k*T
    n = len(ground)
    area = box(x-4,z-4,x+T+4,z+T+4)
    barriers = [(f.g.buffer(r),1) for layer,r in
                ((space.city.tracks,2.7),(space.city.platforms,1.1),(space.city.bridges,.8))
                for f in layer.near(area)]
    transform = Affine.translation(x-2/factor,z-2/factor) @ Affine.scale(1/factor)
    blocked = burned(barriers,ground.shape,transform)
    for key in product(range(i-1,i+2),range(k-1,k+2)):
        for kind,px,_,pz,_,width,_ in space.props.get(key,()):
            if kind=='zebra':
                radius = (width*.5+3)*factor
                tx,tz = (px-x)*factor+1.5,(pz-z)*factor+1.5
                if -radius<tx<n+radius and -radius<tz<n+radius:
                    blocked[(np.arange(n)-tx)**2+(np.arange(n)[:,None]-tz)**2<radius**2] = 1

    road = np.isin(ground,_ROADS)
    walk = np.isin(ground,_WALKS)
    # Each complete dual square supplies its four corners with a distance.
    # The outer guard vertices also need the adjacent tile's squares.
    valid = (road|walk)&(blocked==0)
    corners = [np.s_[:-1,:-1],np.s_[:-1,1:],np.s_[1:,1:],np.s_[1:,:-1]]
    cuts = np.stack((h[:-1,:-1],v[:-1,1:],h[1:,:-1],v[:-1,:-1]))
    good = np.logical_and.reduce([valid[q] for q in corners])
    count = sum(road[q].astype('uint8') for q in corners)
    rows,cols = np.nonzero(good & (cuts.max(axis=0)<=_STEPS) & (count>0)&(count<4)&((cuts>0).sum(axis=0)==2))
    dist = np.full(ground.shape,np.inf)
    seg,side = np.nonzero(cuts[:,rows,cols].T)
    t = (cuts[side,rows[seg],cols[seg]]-.5)/_STEPS
    u = np.where(side%2==0,t,side==1).reshape(-1,2)
    w = np.where(side%2==1,t,side==2).reshape(-1,2)
    dx,dz = u[:,1]-u[:,0],w[:,1]-w[:,0]
    for a,b in product((0,1),repeat=2):
        rx,rz = a-u[:,0],b-w[:,0]
        s = np.clip((rx*dx+rz*dz)/(dx*dx+dz*dz),0,1)
        np.minimum.at(dist,(rows+b,cols+a),np.hypot(rx-dx*s,rz-dz*s))
    return np.rint(np.maximum(0,128-128*dist/(factor*.48))).astype('uint8')


def _runs(values):
    """Pairs of (value, repeat count minus one), capped at 256 per run."""
    a = values.ravel()
    starts = np.union1d(np.flatnonzero(a[1:]!=a[:-1])+1,np.arange(0,len(a),256))
    sizes = np.diff(starts,append=len(a))
    return np.column_stack([a[starts],sizes-1]).astype('uint8').ravel()


def compile_edges(space,i,k,factor,surface):
    """Return optional JSON fields for a tile, using its unchanged centre IDs."""
    if factor not in (1, 3):
        return {}
    if surface.shape!=(T*factor+2,)*2:
        raise ValueError('Expected guarded RC ground raster')
    n = len(surface)+2
    scan = _scan(space,i*T,k*T,factor,n,False)
    padded = scan[:,_STEPS//2::_STEPS].copy()
    padded[1:-1,1:-1] = surface
    h = _cuts(scan,padded)
    del scan
    v = _cuts(_scan(space,i*T,k*T,factor,n,True),padded.T).T
    ao = _contact(space,i,k,factor,len(surface))
    bevel = _bevel(space,i,k,factor,padded,h,v)
    h,v,bevel = (a[1:-1,1:-1] for a in (h,v,bevel))
    # The decoder can infer the location of every crossing from rcLand.
    across = h[:,:-1][surface[:,:-1]!=surface[:,1:]]
    down = v[:-1][surface[:-1]!=surface[1:]]
    return dict(edges=encode(np.concatenate([across,down,_runs(ao),_runs(bevel)])))


def _unpack(ground, data):
    """Inverse of compile_edges, on the grid of its own ground raster."""
    n = len(ground)
    h, v = np.zeros((2, n, n), 'u1')
    pairs = ground[:,:-1]!=ground[:,1:], ground[:-1]!=ground[1:]
    ends = np.cumsum([p.sum() for p in pairs])
    h[:,:-1][pairs[0]] = data[:ends[0]]
    v[:-1][pairs[1]] = data[ends[0]:ends[1]]
    values, counts = data[ends[1]:].reshape(-1,2).T
    ao, bevel = np.repeat(values, counts.astype(int)+1).reshape(2,n,n)
    return h, v, ao, bevel


def repaint(tile, out):
    """Give a finished tile other surfaces. A new boundary runs halfway between two samples, all others keep their place."""
    ground = np.frombuffer(b64decode(tile['ground']), 'u1').reshape(out.shape)
    if 'edges' in tile:
        h, v, ao, bevel = _unpack(ground, np.frombuffer(b64decode(tile['edges']), 'u1'))
        across, down = (cuts[:n, :m][a != b] for cuts, a, b, n, m in (
            (h, out[:, :-1], out[:, 1:], None, -1), (v, out[:-1], out[1:], -1, None)))
        across, down = (np.where(cuts > 0, cuts, (_STEPS+1)//2).astype('u1') for cuts in (across, down))
        # The kerb line of a street that is no longer there goes too.
        tile['edges'] = encode(np.concatenate([across, down, _runs(ao), _runs(np.where(ground != out, 0, bevel).astype('u1'))]))
    tile['ground'] = encode(out)


def flood(tile, water):
    """Lay mapped water over a finished texture. Every other boundary keeps its code."""
    i, k, factor = tile['i'], tile['k'], tile['factor']
    n = T*factor+2
    old = np.frombuffer(b64decode(tile['ground']), 'u1').reshape(n,n)
    layer = SimpleNamespace(city=SimpleNamespace(surfaces=water, buildings=Layer([])), trackbeds=Layer([]))
    scan = _scan(layer,i*T,k*T,factor,n+2,False)
    padded = scan[:,_STEPS//2::_STEPS].copy()
    wet = padded[1:-1,1:-1]==WATER
    if not wet.any():
        return
    h, v, ao, bevel = _unpack(old, np.frombuffer(b64decode(tile['edges']), 'u1'))
    across = _cuts(scan,padded)[1:-1,1:-1]
    down = _cuts(_scan(layer,i*T,k*T,factor,n+2,True),padded.T).T[1:-1,1:-1]
    ground = np.where(wet,WATER,old)
    h[:,:-1] = np.where(wet[:,:-1]!=wet[:,1:],across[:,:-1],h[:,:-1])
    v[:-1] = np.where(wet[:-1]!=wet[1:],down[:-1],v[:-1])
    bevel = np.where(wet,0,bevel)
    tile['ground'] = encode(ground)
    tile['edges'] = encode(np.concatenate([h[:,:-1][ground[:,:-1]!=ground[:,1:]],
                                           v[:-1][ground[:-1]!=ground[1:]],_runs(ao),_runs(bevel)]))
