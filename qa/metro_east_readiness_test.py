"""Paired physical-axis and timetable regression checks using a fake append.

Only the preserved predecessor is real. This fixture is not loadable as a
game and is deliberately never registered or emitted as a packed asset.
"""
import gzip
import json
from copy import deepcopy
from pathlib import Path
import unittest

from metro_east_readiness import BASE_SHA, EAST, exact, share

REAL = Path(__file__).resolve().parents[1]/'.local/metro-13-base.rc'


@unittest.skipUnless(REAL.is_file(), 'Exact 13-stop test archive required')
class Compat(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.old = exact(REAL, BASE_SHA)
        extension = deepcopy(cls.old)
        for sid,_,_ in EAST:
            extension['stations'].append({'id':sid, 'entrances': []})
        for d in extension['directions']:
            west = d['id']
            if west:
                for v in d['stops']:
                    v['s']+=8000
                for p in d['points']:
                    p[0]+=8000
                d['points'].insert(0,[0,0,0,0])
            rows = EAST[::-1] if west else EAST
            stops=[]
            for j,(sid,*both) in enumerate(rows):
                code,stop,side=both[west]
                s=900+1300*j if west else d['stops'][-1]['s']+1200*(j+1)
                stops.append({'station':sid,'code':code,'stopId':stop,'side':side,'s':s})
            d['stops'] = stops+d['stops'] if west else d['stops']+stops
            for trip in d['trips']:
                for key in ('arrivals','departures'):
                    t=trip[key]
                    if west:
                        trip[key]=[t[0]-360,t[0]-240,t[0]-120]+t
                    else:
                        trip[key]=t+[t[-1]+120,t[-1]+240,t[-1]+360]
        cls.synthetic=extension

    def test_only_shared_invariants(self):
        data=share(self.old,self.synthetic,16)
        self.assertEqual([x['offset'] for x in data],[0,8000])
        self.assertLess(max(x['max_xyz_delta'] for x in data),.003)

    def test_itakeskus_normal_boarding_side(self):
        data=deepcopy(self.synthetic)
        data['directions'][1]['stops'][0]['side']='right'
        with self.assertRaisesRegex(ValueError,'boarded platform side'):
            share(self.old,data,16)

    def test_station_entrance_or_landing_drift_rejected(self):
        data=deepcopy(self.synthetic)
        data['stations'][0]['entrances'][0]['y']+=.5
        with self.assertRaisesRegex(ValueError,'street anchor'):
            share(self.old,data,16)

    def test_anchor_shift_rejected_after_direction_expands(self):
        data=deepcopy(self.synthetic)
        data['directions'][1]['stops'][5]['s']+=.12
        with self.assertRaisesRegex(ValueError,'distance changed'):
            share(self.old,data,16)

    def test_shared_time_change_even_at_kulosaari(self):
        data=deepcopy(self.synthetic)
        data['directions'][0]['trips'][49]['departures'][12]+=1
        with self.assertRaisesRegex(ValueError,'Shared timetable changed'):
            share(self.old,data,16)

    def test_track_moves_even_when_stop_marks_unchanged(self):
        data=deepcopy(self.synthetic)
        data['directions'][1]['points'][3000][2]+=.31
        with self.assertRaisesRegex(ValueError,'rail swept axis moved'):
            share(self.old,data,16)

    def test_m2_turnback_not_accidentally_replaced(self):
        data=deepcopy(self.synthetic)
        self.assertIsNotNone(data.pop('tapiolaPocket'))
        with self.assertRaisesRegex(ValueError,'turnback geometry'):
            share(self.old,data,16)

    def test_existing_tapiola_pickup_policy_preserved(self):
        data=deepcopy(self.synthetic)
        data['directions'][1]['trips'][15]['tapiolaCall']='pick-up only'
        with self.assertRaisesRegex(ValueError,'access changed'):
            share(self.old,data,16)


if __name__=='__main__':
    unittest.main()
