"""Exact westbound mixed-pass water negative, then same actual camera and stock."""
import argparse
from io import BytesIO
from pathlib import Path
import json
import numpy as np
from PIL import Image
from browser import ROOT, OUT, chromium
from fleet_menu import ready
from metro_checkpoint import test_site
from metro_east_live import freeze_motion
from metro_planner import launch_metro, select_metro

INSPECT=r"""async(target)=>{
  const {metro:w,stage:a}=ratikka,j=w.journey,r=j.route
  const stop=r.stops[j.index()]
  const dt=1/60
  if(j.train.stop===0&&!j.toggleDoors())throw Error('Could not shut doors')
  for(let n=0;n<15000&&j.train.s<target;n++)j.advance(dt,{power:1})
  if(Math.abs(j.train.s-target)>.5||target===230&&Math.abs(j.train.s-230.14068888888812)>.00001)
    throw Error('Wrong exact cab witness: '+j.train.s)
  w.render(a.display,0,true)
  const eye=w.camera.position,p=r.pose(j.train.s)
  await a.city.prepare({x:eye.x,z:eye.z,tx:p.tx,tz:p.tz})
  w.render(a.display,0,true)
  const gl=a.display.getContext()
  if(gl.isContextLost()||gl.getError())throw Error('Native WebGL frame failed')
  return {station:stop.station,camera:[...eye.toArray()],s:j.train.s}
}"""
WATER=r"""()=>{
  const {metro:w,stage:a}=ratikka,sea=a.layers.water,prior=sea.visible
  if(!prior)throw Error('Water is already hidden before the test')
  sea.visible=false
  try{w.render(a.display,0,true)}finally{sea.visible=prior}
}"""

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('city',type=Path)
    parser.add_argument('--assert-dry',action='store_true')
    parser.add_argument('--sweep',action='store_true')
    parser.add_argument('--quality',type=int,choices=[0,2])
    args=parser.parse_args()
    out=OUT/'metro-itis-west-water-frame';out.mkdir(parents=True,exist_ok=True)
    audit=[]
    with test_site(ROOT/'web') as (base,mount),chromium() as c:
        mount(args.city)
        for tier in [args.quality] if args.quality is not None else [2,0]:
            p=c.new_page(viewport=dict(width=1320,height=820),device_scale_factor=1)
            p.add_init_script('localStorage.setItem("ratikka.v1.preferences",JSON.stringify({quality:%d,muted:true}));'%tier)
            errors=[];notes=[]
            p.on('pageerror',lambda e: errors.append(str(e)))
            p.on('console',lambda e: notes.append(e.text) if e.type in ('warning','error') else None)
            p.goto(base+'/?qa&metro-preview=east&metro-cab=practice',wait_until='domcontentloaded')
            ready(p);p.wait_for_function('ratikka.subway?.service.eastCabPractice===true')
            select_metro(p,'drive',15,1,'M1')
            freeze_motion(p)
            launch_metro(p,'drive','M1')
            for target in [207,216,223,230,236,242,249] if args.sweep else [230]:
                stats=p.evaluate(INSPECT,target)
                actual=Image.open(BytesIO(p.screenshot())).convert('RGB')
                p.evaluate(WATER)
                dry=Image.open(BytesIO(p.screenshot())).convert('RGB')
                actual.save(out/f'{tier}-{target}-live.png')
                dry.save(out/f'{tier}-{target}-only-diagnostic-no-water.png')
                delta=np.max(np.abs(np.asarray(actual,dtype=np.int16)-np.asarray(dry,dtype=np.int16)),axis=-1)>8
                observed=[]
                for x,y in [[260,441],[350,439],[959,443]]:
                    observed.append(int(delta[y-4:y+5,x-4:x+5].sum()))
                widescreen=int(delta[368:449,115:1020].sum())
                result=dict(tier=tier,target=target,**stats,observed=observed,viewportWedgePixels=widescreen)
                audit.append(result)
                print(json.dumps(result),flush=True)
                assert not errors and not notes,(errors,notes)
            p.close()

    if args.assert_dry:assert all(not any(r['observed']) and r['viewportWedgePixels']<=20 for r in audit),audit

if __name__=='__main__':main()
