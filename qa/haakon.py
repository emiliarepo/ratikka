"""Small line 11 WebGL review. Run after building the client and the north city."""
import argparse
import base64
import json
from pathlib import Path

from browser import ROOT, OUT, serve, chromium, hardware

# Walking views use ground heights at both ends of a sight line in local metres.
SHOTS = {
    'approach': ('11-0',422,'cab'),
    'hill': ('11-0',585,'cab'),
    'crest': ('11-1',8698,'cab'),
    'return': ('11-1',8930,'cab'),
    'window': ('11-1',8992,'saloon'),
    'platform': ('11-0',482,[4040,448.7,4057,434]),
    'helmi': ('11-0',499,[4064.2,443,4030,464]),
    'thresholds': ('11-0',473,[4012,446,4043,419]),
    'park': ('11-0',419,[3973,481,3964,456]),
    'play': ('11-0',367,[3984,499,4002,526]),
    'ledge': ('11-0',565,[4121,398.5,4135,372]),
    'cut': ('11-0',690,[4130,292,4154,274]),
}

TAKE = """async ([key,distance,eye,quality])=>{
  const a=window.ratikka,s=a.stage
  a.loading=true
  Object.assign(a.settings,{quality,season:'summer',weather:'clouds',resolution:1,
    shadows:quality>0,optics:quality>0,reflections:quality>0})
  s.resize()
  const walk=Array.isArray(eye)
  await s.prepare({mode:'drive',key,time:14.5*3600,s:distance,view:walk?'exterior':eye})
  if(walk){
    const [x,z,u,v]=eye,ground=s.city.ground
    const p=ground.surface(x,z),q=ground.surface(u,v)
    if(p.blocked||q.missing)throw Error('Check sight line '+eye)
    s.lens.fly({...p,y:p.y+1.65,pitch:Math.atan2(q.y+.75-p.y,Math.hypot(x-u,z-v)),
      yaw:Math.atan2(x-u,z-v),fov:58})
  }
  for(let i=0;i<8;i++)s.frame(1/15,{})
  if(s.gl.getError()||s.city.failed.size||a.game.key!==key)throw Error('Failed scene on '+key)
  const {calls,triangles}=s.display.info.render
  const {x,y,z}=s.camera.position
  return {quality,key,distance,x,y,z,calls,triangles,
    pixels:document.querySelector('#world').toDataURL('image/png').split(',')[1]}
}"""


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('names',nargs='*')
    parser.add_argument('--out',type=Path,default=OUT/'haakon')
    parser.add_argument('--low',action='store_true')
    args = parser.parse_args()
    args.out.mkdir(exist_ok=True,parents=True)
    quality = 0 if args.low else 2
    with serve(ROOT/'web') as url, chromium() as client:
        page = client.new_page(viewport=dict(width=960,height=600))
        errors = []
        page.on('pageerror',lambda e: errors.append(str(e)))
        page.on('console',lambda m: errors.append(m.text) if m.type=='error' else None)
        page.goto(url+'/?qa')
        page.wait_for_function('window.__ratikkaSmoke',timeout=80000)
        assert page.evaluate('window.__ratikkaSmoke').startswith('PASS'), errors
        print(hardware(page))
        for name in args.names or SHOTS:
            data = page.evaluate(TAKE,[*SHOTS[name],quality])
            (args.out/f'{name}-{quality}.png').write_bytes(base64.b64decode(data.pop('pixels')))
            print(name,json.dumps(data),flush=True)
        assert not errors,errors[:5]


if __name__=='__main__':
    main()
