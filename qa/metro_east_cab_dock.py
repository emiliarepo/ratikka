"""Measure both physical M300 door jambs after early and late stops in the exact eastern art."""
from argparse import ArgumentParser
from pathlib import Path
import json

from qa.browser import ROOT, chromium, serve
from qa.metro_east_dock_art import PROBE, SCREEN, read_fixture

START = '  let fit\n'
INJECT = '''  let fit
'''
BEGIN = '      car.update({pose},e.s,1,e.side)'
REPLACE = '''      for(let tenth=-120;tenth<=120;tenth++){
      const delta=tenth/10
      car.update({pose},e.s+delta,1,e.side)'''
END = '      car.dispose()'
FINAL = '      }\n'+END

def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('witness',type=Path)
    args = parser.parse_args()
    digest,routes=read_fixture(args.witness)
    # Keep offsets and the same original renderer, full model and both
    # jambs. No parallel definition of faces, interpolation or dimensions.
    assert BEGIN in PROBE and END in PROBE
    transformed = (PROBE.replace(START,INJECT).replace(BEGIN,REPLACE)
                  .replace('      out.push({station:e.fi','      out.push({delta,station:e.fi')
                  .replace(END,FINAL))
    with serve(ROOT/'web') as base,chromium() as c:
        for quality in ('light','high'):
            p=c.new_page()
            p.route(base+'/',lambda r:r.fulfill(content_type='text/html',body=SCREEN))
            p.route(base+'/qa-east-study.gz',lambda r:r.fulfill(path=args.witness,content_type='application/gzip'))
            p.goto(base+'/')
            rows=p.evaluate(transformed,dict(routes=routes,quality=quality,trace=False,fitted=True,study=digest,sweep=False,
                                              step=1,phase=0,images=False))['rows']
            for name in sorted({r['station'] for r in rows}):
                for direction in (0,1):
                    checked=[r for r in rows if r['station']==name and r['direction']==direction]
                    bad=[r for r in checked if r['pinches'] or r['steps'] or r['absent'] or r['yError']>.035]
                    closest=min(abs(r['delta']) for r in bad) if bad else 12.1
                    tested=[r for r in checked if abs(r['delta'])<closest]
                    print(json.dumps(dict(quality=quality,station=name,direction=direction,smallestRejected=closest,
                        initialRejected=[r for r in bad if abs(r['delta'])==closest],samples=len(tested)*24,
                        gap=[min(r['min'] for r in tested),max(r['max'] for r in tested)],
                        maxHeight=max(r['yError'] for r in tested))),flush=True)
            p.close()

if __name__=='__main__':main()
