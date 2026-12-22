"""Repeatable bridge and turnout views, using the active game's real materials."""
from pathlib import Path
import argparse
import json
import stage

EXTRA = """async()=>{
  const {city,routes,paths,eye,scene}=r
  const {createTrack}=await import('./town/track/index.js')
  const {decorate}=await import('./town/buildings/decoration.js')
  const {file}=await import('./town/ground/files.js')
  const details=decorate(city,await file('fronts.json'))
  const track=createTrack(routes,paths,{nextAt:()=>[]})
  scene.add(track.railLayer,track.stops,track.wireLayer)
  window.hook=ctx=>{track.update(eye,ctx);details.update(ctx)}
  const cameras={}
  function at(name,dir,s,back,lat,h,aim=0,fov=54,dy=0){
    const route=routes['12-'+dir]
    const a=route.pose(s-back,lat),b=route.pose(s,aim)
    cameras[name]=[[a.x,a.y+h,a.z],[b.x,b.y+dy,b.z],fov,15,'summer','clouds']
  }
  for(const k of [0,1])paths.bridges.forEach((b,i)=>{
    for(const j of [0,1])at('abut-'+k+'-'+i+'-'+j,k,b[(k?'r':'s')+j],16,j?2:-2,6,0,55)
  })
  for(const [name,...args] of [
    ['pitka',0,804,9,1,2.1],['pitka-far',0,870,12,2,2.7],
    ['nihti',0,2548,15,2,5],['nihti-return',1,5123,14,1.8,4.1],
    ['nihti-east',0,2503,8,-2,2.3],['nihti-west',1,5167,10,-2,2.4],
    ['hakaniemi',1,6452,15,1,5],['hakaniemenranta',0,1404,17,1,4],
    ['junction',1,6640,12,2,4],['korkea',0,2972,12,-3,3.8],
    ['xover',1,2335,13,-2,4.5],['crane',0,4959,15,3,4.6],
    ['kaisa',0,555,13,-2,4],['station',0,84,12,2,4]
  ])at(name,...args)
  cameras['kaivokatu']=[[-30.859,2.679,-101.181],[-28.904,1.386,-104.671],57.57,17.55,'summer','clouds']
  cameras['kaivo-walk']=[[-32.859,3.629,-100.181],[-28.904,1.786,-104.671],53,17.55,'summer','clouds']
  cameras['patio']=[[1709,6.1,-979],[1714,4.1,-962],47,14.4,'summer','clouds']
  cameras['canal']=[[1716,6.2,-989],[1709,4,-970],47,14.4,'summer','clouds']
  cameras['poles']=[[1721,9.3,-930],[1705,3.9,-958],48,19.65,'summer','clouds']
  cameras['under']=[[638,4.6,-868],[678,4.5,-865],64,16,'summer','clouds']
  cameras['road']=[[625,16.9,-950],[657,6.5,-896],53,16,'summer','clouds']
  cameras['landing']=[[643,8.35,-867],[671,6.1,-764],62,15,'summer','clouds']
  return cameras
}"""


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('views',nargs='*')
    parser.add_argument('--web',type=Path,default=stage.ROOT/'web')
    parser.add_argument('--out',type=Path,default=stage.OUT/'approaches')
    parser.add_argument('--width',type=int,default=1360)
    args=parser.parse_args()
    args.out.mkdir(exist_ok=True,parents=True)
    with stage.serve(args.web.resolve()) as url,stage.chromium() as browser:
        p=browser.new_page(viewport={'width':args.width,'height':round(args.width*.625)})
        errors=[]
        p.on('pageerror',lambda e: errors.append(str(e)))
        p.on('console',lambda m:errors.append(m.text) if m.type=='error' else None)
        p.route(url+'/kit',lambda r:r.fulfill(body=stage.PAGE,content_type='text/html'))
        p.goto(url+'/kit')
        print(stage.hardware(p),flush=True)
        p.evaluate(stage.INIT)
        cameras=p.evaluate(EXTRA)
        report={}
        for name in args.views or cameras:
            report[name]=p.evaluate('(q)=>capture(q)',cameras[name])
            if errors:
                raise RuntimeError(errors)
            p.screenshot(path=args.out/(name+'.png'))
            print(name,report[name]['calls'],flush=True)
        (args.out/'report.json').write_text(json.dumps(report,indent=2))


if __name__=='__main__':
    main()
