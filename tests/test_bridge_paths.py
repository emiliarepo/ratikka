"""Upper lane continuity must be independent of underlying pavement."""
from types import SimpleNamespace
import pytest
from shapely import box
from compiler.bridge_paths import paired, prepare
from compiler.geo import Feature, Layer
from qa.bridge_alignment import audit


def fixture():
    bridge = dict(kind='passage',way='bridge',left=13,right=13,
                  points=[[x,5,0,1,0] for x in range(0,41,2)])
    features = []
    for side in (-1,1):
        for kind,lo,hi in [('Ajorata',5,8.5),('Pyöräilyalue/kaista',8.5,10.2),
                           ('Erotettu jalkakäytävä',10.4,13)]:
            for index,(a,b) in enumerate([(-20,-4),(-4,40),(40,60)]):
                deck = index==1
                tags = dict(alueen_nimi='Street',alatyyppi=kind+(' (Silta)' if deck else ''),
                            paatyyppi='Silta' if deck else 'Ajorata' if lo==5 else 'Kevyt liikenne')
                features.append(Feature(f'{side}-{lo}-{index}',box(a,side*lo,b,side*hi),tags))
    return bridge,features


def test_skewed_upper_lanes_only():
    bridge,features = fixture()
    lower = Feature('lower',box(-18,8.5,58,10.2),dict(features[-6].p,level='-1'))
    city = SimpleNamespace(land=SimpleNamespace(bridges=[bridge]),streets=Layer([lower,*features]),
                           bridges=Layer([Feature('bridge',box(0,-13,40,13),{})]),surfaces=Layer([]))
    prepare(city)
    assert bridge['pairedPaths']==paired(bridge,Layer(reversed(features)))[0]
    assert len(city.surfaces)==6
    for f in city.surfaces:
        assert f.g.bounds[2]==0 and f.g.bounds[0]==-4
        assert f.get('source')!='lower'
        assert f.g.distance(box(-4,-3.65,0,3.65))>=1.35-1e-8


@pytest.mark.parametrize('bad', ['under','ambiguous','wrong-street','gap','too-close','missing'])
def test_unproven_pair_keeps_existing_section(bad):
    bridge,features = fixture()
    path = features[-4]
    if bad=='under':
        path.p['layer']='-1'
    elif bad=='ambiguous':
        features.append(Feature('duplicate',path.g,path.p))
    elif bad=='wrong-street':
        path.p['alueen_nimi']='Cross street'
    elif bad=='gap':
        path.g = box(42,8.5,60,10.2)
    elif bad=='too-close':
        path.g = box(40,2,60,3.5)
    else:
        features.remove(path)
    assert paired(bridge,Layer(features)) is None


def test_paved_but_shifted_narrow_or_bent():
    bridge,features = fixture()
    rows = [[s,8.5,10.2,0,0] for s in (0,1,39,40)]
    bridge['surface'] = dict(bands=[['cycle']],rows=rows)
    def statuses():
        return [r['status'] for r in audit(bridge,Layer(features))
                if r['side']==1 and r['kind']=='cycle']
    assert statuses()==['aligned','aligned']
    rows[0][1:3] = [7.5,9.2]
    rows[1][1:3] = [7.5,9.2]
    rows[-1][1:3] = [8.8,9.9]
    assert statuses()==['mismatch','mismatch']
    rows[0][1:3] = rows[-1][1:3] = [8.5,10.2]
    assert statuses()==['mismatch','aligned']
    features[-4].p['level']='-1'
    assert statuses()==['mismatch','unjudged']


def test_other_level_or_ordinary_asphalt_does_not_prove_a_cycle_connection():
    from qa.bridge_alignment import verify_levels
    result = dict(status='aligned',way='bridge',kind='cycle',end='entry',side=1)
    trace = dict(status='connected',way='bridge',lane='cycle',end=0,centre=9,lateral=9,width=.7,radius=.32,
                 to=dict(kind='asphalt cycleway'),**{'from':dict(kind='cycle',source='bridge')})
    assert verify_levels(result,[])['status']=='unjudged'
    assert verify_levels(result,[trace])['status']=='aligned'
    trace['to']['kind']='asphalt'
    assert verify_levels(result,[trace])['status']=='landing-mismatch'
    trace['to']=dict(kind='asphalt cycleway',source='other-bridge')
    assert verify_levels(result,[trace])['status']=='landing-mismatch'


def test_bridge_centre_cannot_clear_an_untested_shoulder():
    from qa.bridge_alignment import verify_levels
    result = dict(status='aligned',way='bridge',kind='walk',end='exit',side=-1)
    def trace(x):
        return dict(status='connected',way='bridge',lane='walk',end=1,centre=-9,
                    lateral=-9+x,width=3.1,radius=.32,to=dict(kind='pavement'),
                    **{'from':dict(kind='walk',source='bridge')})
    complete = [trace(x) for x in (-1.2,-.6,0,.6,1.2)]
    assert verify_levels(result,complete[::-1])['walks']==5
    for incomplete in ([trace(0)],complete[1:],complete[:-1],complete[::2],
                       complete+[trace(.6)],complete+[trace(1.3)]):
        assert verify_levels(result,incomplete)['reason']=='incomplete width coverage'
    complete[0]['to'] = dict(kind='lawn')
    assert verify_levels(result,complete)['status']=='landing-mismatch'
