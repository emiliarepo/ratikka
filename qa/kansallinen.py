"""Fixed simulation steps, no frame timing. Run from a built local city."""
from browser import ROOT, OUT, chromium, serve
from stage import INIT, PAGE

SETUP = """async ()=>{
  const {T,scene,eye,city,routes}=r
  const {makeCar,cameraInCar}=await import('./view/fleet.js')
  const {decorate}=await import('./view/decoration.js')
  const {file}=await import('./core/files.js')
  const decor=decorate(city,await file('fronts.json'))
  const tram=makeCar(routes['4-0'])
  scene.add(tram.group)
  window.hook=ctx=>{
    decor.update(ctx)
    if(city.layers.landmarks.children.filter(b=>b.name==='Kansallismuseo').length!==1)
      throw Error('Expected one museum')
  }
  window.frame=async ([dir,view,dt])=>{
    tram.group.visible=view!=='walk'
    const sign=dir?-1:1
    if(view==='walk'){
      const x=dir?-758:-759,z=(dir?-555:-539)-sign*1.4*dt
      const y=city.ground.surface(x,z).y+1.65
      return capture([[x,y,z],[-780,28,-562],75,10,'summer','clear'])
    }
    tram.setRoute(routes['4-'+dir])
    const s=view==='cab'?(dir?4890:2870):(dir?4955:2948)
    tram.pose(s+8*dt,{doors:0,doorSide:1,speed:8},{night:0,clock:39600,time:80+dt,weather:'clear'})
    const seat=tram.seats.findIndex(t=>t.x*sign<-.8&&t.facing===1)
    if(seat<0)throw Error('Missing window seat')
    const look={yaw:dir?-.53:.48,pitch:dir?.24:.23}
    if(view!=='cab'){
      cameraInCar(eye,tram,view,{yaw:0,pitch:0},false,seat)
      const f=eye.getWorldDirection(new T.Vector3())
      look.yaw=Math.atan2(-777.3-eye.position.x,-561.3-eye.position.z)-Math.atan2(f.x,f.z)
      look.pitch=.31
    }
    cameraInCar(eye,tram,view,look,false,seat)
    const aim=eye.getWorldDirection(new T.Vector3()).add(eye.position)
    return capture([eye.position.toArray(),aim.toArray(),65,11,'summer','clear'])
  }
}"""


def main():
    out = OUT/'kansallinen'
    out.mkdir(exist_ok=True, parents=True)
    with serve(ROOT/'web') as url, chromium() as browser:
        for tier in [2, 0]:
            page = browser.new_page(viewport={'width': 960, 'height': 580})
            errors = []
            page.on('pageerror', lambda e: errors.append(str(e)))
            page.route(url+'/kit', lambda r: r.fulfill(body=PAGE, content_type='text/html'))
            page.goto(url+'/kit')
            page.evaluate(INIT.replace('horizon,sky,1', f'horizon,sky,{tier}'))
            page.evaluate(SETUP)
            for direction in [0, 1]:
                for view in ['cab', 'saloon', 'aisle', 'walk']:
                    for hz in [0, 15, 60]:
                        page.evaluate('v=>frame(v)', [direction, view, 1/hz if hz else 0])
                        page.screenshot(path=out/f'{tier}-{direction}-{view}-{hz}.png')
                    print(tier, direction, view, flush=True)
            page.close()
            if errors:
                raise RuntimeError(errors)


if __name__ == '__main__':
    main()
