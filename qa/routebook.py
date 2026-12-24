"""Inspect real line 13 and 11 scenes at repeatable points along the rail."""
import argparse
import base64
import json
from pathlib import Path
from browser import ROOT, OUT, serve, chromium, hardware

# Name, route, metres, camera station ahead, right, elevation, aim station ahead,
# aim height, vertical FOV, Helsinki decimal hour. Heights relative to the rail.
SHOTS = {
    'nihti': ('13-0', 37, 45, 10, 4.7, 5, 2.8, 41, 12.5),
    'hiekka': ('13-0', 211, 37, -8, 4.4, 3, 2.5, 38, 17.1),
    'sompa': ('13-0', 454, 39, 12.2, 2.6, 8, 5, 41, 13.45),
    'juno': ('13-0', 654, 29, 11, 6, 7, 4, 49, 18.5),
    'leon': ('13-0', 1058, 41, 12, 2.4, 7, 5.2, 46, 17.6),
    'tower': ('13-1', 4833, 61, 8, 8, 0, 24, 57, 17.25),
    'metro': ('13-1', 4707, 48, -11, 3.8, 1, 8.5, 50, 13.5),
    'redi': ('13-0', 1291, -56, -8, 4.2, 0, 7.7, 47, 16.25),
    'sorna': ('13-0', 2332, 43, -13.1, 5, 7, 4.7, 43, 13.65),
    'valley': ('13-0', 3525, 40, 10.1, 5, 9, 2.7, 34, 17.55),
    'cuts': ('13-0', 3825, 37, 4.2, 4.8, 5, 3.1, 38, 17.25),
    'velo': ('13-0', 4373, -60, 13, 7.5, 0, 3.7, 40, 16.76),
    'climb': ('13-0', 4494, 36, 8.4, 2.8, 10, 2.5, 41, 15.2),
    'east': ('13-0', 4652, 35, -8, 2.7, 10, 4.4, 50, 13.5),
    'passage': ('13-0', 4785, 35, 7.5, 2.4, 6, 4, 46, 16.7),
    'pasila': ('13-0', 5046, 47, -11.3, 3.3, 6, 7.2, 42, 13.3),
    'tripla': ('13-1', 937, 42, 15.4, 1.8, 0, 7.2, 49, 14),
    'station': ('13-1', 937, 55, 24.7, 14, 3, 12, 48, 19.42),
    'railway': ('13-0', 5056, -29, -59, 15, 7, 6, 51, 17),
    'maistraatti': ('13-0', 5903, 37, 6.3, 2.1, 7, 3.4, 46, 16.5),
    'loop': ('13-1', 6133, 32, -11, 4, 0, 4.2, 47, 14.6),
    'south': ('11-0', 57, 48, 9.7, 4.1, 11, 2.5, 44, 13.1),
    'park': ('11-0', 483, 42, 12.8, 5, 2, 3.6, 47, 14.8),
    'bay': ('11-1', 7020, -60, 30, 15.3, 2, 2.2, 39, 21.03),
    'paanu': ('11-1', 6138, 41, 7.3, 3.1, 2, 4.1, 41, 18.34),
    'finken': ('11-0', 3594, 60, 23, 8, 4, 3.2, 38, 16.8),
    'hill': ('11-1', 8879, 41, -11.2, 4.7, 5, 3.2, 44, 16.8),
    'crossroads': ('11-0', 840, 41, 12, 6, 8, 4.2, 44, 17.1),
    'junction': ('11-0', 3637, 45, -19, 9.5, 4, 2.4, 51, 15.6),
    'kruunu': ('11-0', 1600, 53, -27, 16, 8, 4, 43, 16.6),
    'villa': ('11-1', 9037, 37, 7.4, 2.95, 4, 4.2, 45, 18.9),
    'haakon': ('11-0', 555, 35, -7.5, 3.65, 3, 4.0, 40, 17.24),
    'virta': ('11-1', 7527, 72, -28, 9.5, -4, 5.3, 36, 21.30),
    'koirasaaret': ('11-1', 9320, 50, 25, 16, 0, 2, 47, 18.1),
}

TAKE = """async ([shot,weather,season,view,quality=2,hz=60,fixed,playback={}])=>{
  const [key,distance,lateralAhead,side,height,focus,rise,fov,hour]=shot
  const a=window.ratikka,s=a.stage,g=a.game,r=s.routes[key]
  a.loading=true
  const {seat,point,speed=0,seconds=2/15,shadows=true,reflections=true}=playback
  Object.assign(a.settings,{quality,season,weather,resolution:1,shadows,optics:true,reflections})
  s.resize()
  await s.prepare({mode:point?'walk':'drive',key,time:hour*3600,s:distance,view:view||'exterior',
    ...(point?{point}:{}),...(seat==null?{}:{seat})})
  if(view==='saloon'&&seat!=null)g.seat=seat
  if(!view){
    if(fixed?.eye){
      const dx=fixed.aim.x-fixed.eye.x,dz=fixed.aim.z-fixed.eye.z,d=Math.hypot(dx,dz)
      await s.city.prepare({...fixed.eye,tx:dx/d,tz:dz/d},()=>{},true)
    }
    const p=fixed?.eye??r.pose(distance+lateralAhead,side),q=fixed?.aim??r.pose(distance+focus,fixed?.side??0)
    s.lens.fly({...p,y:p.y+height,pitch:Math.atan2(q.y+rise-p.y-height,Math.hypot(p.x-q.x,p.z-q.z)),
      yaw:Math.atan2(p.x-q.x,p.z-q.z),fov})
  }
  const frames=Math.round(seconds*hz)
  if(!Number.isFinite(frames)||frames<1||hz<=0)throw Error('Invalid capture interval')
  for(let i=1;i<=frames;i++){
    if(speed)g.train.s=distance+speed*i/hz
    s.frame(1/hz,{})
  }
  if(s.gl.getError()||s.city.failed.size||g.key!==key)throw Error('Failed scene on '+key)
  const {x,y,z}=s.camera.position
  return {x,y,z,key,distance,number:g.number,calls:s.display.info.render.drawCalls,
     pixels:document.querySelector('#world').toDataURL('image/png').split(',')[1]}
}"""


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('names',nargs='*')
    parser.add_argument('--web',type=Path,default=ROOT/'web')
    parser.add_argument('--out',type=Path,default=OUT/'routebook')
    parser.add_argument('--weather',default='clouds')
    parser.add_argument('--season',default='summer')
    parser.add_argument('--view',choices=['cab','saloon','exterior','chase'])
    parser.add_argument('--width',type=int,default=1440)
    args = parser.parse_args()
    args.out.mkdir(exist_ok=True,parents=True)
    with serve(args.web.resolve()) as url, chromium() as client:
        page=client.new_page(viewport=dict(width=args.width,height=round(args.width*5/8)))
        errors=[]
        page.on('pageerror',lambda e: errors.append(str(e)))
        page.on('console',lambda m: errors.append(m.text) if m.type=='error' else None)
        page.goto(url+'/?qa')
        page.wait_for_function('window.__ratikkaSmoke',timeout=80000)
        assert page.evaluate('window.__ratikkaSmoke').startswith('PASS'), errors
        print(hardware(page))
        keys=page.evaluate('Object.keys(ratikka.stage.routes)')
        for name in (args.names or SHOTS):
            if SHOTS[name][0] not in keys:
                if args.names: raise ValueError(f'{name} is outside this build')
                continue
            data=page.evaluate(TAKE,[SHOTS[name],args.weather,args.season,args.view])
            (args.out/(name+'.png')).write_bytes(base64.b64decode(data.pop('pixels')))
            print(name,json.dumps(data),flush=True)
        assert not errors,errors[:5]


if __name__=='__main__':
    main()
