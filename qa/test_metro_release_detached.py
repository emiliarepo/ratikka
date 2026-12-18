import copy
import json
import unittest

from qa.metro_release_detached import bind_approval, CHECKS, sha

def dump(data):
    return json.dumps(data,sort_keys=True).encode()

def pair(digit):
    return dict(commit=digit*40,appSource=digit*64,cityRevision=digit*64,metroCompanion=digit*64,
                index=digit*64,data=digit*64)

class DetachedMetroReleaseTests(unittest.TestCase):
    def setUp(self):
        self.candidate={**pair('a'),'entranceContract':'c'*64}
        self.previous=pair('b')
        self.preview='https://123abc.ratikka.pages.dev'
        self.deployment='97d29b6b-12b1-4561-a096-365768763863'
        self.obs={k:dict(schema='ratikka:metro-observation:v1:'+k,origin=self.preview,
            candidate=self.candidate,checks={name:True for name in required}) for k,required in CHECKS.items()}
        self.obs['entrances'].update(expectedCases=57,passedCases=57)

    def sealed_example(self, observations=None):
        bytes_={k:dump(value) for k,value in (self.obs if observations is None else observations).items()}
        approval=dict(schema='ratikka:metro-preview-signoff:v1',candidate=self.candidate,
                      previewOrigin=self.preview,rollback=dict(deploymentId=self.deployment,pair=self.previous),
                      observations={k:sha(raw) for k,raw in bytes_.items()})
        return dump(approval),bytes_

    def verify(self, approved, obs, **alter):
        args=dict(raw=approved,expected_sha=sha(approved),candidate=self.candidate,rollback=self.previous,
                  observations=obs,preview=self.preview,project='ratikka',rollback_id=self.deployment)
        args.update(alter)
        return bind_approval(**args)

    def test_positive_fixture_is_only_binding_not_deployed(self):
        a,o=self.sealed_example()
        q=self.verify(a,o)
        self.assertTrue(q['receiptBindingVerified'])
        self.assertFalse(q['deployed'])

    def test_stale_commit_source_data_contract_or_rollback_are_refused(self):
        a,o=self.sealed_example()
        for field,width in [('commit',40),('appSource',64),('cityRevision',64),('metroCompanion',64),
                            ('index',64),('data',64),('entranceContract',64)]:
            with self.subTest(field=field),self.assertRaisesRegex(ValueError,'exact candidate'):
                self.verify(a,o,candidate={**self.candidate,field:'e'*width})
        with self.assertRaisesRegex(ValueError,'paired rollback'):
            self.verify(a,o,rollback={**self.previous,'metroCompanion':'d'*64})
        with self.assertRaisesRegex(ValueError,'paired rollback'):
            self.verify(a,o,rollback_id='f7d29b6b-12b1-4561-a096-365768763863')
        with self.assertRaisesRegex(ValueError,'independently approved digest'):
            self.verify(a,o,expected_sha='d'*64)

    def test_fresh_digest_is_not_enough_for_alias_qa_or_incomplete_walks(self):
        a,o=self.sealed_example()
        with self.assertRaisesRegex(ValueError,'exact hash-based Pages preview'):
            self.verify(a,o,preview='https://ratikka-metro16-qualification.ratikka.pages.dev')
        for name,change,reason in (
            ('ordinary',lambda x:x['checks'].update(noQa=False),'gate failed'),
            ('entrances',lambda x:x.update(passedCases=56),'evidence is incomplete'),
            ('transport',lambda x:x.update(origin='https://bad.ratikka.pages.dev'),'exact preview and pair'),
        ):
            copied=copy.deepcopy(self.obs)
            change(copied[name])
            a,o=self.sealed_example(copied)
            with self.subTest(name=name),self.assertRaisesRegex(ValueError,reason):
                self.verify(a,o)

    def test_reused_evidence_and_duplicate_approval_keys_are_refused(self):
        a,o=self.sealed_example()
        with self.assertRaisesRegex(ValueError,'digest differs'):
            self.verify(a,{**o,'service':o['entrances']})
        with self.assertRaisesRegex(ValueError,'Duplicate receipt field'):
            self.verify(a[:-1]+b', "previewOrigin": "x"}',o)
