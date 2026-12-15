"""Stationary hillside and courtyard checks plus both line 12 cabs."""
import json
from pathlib import Path
import sys

from stock_views import capture, OUT

SHOTS = {
    'laajalahti': ('12-0',4988,[-3897,-3086,-3900.34,-3079]),
    'tiilimaki': ('12-1',520,[-4393,-3328,-4390.74,-3321.74]),
    'meadow': ('12-1',520,[5753,-743,5747,-734.48]),
    'court': ('12-0',4988,[3851.56,41.56,3853,51.13]),
    'outbound': ('12-0',4988,'cab'),
    'inbound': ('12-1',2587,'cab'),
}


if __name__=='__main__':
    changes = json.loads(Path(sys.argv[1]).read_text())
    capture({},SHOTS,OUT/'hills-before',set())
    capture(changes,SHOTS,OUT/'hills-after',{'b745300'})
