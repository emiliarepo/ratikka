"""Recheck one detached, independently approved Metro release pairing.

No upload, credential, preview, or production actions. The caller supplies the
digest of a separately reviewed approval and the provider-observed preview and
rollback selection. This verifies identity/receipt consistency, not who approved
anything or whether a recorded game observation is true.
"""
import argparse
from hashlib import sha256
from html.parser import HTMLParser
import json
from pathlib import Path
import re

from scripts.city_release import validated_pages_preview
from scripts.city_release_v2 import verify_v2
from scripts.package_site import city_producer, git, metro_source_digest, pinned_city

SHA = re.compile(r'[a-f0-9]{64}')
GIT = re.compile(r'[a-f0-9]{40}')
DEPLOY = re.compile(r'[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}')
CHECKS = {
    'transport': ('ordinaryHttps', 'initialAndWarmBodyMatch', 'legacyCityAvailable', 'sameProject'),
    'ordinary': ('noQa', 'loadingCover', 'line15DriveAndContinue', 'metroRide', 'metroCabPractice'),
    'entrances': ('noQa', 'completePackedAndNativeInventory', 'sameWorld', 'allThresholds',
                  'representativeWalksAndLifts', 'noSceneSwitchOrTeleport'),
    'service': ('noQa', 'bothDirections', 'manualAndScheduled', 'arrivalsAndTurnbacks',
                'surfaceActorsAndSaves'),
}

def sha(data):
    return sha256(data).hexdigest()

def require(ok, detail):
    if not ok:
        raise ValueError(detail)

def strict_json(raw):
    def pairs(items):
        result = {}
        for k,v in items:
            require(k not in result, 'Duplicate receipt field: '+k)
            result[k] = v
        return result
    def bad_constant(text):
        raise ValueError('Invalid JSON constant: '+text)
    return json.loads(raw,object_pairs_hook=pairs,parse_constant=bad_constant)

class Head(HTMLParser):
    keys={'ratikka-city-producer','ratikka-app','ratikka-metro-source','ratikka-city'}
    def __init__(self, data):
        self.values={}
        super().__init__()
        self.feed(data.decode('utf-8'))
        self.close()
    def handle_starttag(self, tag, attrs):
        if tag!='meta':
            return
        attrs=dict(attrs)
        n=attrs.get('name')
        if n in self.keys:
            require(n not in self.values,'Duplicate app stamp: '+n)
            self.values[n]=attrs.get('content')

def describe_pair(dist, archive, commit, contract_path=None):
    require(GIT.fullmatch(commit) and git('rev-parse','--verify',commit+'^{commit}').decode().strip()==commit,
            'Use the exact packaged Git commit')
    app=metro_source_digest(commit)
    city=pinned_city(commit)
    require(city and SHA.fullmatch(city),'No exact versioned city pin')
    index,data=((dist/n).read_bytes() for n in ('index.html','data.html'))
    want={'ratikka-app':commit,'ratikka-metro-source':app,'ratikka-city':city}
    producer=city_producer(commit,city,app)
    if contract_path is not None:
        require(producer==app,'New city must match the candidate source tree')
    if 'ratikka-city-producer' in Head(index).values or producer!=app:
        want['ratikka-city-producer']=producer
    require(Head(index).values==Head(data).values==want,'App/data HTML stamps do not match packaged Git tree')
    def read(name):
        return (archive/'release.json' if name=='release.json' else archive/'city'/name).read_bytes()
    verify_v2(read,city,expected_app=producer,deep=True)
    marker=strict_json(read('release.json'))
    result=dict(commit=commit,appSource=app,cityRevision=city,metroCompanion=marker['metro-world.rc'],
                index=sha(index),data=sha(data))
    if contract_path is not None:
        require(re.fullmatch(r'src/metro/[A-Za-z0-9_/-]+[.](?:json|ts)',contract_path) and
                '..' not in contract_path.split('/'),'Use an exact tracked source-owned Metro contract path')
        result['entranceContract']=sha(git('show',commit+':'+contract_path))
    return result

def bind_approval(raw, expected_sha, candidate, rollback, observations, preview, project, rollback_id):
    # expected_sha comes from a verified operator event outside these files.
    # Never substitute sha(raw) at this check in the release workflow.
    require(SHA.fullmatch(expected_sha) and sha(raw)==expected_sha,
            'Detached receipt differs from independently approved digest')
    at=validated_pages_preview(preview,project)
    require(DEPLOY.fullmatch(rollback_id),'An observed Pages rollback deployment ID is required')
    require(SHA.fullmatch(candidate.get('entranceContract','')) and candidate['commit']!=rollback['commit'] and
            candidate['cityRevision']!=rollback['cityRevision'],'Missing source-owned contract or distinct rollback pair')
    approved=strict_json(raw)
    require(set(approved)=={'schema','candidate','previewOrigin','rollback','observations'} and
            approved['schema']=='ratikka:metro-preview-signoff:v1','Unrecognized approval schema or scope')
    require(approved['candidate']==candidate,'Detached receipt does not bind the exact candidate P/A/R/W/Q')
    require(approved['previewOrigin']==at,'Detached receipt refers to a different preview')
    require(approved['rollback']=={'deploymentId':rollback_id,'pair':rollback},
            'Detached receipt does not bind this paired rollback deployment')
    require(set(observations)==set(approved['observations'])==set(CHECKS),'Missing or unknown gate evidence')
    for kind,checks in CHECKS.items():
        body=observations[kind]
        require(sha(body)==approved['observations'][kind],'Gate evidence digest differs: '+kind)
        detail=strict_json(body)
        require(detail.get('schema')=='ratikka:metro-observation:v1:'+kind and
                detail.get('origin')==at and detail.get('candidate')==candidate,
                'Gate evidence is not from the exact preview and pair: '+kind)
        raw_checks=detail.get('checks',{})
        require(isinstance(raw_checks,dict) and all(raw_checks.get(k) is True for k in checks),
                'Required gate failed or is missing: '+kind)
        if kind=='entrances':
            expected,passed=detail.get('expectedCases'),detail.get('passedCases')
            require(type(expected) is int and expected>0 and type(passed) is int and passed==expected,
                    'Entrance evidence is incomplete')
    return {'candidate':candidate,'preview':at,'rollbackDeploymentId':rollback_id,
            'detachedReceiptSha256':expected_sha,'receiptBindingVerified':True,'deployed':False}

def main():
    p=argparse.ArgumentParser(description=__doc__)
    for name in ('candidate-dist','candidate-archive','rollback-dist','rollback-archive','receipt',*CHECKS):
        p.add_argument('--'+name,type=Path,required=True)
    for name in ('candidate-commit','rollback-commit','contract-path','approved-sha256',
                 'preview-origin','preview-project','rollback-deployment-id'):
        p.add_argument('--'+name,required=True)
    a=p.parse_args()
    candidate=describe_pair(a.candidate_dist,a.candidate_archive,a.candidate_commit,a.contract_path)
    rollback=describe_pair(a.rollback_dist,a.rollback_archive,a.rollback_commit)
    print(json.dumps(bind_approval(a.receipt.read_bytes(),a.approved_sha256,candidate,rollback,
                    {name:getattr(a,name).read_bytes() for name in CHECKS},a.preview_origin,
                    a.preview_project,a.rollback_deployment_id),sort_keys=True))

if __name__=='__main__':
    main()
