"""Repeatable rolling stock and clearance frames in the actual streaming scene."""
from stage import PAGE,INIT as STAGE
from browser import ROOT, OUT, chromium, serve, hardware
import sys
CONFIG={
  'station':(41.12,28,5,1.96,9,0,1.55,53,14.4),
  'theatre':(98,24,-4.5,1.88,9,0,2.52,55,14.4),
  'curve':(191,26,-4.9,1.44,12,0,1.4,52,16.9),
  'kaisa':(245,29,5.25,2.24,2,0,1.3,50,16.2),
  'granite':(811,30,-5.24,2.42,2,0,2.1,43,17),
  'hakaniemi':(1125,26,4.76,1.54,10,0,1.75,52,17.1),
  'merihaka':(1736,29,6.41,2.94,1,0,2.8,53,18.3),
  'nihti':(2372,22,-6,2.53,7,0,1.5,60,15.1),
  'finken':(2608,32,12.5,6.38,1,0,3.8,52,20.56),
  'zoo':(2975,26,3.88,1.67,10,0,1.95,57,15.56),
  'platform':(3324,25,3,1.86,9,0,1.33,55,14.1),
  'belt':(3664,35,7.23,1.99,4,0,6.77,48,20.05),
  'tower':(3834,-48,32,14,30,0,15,51,21.1),
  'sunset':(4180,41,9,4.16,17,0,4.4,46,20.5),
  'cab':(234,18,0,2,37,0,2,66,14.45,'cab'),
  'inside':(3926,8,0,2,8,12,2,69,18.2,'saloon'),
  'aisle':(3757,12,0,2,-9,0,2,65,16.5,'aisle'),
  'market':(41.121,23,-3.42,1.88,3,0,1.46,58,18.1),
  'bus':(1115.665,26,4.22,2.38,1,1.66,1.09,53,16.3),
  'boarding':(2901.85,-19,3.911,1.88,-9,1.02,1.68,59,15.2),
  'island':(5317.931,25,4.35,1.75,11,.58,1.42,58,14.01),
  'bridge':(3760,15,0,2,29,0,2,62,20.1,'cab'),
}
SETUP="""async()=>{
  const {T,city,display,scene,eye,paths,routes}=r
  const {file}=await import('./core/files.js')
  const {createResidential}=await import('./residential/index.js')
  const {createGranite}=await import('./granite/index.js')
  const {createFronts}=await import('./streetfront/index.js')
  const {Neighbours,streetScene}=await import('./view/street.js')
  const {Timetable}=await import('./core/service.js')
  const {createTrack,sideRails}=await import('./view/track.js')
  const {loadOperatorMark,Fleet,cameraInCar}=await import('./view/fleet.js')
  const table=new Timetable(routes,await file('timetable.rc'))
  const start=performance.now()
  await loadOperatorMark()
  const track=createTrack(routes,paths,table)
  const fleet=new Fleet(routes)
  fleet.setRoute('12-0')
  scene.add(track.railLayer,track.wireLayer,track.stops,fleet.group)
  const fronts=createFronts(await file('fronts.json'))
  const homes=createResidential(),stone=createGranite()
  city.customTile=(tile,l)=>{
    const group=streetScene(tile,l),detail=fronts.makeTile(tile,l)
    const assets=[detail,homes.makeTile(tile,l),stone.makeTile(tile,l)].filter(Boolean)
    if(!group&&!assets.length)return null
    const base=group||new T.Group()
    if(!group)base.userData.dispose=()=>base.children.forEach(c=>c.userData.dispose?.())
    for(const child of assets)base.add(child)
    return base
  }
  const actors=new Neighbours(city,routes,paths)
  scene.add(actors.group)
  Object.assign(r,{table,track,fleet})
  const raw=capture,rte=routes['12-0']
  const car={s:0,doors:0,doorSide:1,speed:8}
  const game={key:'12-0',clock:55750,mode:'drive',train:car,traffic:[],view:'exterior'}
  window.hook=ctx=>{
    ctx.clock=ctx.hour*3600
    game.clock=ctx.clock
    actors.update(game,ctx,eye,eye.getWorldDirection(new T.Vector3()))
    fronts.update(ctx);homes.update(ctx);stone.update(ctx)
    track.update(eye,ctx)
    fleet.update(game,ctx,eye)
    if(game.view!=='exterior')cameraInCar(eye,fleet.player,game.view,{pitch:0,yaw:0})
  }
  window.capture=async([s,u,r,y,l,k,h,fov,hour,view='exterior'])=>{
    car.s=s
    game.view=view
    const station=rte.atStop(s)
    car.doors=station>=0?1:0
    car.doorSide=rte.stops[station]?.side??1
    const a=rte.pose(s+u,r),b=rte.pose(s+l,k)
    return raw([[a.x,a.y+y,a.z],[b.x,b.y+h,b.z],fov,hour,'summer','clouds'])
  }
  return {ms:performance.now()-start,stops:rte.stops.map(x=>[x.name,x.s])}
}"""
def main():
  with serve(ROOT/'web') as url,chromium() as browser:
    out=OUT/'stock'
    out.mkdir(exist_ok=True,parents=True)
    p=browser.new_page(viewport={'width':1440,'height':900})
    p.set_default_timeout(45000)
    errors=[]
    def message(text):
        errors.append(str(text))
        print(str(text)[:2500], flush=True)
    p.on('pageerror',message)
    p.on('console',lambda m:message(m.text) if m.type=='error' else None)
    p.route(url+'/kit',lambda r:r.fulfill(body=PAGE,content_type='text/html'))
    p.goto(url+'/kit')
    print(hardware(p))
    p.evaluate(STAGE)
    print(p.evaluate(SETUP),flush=True)
    for name in (sys.argv[1:] or CONFIG):
      print(name,p.evaluate('(args)=>capture(args)',CONFIG[name]),flush=True)
      if errors:break
      p.screenshot(path=out/(name+'.png'))
    if errors:raise SystemExit(1)
if __name__=="__main__":main()
