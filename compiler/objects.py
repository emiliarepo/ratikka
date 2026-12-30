"""Generate renderer-independent building surfaces, footprint metadata and style keys."""
from base64 import b64encode
from collections import defaultdict
import mapbox_earcut as earcut
import numpy as np
import shapely as sh
from shapely import Polygon

from .geo import CACHE, read, HEL, T, X0, X1, Z0, Z1, ORIGIN, digest, parts
from .space import tile_key
from . import canopies, roofs
from .building_heights import LOWEST, ground_around, hillside, storeys
from .districts import DISTRICT_PROFILES
from .facades import RENDER_EXCLUDED, consolidate
from .register import Register, shared
from .perustus import FITTED, SPECIAL, extrusion_foot, fit
from .leikkaus import CROOKED, admitted, collapsed, distant, leaning, named, replacement, straighter

CUSTOM = {73877:'paanu',73878:'paanu',324:'station',401:'ateneum',310:'teatteri'}


def encode(array):
    return b64encode(np.ascontiguousarray(array)).decode('ascii')


def centimetres(array):
    values=np.rint(array*100)
    if not np.all(np.isfinite(values)) or np.any(abs(values)>32767):
        raise ValueError(f'Int16 centimetre range {values.min()}..{values.max()}')
    return encode(values.astype('<i2'))


def building_data(mesh, origin):
    # The long covered quay at West Harbour extends more than 327 m
    # from its tile centre. Retain the same centimetre grid and origin.
    values=np.rint((mesh-origin)*100)
    if not np.all(np.isfinite(values)) or np.any(abs(values)>2147483647):
        raise ValueError('Building outside city coordinate range')
    if np.any(abs(values)>32767):
        return dict(tri=encode(values.astype('<i4')), wide=True)
    return dict(tri=encode(values.astype('<i2')))


def polygons(g):
    for p in parts(g):
        if p.geom_type=='Polygon' and p.area>.1:
            yield sh.orient_polygons(p)


def rings(p):
    return [np.asarray(r.coords)[:-1,:2] for r in [p.exterior,*p.interiors]]


def xyz(points,y):
    return np.column_stack((points[:,0],np.broadcast_to(y,len(points)),points[:,1]))


def prism(p,low,high):
    boundary = rings(p)
    coords = np.concatenate(boundary)
    ends = np.cumsum([len(x) for x in boundary],dtype='uint32')
    indices = earcut.triangulate_float64(coords,ends).reshape(-1,3)
    result = [xyz(coords,high)[indices[:,::-1]]]
    for ring in boundary:
        bot=xyz(ring,low)
        top=xyz(ring,high)
        r=np.roll(top,-1,axis=0)
        result.extend((np.stack((bot,top,r),axis=1),np.stack((bot,r,np.roll(bot,-1,axis=0)),axis=1)))
    return np.concatenate(result)


USE_FINISH = {
    'Paikoitustalo': 'garage',
    'Pienteollisuusrakennus': 'works',
    'Lämpökeskus': 'works',
    'Päiväkoti': 'campus',
}


OSM_FINISH = {
    'retail': 'office',
    'commercial': 'office',
    'office': 'office',
    'apartments': 'modern',
    'service': 'works',
    'industrial': 'works',
    'warehouse': 'works',
    'factory': 'works',
    'school': 'campus',
    'kindergarten': 'campus',
    'college': 'campus',
    'university': 'campus',
}


def osm_finish(f, kind):
    if (kind not in ('classic', 'apartment') or not f.id.startswith(('bw', 'br'))
            or not f.id[2:].isdigit() or not f.get('building') or f.get('year')
            or f.get('ratu') or f.get('tyyppi') or f.get('historic') or f.get('heritage')):
        return kind
    date = f.get('start_date')
    if date and (not date[:4].isdecimal() or int(date[:4]) < 1950):
        return kind
    # Keep the original inner-city fallback within the western edge of line 12.
    if kind == 'classic' and f.g.centroid.x >= -10*T:
        return kind
    if f.get('building') == 'apartments' and date and int(date[:4]) <= 1998 and storeys(f) >= 3:
        return 'postwar'
    return OSM_FINISH.get(f.get('building'), 'apartment')


def local_brick(buildings, f):
    """Use only original registry observations, even across a tile boundary."""
    year, floors = f.get('year'), storeys(f)
    if not year or year < 1950 or floors < 3 or f.get('tyyppi') != 'Asuinrakennus':
        return False
    peers = [p.get('facade') for p in buildings.near(f.g.centroid, 150)
             if p.id != f.id and p.get('tyyppi') == 'Asuinrakennus'
             and p.get('facade') and abs((p.get('year') or 0) - year) <= 10
             and storeys(p) >= 3 and abs(storeys(p) - floors) <= 1]
    return len(peers) >= 3 and all(material == 'brick' for material in peers)


def style(f):
    construction=f.get('year') or 0
    use=f.get('tyyppi','') or ''
    size=f.g.area
    x,z = f.g.centroid.coords[0]
    # A chimney or a mast house has no windows. 'station' is the plain cladding.
    if not f.get('mesh_count') and f.get('high')>30 and size<100:
        return 'station'
    # Nor has a tank that hangs higher than any house on pillars, which is a water tower.
    if canopies.hangs(f) >= 20:
        return 'station'
    if f.get('high')<5.4 or size<28:
        return 'small'
    if use in ('Tehdas','Varastorakennus','Autotalli','Vaja','Halli','Talousrakennus'):
        return 'works'
    if use=='Opetusrakennus':
        return 'campus' if construction>=1935 else 'civic'
    if use in ('Kirkko','Kulttuurirakennus','Asemarakennus','Museo'):
        return 'civic'
    if use in ('Liikerakennus','Toimistorakennus','Kauppa tai kioski') and construction>=1955:
        return 'office'
    if f.get('facade')=='wood' or (size<175 and f.get('high')<9.5):
        return 'timber'
    if 0<construction<1898:
        return 'classic'
    if 1898<=construction<1920:
        return 'jugend'
    if 1920<=construction<1950:
        return 'functional'
    if construction>1998:
        return 'waterfront' if any(b.contains(x,z) for b in DISTRICT_PROFILES['harbour'].bounds) else 'modern'
    if construction==0 and x<300 and -980<z<750:
        return 'classic'
    return 'apartment'


def footing(samples):
    """Ground level of an extruded building. Corners over water do not count."""
    valid=samples[samples>.31]
    return float(np.percentile(valid if len(valid) else samples,25))


class Buildings:
    register = Register()

    def __init__(self,city):
        self.city=city
        self.by_tile=defaultdict(list)
        self.skyline=defaultdict(list)
        self.distant={}
        path=CACHE/'colours/colours.json'
        self.colour=read(path) if path.exists() else {}
        self.register = shared()
        data = np.load(HEL/'buildings_lod2.npz')
        tri = data['triangles'].astype('float64')
        tri += data['origin']-[*ORIGIN,0.]
        tri = tri[:,:,[0,2,1]]*[1,1,-1]
        # The registry service can return identical features in a different
        # order. Stable IDs keep draw order, tile bytes and wall indices aligned.
        for feature in sorted(city.buildings,key=lambda f:f.id):
            self.add(feature,tri)
        city.counts["buildingFaces"] += consolidate(self.by_tile,self.skyline)

    def simplify_skyline(self):
        """Draw detailed houses with a simple shape from afar. Runs after the last pass that needs equal meshes."""
        for rows in self.skyline.values():
            for row in rows:
                if row[8] and row[4] in self.distant:
                    far=self.distant[row[4]]
                    # Cuts name faces of the detailed mesh.
                    row[8:]=[far['tri'],row[9],'wide' in far]

    def add(self,f,tri,simplified=False):
        """Pack one house. `simplified` keeps leaning walls, for a client that can draw nothing else."""
        counts=self.city.counts.copy() if f.id in named() else None
        x,z=f.g.centroid.coords[0]
        i,k=tile_key(np.clip(x,X0,X1-1),np.clip(z,Z0,Z1-1))
        origin = np.array([i*T+T/2,0,k*T+T/2])
        n = f.get('mesh_count',0)
        g=f.g.simplify(.105)
        far=hung=levels=None
        floors=f.get('floors')
        if n>0:
            a = f.get('mesh_start')
            mesh=tri[a:a+n]
            if f.get("soffit"):
                from .verkko import shell
                mesh=shell(f,mesh)
            from .secondary import SAUNA, sauna_mesh
            if f.id==SAUNA:
                mesh=sauna_mesh(f,mesh)
            elif f.id=='b794033' and hasattr(self.city,'tilkka_piers'):
                from .nelonen import tilkka_mesh
                mesh=tilkka_mesh(mesh,self.city.tilkka_piers)
            elif f.id=='b873795' and hasattr(self.city,'sompa_cut'):
                from .sompa import open_passage
                mesh=open_passage(mesh,self.city.sompa_cut)
            elif collapsed(f.g,mesh):
                fine = replacement(f)
                if fine is None:
                    self.city.issue(f,'collapsedFallback','Using registry walls until finer LoD2 is available')
                    low,high = mesh[:,:,1].min(),mesh[:,:,1].max()
                    mesh = np.concatenate([prism(p,low,high) for p in polygons(g)])
                    n = 0
                else:
                    self.city.issue(f,'refinedShell','Replaced collapsed shell with finer municipal LoD2')
                    mesh = fine
            elif (not simplified and f.id not in SPECIAL and f.id not in RENDER_EXCLUDED and f.get('ratu') not in CUSTOM
                  and not f.get('soffit') and not f.get('trimmed') and leaning(mesh) > CROOKED):
                fine = replacement(f,mesh)
                if fine is not None and straighter(mesh, fine):
                    mesh = fine
                    far = self.distant[f.id] = building_data(distant(mesh), origin)
            base = float(mesh[:,:,1].min())
            top = float(mesh[:,:,1].max())
        else:
            corners,rim=getattr(self.city,'footings',{}).get(f.id) or (None,None)
            dug=corners is not None
            if not dug:
                corners,rim=ground_around(self.city.land,g)
            base=footing(corners)
            height=f.get('extrusion_height', f.get('high'))
            hung = canopies.model(self.city,f,g,base)
            if hung is None:
                # The rail steps lift a hall over tracks later, from its plain height.
                taller = height
                if not canopies.is_open(f):
                    taller,floors = hillside(f,base,height,rim)
                self.city.counts['hillsideHouses'] += taller > height
                top = base+taller
                low = base-1.6 if dug else extrusion_foot(self.city,f,g,base,origin[[0,2]])
                if (not canopies.is_open(f) and not f.get('min_height') and not f.get('building:min_level')
                        and not f.get('trimmed') and f.id not in SPECIAL and f.get('ratu') not in CUSTOM):
                    levels = roofs.shared().parts(g)
                if levels:
                    pieces = []
                    bottom = low
                    for y, outline in levels:
                        top = base+y
                        pieces.extend(prism(p,bottom,top) for p in polygons(outline))
                        bottom = top
                    mesh = np.concatenate(pieces)
                    self.city.counts['steppedRoofs'] += 1
                else:
                    mesh=np.concatenate([prism(p,low,top) for p in polygons(g)])
            else:
                mesh, top, low = hung, float(hung[:,:,1].max()), base-1.8
                self.city.counts['openBuildings'] += 1
        if top-base<LOWEST or top<.4:
            self.city.issue(f,'noVolume','Mesh below grade or non-volumetric feature')
            return
        edges=[ [ring.round(2).tolist() for ring in rings(p)] for p in polygons(g)]
        address = f"{f.get('katunimi_suomi') or ''} {f.get('osoitenumero') or ''}".strip()
        custom=CUSTOM.get(f.get('ratu'))
        # The client draws a shape of its own only from its triangles, and 'station' has no windows.
        shaped = n>0 or hung is not None or levels is not None
        kind = 'station' if hung is not None and f.get('building') in canopies.OPEN else style(f)
        item = dict(id=f.id,ratu=f.get('ratu'),kind=kind,year=f.get('year'),facade=f.get('facade'),
                    floors=floors,base=round(base,2),top=round(top,2),address=address,
                    mesh=shaped,seed=digest(f.id),rings=edges,**building_data(mesh,origin))
        if far:
            item['refined']=True
        observation=self.colour.get(str(item['ratu']))
        if observation and (observation['wall'] or observation['roof']):
            item['colour']=[observation['wall'],observation['wallConfidence'],
                            observation['roof'],observation['roofConfidence']]
            self.city.counts['sampledColour']+=1
        elif f.get('wall_rgb') is not None:
            item['colour']=[f.get('wall_rgb'),1,None,0]
        if custom:
            item['landmark']=custom
        self.city.counts["buildingFaces"] += fit(self.city,f,item,origin)
        if far:
            if not admitted(f.id,item['tri']):
                del self.distant[f.id]
                self.city.counts.clear()
                self.city.counts.update(counts)
                return self.add(f,tri,simplified=True)
            self.city.issue(f,'refinedShell','Replaced leaning walls with finer municipal LoD2')
        # Fit uses the original style to decide whether to shift a buried plinth.
        finish = USE_FINISH.get(f.get('tyyppi'))
        if (item['kind'] not in ('small', 'station') and not custom and item['ratu'] not in FITTED
                and f.id not in SPECIAL and f.id not in RENDER_EXCLUDED):
            if finish:
                item['kind'] = finish
            elif (item['kind'] == 'apartment' and f.get('tyyppi') == 'Asuinrakennus'
                  and (item['year'] or 0) >= 1950 and storeys(f) >= 3):
                # Residential detail also uses the original apartment classification.
                item['postwar'] = True
            else:
                preset = osm_finish(f, item['kind'])
                if preset == 'postwar':
                    item.update(kind='apartment', postwar=True)
                else:
                    item['kind'] = preset
            if (not item['facade'] and item['kind'] in ('apartment', 'modern', 'waterfront')
                    and local_brick(self.city.buildings, f)):
                item['facade'] = 'brick'
        if not n and not item['year'] and not custom:
            facts = self.register.match(f.g)
            if any(facts):
                item['register'] = list(facts)
                self.city.counts['registerFacts'] += 1
        self.by_tile[i,k].append(item)
        self.city.counts['mesh' if n else 'extrusion']+=1
        self.city.counts['buildingFaces']+=len(mesh)
        if top-base < 6 and f.g.area<150:
            return
        skyline_kind = 'postwar' if item.get('postwar') else item['kind']
        skyline_low = base-1.8 if n else min(base-1.8,low)
        simple = g.simplify(1.35)
        first=True
        for p in polygons(simple):
            if p.area<36:
                continue
            outline = np.asarray(p.exterior.coords)[:-1,:2]
            self.skyline[i,k].append([round(skyline_low,1),round(top,1),skyline_kind,
                                       outline.round(1).ravel().tolist(),item['id'],item['seed'],
                                       item['facade'],item['floors'],
                                       item['tri'] if shaped and first else None,item.get('colour')] +
                                      ([True] if item.get('wide') and shaped else []) +
                                      ([False,None,item['register']] if 'register' in item else []))
            if shaped:
                break  # The measured mesh already includes all parts.
            first=False
