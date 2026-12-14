"""Paired walking views of measured rims. Only the local tile response changes."""
import json
from pathlib import Path
import sys

from stock_views import capture, OUT

SHOTS = {
    'mantytie': ('12-0',4988,[-2587.32,-2454.82,-2582.67,-2461.33]),
    'rantapolku': ('12-1',2587,[-4131.02,-2818.80,-4136,-2825.06]),
    'melkonkatu': ('12-0',4988,[-3392.56,2440.71,-3400.38,2442.38]),
    'gyldenintie': ('12-1',2587,[-3874.39,1244.36,-3866.56,1246]),
    'koskela': ('12-0',4988,[1148.35,-5145.01,1154,-5155.59]),
    'pasila': ('12-1',2587,[-980.81,-3322.60,-978.08,-3310.92]),
}

if __name__=='__main__':
    changes = json.loads(Path(sys.argv[1]).read_text())
    capture({},SHOTS,OUT/'rim-before',set())
    capture(changes,SHOTS,OUT/'rim-after',{'b749919','b748845','b754041','b877900'})
