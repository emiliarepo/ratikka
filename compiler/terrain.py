"""Reconcile hydrography, dated DEMs, engineering profiles and public surfaces."""
from pathlib import Path
import numpy as np
from scipy.ndimage import gaussian_filter, map_coordinates
import rasterio
from rasterio.transform import Affine
from rasterio.warp import reproject, Resampling
import shapely as sh
from shapely import LineString

from .burn import burn
from .geo import CACHE, GEODATA, GRID, ORIGIN, T, X0, Z0, X1, Z1, Layer, Feature, registry, read
from .height_owners import AUTHORED, SOIL, TRACK, Ground, Heights
from .rail import alignments, bridge_sections

VERTICES = Affine.translation(X0-.5,Z0-.5)
PROJECTED = Affine.translation(ORIGIN[0]+X0-.5, ORIGIN[1]-Z0+.5) @ Affine.scale(1,-1)
SEA_LEVEL = .20


def stencil(shapes, value=1, **opts):
    return burn([(g,value) for g in shapes],np.zeros(GRID,dtype='uint8'),VERTICES,**opts)


def smooth(t):
    x = np.clip(t,0.,1.)
    return x*x*(3-2*x)


def apply_lidar_1m(base, path=None, max_delta=1.5, detail_cap=0.75):
    """Inject 1 m LiDAR high-pass terrain detail onto the surveyed base DEM.

    Preserves the surveyed mean elevation under building footprints and
    post-2021 earthworks while restoring crisp 1 m cliff and outcrop detail.
    """
    import hashlib
    target = Path(path) if path is not None else CACHE / 'hri/dem_1m.tif'
    if not target.is_file():
        return base
    manifest_path = target.with_suffix('.manifest.json')
    if manifest_path.is_file():
        manifest = read(manifest_path)
        expected = manifest.get('sha256')
        if expected:
            with target.open('rb') as stream:
                if hashlib.file_digest(stream, 'sha256').hexdigest() != expected:
                    raise ValueError(f'1 m LiDAR DEM changed: {target}')
    lidar = np.full(base.shape, np.nan, dtype=np.float32)
    with rasterio.open(target) as src:
        reproject(rasterio.band(src, 1), lidar, dst_transform=PROJECTED, dst_crs=3879,
                  resampling=Resampling.bilinear, init_dest_nodata=False, num_threads=2)
    # Whole-map copies peaked at 20 GB, so work in strips. The filter reaches six rows.
    reach, rows = 6, 1024
    out = base.copy()
    for start in range(0, len(base), rows):
        first, last = max(0, start-reach), min(len(base), start+rows+reach)
        ground, scan = base[first:last], lidar[first:last]
        valid = np.isfinite(scan) & (scan > SEA_LEVEL) & (np.abs(scan - ground) <= max_delta)
        res = np.where(valid, scan - ground, 0.0).astype(np.float32)
        detail = np.clip(res - gaussian_filter(res, sigma=1.5), -detail_cap, detail_cap)
        level = np.where(valid, np.maximum(SEA_LEVEL + 0.02, ground + detail), ground)
        out[start:start+rows] = level[start-first:start-first+rows]
    return out


def repair_outliers(city, mml):
    """Repair isolated survey spikes and pits before fitting roads or structures."""
    # A bad survey return can span two vertices per axis after resampling.
    # Scan bounded strips and defer writes so all rings see the original DEM.
    patches = []
    windows = np.lib.stride_tricks.sliding_window_view
    for size in (1, 2):
        width = size + 2
        ring = np.ones((width, width), dtype=bool)
        ring[1:-1, 1:-1] = False
        survey = windows(city, (width, width))
        ground = windows(mml, (size, size))
        for start in range(1, len(city)-size, 128):
            stop = min(start+128, len(city)-size)
            delta = np.abs(city[start:stop, 1:-size] - mml[start:stop, 1:-size])
            z, x = np.nonzero((delta > .3) & (delta <= 2))
            if not len(z):
                continue
            z += start
            x += 1
            block = survey[z-1, x-1]
            rim = block[:, ring]
            level = rim.mean(axis=1)
            base = ground[z, x]
            diff = (block[:, 1:-1, 1:-1] - base).reshape(len(z), -1)
            # All vertices must deviate in the same direction. Keep shores,
            # continuing ridges, large structural steps and disputed levels.
            ok = ((block.min(axis=(1, 2)) > SEA_LEVEL)
                  & (np.ptp(rim, axis=1) < .20)
                  & (np.abs(base-level[:, None, None]).max(axis=(1, 2)) < .1)
                  & ((diff.min(axis=1) > .3) | (diff.max(axis=1) < -.3))
                  & (np.abs(diff).max(axis=1) > .4)
                  & (np.abs(diff).max(axis=1) <= 2))
            if ok.any():
                for dz, dx in np.ndindex(size, size):
                    patches.append((z[ok]+dz, x[ok]+dx, level[ok]))
    for z, x, level in patches:
        city[z, x] = level


def survey_weight(x):
    """Share of the newer national model by easting."""
    return (.22+.63*smooth((x-3100)/650)).astype('float32')


def surveys(shape, transform):
    """Both elevation surveys on a whole lattice or a small window of it."""
    mml = np.full(shape,np.nan,dtype='float32')
    from .geo import FULL,JOKERI
    sheets = (read(GEODATA/'manifest.json')['dem'] if JOKERI else
              [f'nls/2m/L4133{t}.tif' for t in ('ABCDEFGH' if FULL else 'ABCDEF')])
    for sheet in sheets:
        with rasterio.open(CACHE/sheet) as src:
            reproject(rasterio.band(src,1),mml,dst_transform=transform,dst_crs=3879,
                      resampling=Resampling.bilinear,init_dest_nodata=False,num_threads=2)
    if not np.all(np.isfinite(mml)):
        raise ValueError(f'{np.count_nonzero(~np.isfinite(mml))} missing MML elevations')
    with rasterio.open(GEODATA/'helsinki/raw/terrain.tif') as src:
        city = np.zeros(shape,dtype=np.float32)
        reproject(rasterio.band(src,1),city,dst_transform=transform,dst_crs=3879,
                  resampling=Resampling.bilinear,num_threads=2)
        missing = (city<-100) | ~np.isfinite(city)
        city[missing] = mml[missing]
    return city, mml


def dem(ways, sea):
    """Sample both surveys at common 1 m lattice vertices. Blend fine detail on
    old streets and prefer the newer model on rapidly developing Laajasalo."""
    city, mml = surveys(GRID, PROJECTED)
    repair_outliers(city, mml)
    city = apply_lidar_1m(city)
    from .ajotie import hallituskatu
    hallituskatu(city, mml)
    from .dry_bridges import separate
    profiles = separate(ways, sea, city, mml)
    w = survey_weight(np.arange(X0,X1+1))
    city += (mml-city)*w[None,:]
    return city, profiles


def project_rail(rail, xz):
    """Project to the tangent, avoiding the staircase error of nearest vertices."""
    _,idx = rail.tree.query(xz)
    normal = xz-rail.xy[idx]
    delta = np.sum(normal*rail.tangent[idx],axis=1)
    s = np.clip(rail.station[idx]+delta,0.,rail.station[-1])
    pos = np.column_stack([np.interp(s,rail.station,t) for t in rail.xy.T])
    d = np.linalg.norm(xz-pos,axis=1)
    return d,s,np.interp(s,rail.station,rail.h)


def completed_water(ways):
    """Where documented works supersede a dated shoreline, keep the natural rock."""
    records=registry('water').by_id.copy()
    from .landings import shore
    records['w0']=shore(ways,records['w0'])
    corrections=read(Path(__file__).parent/'overrides/shore.json')['completedWorks']
    rocks=[]
    for rule in corrections:
        key=rule['water']
        region=sh.box(*rule['area'])
        source=records.get(key)
        outlines=[ways.by_id.get(w) for w in rule['retained']]
        if (not source or not source.g.intersects(region) or
            not all(f and f.g.is_ring and f.get('natural')=='coastline' and f.g.within(region)
                    for f in outlines)):
            raise ValueError(f'Update completed-work shoreline for {key} with the new source edition')
        retained=[Feature(f.id,sh.Polygon(f.g),f.p.copy()) for f in outlines]
        rocks.extend(retained)
        restored=source.g.union(region).difference(sh.union_all([f.g for f in retained]))
        records[key]=Feature(key,restored,source.p)
    return Layer(records.values()),rocks,{r['construction'] for r in corrections}


class Land(Ground):
    x0,z0 = X0,Z0

    def __init__(self,ways):
        self.sea,self.skerries,self.obsolete = completed_water(ways)
        self.water = stencil([f.g for f in self.sea]).astype(bool)
        self.h, self.dry_bridges = dem(ways, self.sea)
        self.heights = Heights(self,waiting=True)
        from .relief import culverts
        # Paths over a piped brook keep their surveyed ground.
        self.culverts = culverts(ways, self.sea, self.height)
        if self.culverts:
            self.water &= ~stencil(self.culverts).astype(bool)
        self.inland = self.lakes(ways)
        from .landings import prep
        with self.writing('landings.prep',AUTHORED):
            prep(self)
        from .geo import FULL
        if FULL:
            from .ysi import square
            with self.writing('ysi.square',AUTHORED):
                square(self, ways)
        self.routes = alignments(self.height,ways)
        self.bridges = bridge_sections(*self.routes[:2])
        from . import north
        north.register(self)
        if '2-0' in {r.key for r in self.routes}:
            from .korkeus import register
            register(self.bridges,{r.key:r for r in self.routes[6:]},self.routes[:6])
            if any(r.key=='5-0' for r in self.routes):
                from . import central
                central.register(self.bridges,self.routes)
        from .geo import JOKERI
        if JOKERI:
            from . import jokeri,jokeri_grade,jokeri_platforms,jokeri_speeds
            self.jokeri = jokeri_platforms.fit(jokeri.load())
            self.jokeri_inventory = jokeri_grade.fit(self.jokeri)
            for route in self.jokeri.routes.values():
                route.finish()
            jokeri_speeds.apply(self.jokeri)
            self.routes = (*self.routes,*self.jokeri.routes.values())
        self.approaches = north.approaches(ways,self.routes)
        self.sunken = north.sunken(ways,self.routes)
        self.adjust(' before the streets')

    def height(self,xy):
        p = np.atleast_2d(xy)
        return map_coordinates(self.h, [p[:,1]-Z0,p[:,0]-X0], order=1,mode='nearest')

    def at(self,x,z):
        return float(self.height([[x,z]])[0])

    def in_water(self,xy):
        p = np.rint(np.atleast_2d(xy)).astype(int)
        return self.water[np.clip(p[:,1]-Z0,0,GRID[0]-1),np.clip(p[:,0]-X0,0,GRID[1]-1)]

    def lakes(self, ways):
        """Remember surveyed inland water before the sea bed is carved."""
        from .geo import cells
        from .relief import Sea, LEVEL_HALO, TIDAL
        sea = Sea(self.sea, ways)
        found = {}
        for i,k,_ in cells():
            x,z = i*T-X0,k*T-Z0
            a,b = max(0,z-LEVEL_HALO),max(0,x-LEVEL_HALO)
            window = np.s_[a:z+T+1+LEVEL_HALO,b:x+T+1+LEVEL_HALO]
            wet = self.water[window]
            if not wet.any() or self.h[window][wet].max()<TIDAL:
                continue
            level = sea.inland(self.h[window],wet,X0+b,Z0+a)[z-a:z-a+T+1,x-b:x-b+T+1]
            if np.isfinite(level).any():
                found[i,k] = level.astype('float32')
        return found

    def adjust(self,when=''):
        """Lay the tram beds, then set the water and the lowest dry ground."""
        with self.writing('tram_bed'+when,TRACK):
            self.bed()
        with self.writing('water'+when,SOIL):
            self.level_water()

    def bed(self):
        """Ground and deck are distinct. Condition only on-grade corridors.
        Offshore terrain remains beneath the water even directly under a track."""
        f,r = self.routes[:2]
        close = stencil([route.line.buffer(46) for route in (f,r)])
        zz,xx = np.where(close>0)
        coords = np.column_stack((xx + X0, zz + Z0))
        left,s,h = project_rail(f,coords)
        right,t,k = project_rail(r,coords)
        d = np.minimum(left,right)
        use_reverse = (right<left)
        station = s - f.lead
        tr = self.h[zz,xx]
        target = np.where(use_reverse,k,h) - .035
        coast = self.water[zz,xx]
        gap = np.zeros_like(s)
        for bridge in self.bridges:
            a,b = bridge['a'],bridge['b']
            gap = np.maximum(gap,np.minimum(station-a,b-station))
        # Fill newly reclaimed land in practice where both ground rasters record
        # sea and current hydrography records a continuous embankment.
        reclaimed = (station>2740)&(station<3460)
        newland = (reclaimed|((station>1320)&(station<2492)))&~coast
        along = smooth((station-2750)/38)*smooth((3430-station)/44)
        ramp = np.maximum(0,(d-6))*.073
        tr = np.where(newland & (tr<1.),np.maximum(tr,np.maximum(.65,target-ramp)),tr)
        tr += (target-ramp-tr)*along*smooth((38-d)/22)*.95
        # The lower level of both underpasses must survive the rail flattening.
        passage = ((station>3450)&(station<3474))|((station>5845)&(station<5882))
        tr = np.where(passage&(d<13), np.minimum(tr,target-5.3), tr)
        # Keep the abutments tall around the first grid cell beneath the deck.
        deck = smooth((gap-1.6)/3.2)
        weight = smooth((16.-d)/11.5)*(1-deck)
        tr = tr+(target-tr)*weight
        self.put((zz,xx),tr)
        from . import north
        north.condition(self)

    def level_water(self):
        # In strips, because the whole city has 759 million points.
        for a in range(0,len(self.h),1024):
            rows = np.s_[a:a+1024]
            self.put(rows,np.where(self.water[rows],-1.6,np.maximum(self.h[rows],SEA_LEVEL+.14)))
        # Ponds and upper rivers keep their own level above the sea plane.
        for (i,k),level in self.inland.items():
            part = np.s_[k*T-Z0:k*T-Z0+T+1,i*T-X0:i*T-X0+T+1]
            self.put(part,np.where(np.isfinite(level),level,self.h[part]))
        if not np.all(np.isfinite(self.h)):
            raise ValueError('Non-finite terrain samples')

    def platform(self,track,stop,seq,width):
        if stop['code']=='H0285':
            from .viikonloppu import platform_pose
            pos = platform_pose(track,stop,seq)
        else:
            pos = track.pose(seq)
        normal = np.column_stack((-pos[:,4],pos[:,3]))*stop['side']
        edge = pos[:,[0,2]] + normal*1.35
        far = edge + normal*width
        return sh.Polygon(np.concatenate((edge,far[::-1]))).buffer(0)

    def verify(self):
        metrics={}
        from .north import bridge_mask, supported
        for r in self.routes:
            bridge=bridge_mask(self.bridges,r)
            ground,wet=supported(self,r)
            err=r.h-ground
            excess = np.where((np.abs(err)>.15)&(~bridge))[0]
            slope = np.gradient(r.h, r.station)
            metrics[r.key] = dict(gradePercent=round(float(np.max(abs(slope))*100),3),
                maxDryGapM=round(float(np.max(abs(err[~bridge]))),3),
                seaAtGrade=int(sum(wet&~bridge)),gaps=len(excess),
                examples=[(round(float(r.station[i]),1),round(float(err[i]),2)) for i in excess[:5]])
        return metrics


if __name__ == '__main__':
    from .geo import osm
    ways,_=osm()
    land = Land(ways)
    print(land.verify())
    f,_ = land.routes
    print([(b['name'],np.round(np.array(b['points'])[::max(1,len(b['points'])//4),1],1).tolist())
           for b in land.bridges])
