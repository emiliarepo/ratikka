"""Line 13, matching cab, walking height and oblique views of Hermannin rantatie."""
import argparse
import base64
from pathlib import Path

from browser import ROOT, serve, chromium

CAMERAS={
 'foot':(1540,1776.14,-2169.90,1716.517,-2182.512),
 'foot-gate':(1810,1734,-2456.5,1766,-2440.5),
 'foot-wash':(1906,1726.9,-2523,1735.24,-2498.725),
 'stockpile':(2050,1756,11.1,-2666,1802,4.1,-2675),
 'cross':(1540,1788,5.4,-2182,1764,7,-2173),
 'median':(1735,), 'back':(4300,),
 'inside':(1540,1767,5.3,-2171.31,1718,5.6,-2181.52),
 'gate':(1810,1734,4.6,-2456.5,1766,5,-2440.5),
 'pumps':(1930,1773,4.75,-2530,1748,5,-2543),
 'loading':(2130,1651,4.75,-2733,1604,6,-2708),
 'street':(1690,1838,4.95,-2300,1854,5.5,-2377),
 'lots':(1770,1802,4.72,-2423,1770,4.1,-2420),
 'arcade':(1540,1788,6,-2168,1754,5,-2175),
 'walk':(1540,1778,4.85,-2169.5,1741,5.9,-2177),
 'court':(1704,1806,7,-2351,1790,5,-2334),
 'wash':(1906,1742,7,-2530,1732,4,-2507),
 'plot':(2250,1620,15,-2800,1710,3,-2900),
 'edge':(2140,1743.44,31.11,-2720.94,1679.57,3.81,-2752.95),
 'cab':(2100,), 'return':(3820,), 'bend':(1920,), 'south':(3945,), 'north':(2310,), 'stop':(1620,)
}

TAKE = """async ([key,distance,args,phone])=>{
  const a=window.ratikka,s=a.stage
  a.loading=true
  Object.assign(a.settings,{quality:phone?0:2,season:'summer',weather:'clouds',
    resolution:1,shadows:!phone,optics:!phone,reflections:!phone})
  s.resize()
  if(args.length===4){
    const [x,z,u,w]=args
    await s.prepare({mode:'walk',key,time:13.5*3600,point:{x,z,bearing:Math.atan2(u-x,z-w),pitch:0}})
    if(!a.game.walking||Math.hypot(a.game.walker.x-x,a.game.walker.z-z)>.05)throw Error('Foot spawn moved')
  }else await s.prepare({mode:'drive',key,time:13.5*3600,s:distance,view:args.length?'exterior':'cab'})
  if(args.length===6){
    const [x,y,z,u,v,w]=args
    s.lens.fly({x,y,z,pitch:Math.atan2(v-y,Math.hypot(x-u,z-w)),yaw:Math.atan2(x-u,z-w),fov:57})
  }
  for(let i=0;i<8;i++)s.frame(phone?1/15:1/60,{})
  if(s.gl.getError()||s.city.failed.size||a.game.key!==key)throw Error('Failed scene on '+key)
  const {calls,triangles}=s.display.info.render
  return {calls,triangles,pixels:document.querySelector('#world').toDataURL('image/png').split(',')[1]}
}"""


def capture(web, out, phone):
    out.mkdir(parents=True,exist_ok=True)
    with serve(web.resolve()) as url, chromium() as client:
        page=client.new_page(viewport=dict(width=844,height=390) if phone else dict(width=960,height=600))
        errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.goto(url+'/?qa')
        page.wait_for_function('window.__ratikkaSmoke',timeout=80000)
        assert page.evaluate('window.__ratikkaSmoke').startswith('PASS'), errors
        for name,(s,*args) in CAMERAS.items():
            key='13-1' if s>3000 else '13-0'
            data=page.evaluate(TAKE,[key,s,args,phone])
            (out/(name+'.png')).write_bytes(base64.b64decode(data['pixels']))
            print(name,data['calls'],data['triangles'],flush=True)
        assert not errors,errors


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--web',type=Path,default=ROOT/'web')
    parser.add_argument('--out',type=Path,default=ROOT/'.local/captures/verkko')
    parser.add_argument('--phone',action='store_true')
    capture(**vars(parser.parse_args()))
