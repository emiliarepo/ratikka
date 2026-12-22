"""Drive line 12 both ways in winter, sand the rails and clear a parked car.

.venv/bin/python -m qa.winter STAGE [--web web]
"""
from argparse import ArgumentParser
from pathlib import Path
import json

from qa.browser import chromium
from qa.regional_rooms import expose_player
from qa.regional_selector import pinned_city

DRIVE = """async([key,hz,ring])=>{
  const a=window.player,g=a.game,w=a.stage.winter
  a.interrupted=true
  Object.assign(a.settings,{live:false,season:'winter',weather:'snow',quality:1})
  let now=a.last||performance.now()
  const go=async(seconds,until)=>{
    for(let i=0;i<seconds*hz;i++){
      now+=1000/hz
      a.step(now)
      if(until?.())return i/hz
      if(i%8===7)await new Promise(r=>setTimeout(r))
    }
    return seconds
  }
  const s=key==='12-0'?300:g.routes[key].last-1700
  await a.start({key,mode:'drive',index:0,s,time:41760})
  w.summoned=true
  const real=a.input.sample.bind(a.input)
  let power=1
  a.input.sample=dt=>{
    const x=real(dt),v=g.train.speed
    x.power=v<Math.min(9,g.route.pose(g.train.s).limit/3.6*.9)?power:0
    return x
  }
  const out={key,hz,faults:[]},check=(ok,text)=>{if(!ok)out.faults.push(text)}
  try{
    await go(20,()=>g.train.slip>.35&&a.hud.offered==='transfer')
    a.action('transfer')
    await go(1)
    check(g.train.sand>5&&g.train.slip===0,'sand did not help')
    out.placed=await go(150,()=>w.car)
    if(!w.car){out.faults.push('nowhere to park');return out}
    out.wait=await go(120,()=>w.car?.waiting)
    const gap=w.car.s-2.25-g.train.s-a.stage.fleet.player.sections.reduce((n,x)=>n+x.length,0)/2
    out.gap=+gap.toFixed(2)
    check(gap>1,'too close to the car')
    await go(.2)
    check(a.hud.offered==='bell','no offer to ring')
    if(ring){a.action('bell');await go(.2);a.action('transfer')}
    out.cleared=await go(140,()=>!w.car)
    check(!w.car&&!g.obstacle&&!a.stage.life.extra.boxes.length,'the car stayed')
    const from=g.train.s
    await go(12)
    check(g.train.s-from>25,'the line stayed blocked')
    check(!a.stage.gl.getError(),'WebGL error')
  }finally{a.input.sample=real}
  return out
}"""


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('stage', type=Path)
    parser.add_argument('--web', type=Path, default=Path('web'))
    options = parser.parse_args()
    faults = []
    with pinned_city(options.stage, options.web) as url, chromium() as browser:
        page = browser.new_page(viewport={'width': 900, 'height': 560})
        page.set_default_timeout(180000)
        page.on('pageerror', lambda error: faults.append(str(error)))
        expose_player(page)
        page.goto(url)
        page.wait_for_function('window.player?.subway?.cityJourney')
        for key in ('12-0', '12-1'):
            for rate in (15, 60):
                # At 60 Hz nobody reports the car, and it has to go anyway.
                row = page.evaluate(DRIVE, [key, rate, rate == 15])
                print(json.dumps(row), flush=True)
                faults += [f'{key} at {rate} Hz: {fault}' for fault in row['faults']]
    if faults:
        raise SystemExit('\n'.join(faults))
    print('Winter drives pass both ways at 15 and 60 Hz.')


if __name__ == '__main__':
    main()
