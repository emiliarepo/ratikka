import gzip
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

from audit_berths import STEPS, evaluate, packed


def fixtures():
    def e(a,b,p,next=()):
        return dict(a=a,b=b,p=p,next=next)
    x=lambda a,b:[[a,0,0],[b,0,0]]
    z=lambda a,b:[[0,0,a],[0,0,b]]
    return {'version':1,'modes':{'car':[
        e(1,2,x(-20,-2),[(1,x(-2,3))]),
        e(2,3,x(3,3.8),[(2,x(3.8,11))]),
        e(3,4,x(11,25)),
        e(5,2,z(-20,-2),[(4,z(-2,3))]),
        e(2,6,z(3,25)),
        e(7,2,[[25,0,3.05],[4,0,3.05]],[(6,[[4,0,3.05],[-4,0,3.05]])]),
        e(2,8,[[-4,0,3.05],[-25,0,3.05]]),
    ]}}


class BerthAudit(unittest.TestCase):
    def setUp(self):
        self.data=fixtures()

    def test_short_receiver_needs_supplied_connected_continuation(self):
        opposite,_=packed(self.data,'car:3>4')
        short,_=packed(self.data,'car:0>1')
        full,_=packed(self.data,'car:0>1>2')
        for step in STEPS:
            with self.subTest(step=step):
                self.assertIsNone(evaluate(short,opposite,step)['geometric_berth'])
                sample=evaluate(full,opposite,step)
                self.assertIsNotNone(sample['upstream_stop'])
                self.assertIsNotNone(sample['tail_clear'])
                self.assertEqual(sample['geometric_berth']['packed_lane'],2)
                self.assertIn('unknown',sample['legality'])

    def test_refuses_berth_on_connected_but_unsampled_continuation(self):
        edges=self.data['modes']['car']
        edges[1]['next']=[(2,[[3.8,0,0],[40,0,0]])]
        edges[2]['p']=[[40,0,0],[54,0,0]]
        with tempfile.TemporaryDirectory() as tmp:
            path=Path(tmp)/'traffic.rc'
            with gzip.open(path,'wt') as f:
                json.dump(self.data,f)
            proc=subprocess.run([sys.executable,str(Path(__file__).with_name('audit_berths.py')),
                str(path),'car:0>1>2','car:3>4'],check=True,capture_output=True,text=True)
            out=json.loads(proc.stdout)
        for step in STEPS:
            with self.subTest(step=step):
                result=out['pairs']['car:0>1>2'][str(step)]
                self.assertIsNone(result['geometric_berth'])
                self.assertIn('beyond the sampled movement extent',result['berth_status'])
                self.assertLess(result['sampled_center_m']['movement'][1],42)
                self.assertGreater(result['sampled_center_m']['opposing'][1],0)
                self.assertIn('unknown',result['live_occupancy'])

    def test_parallel_control(self):
        left,_=packed(self.data,'car:0>1>2')
        right,_=packed(self.data,'car:5>6')
        for step in STEPS:
            self.assertEqual(evaluate(left,right,step)['status'],'no sampled intersection')
            self.assertEqual(evaluate(right,left,step)['status'],'no sampled intersection')

    def test_rejects_assumed_successor(self):
        with self.assertRaisesRegex(ValueError,'Not a continuous packed transition'):
            packed(self.data,'car:0>1>4')

    def test_cli_reads_gzip_and_reports_only_geometry(self):
        with tempfile.TemporaryDirectory() as tmp:
            path=Path(tmp)/'traffic.rc'
            with gzip.open(path,'wt') as f:
                json.dump(self.data,f)
            proc=subprocess.run([sys.executable,str(Path(__file__).with_name('audit_berths.py')),
                str(path),'car:0>1>2','car:3>4'],check=True,capture_output=True,text=True)
            out=json.loads(proc.stdout)
            self.assertEqual(out['junction'],2)
            result=out['pairs']['car:0>1>2']['0.125']
            self.assertEqual(result['geometric_berth']['packed_lane'],2)
            self.assertIn('unknown',result['legality'])


if __name__=='__main__':
    unittest.main()
