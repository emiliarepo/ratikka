"""Resolve transport, built form, land cover and public space in dependency order."""
from collections import Counter
import math
import re
import numpy as np
from scipy.spatial import cKDTree
import shapely as sh
from shapely import LineString, Point, Polygon
from shapely.ops import substring

from .geo import (BOUND, CACHE, T, Feature, Layer, area_only, digest, osm, parts,
                  points_at, read, registry, xz)
from .building_heights import building_height, estimates, mapped_heights, record
from .rail import SETTING
from .terrain import Land
from .sidewalk import asphalt_sidewalk


# Material codes are part of the interchange format. The order here is semantic,
# distinct from the explicit surface drawing priorities below.
MATERIALS = ['ground','meadow','trees','shrub','rock','sand','pavement','asphalt',
             'cycle','gravel','granite','setts','curb','tracks','garden','soil',
             'platform','quay','crossing','concrete','ballast','decking','roadsetts',
             'asphalt pavement','asphalt cycleway','concrete roadway']
(GROUND,GRASS,WOOD,SHRUB,ROCK,SAND,PAVE,ROAD,CYCLE,GRAVEL,STONE,SETT,CURB,TRAM,
 FLOWERS,SOIL,STOP,QUAY,CROSSING,CONCRETE,BALLAST,DECKING,ROADSETTS,ASPHALT_WALK,ASPHALT_CYCLE,CAST_ROAD)=range(len(MATERIALS))
# Ponds and rivers above the sea plane. The client already blocks walking on this ID.
WATER = 255
ROAD_WIDTH = {'motorway':8.,'primary':8.2,'secondary':7.,'tertiary':6.6,'residential':5.4,
              'service':3.5,'trunk':8.,'unclassified':5.,'living_street':4.,'busway':6.9}
PATH_WIDTH = {'footway':1.9,'cycleway':2.65,'steps':2.1,'path':1.3,'pedestrian':3.8,'track':3.}
MAPPING = {'Metsä':WOOD,'Nurmikko':GRASS,'Niityt':GRASS,'Avokallio':ROCK,'Polku':GRAVEL,
           'Puistokäytävät':GRAVEL,'Hiekkaranta':SAND,'Erotettu pyörätie':CYCLE,
           'Pyöräilyalue/kaista':CYCLE,'Rantamuurit':QUAY,'Rantakiveys':ROCK,
           'Katuvihreä':GRASS,'Reunatuet':CURB,'Tukimuuri':CURB,'Koroke':STONE,
           'Aukiot':STONE,'Portaat':STONE,'Koiranulkoilualue':GRAVEL,'Ojanne':GRASS,
           'Oja, ojanne':GRASS,'Laiturit, aallonmurtajat':QUAY,'Erotusalue':SETT,
           'Juuristoritilä':SOIL,'Paasikivet':STONE,'Pihapiiri':PAVE,'Katuvihreä':GRASS}
MAPPING_MAIN = {'Ajorata':ROAD,'Kevyt liikenne':PAVE,'Puut, pensaat ja köynnökset':SHRUB,
                'Nurmikot ja niityt':GRASS,'Kukkakasvit':FLOWERS,'Kentät':SAND}
NATURAL = {'grassland':GRASS,'wood':WOOD,'heath':GRASS,'scrub':SHRUB,'bare_rock':ROCK,
           'rock':ROCK,'beach':SAND,'sand':SAND,'wetland':GRASS,'scree':ROCK}
LANDUSE = {'forest':WOOD,'meadow':GRASS,'grass':GRASS,'recreation_ground':GRASS,
           'construction':SOIL,'village_green':GRASS,'industrial':CONCRETE,'flowerbed':FLOWERS}
LEISURE = {'park':GRASS,'pitch':GRASS,'garden':GRASS,'playground':SAND,'dog_park':GRASS}
SPEED = re.compile(r'^([0-9]+(?:[.,][0-9]+)?)')


def metres(tag,default):
    m = SPEED.match(str(tag or ''))
    return float(m[1].replace(',','.')) if m else default


def municipal(f):
    kind = f.get('alatyyppi')
    material = f.get('materiaali') or ''
    top = f.get('paatyyppi')
    if top=='Silta' or not kind:
        return None
    code = MAPPING.get(kind,MAPPING_MAIN.get(top))
    # YLRE distinguishes ordinary asphalt from coloured cycle surfacing.
    # Preserve both the use and finish. The bridge tile has its own mesh.
    if material=='Asfalttibetoni':
        if code==CYCLE:
            return ASPHALT_CYCLE
        if code==PAVE:
            return ASPHALT_WALK
    if material=='Betoni - valettu' and code==ROAD:
        return CAST_ROAD
    if code in (PAVE,SETT,ROAD,GRAVEL,STONE):
        if material in ('Nupukivi','Noppakivi','Kenttäkivi'):
            return ROADSETTS if code==ROAD else SETT
        if material.startswith(('Graniitti','Luonnonkivi')):
            return STONE
        if material in ('Sora','Kivituhka'):
            return GRAVEL
        if material.startswith('Istutusalue'):
            return GRASS
        if material=='Puu':
            return DECKING
        if material=='Asfalttibetoni' and code==GRAVEL:
            return PAVE
    return code


def court_under_terrace(f, streets):
    """The survey cuts furniture out of courts. Without a deck the coarse ground shows through."""
    if f.get('alatyyppi') == 'Terassit':
        edge = f.g.boundary
        for court in streets.near(edge):
            if (court.get('alatyyppi') == 'Pelikenttä' and municipal(court) == SAND
                    and edge.intersection(court.g.boundary).length > edge.length/2):
                return SAND
    return None


def main_surface(f):
    return not (f.get('tunnel') not in (None,'no') or f.get('bridge') not in (None,'no')
                or f.get('layer','0').startswith('-') or f.get('level','0').startswith('-'))


# Metres per lane and for both edges together. Fitted to the narrow quartile of
# Helsinki's surveyed carriageways, by class and lane count. Fast roads include
# their paved shoulders.
LANES = {'motorway':(3.5,2.9),'trunk':(3.5,1.7),'primary':(3.35,.9),'secondary':(3.3,.8),
         'tertiary':(3.3,.9),'unclassified':(3.,.4),'residential':(2.8,.3),'living_street':(2.3,.3),
         'service':(3.1,.4),'busway':(3.4,.3)}


def carriageway(kind,lanes=None,oneway=False):
    """Paved width of a road class, with or without a lane count."""
    road = kind.removesuffix('_link')
    if not lanes:
        if road=='service':
            return ROAD_WIDTH[road]
        lanes = 1 if oneway or road!=kind else 2
    pitch,edges = LANES['trunk' if road=='motorway' and road!=kind else road]
    return min(30.,max(lanes*pitch+edges,4.4 if road in ('residential','unclassified') else 3.2))


def width(f,kind):
    if kind.removesuffix('_link') in ROAD_WIDTH:
        lanes = metres(f.get('lanes'),0.)
        w = carriageway(kind,lanes,f.get('oneway')=='yes')
        tagged = metres(f.get('width'),0.)
        return tagged if max(2.,2.5*lanes)<=tagged<=30 else w
    return min(22.,max(.45,metres(f.get('width'),PATH_WIDTH.get(kind,1.8))))


def road_finish(f):
    if f.get('surface') in ('paving_stones','cobblestone','sett'):
        return ROADSETTS
    if f.get('surface') in ('compacted','gravel','fine_gravel','sand','dirt','earth'):
        return GRAVEL
    return ROAD


def osm_surface(f):
    if not main_surface(f):
        return None
    kind = f.get('highway','')
    route = kind.removesuffix('_link')
    highway = route in ROAD_WIDTH
    if f.get('railway')=='platform' or kind=='platform':
        return None
    if f.g.is_ring and len(f.g.coords)>=4:
        cover = (NATURAL.get(f.get('natural')) or LANDUSE.get(f.get('landuse')) or
                 LEISURE.get(f.get('leisure')))
        if f.get('amenity')=='parking':
            cover = CONCRETE
        if cover is not None or (f.get('area')=='yes' and kind in PATH_WIDTH):
            return Feature(f.id,area_only(Polygon(f.g)),dict(material=cover or PAVE,priority=2 if cover else 6))
    if not (highway or kind in PATH_WIDTH):
        return None
    mat = road_finish(f) if highway else ASPHALT_CYCLE if kind=='cycleway' else GRAVEL if kind in ('path','track') else PAVE
    if asphalt_sidewalk(f):
        mat = ASPHALT_WALK
    if not highway and f.get('surface') in ('paving_stones','cobblestone','sett'):
        mat = SETT
    if not highway and f.get('surface') in ('compacted','gravel','fine_gravel','sand','dirt','earth'):
        mat = GRAVEL
    # Buffer by a modest fallback width. Mapped municipal edges override it.
    g = f.g.buffer(width(f,kind)/2,quad_segs=3,join_style='round')
    return Feature(f.id,g,dict(material=mat,priority=8 if highway else 7,road=highway,
                                path=not highway,source=f.id))


def platform_geometry(land,ways,tracks):
    spans, seen = [], set()
    from .laiturit import PLATFORMS
    from .geo import SOUTH, FULL
    if SOUTH:from . import kolmonen
    named = {w.get('ref'):w for w in ways if w.get('railway')=='platform' and w.get('ref')}
    for rail in land.routes:
        for i,stop in enumerate(rail.stops):
            code = stop['code']
            if code in seen:
                continue
            seen.add(code)
            measured=PLATFORMS.get(code) if not rail.key.startswith('12-') else None
            if SOUTH and (rail.key[:2] in ('2-','3-') or code in kolmonen.SHARED_12):
                measured=kolmonen.PLATFORMS.get(code)
            if FULL:
                from .central import platform
                measured=platform(rail.key,code) or measured
                if rail.key.startswith('15-'):
                    from .jokeri_platforms import settings
                    measured=settings(rail,stop) or measured
            specific = measured or SETTING['platforms'].get(code,{})
            side = stop['side']
            s = stop['s']
            length = specific.get('length',58.)
            w = specific.get('width',3.3)
            sources = list(specific.get('way',[]))
            mid = s + specific.get('midOffset',0.)
            if not measured and (source:=named.get(code)) and source.g.is_ring:
                # Infer the usable length and width of the mapped island but
                # regenerate the edge parallel to the actual running curve.
                surface = Polygon(source.g)
                rectangle = np.asarray(surface.minimum_rotated_rectangle.exterior.coords)
                edges = np.linalg.norm(np.diff(rectangle,axis=0),axis=1)
                length = float(np.clip(max(edges),47,130))
                mid = float(np.clip(rail.line.project(surface.centroid),s-length/2+20,s+length/2-20))
                w = float(np.clip(surface.area/length,2.,5.))
                sources.append(source.id)
            if code=='H0342':
                mid=s-1.
            a,b = max(0,mid-length/2), min(rail.station[-1],mid+length/2)
            # A swept rectangular island can run into a divergent siding.
            # Trim the ramp on the offending end while keeping every door served.
            for attempt in range(40):
                seq = np.linspace(a,b,int((b-a)/1.6)+2)
                g = land.platform(rail,stop,seq,w)
                conflicts = [f for f in tracks.near(g,1.255) if f.g.distance(g)<1.255]
                if not conflicts:
                    break
                edge = sh.shortest_line(g,conflicts[0].g)
                local = rail.line.project(Point(edge.coords[0]))
                if local>s+17.5 and b>s+18:
                    b -= .5
                elif local<s-17.5 and a<s-18:
                    a += .5
                else:
                    raise ValueError(f'Platform {code} intersects {conflicts[0].id} at {local}')
            else:
                raise ValueError(f'Unable to trim platform {code}')
            if code=='H0285':
                from .viikonloppu import platform_pose
                pose=platform_pose(rail,stop,seq)
            else:
                pose=rail.pose(seq)
            pts = pose.round(4).tolist()
            spans.append(Feature(code,g,dict(track=rail.key,name=stop['name'],code=code,side=side,
                        s=round(s,3),width=round(w,3),start=round(a,2),end=round(b,2),points=pts,
                        ids=sources,geometry='registered' if sources else 'estimated')))
            if FULL:
                from .vitolaiturit import x54_flat_length
                if clear := x54_flat_length(code):
                    spans[-1].p['flatLength'] = clear
    return Layer(spans)


def bridge_poly(br):
    p = np.array(br['points'])
    n = np.column_stack((-p[:,4],p[:,3]))
    l = p[:,[0,2]] - n*br['left']
    r = p[:,[0,2]] + n*br['right']
    return Polygon(np.vstack((l,r[::-1]))).buffer(0)


_RED_BRIDGE_APRON = {
    'slab': ((4.2, 8.2), (8.2, None)),
    'finken': ((-7.35, -4.35), (None, -7.35)),
    'cable': ((5.3, 8.3), (8.3, None)),
}


def bridge_aprons(bridge):
    """Build throat aprons at both bridge ends, preserving red Baana cycleways."""
    kind = bridge['kind']
    if kind not in ('finken', 'slab', 'granite', 'cable'):
        return []
    out = []
    left, right = -bridge['left'], bridge['right']
    red = _RED_BRIDGE_APRON.get(kind)
    for index in (0, -1):
        x, _, z, u, v = bridge['points'][index]
        def corner(r, q):
            d = q if index else -q
            return (x + u * d - v * r, z + v * d + u * r)
        if kind in ('finken', 'slab', 'granite'):
            apron = Polygon([corner(left, -3), corner(right, -3), corner(right, 11), corner(left, 11)])
            out.append(Feature(f"{bridge['way']}-apron-{index}", apron,
                               dict(material=STONE if kind == 'finken' else ROAD, priority=4)))
        if red:
            (c0, c1), (w0, w1) = red
            w_lo = left if w0 is None else w0
            w_hi = right if w1 is None else w1
            cycle_poly = Polygon([corner(c0, -3), corner(c1, -3), corner(c1, 12), corner(c0, 12)])
            out.append(Feature(f"{bridge['way']}-cycle-apron-{index}", cycle_poly,
                               dict(material=CYCLE, priority=13.5, path=True)))
            if w_hi > w_lo + .2:
                walk_poly = Polygon([corner(w_lo, -3), corner(w_hi, -3), corner(w_hi, 11), corner(w_lo, 11)])
                out.append(Feature(f"{bridge['way']}-walk-apron-{index}", walk_poly,
                                   dict(material=PAVE, priority=4.5, path=True)))
    return out


class City:
    def __init__(self, workers=3):
        self.issues = []
        self.counts = Counter()
        self.ways,self.nodes = osm()
        self.land = Land(self.ways)
        self.routes = self.land.routes
        self.mainline = sh.MultiLineString([r.line for r in self.routes])
        self.bridges = Layer(Feature(b['way'],bridge_poly(b),b) for b in self.land.bridges)
        self.tracks = self.collect_tracks()
        self.platforms = platform_geometry(self.land,self.ways,self.tracks)
        from .crossings import ShoreBridges
        self.streets = registry('streets')
        self.buildings = self.collect_buildings()
        from . import graded_streets
        from .height_owners import AUTHORED, STREET, mapped
        self.land.heights.claim(mapped(self))
        with self.land.writing('graded_streets', STREET):
            graded_streets.apply(self, workers)
        self.land.adjust()
        from . import raised_streets
        with self.land.writing('raised_streets', AUTHORED):
            raised_streets.apply(self.land, self.ways)
        with self.land.writing('shore_bridges', STREET):
            self.shore = ShoreBridges(self,self.streets)
        from .dry_bridges import landings, models
        decks = list(models(self.land.dry_bridges, self.streets))
        with self.land.writing('dry_bridges', STREET):
            landings(self.land, decks)
        self.crossings = Layer([*self.shore.layer, *decks])
        # Only explicit members inherit the upper grade. Proximity includes lower rails.
        for deck in decks:
            self.shore.by_way.update(dict.fromkeys(deck.get('members'), deck))
        self.surfaces = self.collect_surfaces()
        self.trees = registry('trees')
        from .corridor import Corridor, entrances
        self.corridor = Corridor(self, entrances())
        self.report_counts()

    def report_counts(self):
        for name in ('nodes','ways','platforms','bridges','tracks','surfaces','buildings','trees'):
            self.counts[name] = len(getattr(self,name))

    def issue(self,feature,code,reason):
        self.counts[code] += 1
        self.issues.append(dict(id=feature.id,action=code,reason=reason,
                                x=round(feature.g.centroid.x,2),z=round(feature.g.centroid.y,2)))

    def collect_tracks(self):
        ways = read(CACHE/'rails/tracks.geojson')['features']
        tracks = [Feature(r.key,r.line,dict(operating=True)) for r in self.routes]
        for feature in ways:
            props = feature['properties']
            if props['railway']=='construction' or props.get('tunnel')=='yes':
                continue
            g = LineString(xz(feature['geometry']['coordinates']))
            if not g.intersects(BOUND):
                continue
            tracks.append(Feature('w'+str(props['id']),g,props))
        return Layer(tracks)

    def collect_surfaces(self):
        out = []
        # Bridge polygons replace rather than extend YLRE ground records.
        # Fit an apron across any resulting sliver gaps at the throat. Keep
        # survey pavement edges, kerbs, the shoreline and declared greens.
        for b in self.land.bridges:
            out.extend(bridge_aprons(b))
        for f in self.streets:
            mat = municipal(f)
            if mat is None:
                mat = court_under_terrace(f, self.streets)
            if mat is None:
                continue
            top = f.get('paatyyppi')
            f.p.update(material=mat,priority=18 if mat==CURB else 13 if top=='Kevyt liikenne' else
                       14 if top=='Ajorata' else 12,road=top=='Ajorata',path=top=='Kevyt liikenne')
            out.append(f)
        from .railcross import resolve
        out.extend(resolve(self))
        for rock in self.land.skerries:
            out.append(Feature(rock.id,rock.g,dict(material=ROCK,priority=1)))
        from .roads import Roads, carriageways
        self.roads = Roads(self.ways,self.tracks,self.platforms,carriageways(self.streets),
                           getattr(self,'road_details',None))
        out.extend(self.roads.surfaces(self.land.obsolete))
        out.extend(self.roads.newer(self.streets,self.land.obsolete))
        for f in self.ways:
            if f.id in self.land.obsolete or f.id in self.roads.of:
                continue
            surface = osm_surface(f)
            if surface and not surface.g.is_empty:
                out.append(surface)
        from .ajotie import throats
        out.extend(throats(self))
        from .underpasses import floors
        out.extend(floors(self))
        from .passage_floors import floors as passage_floors
        out.extend(passage_floors(self))
        from .relief import lakes
        out.extend(lakes(self.land.sea,self.land.inland,self.land.culverts))
        return Layer(out)

    def collect_buildings(self):
        keep = []
        for f in registry('buildings'):
            if not f.g.intersects(BOUND) or f.g.area<3.:
                continue
            if f.id in SETTING['exclude']:
                self.issue(f,'excluded',SETTING['exclude'][f.id])
                continue
            if self.tracks.touches(f.g,1.90) or self.platforms.touches(f.g,.15):
                cutters = [p.g.buffer(.15) for p in self.platforms.near(f.g,.15)]
                cutters += [t.g.buffer(1.9) for t in self.tracks.near(f.g,1.9)]
                cut = area_only(f.g.difference(sh.union_all(cutters)))
                reason = 'Tramway or boarding island clearance'
                # Large enclosing depots and station halls must never become
                # arbitrary sawtooth remnants around every track.
                if cut.area < max(3.,.45*f.g.area):
                    self.issue(f,'suppressed',reason)
                    continue
                if f.g.area-cut.area > 1e-5:
                    self.issue(f,'trimmed',reason)
                    f = Feature(f.id,cut,{**f.p,'mesh_count':0,'trimmed':True})
            keep.append(f)
        from . import register, roofs
        self.counts.update(record(keep, register.shared(), mapped_heights(), roofs.shared()))
        inferred = estimates(keep)
        for f in keep:
            f.p['high'] = building_height(f)
            if f.id in inferred:
                f.p['extrusion_height'] = inferred[f.id]
        return Layer(keep)

    def side_tracks(self):
        """Keep branching ways past each frog and suppress coincident main rails."""
        reserved = sh.union_all([r.line.simplify(.035).buffer(.48) for r in self.routes])
        for track in self.tracks:
            if track.get('operating'):
                continue
            shape = track.g.intersection(BOUND)
            if track.get('bridge') and track.g.distance(self.mainline)<7:
                continue
            for line in parts(shape.difference(reserved)):
                if line.geom_type!='LineString' or line.length<1.6:
                    continue
                yield track, line
