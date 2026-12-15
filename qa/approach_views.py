"""Matched walking views and line 12 controls for the exterior approach replay."""
import json
from pathlib import Path
import sys

from stock_views import capture, OUT

SHOTS = {
    'north': ('12-0',4988,[5890,-1261,5895,-1253.62]),
    'east': ('12-1',2587,[5903,-1259,5895,-1253.62]),
    'entrance': ('12-0',7520,[5895.18,-1234.71,5893.58,-1242.19]),
    'topelius': ('12-1',180,[-1658,-1824,-1664,-1820.28]),
    'meadow': ('12-1',520,[5753,-743,5747,-734.48]),
    'west': ('12-0',4988,[3827,71,3844,60]),
    'outbound': ('12-0',7520,'cab'),
    'inbound': ('12-1',180,'saloon'),
}


if __name__=='__main__':
    changes = json.loads(Path(sys.argv[1]).read_text())
    capture({},SHOTS,OUT/'approaches-before',set())
    capture(changes,SHOTS,OUT/'approaches-after',{'b750450','b744982'})
