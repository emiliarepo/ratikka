"""Both eastern services on the regional city with the archived geometry20 timetable."""
from argparse import ArgumentParser
from contextlib import contextmanager
from threading import Event
from pathlib import Path
from tempfile import TemporaryDirectory
from qa.browser import ROOT, chromium, serve


@contextmanager
def eastern_city(local=ROOT / '.local' / 'compact', west=None):
    with TemporaryDirectory() as folder:
        root = Path(folder)
        web = ROOT / 'web'
        for path in web.iterdir():
            if path.name not in {'city', 'index.html'} and not path.name.startswith('.'):
                (root / path.name).symlink_to(path)
        (root / 'index.html').symlink_to(web / 'index.html')
        for name in ('city', 'trunk', 'vuosaari.json', 'mellunmaki.json', 'matinkyla.json', 'kivenlahti.json'):
            (root / name).symlink_to((local / name).resolve(strict=True))
        with serve(root) as url:
            yield url + '/?qa&east=both' + ('&localTerrain&west=' + west if west else '')


def check(browser, url, branch, mode):
    page = browser.new_page(viewport={'width': 920, 'height': 580})
    page.set_default_timeout(90000)
    errors = []
    page.on('pageerror', lambda e: (print(e.stack), errors.append(e.stack)))
    page.on('console', lambda m: print(m.text[:400]) if m.type in ('warning', 'error') else None)
    page.goto(url, wait_until='commit')
    page.wait_for_function('window.ratikka?.subway')
    assert page.evaluate('ratikka.stage.metro.easternBranch') == 'both'
    line = 'M1' if branch == 'vuosaari' else 'M2'
    page.click(f'#menu [data-do={mode}]')
    page.click('#route-dir')
    page.locator(f'.line-list [data-line={line}]').click()
    assert page.locator('#route-dir').evaluate('b=>b.value') == line + '-0'
    page.click('#route-bar [data-do=swap]')
    assert page.locator('#route-dir').evaluate('b=>b.value') == line + '-1'
    assert page.locator('#station option').first.inner_text() == ('Vuosaari' if line == 'M1' else 'Mellunmäki')
    page.click('#route-bar [data-do=swap]')
    siili = page.locator('#station option', has_text='Siilitie').first.get_attribute('value')
    page.select_option('#station', siili)
    page.click('#screen [data-do=launch]')
    page.wait_for_function('m=>ratikka.playing&&ratikka.metro?.journey.mode===m', arg=mode)
    page.locator('#load').wait_for(state='hidden')
    assert page.evaluate('ratikka.metro.journey.station.fi') == 'Siilitie'
    print(branch, mode)
    for hz in (15, 60):
        for direction in (0, 1):
            result = page.evaluate("""({hz,direction,mode,line})=>{
              const {stage,metro}=ratikka,j=metro.journey,dt=1/hz
              const route=j.service.forLine(line)[direction]
              const index=line==='M2'&&!direction?route.tapiola:0
              const end=line==='M2'&&direction?route.tapiola:route.stops.length-1
              j.start({mode,direction,index,time:36000,line})
              const run=j.train.run,calls=[],gl=stage.display.getContext()
              if(!(gl instanceof WebGL2RenderingContext))throw Error('WebGL 2 required')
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
            print(result)
    if mode == 'ride':
        for hz in (15, 60):
            print(page.evaluate("""async ({hz,line})=>{
              const {stage,metro}=ratikka,j=metro.journey,dt=1/hz
              const {layout}=await import('/metro/vuosaari/layout.js')
              const {stationPlan}=await import('/metro/mellunmaki/plan.js')
              const {m300DoorFrame}=await import('/metro/m300/geometry.js')
              const {stockGeometry}=await import('/metro/stock.js')
              const advance=seconds=>{for(let n=0;n<seconds*hz;n++)j.advance(dt,{})}
              let lifts=0,transfers=0
              const terminal=j.service.forLine(line)[0].stops.length-1
              for(let index=terminal-2;index<=terminal;index++){
                j.start({mode:'walk',line,direction:0,index,time:36000})
                const station=j.station,base=station.platform[0][1]
                const model=line==='M1'?layout(station):stationPlan(station)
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
                  if(!direction&&index===terminal)continue
                  const i=direction?terminal-index:index
                  j.start({mode:'walk',line,direction,index:i,time:36000})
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
            }""", dict(hz=hz, line=line)))
    if '&west=' in url:
        assert page.evaluate('ratikka.stage.nativeRoomCheckpointQuarantine')
        page.close()
        if errors:
            raise RuntimeError(errors)
        return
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


def audit(browser, url, output, candidate):
    """Check the regional overlay, then render the rail deck with actual neighbouring tiles."""
    from base64 import b64decode
    output.mkdir(parents=True, exist_ok=True)
    page = browser.new_page(viewport={'width': 920, 'height': 580})
    page.set_default_timeout(90000)
    errors = []
    page.on('pageerror', lambda e: errors.append(e.stack))
    cells = {tile.stem for tile in (candidate / 'trunk' / 'tiles').glob('*.rc')}
    assert len(cells) == 9
    requested = set()
    page.on('request', lambda r: requested.add(Path(r.url.split('?')[0]).stem) if '/city/tiles/' in r.url else None)
    page.goto(url, wait_until='commit')
    page.wait_for_function('window.ratikka?.subway')
    print(page.evaluate("""async cells=>{
      const a=ratikka,s=a.stage,city=s.city
      a.loading=true
      if(city.eastAtlas!==s.metro)throw Error('Missing archived trunk access')
      for(const key of cells){
        const [x,z]=key.split('_').map(Number)
        await city.prepare({x:x*192+96,z:z*192+96,tx:1,tz:0})
        if(!city.active.has(key)||city.failed.size)throw Error('Regional fit '+[...city.failed])
      }
      const {crossedStreetPortal,streetPortalSupport}=await import('/metro/access/street-portal.js')
      if(s.meta.cells.includes('47_-22')||s.paths.crossings.some(d=>d.way==='w466088453')||
         !['w442386028','w1366335824'].every(id=>s.paths.crossings.some(d=>d.way===id)))throw Error('Bridge ownership')
      const doors=s.eastScenery.doors
      if(doors.length!==15)throw Error('Eastern door count '+doors.length)
      for(const d of doors){
        const {point:[x,y,z],outward:o}=d.threshold
        const at=t=>[x+t*Math.sin(o),y,z-t*Math.cos(o)]
        const pose=([x,y,z])=>({x,y,z,bearing:0,pitch:0})
        const [u,h,v]=d.streetStart
        await city.prepare({x:u,z:v,tx:-Math.sin(o),tz:Math.cos(o)})
        const start=s.streetAccess.portals.surface(u,v,h)
        if(!start||Math.abs(start.y-h)>.05)throw Error('Street start '+d.roomName+' '+d.label)
        for(const sign of [1,-1]){
          const a=at(sign*.18),b=at(-sign*.18)
          const floor=s.streetAccess.portals.pavement(a,b[0],b[2])
          if(!crossedStreetPortal(d.threshold,a,b,sign===1)||!streetPortalSupport(d.contact,pose(b))||
             typeof floor!=='number'||Math.abs(floor-y)>.03)throw Error('Threshold '+d.roomName+' '+d.label)
        }
      }
      const controls=[]
      for(const key of ['12-0','12-1'])for(const hz of [15,60]){
        await s.prepare({mode:'drive',key,index:0,time:30600,view:'cab'})
        for(let i=0;i<5;i++)s.frame(1/hz,{})
        if(a.game.key!==key||s.display.getContext().getError()||city.failed.size)throw Error('Line 12 '+key)
        controls.push([key,hz])
      }
      a.loading=false
      return {doors:doors.length,controls,cells}
    }""", sorted(cells)))
    assert not cells - requested, cells - requested
    page.click('#menu [data-do=ride]')
    page.click('#route-dir')
    page.locator('.line-list [data-line=M1]').click()
    page.select_option('#station', page.locator('#station option', has_text='Siilitie').first.get_attribute('value'))
    page.click('#screen [data-do=launch]')
    page.wait_for_function('ratikka.playing&&ratikka.metro?.journey.mode==="ride"')
    page.locator('#load').wait_for(state='hidden')
    for direction in (0, 1):
        for view in ('cab', 'saloon'):
            for mark in ('entry', 'sea', 'exit'):
                image = page.evaluate("""async ({direction,view,mark})=>{
                  const {stage,metro}=ratikka,j=metro.journey
                  ratikka.loading=true
                  j.start({mode:'ride',direction,index:direction?0:j.service.forLine('M1')[0].stops.length-5,time:36000,line:'M1'})
                  const track=j.route.direction
                  const sea=track.points.filter(([,x,y,z])=>Math.floor(x/192)===47&&Math.floor(z/192)===-22)
                  const mid=sea[Math.floor(sea.length/2)][0]
                  const span=track.corridorSections.find(p=>p.kind==='bridge'&&mid>=p.fromS&&mid<=p.toS)
                  const s=mark==='entry'?span.fromS-75:mark==='exit'?span.toS-75:mid
                  await stage.city.prepare(j.route.pose(s))
                  const {run,offset}=j.train
                  let lo=run.start,hi=run.end
                  for(let i=0;i<32;i++){
                    j.clock=(lo+hi)/2+offset
                    j.train=j.route.sample(run,j.clock,offset)
                    if(j.train.s<s)lo=j.clock-offset;else hi=j.clock-offset
                  }
                  metro.choose(view)
                  metro.render(stage.display,1/60,false)
                  if(Math.abs(j.train.s-s)>.01||stage.city.failed.size||stage.display.getContext().getError())
                    throw Error('Bridge '+mark+' '+[...stage.city.failed])
                  return stage.display.domElement.toDataURL('image/jpeg',.9)
                }""", dict(direction=direction, view=view, mark=mark))
                (output / f'{direction}-{view}-{mark}.jpg').write_bytes(b64decode(image.split(',')[1]))
    assert '47_-22' not in requested
    page.close()
    if errors:
        raise RuntimeError(errors)


if __name__ == '__main__':
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('--audit', type=Path)
    parser.add_argument('--west', choices=['matinkyla', 'kivenlahti'])
    parser.add_argument('--candidate', type=Path, default=ROOT / '.local' / 'compact')
    parser.add_argument('--serve', action='store_true')
    args = parser.parse_args()
    if args.serve:
        with eastern_city(args.candidate, args.west) as url:
            print(url, flush=True)
            Event().wait()
    with eastern_city(args.candidate, args.west) as url, chromium() as browser:
        if args.audit:
            audit(browser, url, args.audit, args.candidate)
            raise SystemExit
        for branch in ('vuosaari', 'mellunmaki'):
            for mode in ('ride', 'drive'):
                check(browser, url, branch, mode)
