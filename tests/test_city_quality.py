from base64 import b64decode, b64encode
from copy import deepcopy
import numpy as np
import pytest
import shapely as sh

from qa.city_quality import compare, failures, signature
from qa.perustus import bottom, PackedCity
from qa.support_audit import assess, survey
from tests.test_perustus_audit import adjacent, encoded, tile


def test_audit_covers_remote_tiles_but_skips_replaced_shells(tmp_path):
    adjacent(tmp_path)
    root = PackedCity(tmp_path)
    network = (('15-1',),sh.STRtree([sh.LineString([(1500,1),(1500,12)])]))
    report = survey(root,network)
    assert report['buildings']==3
    assert report['inventory']=={'b1':'candidate','b2':'authored','b881427':'authored'}
    row, = report['findings']
    assert row['nearestRoute']=='15-1' and row['distanceM']>1400
    assert row['baseCm']==400 and row['gapCm']>100 and row['missing']==0
    assert row['point'][0]<0 and row['material']=='pavement'
    assert survey(root,network)==report


def test_missing_context_does_not_clear_ground_flag(tmp_path):
    building,origin,_ = adjacent(tmp_path)
    (tmp_path/'tiles/-1_0.rc').unlink()
    row = assess(PackedCity(tmp_path),building,origin,5)
    assert row['status']=='candidate' and row['missing']>0
    row = assess(PackedCity(tmp_path),building,origin,500)
    assert row['status']=='unknown' and row['reason']=='partial-ground'


def test_a_removed_party_wall_does_not_count_as_an_exposed_gap():
    tri = np.array([[[0,400,0],[100,400,0],[0,900,0]]],'<i2')
    shell = dict(id='b1',base=4,tri=b64encode(tri).decode(),cuts=[[0]])
    origin = np.zeros(3)
    assert len(bottom(shell,origin)[0])==1
    assert not len(bottom(shell,origin,rendered=True)[0])
    assert assess(None,shell,origin,5)==dict(status='no-exposed-foot',reason='visual-cut')
    shell['cuts'] = [[0,0,400,0,66.1,400,0,0,900,0]]
    edges,foot = bottom(shell,origin,rendered=True)
    assert np.linalg.norm(edges[0,0]-edges[0,1])==pytest.approx(.661)
    assert foot.tolist()==[400]
    for malformed in ([[0],[0]],[[-1]],[[2]],[[0,1]],[[0,1,2,3,float('nan'),5,6,7,8,9]]):
        shell['cuts'] = malformed
        with pytest.raises(ValueError,match='cut'):
            bottom(shell,origin,rendered=True)


def snapshot():
    return dict(version=1, tiles=['0_0','1_0'], seams=dict(differences=[]),
                foundations=dict(toleranceCm=5, inventory={'a':'candidate','b':'within-tolerance'},
                                 findings=[dict(id='a',gapCm=12,missing=0)]),
                pavements=dict(findings=[dict(id='walk:6:x:10.15:0,1,2,3',feature='walk:6:x',status='candidate')]),
                shells=dict(valid=True), landmarks=dict(samples=[dict(key='pier')],findings=[]),
                opaque=dict(limits={'planeM':.0001},sites={'test':dict(pairAreaM2=1)}))


def test_a_regrade_is_not_a_new_path_and_small_changes_are_quiet():
    old = snapshot()
    now = deepcopy(old)
    now['pavements']['findings'][0]['id']='walk:6:x:10.10:0,1,2,3'
    now['foundations']['findings'][0]['gapCm']+=.9
    assert all(not v for v in compare(old,now).values())
    assert failures(now,compare(old,now),strict=True)==[]


def test_distinguish_covered_repair_from_replacement_or_loss_of_evidence():
    old = snapshot()
    now = deepcopy(old)
    now['foundations']['inventory']['a']='within-tolerance'
    now['foundations']['findings']=[]
    assert compare(old,now)['newlySupported']==['a']
    now['foundations']['inventory']['a']='authored'
    assert not compare(old,now)['newlySupported']
    now['foundations']['inventory']['a']='no-exposed-foot'
    assert compare(old,now)['noLongerExposed']==['a']
    assert not compare(old,now)['newlySupported']
    now['foundations']['inventory']['a']='unknown'
    now['foundations']['findings']=[dict(id='a',status='unknown')]
    assert failures(now,compare(old,now))==['lostGroundSamples']
    now['foundations']['inventory'].pop('a')
    now['tiles'].pop()
    now['landmarks']['samples']=[]
    now['opaque']['sites']={}
    assert failures(now,compare(old,now))==['removedTiles','missingBuildings','missingModels','missingAnchors']


def test_new_candidates_gate_separately_from_proven_errors():
    old = snapshot()
    now = deepcopy(old)
    now['foundations']['findings'][0]['gapCm']+=1.2
    now['foundations']['inventory']['c']='candidate'
    now['pavements']['findings'][0]['id']='walk:6:x:10.15:4,1,2,3'
    now['opaque']['sites']['test']['pairAreaM2']+=.01
    delta = compare(old,now)
    assert failures(now,delta)==[]
    assert failures(now,delta,strict=True)==['newOrWorseGaps','newPathCandidates','addedCandidates','increasedOverlap']
    now['shells']['valid']=False
    now['seams']['differences']=[['0_0','1_0',1]]
    now['landmarks']['findings']=[dict(key='pier')]
    assert failures(now)==['seams','shells','anchors']


def test_missing_samples_still_fail_when_a_gap_becomes_visible():
    old = snapshot()
    now = deepcopy(old)
    now['foundations']['inventory']['b']='candidate'
    row = dict(id='b', gapCm=25, missing=5)
    now['foundations']['findings'].append(row)
    assert failures(now,compare(old,now))==['lostGroundSamples']
    row['missing']=0
    assert failures(now,compare(old,now))==[]
    assert failures(now,compare(old,now),strict=True)==['newOrWorseGaps']


def test_exactly_one_centimetre_of_change_is_within_tolerance():
    old = snapshot()
    old['foundations']['findings'][0]['gapCm']=63.12
    now = deepcopy(old)
    now['foundations']['findings'][0]['gapCm']=64.12
    assert not compare(old,now)['newOrWorseGaps']
    now['foundations']['findings'][0]['gapCm']=64.13
    assert compare(old,now)['newOrWorseGaps']==['a']


def test_threshold_and_identity_guards(tmp_path):
    old = snapshot()
    now = deepcopy(old)
    now['foundations']['toleranceCm']=10
    with pytest.raises(ValueError,match='same geometry'):
        compare(old,now)
    now['version']=0
    with pytest.raises(ValueError,match='version'):
        compare(old,now)
    adjacent(tmp_path)
    for name in ['paths.rc','horizon.rc']:
        (tmp_path/name).write_bytes(b'original')
    keys = ['0_0','-1_0']
    ident = signature(tmp_path,keys)
    (tmp_path/'tiles/-1_0.rc').write_bytes(b'changed')
    assert signature(tmp_path,keys)!=ident


def test_support_delta_separates_new_wall_coverage_from_regrading(tmp_path):
    from qa.support_delta import investigate, load

    old, new = tmp_path/'old', tmp_path/'new'
    for root in (old,new):
        adjacent(root)
        for name in ('paths.rc','horizon.rc'):
            (root/name).touch()
    cities = [PackedCity(root) for root in (old,new)]
    network = (('15-1',),sh.STRtree([sh.LineString([(0,1),(0,12)])]))

    def report(city):
        return dict(snapshot(),foundations=survey(city,network),
                    geometrySHA256=signature(city.path,sorted(city.keys)))

    baseline = report(cities[0])
    assert investigate(cities,[baseline,report(cities[1])])==[]
    assert load(old,baseline).path==old
    # Lower the western neighbour, leaving the owning tile unchanged.
    west = cities[1].tile('-1_0')[1].copy()
    west[:,:-1] -= 15
    tile(new,-1,0,west,material=0)
    cities[1] = PackedCity(new)
    with pytest.raises(ValueError,match='does not match'):
        load(new,baseline)
    row, = investigate(cities,[baseline,report(cities[1])])
    assert row['before']==row['after']
    assert row['after']['groundCm'][0]-row['after']['groundCm'][1]==15
    assert row['oldAuditedFootDistanceCm']==0

    # Restore the neighbour and move the surveyed wall west by one metre.
    adjacent(new)
    buildings,h,_,factor = PackedCity(new).tile('0_0')
    tri = np.frombuffer(b64decode(buildings[0]['tri']),'<i2').reshape(-1,3).copy()
    tri[:,0] -= 100
    buildings[0]['tri'] = encoded(tri)
    tile(new,0,0,h,buildings,factor=factor,material=2)
    cities[1] = PackedCity(new)
    row, = investigate(cities,[baseline,report(cities[1])])
    assert row['oldAuditedFootDistanceCm']==100
    for side in ('before','after'):
        a,b = row[side]['maxGapCm']
        assert a==b
    assert row['before']['maxGapCm'][0]<row['after']['maxGapCm'][0]


def test_tilted_foot_is_diagnostic_only_and_respects_visual_cuts():
    tri = np.array([[[0,400,0],[100,400,0],[0,900,100]]],'<i2')
    shell = dict(id='b1',base=4,tri=encoded(tri))
    origin = np.zeros(3)
    assert not len(bottom(shell,origin,rendered=True)[0])
    assert len(bottom(shell,origin,rendered=True,max_normal_y=1)[0])==1
    shell['cuts'] = [[0]]
    assert not len(bottom(shell,origin,rendered=True,max_normal_y=1)[0])
