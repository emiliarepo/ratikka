"""Network-free preflight/conditional-write regressions; no account or private data."""
from io import BytesIO
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase
from unittest.mock import patch
from urllib.error import HTTPError
import base64
import gzip

from scripts import sync_city_r2 as s
from scripts import city_release as legacy
from scripts import city_release_v2 as v2

FAKE=('fixture-bucket','example.invalid','fixture-id','fixture-secret-not-a-real-credential')
REVIEW='a'*64

class FixtureResponse(BytesIO):
    def __init__(self,status,body=b''):
        super().__init__(body)
        self.status=status

def kit():
    exact_cells=sorted(v2.GUARDS|v2.WEST|{'10_-5','0_0'})
    cells=exact_cells+[f'{100+i}_100' for i in range(3632-len(exact_cells))]
    C=v2.canonical({'version':1,'partial':False,'tileHeights':'hPlanes','tileSize':192,'cells':cells,
                    'extras':sorted(v2.EXTRAS),'service':{'week':'2026-12-14','runs':18827},
                    'counts':{'landcover_hsy':58370,'parked_car':96}})
    small=lambda v:gzip.compress(v2.canonical(v),mtime=0)
    worlds={n:b'unimportant-synthetic-world-body' for n in set(v2.BASE)|v2.EXTRAS-{'metro.rc','metro-world.rc'}}
    worlds['city.json']=C
    routes={k:[0] for k in sorted(v2.DIRECTIONS)}
    routes['15-0']=[0]*920
    routes['15-1']=[0]*920
    routes['1-0']=[0]*(18827-1840-29)
    worlds['paths.rc']=small({'routes':routes,'platforms':[{'code':'H0872'},{'code':'H0873'}]})
    worlds['timetable.rc']=small({'routes':routes,'week':'2026-12-14'})
    worlds['network.rc']=small({'routes':routes,'week':'2026-12-14'})
    worlds['marine.rc']=small({'marks':[0]*182})
    code=base64.b64encode(bytes(16*((193*193+7)//8))).decode()
    for k in cells:
        i,j=map(int,k.split('_'))
        worlds['tiles/'+k+'.rc']=small({'version':1,'i':i,'k':j,'hPlanes':code}) if k in exact_cells else b'other-synthetic-tile'
    t=v2.sha(v2.canonical({n:v2.sha(b) for n,b in worlds.items()}))
    m={'version':2,'stations':[{'id':i,'entrances':[{'x':0,'z':0}]} for i in v2.STATIONS],
       'directions':[{'id':d,'stops':[{'station':i} for i in v2.STATIONS[::1-2*d]],'trips':[0]*1919,
                      'eastLeadouts':{'M1':[0],'M2':[1]}} for d in (0,1)],
       'releaseWorld':{'manifestSha256':v2.sha(C),'inventorySha256':t,'fitSha256':'b'*64},'week':'2026-12-14'}
    mb=small(m)
    hold={k:v2.sha(worlds[k]) for k in {'tiles/'+x+'.rc' for x in v2.GUARDS}}
    trench={'tiles':[{'cell':k,'baseTileSha256':hold['tiles/'+k+'.rc'],'rows':[[0,600,500]]*n} for k,n in [
        ('36_-23',537),('37_-23',407),('37_-24',86)]]}
    parts={'lining':{'fitSha256':'b'*64,'parts':[{'direction':0},{'direction':1}]},'trench':trench,
           'formation':{'mode':'renderer-only','apronFallbackOnly':True,'trenchSectionSha256':v2.sealed('trench-section',trench)}}
    w={'schema':'ratikka:metro-world-companion:v1','approvalReceiptSha256':REVIEW,
       'core':{'schema':'ratikka:metro-world-companion-core:v1','metroSha256':v2.sha(mb),
               'manifestSha256':v2.sha(C),'inventorySha256':t,
               'reviewedInputsSha256':'c'*64,'appSourceSha256':'d'*64,'evidenceSha256':'e'*64,
               'checkedTiles':hold,'sections':parts,'sectionSha256':{k:v2.sealed(k+'-section',v) for k,v in parts.items()}}}
    return {**worlds,'metro.rc':mb,'metro-world.rc':v2.canonical(w)}

def with_marker(objects):
    marker=v2.canonical({n:v2.sha(b) for n,b in objects.items()})
    return {**objects,'release.json':marker},v2.sha(marker)

class V2TransportTests(TestCase):
    def test_exact_v2_and_all_deep_bytes(self):
        pack,ref=with_marker(kit())
        seen=[]
        def get(n):
            seen.append(n)
            return pack[n]
        self.assertEqual(len(v2.verify_v2(get,ref,deep=True,expected_approval=REVIEW)),3632)
        self.assertEqual(set(seen),set(pack))
        self.assertEqual(len(legacy.verify_release(get,ref)),3632)

    def test_client_update_uses_pinned_producer(self):
        pack,ref=with_marker(kit())
        app='e'*64
        producer='d'*64
        with TemporaryDirectory() as tmp:
            dist=Path(tmp)
            (dist/'play').mkdir()
            for name in ('play/index.html','data.html'):
                (dist/name).write_text(f'<meta name="ratikka-app" content="{"1"*40}">'
                                       f'<meta name="ratikka-city" content="{ref}">'
                                       f'<meta name="ratikka-metro-source" content="{app}">'
                                       f'<meta name="ratikka-city-producer" content="{producer}">')
            def fetch(origin,path):
                return pack['city.json' if path=='city/city.json' else path.removeprefix(f'city/r/{ref}/')]
            with patch.object(legacy,'fetch_public',fetch), patch.object(legacy,'git',return_value=b'1'*40), \
                 patch.object(legacy,'pinned_city',return_value=ref), patch.object(legacy,'metro_source_digest',return_value=app), \
                 patch.object(legacy,'city_producer',return_value=producer) as pin:
                legacy.check_pages('fixture',dist,False)
                legacy.check_pages('fixture',dist,False,client_only=True)
                pin.return_value=app
                with self.assertRaisesRegex(ValueError,'expected producer'):
                    legacy.check_pages('fixture',dist,False)
                pack['release.json']=b'{}'
                with self.assertRaisesRegex(ValueError,'release inventory'):
                    legacy.check_pages('fixture',dist,False,client_only=True)

    def test_upload_rejects_another_producer(self):
        pack,ref=with_marker(kit())
        with TemporaryDirectory() as tmp:
            stage=Path(tmp)
            (stage/'release.json').write_bytes(pack.pop('release.json'))
            (stage/'city/tiles').mkdir(parents=True)
            for name,body in pack.items():
                (stage/'city'/name).write_bytes(body)
            with patch.object(s,'metro_source_digest',return_value='e'*64), \
                 patch('sys.argv',['sync','--prepared-v2',tmp,'--approval-receipt',REVIEW,'--upload',ref]), \
                 patch.object(s,'approved_upload') as upload:
                with self.assertRaisesRegex(ValueError,'expected producer'):
                    s.main()
                upload.assert_not_called()

    def test_v2_warmed_wrong_body_caught_even_with_correct_marker(self):
        pack,ref=with_marker(kit())
        for n in ('city.json','metro.rc','metro-world.rc','tiles/24_-15.rc'):
            with self.subTest(n=n),self.assertRaisesRegex(ValueError,'Normal GET/body digest mismatch'):
                v2.verify_v2(lambda k: b'warmed stale bytes' if k==n else pack[k],ref)

    def test_wrong_approval_fails(self):
        pack,ref=with_marker(kit())
        with self.assertRaisesRegex(ValueError,'different operator review receipt'):
            v2.verify_v2(pack.__getitem__,ref,expected_approval='0'*64)

    def test_rehashed_bad_lining_formation_or_private_extra_refused(self):
        for kind in ('wrong-form','private-role','bad-package'):
            p=kit()
            if kind=='private-role':
                p['itis-west-formation-view.rc']=b'not permitted even if rehashed'
            else:
                w=v2.body(p['metro-world.rc'])
                if kind=='wrong-form':
                    w['core']['sections']['formation']['trenchSectionSha256']='0'*64
                    w['core']['sectionSha256']['formation']=v2.sealed('formation-section',w['core']['sections']['formation'])
                else:w['core']['metroSha256']='0'*64
                p['metro-world.rc']=v2.canonical(w)
            pack,ref=with_marker(p)
            with self.subTest(kind=kind),self.assertRaises(ValueError):
                v2.verify_v2(pack.__getitem__,ref)

    def test_preview_root_is_exact_hash_host_not_branch_alias(self):
        self.assertEqual(legacy.validated_pages_preview('https://1234abcd.ratikka.pages.dev/','ratikka'),
                         'https://1234abcd.ratikka.pages.dev')
        for u in ('https://ratikka.pages.dev','https://qa-16.ratikka.pages.dev','https://1234abcd.other.pages.dev',
                  'https://1234abcd.ratikka.pages.dev:a1','https://1234abcd.ratikka.pages.dev/?bust=1',
                  'http://1234abcd.ratikka.pages.dev','https://1234abcd.ratikka.pages.dev.evil.invalid'):
            with self.subTest(u=u),self.assertRaisesRegex(ValueError,'Require exact hash-based'):
                legacy.validated_pages_preview(u,'ratikka')

class ImmutableConditionalTests(TestCase):
    def test_conditional_create_if_missing_and_identical_412_retry_only(self):
        for old in (None,b'qualified bytes'):
            trace=[]
            memory={} if old is None else {'/fixture-bucket/city/r/example/tile.rc':old}
            def fetch(req,**kw):
                self.assertIn('example.invalid',req.full_url)
                trace.append(req.get_method())
                path=req.selector
                if req.get_method()=='PUT':
                    self.assertEqual(req.get_header('If-none-match'),'*')
                    self.assertIn('if-none-match',req.get_header('Authorization'))
                    if path in memory:
                        raise HTTPError(req.full_url,412,'conditional key exists',{},None)
                    memory[path]=bytes(req.data)
                    return FixtureResponse(201)
                return FixtureResponse(200,memory[path])
            with patch.object(s.urllib.request,'urlopen',fetch):
                s.store('city/r/example/tile.rc',b'qualified bytes',FAKE)
            self.assertEqual(trace,['PUT','GET'])
            self.assertEqual(set(memory.values()),{b'qualified bytes'})

    def test_differing_412_never_overwrites_or_ignores_body(self):
        trace=[]
        def fetch(req,**kw):
            trace.append(req.get_method())
            if req.get_method()=='PUT':
                self.assertEqual(req.get_header('If-none-match'),'*')
                raise HTTPError(req.full_url,412,'conditional key exists',{},None)
            return FixtureResponse(200,b'prior immutable body')
        with patch.object(s.urllib.request,'urlopen',fetch),self.assertRaisesRegex(ValueError,'R2 read-back mismatch'):
            s.store('city/r/example/tile.rc',b'attempted different body',FAKE)
        self.assertEqual(trace,['PUT','GET'])

    def test_marker_only_after_each_asset_exact_readback(self):
        from tempfile import TemporaryDirectory
        with TemporaryDirectory() as d:
            root=Path(d)
            (root/'a.rc').write_bytes(b'a')
            (root/'b.rc').write_bytes(b'b')
            marker=s.inventory(root);rev=s.sha(marker)
            ready=set();trace=[]
            def saved(n,b,c):
                tail=n.removeprefix('city/r/'+rev+'/')
                trace.append(tail)
                if tail=='release.json':
                    self.assertEqual(ready,{'a.rc','b.rc'})
                    self.assertEqual(b,marker)
                else:ready.add(tail)
            with patch.object(s,'store',saved):
                s.upload_city(root,marker,rev,FAKE)
            self.assertEqual(trace[-1],'release.json')
            trace.clear()
            (root/'b.rc').write_bytes(b'wrong')
            with patch.object(s,'store',saved),self.assertRaisesRegex(ValueError,'Staged asset changed'):
                s.upload_city(root,marker,rev,FAKE)
            self.assertNotIn('release.json',trace)

class PreviewBranchGuardTests(TestCase):
    def test_preview_setup_is_read_only_same_bucket_and_non_main(self):
        from scripts.pages_preview_guard import verify_preview_project,PREVIEW_BRANCH
        p={'name':'ratikka','production_branch':'main','deployment_configs':{
            'production':{'r2_buckets':{'CITY_BUCKET':{'name':'same-bucket'}}},
            'preview':{'r2_buckets':{'CITY_BUCKET':{'name':'same-bucket'}}}}}
        def fetch(req,**kw):
            self.assertEqual(req.get_method(),'GET')
            self.assertEqual(req.get_header('Authorization'),'Bearer synthetic-token')
            self.assertIn('https://api.cloudflare.com/client/v4/accounts/',req.full_url)
            answer=FixtureResponse(200,v2.canonical({'success':True,'result':p}))
            answer.url=req.full_url
            return answer
        self.assertTrue(verify_preview_project('0'*32,'ratikka','synthetic-token',fetch))
        for bad in (PREVIEW_BRANCH,None,'not-main'):
            p['production_branch']=bad
            with self.assertRaisesRegex(ValueError,'Cannot prove preview branch'):
                verify_preview_project('0'*32,'ratikka','synthetic-token',fetch)
        p['production_branch']='main'
        for preview in ({},{'r2_buckets':{'CITY_BUCKET':{'name':'other'}}},
                        {'r2_buckets':{'CITY_BUCKET':{'name':'same-bucket','jurisdiction':'eu'}}}):
            p['deployment_configs']['preview']=preview
            with self.assertRaisesRegex(ValueError,'Preview CITY_BUCKET missing'):
                verify_preview_project('0'*32,'ratikka','synthetic-token',fetch)
        with self.assertRaisesRegex(ValueError,'invalid configured preview credentials'):
            verify_preview_project('bad','ratikka','synthetic-token',fetch)
