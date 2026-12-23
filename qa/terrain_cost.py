"""Replay paired desktop cab runs in the seven-station city. Emit JSON lines."""
import argparse
import json
from pathlib import Path

from browser import chromium, hardware, serve
from fleet_menu import ready
from graphics import install
from metro_planner import launch_metro, select_metro

REPLAY = """async ([key,hz])=>{
  const a=window.ratikka,s=a.stage,{display,gl}=s,dt=1/hz
  const metro=a.metro,j=metro?.journey
  a.playing=a.stale=false
  a.loading=true
  if(s.city.quality!==2)throw Error('Expected High')
  let portal
  if(key==='portal'){
    metro.silence()
    const route=s.metro.directions[0]
    const at=route.surface[0]
    const index=route.stops.findIndex((p,i)=>p.s<at&&route.stops[i+1]?.s>at)
    j.start({direction:0,index,time:43200,mode:'ride'})
    metro.reset()
    metro.choose('cab')
    portal=j.route.pose(at)
    while(j.train.s<at-300){
      if(j.clock>46800)throw Error('Missed portal')
      j.advance(dt,{})
    }
  }else{
    const distance=key==='12-0'?500:s.routes[key].stops.at(-1).s-500
    await s.prepare({mode:'drive',key,time:43200,s:distance,view:'cab'},undefined,true)
    s.game.train.speed=8
    s.game.train.holding=false
  }
  const camera=metro?.camera??s.camera
  const distance=()=>{
    if(!portal)return s.game.train.s
    const {x,z}=camera.position
    return (x-portal.x)*portal.tx+(z-portal.z)*portal.tz
  }
  const frame=()=>{
    if(!metro)return s.frame(dt,{})
    j.advance(dt,{})
    metro.render(display,dt,true)
  }
  const tick=()=>new Promise(requestAnimationFrame)
  for(let i=0;i<40||portal&&distance()<-55;i++){
    if(i>600)throw Error('No daylight')
    frame()
    await tick()
  }
  const rows=[]
  const start=distance(),eye=camera.matrixWorld.toArray()
  let last=await tick()
  for(let i=0;i<120;i++){
    const spent=graphics.timed(display,frame),{draws,triangles}=graphics.counts(display)
    const current=await tick()
    rows.push({draws,triangles,submit:spent.script,gpu:spent.graphics,interval:current-last})
    last=current
  }
  for(const row of rows)row.gpu=await row.gpu
  const finish=distance()
  if(gl.getError()||s.city.failed.size||rows.some(r=>!r.draws||!r.triangles))throw Error('Incomplete stage')
  if(!(finish>start)||portal&&!(start<0&&finish>0))throw Error([key,start,finish,s.game.paused,s.game.train.speed,s.game.mode])
  function summary(field){
    const values=rows.map(r=>r[field]).sort((a,b)=>a-b)
    return [values[60],values[114]]
  }
  return {start,finish,eye,end:camera.matrixWorld.toArray(),width:gl.drawingBufferWidth,height:gl.drawingBufferHeight,
    draws:summary('draws'),triangles:summary('triangles'),gpu:rows[0].gpu===null?null:summary('gpu'),
    submit:summary('submit'),interval:summary('interval')}
}"""


def measure(browser, path):
    with serve(path) as url:
        page = browser.new_page(viewport=dict(width=960, height=540))
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        # The game does without the operator's mark, and not every city has it.
        page.on('response', lambda r: errors.append(r.url) if r.status >= 400 and 'vehicle-mark' not in r.url else None)
        page.add_init_script("""let seed=224
          Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
          localStorage.setItem('ratikka.v1.preferences',
          JSON.stringify({quality:2,resolution:1,weather:'clear',season:'summer',muted:true}))""")
        try:
            install(page)
            page.goto(url+'/?qa', wait_until='domcontentloaded')
            ready(page)
            renderer = hardware(page)['renderer']
            if 'Metal' not in renderer or 'SwiftShader' in renderer:
                raise RuntimeError(renderer)
            print(json.dumps([str(path), browser.version, renderer, page.evaluate('ratikka.stage.display.api')]), flush=True)
            for key, hz in [('12-0', 60), ('12-1', 60), ('portal', 15)]:
                if key == 'portal':
                    page.evaluate('ratikka.loading=false')
                    select_metro(page, 'ride', 0)
                    launch_metro(page)
                    page.wait_for_function("ratikka.playing&&ratikka.metro?.journey.mode==='ride'")
                result = page.evaluate(REPLAY, [key, hz])
                if errors:
                    raise RuntimeError(errors)
                print(json.dumps([str(path), key, result]), flush=True)
                yield key, result
        finally:
            page.close()


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('client', nargs=2, type=Path)
    parser.add_argument('--pairs', type=int, default=6)
    args = parser.parse_args()
    reference = {}
    with chromium() as browser:
        for i in range(args.pairs):
            for client in args.client[::1 if i%2==0 else -1]:
                for key, row in measure(browser, client):
                    pose = [row[k] for k in ('start','finish','width','height','eye','end')]
                    if reference.setdefault(key, pose) != pose:
                        raise RuntimeError((key, reference[key], pose))
