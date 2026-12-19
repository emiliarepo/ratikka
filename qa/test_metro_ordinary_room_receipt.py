"""Run against the actual local ordinary-controls browser witness and its relay preflight."""
import json
import os
from pathlib import Path
from unittest import TestCase, skipUnless

from metro_ordinary_room_receipt import CENTRAL_COMPASS, audit

ROOT=os.environ.get('RATIKKA_ORDINARY_CENTRAL')


@skipUnless(ROOT,'Set RATIKKA_ORDINARY_CENTRAL to the exact independently recorded browser witness folder')
class NativeOrdinaryReceipt(TestCase):
    def setUp(self):
        here=Path(ROOT)
        self.preflight=json.loads((here/'private-preflight-v2.json').read_bytes())
        self.trace=(here/'ordinary-actual-high-v2.log').read_bytes()
        self.rows=self.trace.splitlines()

    def changed(self,i,change):
        row=json.loads(self.rows[i])
        change(row)
        self.rows[i]=json.dumps(row).encode()
        return b'\n'.join(self.rows)

    def test_completed_actual_route_is_not_release_approval(self):
        answer=audit(CENTRAL_COMPASS,self.trace,self.preflight)
        self.assertTrue(answer['sameWorld'])
        self.assertFalse(answer['publicationApproved'])
        self.assertEqual(answer['trip'],'Rautatientori A to B')

    def test_raw_query_or_debug_entrypoint_is_not_ordinary(self):
        for key,value in [('search','?qa'),('debug',True)]:
            with self.subTest(key=key):
                tainted=self.changed(-1,lambda r:r['exact'].__setitem__(key,value))
                with self.assertRaisesRegex(ValueError,'Ordinary menu'):
                    audit(CENTRAL_COMPASS,tainted,self.preflight)

    def test_wrong_city_artifact_is_not_reused(self):
        self.preflight['htmlMarkers']['ratikka-app']='f'*40
        with self.assertRaisesRegex(ValueError,'Ordinary menu'):
            audit(CENTRAL_COMPASS,self.trace,self.preflight)

    def test_arriving_at_only_the_platform_is_not_a_full_walk(self):
        with self.assertRaisesRegex(ValueError,'Incomplete'):
            audit(CENTRAL_COMPASS,b'\n'.join(self.rows[:14]),self.preflight)

    def test_outward_threshold_cannot_hide_a_camera_jump(self):
        tainted=self.changed(-1,lambda r:r['trace']['seams'][1].__setitem__('angle',.48))
        with self.assertRaisesRegex(ValueError,'handoff'):
            audit(CENTRAL_COMPASS,tainted,self.preflight)

    def test_valid_scene_at_start_and_end_does_not_excuse_a_reset_in_between(self):
        hit=next(i for i,l in enumerate(self.rows) if l.startswith(b'{') and json.loads(l).get('nativeCheckpoint')=='platform')
        tainted=self.changed(hit,lambda r:r['stageTrace'].__setitem__('emerges',1))
        with self.assertRaisesRegex(ValueError,'reset at platform'):
            audit(CENTRAL_COMPASS,tainted,self.preflight)

    def test_gated_false_draw_during_return_is_rejected(self):
        tainted=self.changed(-1,lambda r:r['trace']['phases']['out-upper'].__setitem__('hidden',1))
        with self.assertRaisesRegex(ValueError,'hidden actors'):
            audit(CENTRAL_COMPASS,tainted,self.preflight)
