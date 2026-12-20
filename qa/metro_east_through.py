"""Loopback through services over the archived geometry20 trunk."""
from argparse import ArgumentParser
from contextlib import contextmanager
from threading import Event
from pathlib import Path
from tempfile import TemporaryDirectory
from qa.browser import ROOT, chromium, serve
from scripts.package_site import pinned_html

REVISION = '2f817d0861d42d47d9fd37999cb4c313f7437d55098c564b6312f885ef7728fb'


@contextmanager
def eastern_city(local=ROOT / '.local'):
    with TemporaryDirectory() as folder:
        root = Path(folder)
        web = ROOT / 'web'
        for path in web.iterdir():
            if path.name not in {'city', 'index.html'} and not path.name.startswith('.'):
                (root / path.name).symlink_to(path)
        releases = root / 'city' / 'r'
        releases.mkdir(parents=True)
        (releases / REVISION).symlink_to((local / 'geometry20').resolve())
        html = pinned_html((web / 'index.html').read_bytes(), 'aeeddbe6', REVISION)
        (root / 'index.html').write_bytes(html)
        for name in ('vuosaari.json', 'mellunmaki.json', 'ground'):
            (root / name).symlink_to((local / name).resolve(strict=True))
        with serve(root) as url:
            yield url + '/?qa&east='


def check(browser, url, branch, mode):
    page = browser.new_page(viewport={'width': 920, 'height': 580})
    page.set_default_timeout(90000)
    errors = []
    page.on('pageerror', lambda e: errors.append(e.stack))
    page.on('console', lambda m: print(m.text[:400]) if m.type == 'warning' else None)
    page.goto(url + branch, wait_until='commit')
    page.wait_for_function('window.ratikka?.subway')
    assert page.evaluate('ratikka.stage.metro.easternBranch') == branch
    line = 'M1' if branch == 'vuosaari' else 'M2'
    page.click(f'#menu [data-do={mode}]')
    page.click('#route-dir')
    page.locator(f'.line-list [data-line={line}]').click()
    assert page.locator('#route-dir').evaluate('b=>b.value') == line + '-0'
    page.click('#route-bar [data-do=swap]')
    assert page.locator('#route-dir').evaluate('b=>b.value') == line + '-1'
    assert page.locator('#station option').first.inner_text() == ('Vuosaari' if line == 'M1' else 'Mellunmäki')
    page.click('#route-bar [data-do=swap]')
    page.select_option('#station', '14')
    page.click('#screen [data-do=launch]')
    page.wait_for_function('m=>ratikka.playing&&ratikka.metro?.journey.mode===m', arg=mode)
    page.locator('#load').wait_for(state='hidden')
    assert page.evaluate('ratikka.metro.journey.station.fi') == 'Siilitie'
    print(branch, mode)
    for hz in (15, 60):
        for direction in (0, 1):
            result = page.evaluate("""({hz,direction,mode,line})=>{
              const {stage,metro}=ratikka,j=metro.journey,dt=1/hz
              const index=0,end=18
              j.start({mode,direction,index,time:36000,line})
              const run=j.train.run,calls=[],gl=stage.display.getContext()
              if(!(gl instanceof WebGL2RenderingContext))throw Error('WebGL 2 required')
              function render(){
                metro.render(stage.display,dt,false)
                if(gl.isContextLost()||gl.getError())throw Error('WebGL error')
              }
              const spans=stage.metro.directions[direction].corridorSections
              let section=0
              for(let i=0;i<hz*3600;i++){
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
              if(calls.length!==19||calls.some((n,k)=>n!==k))throw Error('Stops '+calls+' '+j.train.s+' '+j.train.speed)
              const save=j.save()
              if(!save||!j.restore(save,true))throw Error('Restore '+JSON.stringify(save))
              return {hz,direction,calls:calls.map(i=>j.route.stations[i].fi),run:run.id}
            }""", dict(hz=hz, direction=direction, mode=mode, line=line))
            print(result)
    if mode == 'ride':
        for hz in (15, 60):
            print(page.evaluate("""async hz=>{
              const {stage,metro}=ratikka,j=metro.journey,dt=1/hz
              const {layout}=await import('/metro/vuosaari/layout.js')
              const {stationPlan}=await import('/metro/mellunmaki/plan.js')
              const {m300DoorFrame}=await import('/metro/m300/geometry.js')
              const {stockGeometry}=await import('/metro/stock.js')
              const advance=seconds=>{for(let n=0;n<seconds*hz;n++)j.advance(dt,{})}
              let lifts=0,transfers=0
              for(let index=16;index<=18;index++){
                j.start({mode:'walk',direction:0,index,time:36000})
                const station=j.station,base=station.platform[0][1]
                const model=stage.metro.easternBranch==='vuosaari'?layout(station):stationPlan(station)
                const banks=model.ends?model.ends.flatMap(e=>e.lifts.map(l=>[l.x,l.z,e.rise])):
                  model.banks.map(b=>[b.lift,-1.35,b.h])
                for(const [u,v,h] of banks){
                  const [x,y,z]=model.world([u,0,v])
                  Object.assign(j.person,{x,y,z})
                  for(const level of [h,0]){
                    if(!j.lift(true)?.handled)throw Error('Lift '+station.fi+' '+u)
                    advance(25)
                    if(Math.abs(j.person.y-base-level)>.03)throw Error('Landing '+station.fi+' '+u)
                    metro.render(stage.display,dt,false)
                  }
                  lifts++
                }
                for(const direction of [0,1]){
                  if(!direction&&index===18)continue
                  const i=direction?18-index:index
                  j.start({mode:'walk',direction,index:i,time:36000})
                  const route=j.route,next=j.next(direction),geometry=stockGeometry(next.run.stock)
                  const stop=route.stops[i]
                  j.clock=next.depart-8
                  for(let k=0;k<geometry.doors.length;k++){
                    const {sill,out}=m300DoorFrame(route,stop.s,k,stop.side,1,geometry)
                    const {x,z}=sill.addScaledVector(out,1)
                    Object.assign(j.person,{x,y:base,z})
                    if(j.board(true))break
                  }
                  if(j.walking)throw Error('Board '+station.fi+' '+direction)
                  advance(3)
                  if(!j.alight())throw Error('Alight '+station.fi+' '+direction)
                  advance(4)
                  if(!j.walking||j.station.id!==station.id)throw Error('Transfer '+station.fi)
                  transfers++
                }
              }
              return {hz,lifts,transfers}
            }""", hz))
    run = page.evaluate('''({mode,line})=>{
      const j=ratikka.metro.journey
      j.start({mode,direction:1,index:0,time:36000,line})
      ratikka.save()
      return j.train.run.id
    }''', dict(mode=mode, line=line))
    page.reload(wait_until='commit')
    page.wait_for_function('window.ratikka?.subway')
    page.locator('#menu [data-do=continue]').click()
    page.wait_for_function('window.ratikka.playing&&ratikka.metro?.journey.train')
    assert page.evaluate('ratikka.metro.journey.train.run.id') == run
    assert page.evaluate('ratikka.metro.journey.mode') == mode
    page.close()
    if errors:
        raise RuntimeError(errors)


if __name__ == '__main__':
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('--serve', action='store_true')
    args = parser.parse_args()
    if args.serve:
        with eastern_city() as url:
            print(url + 'vuosaari', url + 'mellunmaki', sep='\n', flush=True)
            Event().wait()
    with eastern_city() as url, chromium() as browser:
        for branch in ('vuosaari', 'mellunmaki'):
            for mode in ('ride', 'drive'):
                check(browser, url, branch, mode)
