"""Ride and drive both Metro lines from end to end on a staged city, then resume the trip."""
from argparse import ArgumentParser
from pathlib import Path

from qa.browser import ROOT, chromium
from qa.regional_selector import pinned_city
from qa.trip import choose, go


def check(browser, url, line, mode):
    page = browser.new_page(viewport={'width': 920, 'height': 580})
    page.set_default_timeout(90000)
    errors = []
    page.on('pageerror', lambda e: (print(e.stack), errors.append(e.stack)))
    page.on('console', lambda m: print(m.text[:400]) if m.type in ('warning', 'error') else None)
    page.goto(url, wait_until='commit')
    page.wait_for_function('window.ratikka?.subway')
    page.click('#menu [data-do=trip]')
    choose(page, line+'-1', 0)
    assert page.inner_text('[data-sub=from] b') == ('Vuosaari' if line == 'M1' else 'Mellunmäki')
    choose(page, line+'-0', 'Siilitie')
    go(page, mode)
    page.wait_for_function('m=>ratikka.playing&&ratikka.metro?.journey.mode===m', arg=mode)
    page.locator('#load').wait_for(state='hidden')
    assert page.evaluate('ratikka.metro.journey.station.fi') == 'Siilitie'
    print(line, mode, flush=True)
    for hz in (15, 60):
        for direction in (0, 1):
            result = page.evaluate("""({hz,direction,mode,line})=>{
              const {stage,metro}=ratikka,j=metro.journey,dt=1/hz
              const route=j.service.forLine(line)[direction]
              const index=line==='M2'&&!direction?route.tapiola:0
              const end=line==='M2'&&direction?route.tapiola:route.stops.length-1
              j.start({mode,direction,index,time:36000,line})
              // The street follows the clock of this trip, not of the one before it.
              ratikka.game.startOnFoot(j.clock,j.person)
              const run=j.train.run,calls=[],gl=stage.gl
              function render(){
                metro.render(stage.display,dt,false)
                if(gl.isContextLost()||gl.getError())throw Error('WebGL error')
              }
              const spans=j.route.direction.corridorSections
              let section=0
              for(let i=0;i<hz*5400;i++){
                const f=j.train
                if(f?.run!==run)throw Error('Lost working '+run.id)
                if(f.stop!==undefined&&calls.at(-1)!==f.stop){
                  calls.push(f.stop)
                  render()
                  if(f.stop===end)break
                  if(mode==='drive'&&f.stop!==index){
                    if(!j.toggleDoors())throw Error('Failed to open at '+f.stop)
                    for(let n=0;n<3*hz;n++)j.advance(dt,{})
                    if(f.doors!==1)throw Error('Closed doors')
                  }
                  if(mode==='drive'&&!j.toggleDoors())throw Error('Failed to close at '+f.stop)
                }
                if(!calls.length)throw Error('Missing departure')
                const distance=j.route.stops[calls.at(-1)+1].s-f.s
                const brake=f.speed*f.speed/(2*Math.max(distance,.01))
                const braking=f.stop===undefined&&(distance<.35||brake>1.05)
                const input=braking?{brake:distance<.35?1:Math.min(1,brake/1.25+.002)}:{power:1}
                j.advance(dt,mode==='ride'?{}:input)
                if(section<spans.length&&f.s>=spans[section].fromS){
                  render()
                  section++
                }else if(i%(30*hz)===0)render()
              }
              if(calls.length!==end-index+1||calls.some((n,k)=>n!==k+index))throw Error('Stops '+calls+' '+j.train.s+' '+j.train.speed)
              const save=j.save()
              if(!save||!j.restore(save,true))throw Error('Restore '+JSON.stringify(save))
              return {hz,direction,calls:calls.map(i=>j.route.stations[i].fi),run:run.id}
            }""", dict(hz=hz, direction=direction, mode=mode, line=line))
            print(result, flush=True)
    page.evaluate('''async({mode,line})=>{
      const j=ratikka.metro.journey
      j.start({mode,direction:1,index:0,time:36000,line})
      ratikka.game.startOnFoot(j.clock,j.person)
      for(let i=0;i<5;i++)await new Promise(requestAnimationFrame)
    }''', dict(mode=mode, line=line))
    # The jump can bring up "Preparing the station". The game saves nothing until that is done.
    page.wait_for_function('!ratikka.loading')
    run = page.evaluate('''()=>{
      ratikka.save()
      return ratikka.metro.journey.train.run.id
    }''')
    page.reload(wait_until='commit')
    page.wait_for_function('window.ratikka?.subway')
    page.locator('#menu [data-do=continue]').click()
    page.wait_for_function('window.ratikka.playing&&ratikka.metro?.journey.train')
    resumed = page.evaluate('ratikka.metro.journey.train.run.id')
    assert resumed == run, (resumed, run)
    assert page.evaluate('ratikka.metro.journey.mode') == mode
    page.close()
    if errors:
        raise RuntimeError(errors)


if __name__ == '__main__':
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('stage', type=Path)
    parser.add_argument('--web', type=Path, default=ROOT / 'web')
    args = parser.parse_args()
    with pinned_city(args.stage, args.web) as url, chromium() as browser:
        for line in ('M1', 'M2'):
            for mode in ('ride', 'drive'):
                check(browser, url + '/?qa', line, mode)
