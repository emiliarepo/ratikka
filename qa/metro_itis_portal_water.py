"""Native dry-mouth depth checks for the fully streamed western Itäkeskus aperture."""
from argparse import ArgumentParser
from io import BytesIO
import json
from pathlib import Path
import numpy as np
from PIL import Image
from browser import ROOT, chromium
from metro_checkpoint import test_site
from metro_itis_west_cover import boot, INSPECT
PIXELS=((260,441),(350,439),(959,443))
SWEEP=(207,216,223,230,236,242,249)

def main():
    parser=ArgumentParser(description=__doc__)
    parser.add_argument('city',type=Path)
    parser.add_argument('--require-dry',action='store_true')
    parser.add_argument('--sweep',action='store_true')
    parser.add_argument("--captures",type=Path,help="save only unchanged native frames with water on")
    args=parser.parse_args()
    if args.captures:args.captures.mkdir(parents=True,exist_ok=True)
    all_rows=[]
    with test_site(ROOT/'web') as (base,mount),chromium() as c:
        mount(args.city)
        for tier in (2,0):
            p,errors=boot(c,base,tier)
            for s in SWEEP if args.sweep else (230,):
                p.evaluate(INSPECT,[s,False])
                warm=p.evaluate("""async()=>{
                  const {stage,metro}=ratikka,eye=metro.camera.position,pose=metro.journey.route.pose(metro.journey.train.s)
                  await stage.city.prepare({x:eye.x,z:eye.z,tx:pose.tx,tz:pose.tz})
                  metro.render(stage.display,0,true)
                  return {p:eye.toArray(),s:metro.journey.train.s,water:stage.layers.water.visible}
                }""")
                assert warm['water'],'the normal scene does not disable water globally'
                raw=p.screenshot()
                if args.captures:(args.captures/f"{tier}-{s}-live.png").write_bytes(raw)
                A=Image.open(BytesIO(raw)).convert('RGB')
                p.evaluate("""()=>{
                  const {stage,metro}=ratikka,w=stage.layers.water,before=w.visible
                  w.visible=false
                  try{metro.render(stage.display,0,true)}finally{w.visible=before}
                }""")
                B=Image.open(BytesIO(p.screenshot())).convert('RGB')
                rows=[]
                for q in PIXELS:
                    actual,control=A.getpixel(q),B.getpixel(q)
                    rows.append(dict(pixel=q,actual=actual,waterDisabled=control,delta=max(abs(x-y) for x,y in zip(actual,control))))
                delta=np.max(abs(np.asarray(A,dtype=np.int16)-np.asarray(B,dtype=np.int16)),axis=-1)>8
                leakage=int(delta[368:449,115:1020].sum())
                trace=dict(tier=tier,sample=s,s=warm['s'],camera=warm['p'],dryLooks=rows,viewportWedgePixels=leakage)
                all_rows.append(trace)
                print(json.dumps(trace),flush=True)
            assert not errors,errors
            p.close()
    if args.require_dry:
        assert all(r['viewportWedgePixels']<=20 and all(q['delta']<=5 for q in r['dryLooks']) for r in all_rows),all_rows

if __name__=='__main__':
    main()
