"""Matched street, cab and walk cameras. Run against either local web root."""
import argparse
import base64
import math
from pathlib import Path
from browser import ROOT, OUT, serve, chromium, hardware
from routebook import TAKE

WALK = {
    'kontti': (1454,-962,1495,-969),
    'nihti': (1558,-946,1659,-924),
    'loop': (1478,-1042,1504,-1092),
    'hiekka': (1685,-973,1712,-990),
    'portti': (1803,-1182,1790,-1196),
    'piha': (1787,-1200,1802,-1184),
    'ranta': (1838,-1221,1851,-1245),
    'ruoka': (1829,-1280,1826,-1301),
    'kanava': (1862,-1426,1865,-1440),
    'juno': (1899,-1536,1903,-1556),
}
CAB = {'13-0':[25,150,275,400,525,650,775,900],
       '13-1':[5070,5320,5570,5945,6070,6195],'12-0':[400],'12-1':[4600]}
CHECK = """()=>{
 const ground=ratikka.stage.city.ground
 const a=[1800.421,-1184.458],b=[1789.026,-1197.553]
 return [[a,b],[b,a]].map(([p,q])=>{
   const start=ground.surface(...p)
   if(start.blocked)return false
   return ground.move(start,q[0]-p[0],q[1]-p[1])
 })
}"""


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--web',type=Path,default=ROOT/'web')
    parser.add_argument('--out',type=Path,default=OUT/'sompa')
    parser.add_argument('--baseline',action='store_true')
    parser.add_argument('--phone',action='store_true')
    args = parser.parse_args()
    args.out.mkdir(exist_ok=True,parents=True)
    take = TAKE.replace('1/60','1/30').replace('pixels:', 'calls:s.display.info.render.calls,pixels:')
    if args.phone:
        take=take.replace('quality:2','quality:0').replace('shadows:true','shadows:false').replace('reflections:true','reflections:false')
    walk = take.replace("mode:'drive'", "mode:'walk',point:{x:side,z:height,bearing:focus,pitch:.035}")
    with serve(args.web.resolve()) as url, chromium() as client:
        page=client.new_page(viewport=dict(width=844,height=390) if args.phone else dict(width=960,height=600))
        errors=[]
        page.on('pageerror',lambda e: errors.append(str(e)))
        page.goto(url+'/?qa')
        page.wait_for_function('window.__ratikkaSmoke',timeout=80000)
        assert page.evaluate('window.__ratikkaSmoke').startswith('PASS'), errors
        print(hardware(page))
        def capture(script,name,shot,view):
            result=page.evaluate(script,[shot,'clouds','summer',view])
            (args.out/(name+'.png')).write_bytes(base64.b64decode(result.pop('pixels')))
            print(name,result,flush=True)
        for key,stations in CAB.items():
            for s in stations:
                capture(take,f'{key}-{s:04}',[key,s,0,0,0,0,0,0,13.5],'cab')
        for name,(x,z,u,v) in WALK.items():
            capture(walk,name,['13-0',0,0,x,z,math.atan2(u-x,z-v),0,0,13.5],'walk')
            if name=='portti':
                moves=page.evaluate(CHECK)
                print('passage',moves)
                if not args.baseline:
                    assert all(moves)
        assert not errors,errors


if __name__=='__main__':
    main()
