"""One exact-bundle entry/work ledger; archived anchors never imply playability."""
from argparse import ArgumentParser
from collections import Counter
import json
from pathlib import Path
from metro_grouped_same_map import archive_inputs, station_rows
from metro_entrance_registry import DEFAULT, read_registry, check

# Real current world-owned leaf IDs, not ersatz additions to metro.rc.
WORLD_IDS = {
    ('1000103','B'): ['n2261292458'], ('1000103','J'): ['n315279614','n315279616'],
    ('1000103','K'): ['n315285956'], ('1000103','L'): ['n189440704'],
    ('1000103','O'): ['n1003278927'], ('1000103','Q'): ['n4733960685'],
    ('1000104','C'): ['n176233847'], ('1000104','F'): ['n3083184147'],
    ('1000104','G'): ['n317565814'], ('1000105','B'): ['n10719145719'],
}
OWNER_WAVE={
    '2000103':'west','2000102':'west','2000101':'west','1000119':'west','1000118':'west',
    '1000101':'centre','1000102':'centre','1000103':'centre','1000104':'centre','1000105':'centre',
    '1000106':'east','1000107':'east','1000108':'east','1000109':'east','1000110':'east','1000111':'east',
}
SPECIAL={
    ('2000101','G'):'HSL lists lift; the fitted stair donor is not proof of that lift.',
    ('1000118','B'):'Otavantie, West mall, East mall are distinct and never inherit another leaf’s proof.',
    ('1000103','A'):'The main pavilion walking proof is not the second threshold or separate lift.',
    ('1000107','A'):'North and South remain distinct, with separate directional deck checks.',
}

def measure_status(specs, approach):
    if not specs:
        return 'existing-anchor-only' if approach['packedIds'] else 'unresolved-physical-approach'
    modes={d.get('entry','both') for d in specs}
    if modes=={'geometry-only'}:
        return 'structural-only'
    if approach['mode']=='lift':
        return 'lift-route-not-qualified-on-this-pair'
    if modes <= {'exit-only','geometry-only'}:
        return 'outward-only-selected'
    return 'selected-awaiting-combined-witness'

def main():
    parser=ArgumentParser(description=__doc__)
    parser.add_argument('--archive',type=Path,required=True)
    parser.add_argument('--archive-sha',required=True)
    parser.add_argument('--selected-contract',type=Path,required=True)
    args=parser.parse_args()
    pack,identity=archive_inputs(args.archive,args.archive_sha)
    authored=read_registry(DEFAULT)
    rows=station_rows(authored['stations'],pack)
    contract=json.loads(args.selected_contract.read_text())
    check(contract['schema']=='ratikka:native-street-contract:v1','Wrong runtime contract')
    check(contract['world']['manifest']==identity['cityManifestSha256']
          and contract['world']['metro']==identity['metroSha256'],'Runtime roster uses another immutable city')
    native=contract['doors']
    check(len(native)==len({d['entrance'] for d in native}),'Duplicate physical native id')
    by_id={d['entrance']:d for d in native}
    check(all(d['station'] in OWNER_WAVE for d in native),'Out-of-corridor selected room')
    summary=Counter()
    for row in rows:
        key=row['id']; row['repairLane']=OWNER_WAVE[key]
        row['nativeSelection']=[{'physicalDoorId':d['entrance'],'label':d['label'],
            'scope':d.get('entry','both'),'renderer':d.get('renderer'),
            'physicalThreshold':d['threshold'],'story':'No whole-build movement receipt imported.'}
            for d in native if d['station']==key]
        for app in row['approaches']:
            label,tag=app['label'],app['approach']
            ids=app['packedIds']+WORLD_IDS.get((key,label),[])
            if key=='1000107' and label=='A':
                ids=['n1110673069'] if 'North' in tag else ['n1721173720'] if 'South' in tag else []
            selected=[by_id[x] for x in ids if x in by_id]
            check(all(d['station']==key for d in selected),'Cross-station physical mismatch')
            app['physicallyDistinctSelectedCandidates']=[d['entrance'] for d in selected]
            app['status']=measure_status(selected,app)
            if note:=SPECIAL.get((key,label)):app['sourceCaution']=note
            app['nextProof']=['genuine ordinary street contact','physical inward or held threshold','same native Stage through real hall',
                'correct deck/contact','return via real authorized sidewalk'] if app['mode']=='walk' else [
                'real waiting sill','operational lift/cabin both ways','correct deck/contact','return to the same sidewalk']
            summary[app['status']]+=1
    print(json.dumps({'scope':'one cumulative review matrix, not acceptance receipts',
        'archive':identity,'stationCount':len(rows),'continuityGroups':sum(len(s['worldGroups']) for s in rows),
        'packedThresholds':sum(s['packedThresholdCount'] for s in rows),'approachModeStatuses':dict(summary),
        'physicalApproachModes':sum(summary.values()),'selectedRuntimeDescriptors':len(native),
        'selectedInwardDescriptors':sum(d.get('entry') not in ('exit-only','geometry-only') for d in native),
        'selectedOutwardDescriptors':sum(d.get('entry')!='geometry-only' for d in native),
        'sameBuildReceiptsCounted':0,'releaseQualified':False,'stations':rows},ensure_ascii=False,indent=2))
if __name__=='__main__': main()
