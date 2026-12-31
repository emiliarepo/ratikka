"""Build the portable city bundles. All output is offline and disposable."""
import argparse
from collections import Counter
from datetime import date
import json
from pathlib import Path
from . import steps, haakon, niemi, yliopisto, karhupuisto, meilahti
from .quays import make_quays
import sys
import time

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter
import shapely as sh
from shapely import LineString, Point, box

from . import height_owners
from .korkeus import checked_grades
from .height_owners import AUTHORED,OPENING,STREET,TRACK
from .geo import (ROOT,CACHE,OUT,ORIGIN,T,X0,X1,Z0,Z1,read,compact,write,pack,
                  cells,inside,STRIP,xz,BOUND,SOUTH,FULL,JOKERI)
from .layout import City,MATERIALS,WATER,GROUND,GRASS,WOOD,SHRUB,FLOWERS,SOIL
from .edges import compile_edges
from .objects import Buildings,centimetres,encode
from .paving import blocks_plant
from .space import Space
from . import robust
from .spread import spread
from .anchors import clear_walls, seat_anchors
from .walls import building_walls
from .pointwork import local_lines, protect_railheads
from .terrain import SEA_LEVEL, smooth

VERSION = 1
PALETTE = ['9da881','a6bb74','507a55','799554','aaa39d','d6bea0','b3ada3','737579',
           'b96e5c','bfaf99','c6bdb0','a29b93','d1c9bb','98998e','af995b','b2a18c',
           'f6c248','807d74','f2ebdd','aba89f','8c8377','b39b78','8d8a85','999997','898b8d','999591']


def hsl(city):
    network = read(CACHE/'rails/routes.json')
    gtfs = read(CACHE/'hsl/schedule.json')
    tracks = {}
    for key,route in network['routes'].items():
        if str(route['line']) == '15' and not JOKERI:
            continue
        points = LineString(xz(route['points'])).simplify(2.)
        stops = [[s['code'],s['name'],*xz([s['x'],s['y']]).round(2),s.get('name_sv')] for s in route['stops']]
        tracks[key]=dict(line=route['line'],shape=np.asarray(points.coords).round(1).tolist(),
                         headsign=route['headsign'],headsign_sv=route.get('headsign_sv'),stops=stops)
    pack(OUT/'network.rc',dict(version=VERSION,routes=tracks,week=gtfs['week']))
    schedules = {r.key:gtfs['routes'][r.key] for r in city.routes}
    pack(OUT/'timetable.rc',dict(version=VERSION,week=gtfs['week'],routes=schedules))
    directory = {key:trips for key,trips in gtfs['routes'].items() if key in tracks}
    pack(OUT/'service.rc',dict(gtfs,version=VERSION,routes=directory))
    return dict(feed=gtfs['feed'],week=gtfs['week'],runs=sum(map(len,schedules.values())))


def foundation(land):
    # The civic square at Paanu must meet two accessible thresholds at grade.
    xs,xe,zs,ze = 1972,2134,-803,-741
    x,z = np.meshgrid(np.arange(xs,xe),np.arange(zs,ze))
    area = np.s_[zs-Z0:ze-Z0,xs-X0:xe-X0]
    m = land.h[area]
    w=smooth((x-xs)/24)*smooth((xe-x)/24)*smooth((z-zs)/14)*smooth((ze-z)/18)
    # Keep both railheads and the cycle strips clear of this threshold.
    # Use the actual track distance rather than an axis-aligned exemption.
    pts=np.column_stack((x.ravel(),z.ravel()))
    rail=np.minimum.reduce([r.tree.query(pts)[0] for r in land.routes]).reshape(m.shape)
    w*=smooth((rail-2.25)/5.25)
    grade = 4.977+np.clip((2044-x)*.002,-.116,.13)
    land.put(area,m+(grade-m)*w)


def safety(city):
    stats = city.land.verify()
    problems=[]
    for r in city.land.routes:
        route = r.key
        data = stats[route]
        if data['gaps'] or data['seaAtGrade'] or not checked_grades(r.xy, np.gradient(r.h, r.station), .0502):
            problems.append(f'Ground or grade issue {route}: {data}')
    for platform in city.platforms:
        if city.buildings.touches(platform.g):
            problems.append('Building on platform '+platform.id)
        if city.tracks.touches(platform.g,1.25):
            problems.append('Rail clearance below 1.25 m at '+platform.id)
        rear,front=platform.get('s')-platform.get('start'),platform.get('end')-platform.get('s')
        # The compact inner-city platforms serve only the single-ended
        # MLNRV II. Check each outer doorway separately, including a 15 cm
        # margin. The Artic requires the long island wherever it can stop.
        if platform.get('track').split('-')[0] not in ('11','12','13','15'):
            if not (rear>=12.71 and front>=12.56 and platform.get('side')==1):
                problems.append(f'Valmet door outside usable edge at {platform.id}: {rear:.2f}, {front:.2f}')
        elif min(rear,front)<17.5-1e-6:
            problems.append('Boarding length below 35 m at '+platform.id)
    if problems:
        raise ValueError('\n'.join(problems))
    return stats


WEBP = 16383  # Longest side of a picture in this format


def horizon(space,buildings,crowns):
    # 8 m horizon surface. Workers replace these patches with 1 m DEM cells.
    step = 8
    low = space.city.land.h[::step,::step]
    mats=space.ground[::step,::step].copy()
    mats[space.city.land.water[::step,::step]]=255
    sky = {f'{i}_{k}':v for (i,k),v in buildings.skyline.items()}
    pack(OUT/'horizon.rc',dict(version=VERSION,step=step,h=centimetres(low),
                                ground=encode(mats),skyline=sky,crowns=crowns))
    # Offline geographic inspection and map base. No external tile provider.
    colors=np.array([list(bytes.fromhex(c)) for c in PALETTE],dtype='float32')
    colors=(colors*.54 + np.array([102,100,94])).clip(0,255).astype('uint8')
    # Two metres, or the finest step whose picture WebP can hold.
    step=max(2,-(-max(space.ground.shape)//WEBP))
    ground=space.ground[::step,::step]
    rgb=colors[np.where(ground==WATER,0,ground)]
    rgb[space.blocks[::step,::step]]=[177,171,162]
    rgb[space.city.land.water[::step,::step]]=[128,181,203]
    Image.fromarray(rgb).save(OUT/'map.webp',quality=84)


def filter_paved_plants(plants, surface, i, k, factor, city=None):
    """Use the final cell for generated plants. Recheck mapped trees on a partial bake."""
    inner = surface[1:-1, 1:-1]
    span = T * factor
    kept = []
    for plant in plants:
        x, _, z = plant[0], plant[1], plant[2]
        c = int(np.clip((x - i * T) * factor, 0, span - 1))
        r = int(np.clip((z - k * T) * factor, 0, span - 1))
        if not blocks_plant(int(inner[r, c]), plant, city):
            kept.append(plant)
    return kept


def fence(i,k):
    """One wall round a whole tile past the edge of the map, so that nobody walks there."""
    return ['edge',[[[(i+a)*T,(k+b)*T] for a,b in ((0,0),(1,0),(1,1),(0,1))]]]


def tile(space,blocks,rails,i,k,bounds,distance,crowns):
    x,z=i*T-X0,k*T-Z0
    area=np.s_[z:z+T+1,x:x+T+1]
    terrain=space.city.land.h[area]
    built=blocks.by_tile[i,k]
    factor=space.city.corridor.factor(bounds,distance)
    plants=space.understory(i,k,bounds,space.city.corridor.planting(bounds,distance))
    plants.extend(getattr(space.city,"verkko_plants",{}).get((i,k),()))
    surface=space.textures(i,k,factor)
    plants=filter_paved_plants(plants,surface,i,k,factor)
    obstacles=np.packbits(space.blocks[area],axis=None,bitorder='little')
    raw=dict(version=VERSION,i=i,k=k,factor=factor,h=centimetres(terrain),ground=encode(surface),
             blocked=encode(obstacles),walls=blocks.walls[i,k],buildings=built,plants=plants,props=space.props[i,k],
             paths=space.walks[i,k],roads=space.cars[i,k],rails=rails[i,k])
    if any(p[0]=='parked_car' and p[6].startswith('offroute-car:') for p in raw['props']):
        raw['kerbParking']=True
    if (i,k) in getattr(space.city,'verkko',{}):
        raw['verkko']=space.city.verkko[i,k]
    if (i,k) in getattr(space.city,'sompa',{}):
        raw['sompa']=space.city.sompa[i,k]
    if (i,k) in space.crosswalks:
        raw['crosswalks']=space.crosswalks[i,k]
    raw.update(space.streets.get((i,k),{}))
    if (i,k) in space.quays:
        raw['quays']=space.quays[i,k]
    cell=f'{i}_{k}'
    haakon.attach(raw,space.city)
    karhupuisto.attach(raw,space.city)
    niemi.detail(space.city,raw)
    meilahti.detail(space.city, raw)
    clear_walls(i,k,terrain,plants)
    seat_anchors(i,k,terrain,plants,raw["props"])
    raw.update(compile_edges(space,i,k,factor,surface))
    # Compact centimetres relative to the cell origin. A sparse distant stand
    # retains the actual tree position, ground level, height and species.
    trees = distant_trees(i,k,plants)
    if trees:
        crowns[cell] = trees
    steps.attach(raw)
    if not inside(i,k):
        raw['walls']=[fence(i,k)]
    pack(OUT/'tiles'/f'{cell}.rc',raw)
    return dict(key=cell,buildings=len(built),plants=len(plants),
                bytes=(OUT/'tiles'/f'{cell}.rc').stat().st_size,factor=factor)


# The horizon cards know four crown classes. Newer species use the nearest one.
DISTANT_KINDS=('birch','pine','linden','spruce')
DISTANT_CLASS={'maple':'linden','oak':'linden','cherry':'linden','rowan':'birch','willow':'birch'}


def distant_trees(i,k,plants):
    trees = [(round((a-i*T)*100),round(y*100),round((b-k*T)*100),
              round(h*100),DISTANT_KINDS.index(DISTANT_CLASS.get(kind:=species.removeprefix('street '),kind)))
             for a,y,b,h,species,seed,*_ in plants if h>4 and (seed%3 or _)]
    return encode(np.array(trees,dtype='<i2')) if trees else None


def pack_tiles(space,blocks,rails,candidates,workers=1):
    """Pack every candidate that belongs in the city. Yields its entry, or none, and its distant trees.

    A tile reads its neighbours only where no other tile writes, so any order gives the same files."""
    def one(candidate):
        i,k,b,d=candidate
        x,z=i*T-X0,k*T-Z0
        if space.city.land.water[z:z+T+1,x:x+T+1].all() and not blocks.by_tile[i,k] and not rails[i,k]:
            return None,{}
        if not inside(i,k) and (i,k) not in STRIP:
            trees=distant_trees(i,k,space.understory(i,k,b,space.city.corridor.planting(b,d)))
            return None,{f'{i}_{k}':trees} if trees else {}
        crowns={}
        return tile(space,blocks,rails,i,k,b,d,crowns),crowns
    steps.load()
    return spread(one,candidates,workers,chunk=8)


def level(city):
    """Every pass that writes the ground after the streets, except the relief, which needs the paving.

    Returns the platforms of the central station, the Metro bridge, the steps of Vanha kauppahalli, the ground that
    was cut below crossings, the report of the safety check, the shared spans of the tracks and the rails."""
    from .landings import finish
    from .decks import profiles,cut
    def lay(name,rank,work,*args):
        with city.land.writing(name,rank):
            return work(*args)
    lay('landings',AUTHORED,finish,city)
    lay('foundation',AUTHORED,foundation,city.land)
    lay('yliopisto',AUTHORED,yliopisto.grade,city.land)
    if SOUTH:
        from . import kallio,tuomiokirkko
        lay('kallio',AUTHORED,kallio.grade,city.land)
        lay('tuomiokirkko',AUTHORED,tuomiokirkko.grade,city.land)
    from . import kaisa, market
    lay('market',AUTHORED,market.restore,city.land)
    lay('kaisa',AUTHORED,kaisa.prepare,city)
    from . import yard
    station=lay('yard',AUTHORED,yard.prepare,city)
    yard.forecourts(city)
    from . import north,koirasaaret,vallila,kansi,pasilansilta,sornainen,sharing,esteri
    lay('koirasaaret',AUTHORED,koirasaaret.grade,city)
    lay('niemi',AUTHORED,niemi.prepare,city)
    lay('haakon',AUTHORED,haakon.prepare,city)
    lay('north.canals',AUTHORED,north.canals,city)
    lay('sornainen',AUTHORED,sornainen.prepare,city)
    from . import junatie
    lay('junatie',AUTHORED,junatie.prepare,city)
    from . import metrosilta
    metro = lay('metrosilta',AUTHORED,metrosilta.prepare,city)
    from . import verkko
    lay('verkko',AUTHORED,verkko.prepare,city)
    lay('vallila',AUTHORED,vallila.prepare,city)
    lay('kansi',AUTHORED,kansi.prepare,city)
    lay('pasilansilta',AUTHORED,pasilansilta.prepare,city)
    from . import toivo
    toivo.prepare(city)
    lay('esteri',AUTHORED,esteri.prepare,city)
    from . import rata
    lay('rata',AUTHORED,rata.prepare,city)
    if SOUTH:
        from . import ylitys,linjat3,olympiaranta
        lay('ylitys',AUTHORED,ylitys.prepare,city)
        lay('linjat3',AUTHORED,linjat3.prepare,city)
        lay('olympiaranta',AUTHORED,olympiaranta.prepare,city)
    if FULL:
        from . import kanava,seiska,nelonen,arabia,etelataso
        lay('kanava',AUTHORED,kanava.prepare,city)
        lay('seiska',AUTHORED,seiska.prepare,city)
        lay('nelonen',AUTHORED,nelonen.prepare,city)
        lay('arabia',AUTHORED,arabia.prepare,city)
        lay('etelataso',AUTHORED,etelataso.prepare,city)
    if JOKERI:
        from . import jokeri_bridges, jokeri_passages
        lay('jokeri_bridges',STREET,jokeri_bridges.prepare,city)
        lay('jokeri_passages',STREET,jokeri_passages.prepare,city)
    from . import bridge_paths
    bridge_paths.prepare(city)
    if JOKERI:
        from . import bridge_stairs, road_decks, street_slabs, tunnel_mouths
        street_slabs.prepare(city)
        lay('road_decks',STREET,road_decks.prepare,city)
        bridge_stairs.prepare(city)
        lay('tunnel_mouths',OPENING,tunnel_mouths.prepare,city)
    profiles(city.land)
    lay('decks.cut',AUTHORED,cut,city.land)
    lay('protect_railheads',TRACK,protect_railheads,city.land)
    if SOUTH:
        from . import vanhahalli
        quay_steps=vanhahalli.steps(city.streets,city.land.sea)
    from . import sompa
    lay('sompa',AUTHORED,sompa.prepare,city)
    meilahti.prepare(city)
    if FULL:
        from . import luode
        lay('luode',AUTHORED,luode.prepare,city)
        lay('nelonen.approaches',AUTHORED,nelonen.approaches,city)
    from . import house_ground,surface_cover
    lay('passages',STREET,house_ground.passages,city)
    repaired=lay('surface_cover',STREET,surface_cover.repair,city)
    # The cut below crossing rails goes deeper than the check allows, so the check comes first.
    report=safety(city)
    shared=sharing.compile_routes(city.routes)
    return station,metro,quay_steps if SOUTH else None,repaired,report,shared,local_lines(city,shared)


def fit_decks(city,paths,cells,folder):
    """Open the walls of the passages under line 15, and join all decks to the packed ground around them."""
    if JOKERI:
        from .jokeri_exits import open_walls
        for deck in paths['crossings']:
            if 'lining' in deck:
                city.counts['tunnelDoors']+=open_walls(deck,city.ways,city.land.height,paths['platforms'],city.tracks)
    from .road_joins import repair
    repair(paths,cells,folder,city.ways,city.streets,city.land.sea)


def write_audit(meta, report, edits):
    # The station, lamp and kerb passes can all repack a tile.
    total = sum((OUT/'tiles'/f'{key}.rc').stat().st_size for key in meta['cells'])
    write(OUT/'audit.json',compact(dict(version=VERSION,validation=report,counts=meta['counts'],faults=robust.faults,
                                         edits=edits,bytes=total)))
    return total


def build(limit=None, workers=3, hsy_cache=None, refresh_hsy=False, checkpoints=None):
    if hsy_cache and Path(hsy_cache).resolve().is_relative_to(OUT.resolve()):
        raise ValueError('Keep the HSY cache outside the compiled city')
    from . import kerbside
    if kerbside.SOURCE.is_file():
        kerbside.utility_file(kerbside.SOURCE)
    from .checkpoints import Checkpoints
    restart = Checkpoints(checkpoints, OUT, limit, refresh_hsy)
    start=time.monotonic()
    def info(*values):
        print(f'{time.monotonic()-start:6.1f}s',*values,flush=True)
    OUT.mkdir(parents=True,exist_ok=True)
    robust.inputs=str(OUT.with_name(f'{OUT.name}-faults'))
    city=City(workers)
    from . import kaisa,kansi,metrosilta,north,sompa,vanhahalli
    station,metro,quay_steps,repaired,report,shared,rails=level(city)
    info('Terrain vertices cleared beneath crossings',sum(map(len,repaired.values())))
    info('Grade and platform checks',report)
    service=hsl(city)
    city.counts['runs']=service['runs']
    from .catenary import supports
    from .turns import terminal_paths
    poles=supports(city,rails)
    info('Adjusted supports',poles)
    stations=[f.p for f in city.platforms]
    paths=dict(version=VERSION,yard=station,rata=city.rata,pasila=city.pasila,sharing=shared,
                             routes={r.key:r.export()for r in city.routes},
                             bridges=city.land.bridges,platforms=stations,supports=poles,turns=north.turns(terminal_paths(rails)),kaisa=kaisa.structures(),
                             crossings=[f.p for f in city.crossings])
    if JOKERI:
        paths['turns'].update(city.land.jokeri.turns())
    if FULL:
        from .vehicle_fit import long_routes
        long_routes(paths)
    if SOUTH:
        paths['crossings'].append(quay_steps)
        paths['vanhahalli']=vanhahalli.street(city.land.at)
    if hasattr(city,'junatie'):
        paths['junatie'] = city.junatie
    if metro:
        paths['metrosilta'] = metro
    info('Service',service)
    from .landcover import complete
    from .hsy_cache import FitCache
    cache = FitCache(hsy_cache, refresh_hsy) if hsy_cache else None
    from .path_gaps import complete as complete_paths
    from .geo import Layer
    from .paving import bands

    def pave():
        city.surfaces, found = bands(Layer([*city.surfaces, *city.corridor.forecourts()]))
        city.counts.update(found)
        info('Narrow paving',found)

    cover = {'Land cover': lambda: complete(city, workers, cache),
             'Path gaps': lambda: complete_paths(city, workers)}
    if JOKERI:
        from .outer_streets import enrich
        cover['Outer streets'] = lambda: enrich(city, workers=workers)
    cover['Paving'] = pave
    restart.cover(city, cover, info)
    spaces = restart.space(city, lambda: Space(city, workers))
    for line in height_owners.report(city.land.heights.passes):
        info(line)
    info('Surfaces and exclusions',city.counts)
    info('Places where a street has no paving',city.land.heights.bare(spaces.ground,(GROUND,GRASS,WOOD,SHRUB,FLOWERS,SOIL)))

    def buildings():
        blocks=Buildings(city)
        blocks.walls=building_walls(blocks,city)
        from .facades import supplement
        city.counts['retriangulatedWallFaces']=supplement(blocks.by_tile,blocks.skyline)
        blocks.simplify_skyline()
        kansi.index_walls(blocks.walls,city)
        metrosilta.index_walls(blocks.walls,city)
        if SOUTH:
            vanhahalli.index_walls(blocks.walls,city.buildings,paths['vanhahalli'])
        sompa.complete(city,blocks)
        spaces.quays=make_quays(spaces)
        return blocks

    blocks = restart.buildings(city, spaces, buildings)
    info('Quay cells',len(spaces.quays))
    info('Built form',city.counts['mesh'],city.counts['extrusion'])
    crowns={}
    meta=dict(version=VERSION,origin=ORIGIN.tolist(),bounds=[X0,Z0,X1,Z1],tileSize=T,
              crs='EPSG:3879',verticalDatum='N2000',sea=SEA_LEVEL,materials=MATERIALS,
              colors=PALETTE,service=service,cells=[],partial=bool(limit))

    def tiles():
        candidates=[(i,k,b,b.distance(city.mainline)) for i,k,b in cells()]
        candidates.sort(key=lambda t:(t[3],abs(t[0])+abs(t[1])))
        total=0
        if limit:
            candidates=[c for c in candidates if c[3]<=limit]
        for entry,trees in pack_tiles(spaces,blocks,rails,candidates,workers):
            crowns.update(trees)
            if entry is None:
                continue
            meta['cells'].append(entry['key'])
            total+=entry['bytes']
            city.counts['plants']+=entry['plants']
            if len(meta['cells'])%100==0:
                info(len(meta['cells']),'cells',round(total/1e6,2),'MB')

    def decks():
        from .contact import Clearance, compile_contact
        paths['contact']=compile_contact(paths, Clearance(paths, meta['cells'], city.ways, city.streets))
        if JOKERI and '-16_-29' in meta['cells']:
            from .jokeri_station import fit_tile
            fit_tile(paths,OUT/'tiles/-16_-29.rc')
        fit_decks(city,paths,meta['cells'],OUT)

    def lamps():
        lamps=streetlamps.install(paths,meta['cells'],OUT,city.ways,city.streets,city.nodes,workers=workers)
        city.counts['streetLamps']=lamps['placed']
        info('Street lamps',lamps)

    def parking():
        kerbs=kerbside.install(paths,meta['cells'],OUT,city.ways,city.nodes,workers=workers)
        city.counts['parked_car']+=kerbs.get('parked_car',0)-kerbs.get('guessed car replaced',0)
        info('Kerbs',kerbs)

    from . import streetlamps, verges
    passes = {'Tiles': tiles, 'Decks': decks}
    if streetlamps.SOURCE.is_file():
        passes['Street lamps'] = lamps
    if kerbside.SOURCE.is_file():
        passes['Parking'] = parking
        if verges.SOURCE.is_file():
            passes['Verges'] = lambda: info('Surveyed kerbs', verges.install(OUT, meta['cells'], paths))
    restart.tiles(city, passes, meta, paths, crowns)
    size=city.land.heights.save(OUT,[tuple(map(int,c.split('_'))) for c in meta['cells']])
    info('Owners of the ground',round(size/1e6,1),'MB')
    pack(OUT/'paths.rc',paths)
    info('Suspension sites',len(paths['contact']))
    horizon(spaces,blocks,crowns)
    meta['counts']=dict(city.counts)
    write(OUT/'city.json',compact(meta))
    info('Faults',len(robust.faults),*(f"{f['kind']} {f['step']} {f['at']}" for f in robust.faults))
    total=write_audit(meta,report,city.issues)
    info('Complete',len(meta['cells']),'cells',round(total/1e6,2),'MB',city.counts['plants'],'plantings')


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--limit',type=float,help='only include tiles within this distance of a running track')
    parser.add_argument('--workers',type=int,default=3,help='processes that share the loaded city. The result is the same')
    parser.add_argument('--checkpoints', type=Path, help='save and resume raw stages in a trusted private directory')
    parser.add_argument('--hsy-cache', type=Path, help='reuse fitted HSY patches in this folder')
    parser.add_argument('--refresh-hsy', action='store_true', help='refit every HSY patch and refresh the cache')
    build(**vars(parser.parse_args()))
