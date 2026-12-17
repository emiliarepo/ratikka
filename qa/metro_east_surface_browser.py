"""Reproduce the old city threshold obstruction in the actual game Ground.

Run the paired metro_east_surface assay first; this audits the *same*
threshold coordinates in the browser. No experimental 16-stop injection.
"""
from argparse import ArgumentParser
import hashlib
import json
from pathlib import Path

from qa.browser import ROOT, chromium, hardware, serve
from qa.metro_east_readiness import BASE_SHA

GAME = r"""async ({threshold:[x,y,z],outward:[a,b]})=>{
  const a0=ratikka,c=a0.stage.city,g=c.ground
  a0.loading=true // Otherwise the menu camera can cancel prepare's generation.
  await c.prepare({x,z,tx:-a,tz:-b})
  const read=(d,l,h)=>{
    const p=g.surface(x+a*d-b*l,z+b*d+a*l,h)
    if(!g.tiles.has(p.tile))throw Error('Missing loaded city tile '+p.tile)
    return p
  }
  const rows=[]
  for(const l of [-.31,0,.31]){
    for(const level of ['target','ordinary']){
      const p=read(9,l,level==='target'?y:NaN)
      let connected=!p.blocked&&!p.missing&&(level!=='target'||Math.abs(p.y-y)<=.18)
      let first
      if(connected){
        for(let i=1;i<=95;i++){
          const d=9-i*.10, next=read(d,l,p.y)
          if(!g.move(p,next.x-p.x,next.z-p.z)){
            first={d,collisionSurface:next.kind,y:next.y,blocked:next.blocked};break
          }
        }
      }
      connected=connected&&!first
      const upper=read(0,l,y), lower=read(0,l,p.y)
      rows.push({level,l,connected,first,at:{x:p.x,y:p.y,z:p.z},
        upper:{y:upper.y,blocked:upper.blocked,kind:upper.kind},
        lower:{y:lower.y,blocked:lower.blocked,kind:lower.kind}})
    }
  }
  return {rows,gl:a0.stage.gl.getError(), failed:c.failed.size}
}"""

def main():
    parser=ArgumentParser(description=__doc__)
    parser.add_argument('assay',type=Path)
    args=parser.parse_args()
    assay=json.loads(args.assay.read_text())
    assert assay['scope']=='old-city-threshold-assay' and not assay['authorizesMovement']
    city=ROOT/'web/city'
    assert hashlib.sha256((city/'city.json').read_bytes()).hexdigest()==assay['manifest']
    assert hashlib.sha256((city/'metro-tapiola-preview.rc').read_bytes()).hexdigest()==BASE_SHA
    with serve(ROOT/'web') as base, chromium() as client:
        page=client.new_page(viewport=dict(width=960,height=650))
        errors=[]
        page.on('pageerror',lambda error: errors.append(str(error)))
        page.goto(base+'/?qa&metro-preview=tapiola')
        page.wait_for_function('window.__ratikkaSmoke?.startsWith("PASS")',timeout=90000)
        page.wait_for_function('ratikka.subway?.data.stations.length===13',timeout=30000)
        print(hardware(page),flush=True)
        for door in assay['results']:
            data=page.evaluate(GAME,{k:door[k] for k in ('threshold','outward')})
            assert not data['failed'] and not data['gl'] and not errors,(data['failed'],data['gl'],errors)
            print(json.dumps({**{k:door[k] for k in ('station','door','id')},**data}),flush=True)
        assert page.evaluate('ratikka.subway.data.stations.length===13')

if __name__=='__main__':
    main()
