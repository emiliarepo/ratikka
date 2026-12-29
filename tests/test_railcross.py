"""Line 12 level-crossing surfaces and actual packed ground."""
from types import SimpleNamespace

import numpy as np
import pytest
import shapely as sh

from compiler.geo import Feature, Layer, OUT, T
from compiler.layout import ASPHALT_CYCLE, ASPHALT_WALK, CYCLE, GRASS, ROAD
from compiler.railcross import resolve
from compiler.validate import decode, unpack


def junction():
    track=Feature('rail',sh.LineString([(-8,0),(8,0)]),{})
    path=Feature('path',sh.LineString([(0,-8),(0,8)]),dict(highway='cycleway'))
    bed=Feature('bed',sh.box(-2,-3,2,3),dict(alatyyppi='Ajorata, muu',
                materiaali='Asfalttibetoni',material=ROAD))
    return SimpleNamespace(mainline=track.g,tracks=Layer([track]),ways=Layer([path]),
                           streets=Layer([bed]),land=SimpleNamespace(obsolete=set()),counts={})


@pytest.mark.parametrize('tags',[{'bridge':'yes'},{'tunnel':'yes'},{'layer':'1'},{'level':'-1'}])
@pytest.mark.parametrize('side',['ways','tracks'])
def test_separated_levels_do_not_create_crossing(tags,side):
    city=junction()
    next(iter(getattr(city,side))).p.update(tags)
    assert not resolve(city)


def test_coloured_continuation_requires_matching_approaches():
    city=junction()
    a=Feature('north',sh.box(-1,-6,1,-3),dict(material=CYCLE))
    b=Feature('south',sh.box(-1,3,1,6),dict(material=CYCLE))
    city.streets=Layer([*city.streets,a])
    assert resolve(city)[0].get('material')==ASPHALT_CYCLE
    city.streets=Layer([*city.streets,b])
    strip,=resolve(city)
    assert strip.id=='bed-path' and strip.get('material')==CYCLE
    assert strip.g.equals(city.streets.by_id['bed'].g)


def test_parallel_path_and_road_conflict():
    city=junction()
    city.ways=Layer([Feature('parallel',sh.LineString([(-4,-.5),(4,.5)]),dict(highway='footway'))])
    assert not resolve(city)
    bed=city.streets.by_id['bed']
    bed.p['materiaali']='Nurmikivi'
    city.ways=Layer([Feature('road',sh.LineString([(0,-8),(0,8)]),dict(highway='residential'))])
    assert not resolve(city)
    assert not len(city.grass_beds) and bed.get('material')==ROAD


@pytest.mark.skipif(not (OUT/'city.json').exists(),reason='requires a full line 12 bake')
@pytest.mark.parametrize('x,z,dx,dz,material',[
    (2089.969,-801.373,-1.066,-3.544,ASPHALT_CYCLE), # Mieritzinranta
    (2081.7,-801.6,-.6,-3.45,ROAD),
    (3716.6,68.6,1.85,-3.5,CYCLE),                  # Koirasaarentie
    (4171.7,128.7,1.58,-3.44,ASPHALT_WALK),
    (5431.3,-580.7,-.7,-3.1,ASPHALT_CYCLE),
    (4024.6,71.2,-.12,-3.2,ROAD),                   # Hopeakaivoksentie
    (4191.4,138.6,1.6,-3.2,ROAD),                   # Haakoninlahdenkatu
    (2140,-801,0,-1,GRASS),
])
def test_both_tracks_and_intervening_ground(x,z,dx,dz,material):
    i,k=int(x//T),int(z//T)
    tile=unpack(f'tiles/{i}_{k}.rc')
    factor=tile['factor']
    n=factor*T+2
    ground=decode(tile['ground'],np.uint8).reshape(n,n)
    # From outside one running pair to beyond the opposite pair.
    t=np.linspace(-.3,1.3,25)
    col=np.floor((x-i*T+t*dx)*factor).astype(int)+1
    row=np.floor((z-k*T+t*dz)*factor).astype(int)+1
    assert np.all(ground[row,col]==material),ground[row,col]


def test_green_pavers_and_asphalt_share_the_same_edge_scans():
    from compiler.edges import _scan, _STEPS
    from compiler.space import Space

    # In the former island override, a kerb-to-kerb 4 m crossing splits
    # a grass-paver trackbed. Both RC ground and edge reconstruction see it.
    track=Feature('rail',sh.LineString([(2080,-803),(2100,-803)]),{})
    path=Feature('path',sh.LineString([(2089,-810),(2089,-796)]),dict(highway='footway'))
    strips=[Feature(str(a),sh.box(a,-806,b,-800),dict(alatyyppi='Ajorata, muu',
                    materiaali=finish,material=ROAD,priority=14))
            for a,b,finish in [(2080,2087,'Nurmikivi'),(2087,2091,'Asfalttibetoni'),
                               (2091,2100,'Nurmikivi')]]
    city=SimpleNamespace(mainline=track.g,tracks=Layer([track]),ways=Layer([path]),
                         streets=Layer(strips),buildings=Layer([]),land=SimpleNamespace(obsolete=set()),counts={})
    city.surfaces=Layer([*strips,*resolve(city)])
    space=Space.__new__(Space)
    space.city=city
    space.trackbeds=space.make_beds()
    surface=space.textures(10,-5,3)
    row=(-803+5*T)*3+1
    cols=np.arange((2086-10*T)*3+1,(2092-10*T)*3+1)
    expected=[GRASS]*3+[ASPHALT_WALK]*12+[GRASS]*3
    assert surface[row,cols].tolist()==expected
    for vertical in (False,True):
        scan=_scan(space,10*T,-5*T,3,len(surface)+2,vertical)
        centre=scan[:,_STEPS//2::_STEPS]
        if vertical:
            centre=centre.T
        assert centre[row+1,cols+1].tolist()==expected


def test_long_paver_record_retains_grass_at_both_sides_of_crossings_and_skips_kerb():
    city=junction()
    rail=Feature('rail',sh.LineString([(-90,0),(90,0)]),{})
    city.mainline=rail.g
    city.tracks=Layer([rail])
    bed=Feature('long',sh.box(-88,-3,88,3),dict(alatyyppi='Ajorata, muu',
                materiaali='Nurmikivi',material=ROAD,priority=14))
    city.streets=Layer([bed])
    city.ways=Layer([*city.ways,
        Feature('road',sh.LineString([(40,-8),(40,8)]),dict(highway='residential',width='8')),
        Feature('high',sh.LineString([(60,-8),(60,8)]),dict(highway='cycleway',bridge='yes'))])
    city.platforms=Layer([Feature('kerb',sh.box(-30,1.35,-4,4),{})])
    patch,=resolve(city)
    assert patch.get('material')==GRASS and bed.get('material')==ROAD
    assert city.counts['split_grass_beds']==1 and city.counts['rail_crossing_strips']==0
    assert [patch.g.covers(sh.Point(x,0)) for x in (-82,-20,0,10,37,43,60,82)]==[1,1,0,1,0,0,1,1]
    assert not patch.g.covers(sh.Point(-20,2))
    assert patch.g.equals(city.grass_beds.by_id[patch.id].g)


def test_photographed_grass_stops_at_the_paved_crossing():
    from compiler.railcross import photographed_beds
    track = Feature('rail', sh.LineString([(-752, -7030), (-687, -6920)]), {'railway': 'light_rail'})
    beds = list(photographed_beds(Layer([track])))
    assert len(beds) == 2
    for p in [(-747, -7030), (-689, -6923)]:
        assert any(b.get('material') == GRASS and b.g.covers(sh.Point(p)) for b in beds)
    assert not any(b.g.covers(sh.Point(-702, -6947)) for b in beds)
    track.p['bridge'] = 'yes'
    assert not list(photographed_beds(Layer([track])))


def test_measured_track_pair_stops_at_paving_platforms_and_bridge_decks():
    from compiler.railcross import measured_beds
    tags = dict(railway='light_rail')
    east = Feature('east', sh.LineString([(0, 0), (100, 0)]), tags)
    west = Feature('west', sh.LineString([(100, 3), (0, 3)]), tags.copy())
    row = dict(tracks=[['east', 10, 90], ['west', 10, 90]], bed='grass')
    city = junction()
    city.tracks = Layer([east, west])
    island = Feature('island', sh.box(72, 4, 85, 7).exterior, dict(highway='platform', area='yes'))
    city.ways = Layer([island, Feature('step', sh.LineString([(25, -5), (25, 8)]), dict(highway='footway'))])
    for name, x in [('streets', 35), ('platforms', 45), ('bridges', 55), ('crossings', 65)]:
        setattr(city, name, Layer([Feature(name, sh.box(x-1, -3, x+1, 7), {})]))
    bed, = measured_beds(city, [row])
    assert bed.g.covers(sh.Point(80, 3.8)) and not bed.g.covers(sh.Point(80, 4.2))
    assert bed.g.covers(sh.Point(15, -1.5))
    assert all(bed.g.covers(sh.Point(15, z)) for z in (-1, 0, 1.5, 3, 4))
    assert not any(bed.g.covers(sh.Point(x, 1)) for x in (9, 25, 35, 45, 55, 65, 91))
    assert not list(measured_beds(city, [dict(row, bed='ballast')]))
    west.p['bridge'] = 'yes'
    assert not list(measured_beds(city, [row]))
    city.tracks = Layer([east, Feature('west', sh.reverse(west.g), tags)])
    assert not list(measured_beds(city, [row]))


def test_reviewed_pairs_still_follow_the_source_tracks():
    import json
    from pathlib import Path
    from compiler.geo import CACHE, read, xz
    from compiler.railcross import measured_beds
    source = CACHE/'rails/tracks.geojson'
    if not source.exists():
        pytest.skip('requires the rail inventory')
    rows = json.loads((Path(__file__).parents[1]/'compiler/overrides/track_beds.json').read_text())
    ids = {way for row in rows for way, _, _ in row['tracks']}
    tracks = Layer(Feature(name, sh.LineString(xz(f['geometry']['coordinates'])), f['properties'])
                   for f in read(source)['features'] if (name := 'w'+str(f['properties']['id'])) in ids)
    empty = Layer([])
    city = SimpleNamespace(tracks=tracks, streets=empty, platforms=empty, ways=empty, bridges=empty, crossings=empty)
    for row in rows:
        assert row['bed'] in ('grass', 'ballast')
        bed, = measured_beds(city, [dict(row, bed='grass')])
        assert bed.g.is_valid and bed.g.area > 0
