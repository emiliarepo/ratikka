"""Reproducible Hopealaakso game-stage views including live road traffic."""
from browser import ROOT, OUT, chromium, serve, hardware
from stage import PAGE

SHOTS = [
    ('11-0', 825, 'cab'), ('11-0', 850, 'cab'), ('11-0', 854, 'saloon'),
    ('11-0', 895, 'cab'), ('11-0', 960, 'cab'), ('11-0', 1030, 'cab'),
    ('11-0', 1130, 'cab'), ('11-1', 8370, 'cab'), ('11-1', 8495, 'cab'),
    ('11-1', 8570, 'cab'), ('11-1', 8599, 'cab'), ('11-1', 8609, 'saloon'),
    ('11-1', 8620, 'cab'), ('12-0', 5318, 'cab'), ('12-1', 2265, 'cab'),
    ('12-1', 2276, 'saloon'), ('11-1', 0, 'walk'), ('12-1', 0, 'walk'),
    ('11-0', 0, 'top')
]
SETUP = """async()=>{
  const {makeStage}=await import('./view/stage.js')
  window.opts={quality:1,shadows:true,resolution:1,reduced:true,fov:56,volume:0,muted:true,
    season:'summer',weather:'clear'}
  window.s=await makeStage(document.body.appendChild(document.createElement('canvas')),opts,()=>{})
}"""
SHOT = """async ([key,distance,view,quality])=>{
  if(opts.quality!==quality){opts.quality=quality;opts.shadows=quality>0;s.resize()}
  const point=key==='11-1'?{x:4162,z:130,bearing:1.55}:{x:4218,z:140,bearing:-1.55}
  await s.prepare({mode:view==='walk'?'walk':'drive',key,time:50400,
    s:view==='top'?950:distance,view,point,seat:key==='11-0'?0:3})
  if(view==='top')s.lens.fly({x:4182,y:68,z:135,yaw:0,pitch:-1.554,fov:62})
  for(let i=0;i<15;i++)s.frame(1/12,{})
  if(view==='saloon'){
    const head=s.signals.group.children[key==='12-1'?1:0]
    const target=head.position.clone()
    target.y+=2
    const direction=s.camera.getWorldDirection(target.clone())
    const delta=target.sub(s.camera.position)
    s.lens.yaw=Math.atan2(-delta.x,-delta.z)-Math.atan2(-direction.x,-direction.z)
    s.lens.pitch=key==='11-0'?.24:.46
    s.frame(0,{})
  }
  if(s.gl.getError()||s.city.failed.size||s.game.key!==key)throw Error('Failed scene on '+key)
  return [s.display.info.render.calls,s.display.info.render.triangles,
    ...s.signals.group.children.map(o=>o.children[0].name)]
}"""


def views():
    out = OUT/'toivo'
    out.mkdir(exist_ok=True, parents=True)
    with serve(ROOT/'web') as url, chromium() as browser:
        page = browser.new_page(viewport={'width': 1152, 'height': 720})
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.route(url+'/kit', lambda route: route.fulfill(body=PAGE, content_type='text/html'))
        page.goto(url+'/kit')
        print(hardware(page), flush=True)
        page.evaluate(SETUP)
        for quality in (1, 0):
            for key, station, view in SHOTS:
                if not quality and station not in (825, 8599, 5318, 2265, 8609, 0):
                    continue
                stats = page.evaluate(SHOT, [key, station, view, quality])
                print(quality, key, station, view, stats, flush=True)
                page.screenshot(path=out/f'{quality}-{key}-{station}-{view}.jpg', quality=94)
                if station == 8599:
                    print('Draws and triangles with heads hidden and visible', page.evaluate("""()=>{
                      return [false,true].map(on=>{
                        s.signals.group.visible=on
                        s.frame(0,{})
                        const {calls,triangles}=s.display.info.render
                        return [calls,triangles]
                      })
                    }"""), flush=True)
        assert not errors, errors


if __name__ == '__main__':
    views()
