"""Reproject grade evidence onto unextended matched walks and compare GTFS shapes."""
import hashlib
import json
from pathlib import Path

import osmium
import pyproj
import rasterio
from shapely.geometry import LineString, Polygon

ROOT = Path('.local/sources')
OUT = ROOT / 'pasila'
OUT.mkdir(exist_ok=True)
PBF = ROOT / 'osm/Helsinki.osm.pbf'
DEM = ROOT / 'north/helsinki/raw/terrain.tif'
KEYS = ['13-0', '13-1', '11-0', '11-1']


def sha(file):
    with file.open('rb') as f:
        return hashlib.file_digest(f, 'sha256').hexdigest()


def lines(file):
    data = json.loads(file.read_text())['routes']
    return {k: LineString(data[k]['points']) for k in KEYS}


tracks = lines(ROOT / 'rails/routes.json')
shapes = lines(ROOT / 'hsl/lines.json')


def ways():
    transform = pyproj.Transformer.from_crs(4326, 3879, always_xy=True)
    stream = osmium.FileProcessor(PBF).with_locations().with_filter(
        osmium.filter.EntityFilter(osmium.osm.WAY)).with_filter(
        osmium.filter.KeyFilter('railway', 'highway', 'man_made', 'waterway', 'bridge', 'tunnel'))
    for way in stream:
        if not any(24.909 < n.lon < 25.022 and 60.16 < n.lat < 60.22
                   for n in way.nodes if n.location.valid()):
            continue
        coords = [(n.lon, n.lat) for n in way.nodes if n.location.valid()]
        if len(coords) < 2:
            continue
        line = LineString(list(zip(*transform.transform(*zip(*coords)))))
        if any(track.dwithin(line, 13) for track in tracks.values()):
            yield way.id, dict(way.tags), line


def position(line, point):
    s = line.project(point)
    p = line.interpolate(s)
    return [round(v, 2) for v in [s, p.x - 25497000, 6673000 - p.y]]


def survey():
    data = {}
    audit = {k: [] for k in KEYS}
    for way, tags, line in ways():
        if tags.get('man_made') == 'bridge' and line.is_ring:
            line = Polygon(line)
        elif not (tags.keys() & {'highway','railway','waterway','tunnel'}):
            continue
        data[way] = line
        for key, track in tracks.items():
            cut = track.intersection(line)
            if cut.is_empty or tags.get('railway') in ('tram','light_rail') and not (
                    tags.get('bridge') or tags.get('tunnel')):
                continue
            p = cut.centroid
            audit[key].append(dict(way=way, tags=tags, matched=position(track,p),
                                   gtfs=position(shapes[key],p), offset=round(shapes[key].distance(p),2)))
    for rows in audit.values():
        rows.sort(key=lambda x: x['matched'][0])
    (OUT / 'crossings.json').write_text(json.dumps(audit, ensure_ascii=False))
    return data


# Name, horizontal evidence, tram disposition, other surface estimate and source.
# Each group of line ways denotes separate crossing axes, never the full deck width.
FEATURES = [
    ('Hiekkasilta',[1103242090],'over',None,'canal'),
    ('Junonkadun silta',[637973481],'over',None,'canal'),
    ('REDI / Junatie',[1069670013],'under',12.8,'DEM road surface'),
    ('Kalasatama metro',[35467085,18382890],'under',None,'railway=subway, bridge=yes'),
    ('Redi-Parkki',[1450019047,628549375],'over',None,'service tunnels'),
    ('Sörnäistentunneli',[1306591158],'over',None,'proposed road alignment only, 31519/4'),
    ('Kumpulanpuro east',[44048940,968527313],'over',None,'stream in tunnel'),
    ('Hämeentien silta',[30262108],'under',10.7,'DEM and base map, 31523/2 section A'),
    ('Vallilanlaakso stream tunnels',[44048925,200941646],'over',None,'waterway=stream'),
    ('Kumpulanpuro',[1184171057],'over',None,'31523/1'),
    ('Kumpulantaipaleen ylikäytävä',[1189565327],'under',15.4,'base map, 31523/1'),
    ('Kumpulanpuro west',[1197007978],'over',None,'culvert'),
    ('Topparikuja',[1082290886],'under',20.9,'DEM'),
    ('Opastinsilta',[26345620,16361025],'under',29.3,'DEM'),
    ('Kirjurinkatu footbridge',[24424772],'under',35.3,'DEM and base map'),
    ('Junailijankuja',[24552448,24552812],'under',35.2,'DEM'),
    ('Pasilansilta',[155457229],'over',None,'multiple lower surfaces'),
    ('Pasila railway',[1338699845,790964432,30817590,790964430,790964429,790964428,
                         790964427,790964426,388620967,388620969,378474361,790964421],
     'over',23.0,'base map south of deck, approximate track yard'),
    ('Station paths below bridge',[1108024535,623018555,623018547,1118866222],'over',None,'OSM tunnels and building passages'),
    ('Veturitie surface',[158034032,158034027],'over',None,'building passages'),
    ('Veturitie tunnel',[623018542,623018545],'over',None,'layer -3'),
    ('Tripla service tunnels',[1134532209,1134535723],'over',None,'layers -1 and -3'),
    ('Maistraatintori',[25950167],'over',None,'road tunnel'),
    ('Finkensilta',[1182055791],'over',None,'reuse line 12'),
    ('Palosaaren alikulkusilta',[1315670052],'over',None,'reuse line 12'),
    ('Kruunuvuorensilta',[1119395118],'over',None,'reuse line 12'),
]


def features(data):
    for name, ids, side, height, source in FEATURES:
        routes = {}
        for key, track in tracks.items():
            points = []
            for way in ids:
                cut = track.intersection(data[way])
                if cut.is_empty:
                    continue
                ends = cut.boundary.geoms if cut.geom_type.endswith('LineString') else getattr(cut, 'geoms', [cut])
                points.extend(position(track,p) for p in ends)
            if points:
                routes[key] = sorted(points)
        assert routes, name
        yield dict(name=name, ways=['w'+str(i) for i in ids], tram=side, otherEstimate=height,
                   clearance=None, source=source, routes=routes)

# Approximate street grades. Chainage is measured from the named matched walk.
GROUPS = {
    '13-0': [
        ('Kantakartta, Nihti and channels', [[0,4.0],[30,3.8],[135,3.8],[155,3.4],
          [175,3.2],[400,3.3],[570,3.2],[605,3.4],[630,3.4]]),
        ('DEM, Junonkatu to Leonkatu', [[700,4.3],[775,4.9],[825,5.2],[900,4.1],[1030,3.1]]),
        ('DEM, interpolate below REDI from open approaches', [[1100,3.4],[1165,4.0],
          [1210,3.8],[1255,3.5],[1325,3.1],[1450,3.7]]),
        ('31519/2–6 and Kantakartta, surrounding street grades projected to median',
         [[1598,3.2],[1710,2.8],[1840,2.9],[1920,3.3],[2020,3.2],[2110,2.8],
          [2220,3.6],[2273,3.1],[2330,3.1],[2460,4.0],[2520,3.8],[2640,3.0],
          [2705,2.4],[2770,3.2],[2860,3.5],[2936,3.2],[3000,3.6],[3100,3.9]]),
        ('31523/2 and Kantakartta, below Hämeentie', [[3160,3.7],[3211,3.5],[3350,4.0],
          [3400,3.8],[3500,3.8],[3570,3.6],[3630,4.2]]),
        ('31523/1 and Kantakartta, Kumpulanpuro then under Kumpulantaival',
         [[3705,6.3],[3775,8.0],[3850,9.2],[3910,9.6],[3948,9.7],[3995,10.1],
          [4050,10.5],[4120,10.8]]),
        ('DEM open street, bypass four elevated pedestrian decks',
         [[4175,11.5],[4200,11.6],[4250,13.2],[4300,14.6],[4340,15.4],[4350,15.6],
          [4375,16.1],[4425,18.3],[4475,20.8],[4500,21.3],[4555,23.5],[4575,24.2],
          [4600,25.1],[4635,25.9],[4690,28.1],[4710,28.9],[4725,29.3],[4755,29.7],
          [4780,29.9],[4850,30.4],[4900,30.0]]),
        ('Pasilansilta DEM deck, checked against Kantakartta station and west ramp',
         [[4925,30.2],[4950,30.8],[4975,31.3],[5000,31.5],[5025,31.5],[5050,31.0],
          [5100,29.7],[5150,28.4],[5200,27.1],[5250,25.9],[5275,25.3]]),
        ('DEM, west loop north arm', [[5300,25.1],[5350,23.6],[5400,21.7],[5425,21.1],
          [5450,21.1],[5525,23.7],[5600,25.6],[5650,27.0],[5675,26.7],[5750,23.6],
          [5800,22.7],[5850,22.3],[5871,22.1]])],
    '13-1': [('DEM, west loop south arm', [[0,22.1],[20,22.3],[100,24.4],[160,26.2],
              [180,26.4],[200,26.3],[300,23.4],[400,20.5],[420,20.5],[440,20.8],
              [520,23.7],[560,24.8]])],
    '11-0': [
        ('30094/100, planned street levels, preconstruction terminal, low confidence',
         [[0,3.8],[55,3.8],[110,4.1],[160,4.3]]),
        ('DEM and Kantakartta, Haakoninlahdenkatu hill to Hopealaakso',
         [[200,4.7],[300,5.3],[325,5.4],[400,7.9],[450,9.4],[500,12.0],[550,14.5],
          [575,15.0],[600,14.9],[625,13.9],[700,9.5],[725,8.0],[750,7.0],[775,7.2]])],
    '11-1': [('30094/100, planned street levels, preconstruction terminal, low confidence',
              [[9202,4.3],[9250,4.0],[9350,3.6],[9400,3.8],[9450,3.8],[9526,3.8]])]
}


def transferred(keys):
    """Project onto shared physical tracks only. Keep the two loops independent."""
    rows = {k: [] for k in KEYS}
    for key in keys:
        for index, (_, points) in enumerate(GROUPS[key]):
            for s, h in points:
                p = tracks[key].interpolate(s)
                targets = [key]
                if key == '13-0':
                    targets += ['11-0'] if s >= 135 else []
                    if s <= 5275:
                        targets += ['13-1']
                        if s >= 135:
                            targets += ['11-1']
                elif key == '13-1':
                    targets += ['11-1']
                elif key == '11-0' and s >= 200:
                    targets += ['11-1']
                for target in targets:
                    if tracks[target].distance(p) > 12:
                        continue
                    rows[target].append([*position(tracks[target],p),h,key,index])
    return {k: sorted(v) for k,v in rows.items() if v}


def write(name, keys, crossings):
    levels = []
    for key in keys:
        line = tracks[key]
        for source, points in GROUPS[key]:
            assert all(0 <= s <= line.length for s,h in points)
            levels.append(dict(route=key, source=source, points=points,
                               xz=[position(line,line.interpolate(s))[1:] for s,h in points]))
    doc = dict(chainage='Matched route metres before extensions. Each feature has [s,x,z] per route in travel order. '
               'Polygon cuts give entry and exit, way crossings give individual axes. Level points are [s,h] paired with xz.',
               datum='EPSG:3879, x=E-25497000 z=6673000-N. N2000 surface estimates in metres, not surveyed railheads.',
               hashes={str(f.relative_to(ROOT)): sha(f) for f in [PBF, ROOT/'rails/routes.json',ROOT/'hsl/lines.json',DEM]},
               projectedFormat='[s,x,z,h,sourceRoute,groupIndex] with zero-based index within sourceRoute. Shared-grade estimates.',
               projected=transferred(keys), levels=levels, features=crossings)
    path = Path('compiler/overrides') / name
    with path.open('w') as f:
        f.write(json.dumps({k:v for k,v in doc.items() if k not in ('levels','features','projected')},
                           ensure_ascii=False,indent=2)[:-2])
        f.write(',\n  "projected": {\n'+',\n'.join(
            '    "'+k+'": '+json.dumps(v,separators=(',',':')) for k,v in doc['projected'].items())+'\n  }')
        for key in ['levels','features']:
            rows = [json.dumps(row, ensure_ascii=False, separators=(',',':')) for row in doc[key]]
            f.write(',\n  "'+key+'": [\n    '+',\n    '.join(rows)+'\n  ]')
        f.write('\n}\n')


if __name__ == '__main__':
    crossings = list(features(survey()))
    write('13.json',KEYS[:2],[c for c in crossings if '13-0' in c['routes']])
    write('11-south.json',KEYS[2:],[c for c in crossings if '13-0' not in c['routes']])
    with rasterio.open(DEM) as dem:
        for key,line in tracks.items():
            samples = [line.interpolate(s) for s in range(int(line.length)+1)]
            heights = dem.sample((p.coords[0] for p in samples))
            with (OUT / (key+'.csv')).open('w') as f:
                f.write('s,x,z,terrain,gtfs_offset\n')
                for i,(p,h) in enumerate(zip(samples,heights)):
                    f.write(f'{i},{p.x-25497000:.2f},{6673000-p.y:.2f},{h[0]:.2f},{shapes[key].distance(p):.2f}\n')
