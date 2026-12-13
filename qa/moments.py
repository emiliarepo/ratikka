"""Verify the interaction and marine clock in the integrated WebGL build."""
from browser import ROOT, OUT, serve, chromium, hardware

INIT="""() => {
  const app=window.ratikka,s=app.stage,g=app.game
  app.loading=true
  app.playing=true
  app.settings.quality=2
  app.settings.weather='clear'
  s.resize()
  document.querySelectorAll('body>*:not(canvas)').forEach(e=>{
    if(!e.contains(document.querySelector('canvas')))e.style.display='none'
  })
  const place=(p,q,fov)=>{
    const a=q.x-p.x,b=q.z-p.z
    s.lens.fly({x:p.x,y:p.y,z:p.z,yaw:Math.atan2(-a,-b),
      pitch:Math.atan2(q.y-p.y,Math.hypot(a,b)),fov})
  }
  window.sceneAt=async([code,at,hour,season])=>{
    const d=s.paths.platforms.find(k=>k.code===code),r=s.routes[d.track],t=d.s+at
    const index=r.stops.findIndex(k=>k.code===code)
    app.settings.season=season
    await s.prepare({mode:'drive',key:d.track,index,time:hour*3600})
    const target=r.pose(t,d.side*(1.35+Math.min(d.width-.55,2.52)))
    target.y+=1.36
    const eye=r.pose(t-(at>0?1:-1)*1.13,d.side*.09)
    eye.y+=1.86
    place(eye,target,50)
    s.frame(0,{})
    const count=()=>s.hetki.group.children.map(o=>o.count).reduce((a,b)=>a+b,0)
    if(!s.hetki.group.visible||!count())throw new Error('Empty event at '+code)
    let reaction=false
    if(code==='H0872'){
      app.loading=false
      app.action('bell')
      app.loading=true
      if(g.lastBellTime!==s.ctx.time)throw Error('Missing bell action')
      for(let i=0;i<15;i++){g.advance(1/15,{});s.frame(1/15,{})}
      const matrices=()=>s.hetki.group.children.flatMap(o=>Array.from(o.instanceMatrix.array.subarray(0,o.count*16)))
      const after=matrices()
      const remember=g.lastBellTime
      g.lastBellTime=undefined
      s.frame(0,{})
      const before=matrices()
      reaction=before.length===after.length&&after.some((x,i)=>Math.abs(x-before[i])>.015)
      if(!reaction)throw Error('No visible response to bell')
      g.lastBellTime=remember
      s.frame(0,{})
    }
    return {code,parts:count(),reaction}
  }
  window.onWater=async hour=>{
    app.settings.season='summer'
    await s.prepare({mode:'drive',key:'12-0',time:hour*3600,s:4000})
    const boats=s.marine.group.children
    if(boats.length!==6)throw Error('Missing vessels')
    const ferry=boats.find(o=>o.name==='selka')
    if(!ferry?.visible)throw Error('Missing ferry')
    const p=ferry.position.clone(),q={x:p.x,y:2.55,z:p.z}
    const eye={x:p.x+29,y:6.9,z:p.z+36}
    await s.city.prepare(eye)
    place(eye,q,27)
    for(let i=0;i<15;i++){g.advance(1/15,{});s.frame(1/15,{})}
    const distance=ferry.position.distanceTo(p)
    if(!s.marine.group.visible||distance<4.4||distance>4.9)throw Error('Unexpected clock or speed '+distance)
    return {hour,visible:boats.filter(o=>o.visible).length,distance}
  }
}"""


def main():
    directory = OUT/'moments'
    directory.mkdir(exist_ok=True, parents=True)
    with serve(ROOT/'web') as url, chromium() as client:
        page=client.new_page(viewport=dict(width=1440,height=900))
        errors=[]
        page.on('pageerror',lambda e: errors.append(str(e)))
        page.on('console',lambda m: errors.append(m.text) if m.type=='error' else None)
        page.goto(url+'/?qa')
        page.wait_for_function('window.__ratikkaSmoke',timeout=80000)
        assert page.evaluate('window.__ratikkaSmoke').startswith('PASS'), errors
        print(hardware(page))
        page.evaluate(INIT)
        for args in (['H0342',21,13,'summer'],['H0872',21,12,'summer'],
                     ['H0873',19.5,19,'autumn'],['H0889',-31,15,'summer']):
            print(page.evaluate('sceneAt',args),flush=True)
            page.locator('#world').screenshot(path=directory/(args[0]+'.png'))
        for hour in (14,21.51,1.15):
            print(page.evaluate('onWater',hour),flush=True)
            page.locator('#world').screenshot(path=directory/f'sea-{hour}.png')
        assert page.evaluate('!ratikka.stage.gl.getError() && !ratikka.stage.city.failed.size')
        assert not errors,errors[:5]


if __name__=='__main__':
    main()
