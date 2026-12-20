"""Walk through both Matinkylä halls in the running QA client, with fixed contact steps and separate camera checks."""
import argparse
from base64 import b64encode
from pathlib import Path

from qa.browser import chromium
from qa.metro_matinkyla import western_city
from qa.metro_planner import launch_metro, select_metro


def launch(page, url, mode, direction):
    page.set_default_timeout(120_000)
    page.goto(url, wait_until='commit')
    page.wait_for_function('window.__ratikkaSmoke && window.ratikka?.subway')
    select_metro(page, mode, 5, direction, 'M1')
    launch_metro(page, mode)
    page.locator('#load').wait_for(state='hidden')
    assert page.evaluate('ratikka.metro.journey.station.id') == '2000106'


def replay(page, url, args):
    launch(page, url, 'ride', 0)
    # Share the compiled route with the node check without exposing tests in the city server.
    fixture = Path('tests/fixtures/matinkyla-route.mjs').read_bytes()
    page.evaluate("""async module=>{
   const {itinerary}=await import(module)
   const a=ratikka,{stage,subway}=a,station='2000106',ground=stage.city.ground
   const room=stage.westRooms.find(r=>r.station===station)
   const {stationFrame}=await import('/metro/stations/frame.js')
   const {eastWorld}=await import('/metro/matinkyla/east.js')
   const {westWorld}=await import('/metro/matinkyla/west.js')
   const frame=stationFrame(a.metro.journey.station)
   window.outbound=async (direction,hz,label,lift,keys)=>{
     const point=room.points.find(p=>p.label===label)
     const east='ABC'.includes(label),world=east?eastWorld:westWorld
     const j=a.metro.journey,index=j.service.routes[direction].stations.findIndex(s=>s.id===station)
     function arrive(j,stop){
       const id=j.service.routes[direction].stations[stop].id,train=j.train.run.id
       for(let i=0;i<240*hz;i++){
         j.advance(1/hz,{})
         if(j.train.run.id!==train)throw Error('lost train')
         if(j.station.id===id&&j.canAlight())return
       }
       throw Error('missed stop '+id)
     }
     j.start({mode:'ride',direction,index:index-1,time:43200,line:'M1'})
     arrive(j,index)
     const run=j.train.run.id
     if(!j.alight())throw Error('alight')
     for(let i=0;i<5*hz&&!j.walking;i++)j.advance(1/hz,{})
     if(!j.walking)throw Error('alighting')
     const door={...j.person},[edge]=frame.local([door.x,door.y,door.z])
     const near=east?frame.length-3:3
     function walk(x,z){
       const pose=()=>a.metro?.journey.person??a.game.walker
       const steps=Math.ceil(Math.hypot(x-pose().x,z-pose().z)*hz/1.6)
       for(let i=steps;i>0;i--){
         const j=a.metro?.journey,p=pose(),from=[p.x,p.y,p.z]
         const dx=(x-p.x)/i,dz=(z-p.z)/i
         if(j){
           if(!j.move(p,dx,dz))throw Error('metro '+JSON.stringify({from,x,z}))
           j.advance(1/hz,{})
           const hit=room.crossing(from,p,false)
           if(hit){
             const g=ground.surface(p.x,p.z,p.y)
             if(hit.id!==point.entrance||g.blocked||g.missing||Math.abs(g.y-p.y)>.15)
               throw Error(JSON.stringify({g,from,point}))
           }
           subway.stepStreet(from)
         }else{
           if(!ground.move(p,dx,dz))throw Error('ground '+JSON.stringify({from,x,z}))
           subway.surface()
         }
         if(Math.hypot(pose().x-from[0],pose().z-from[2])>.25)throw Error('pose jump '+JSON.stringify({from,after:pose()}))
       }
     }
     function deck(x){const [u,,v]=frame.world([x,0,direction?-4:4]);walk(u,v)}
     function hall(out){
       const legs=itinerary(label,lift,out,direction?-1.3:-3.6)
       for(const leg of out?legs:legs.reverse()){
         if(typeof leg==='number'){
           const j=a.metro.journey
           if(!j.lift(true)?.handled)throw Error('lift')
           for(let i=0;i<hz*21;i++)j.advance(1/hz,{})
           if(j.person.y!==leg)throw Error('level '+j.person.y)
         }else{
           const [x,,z]=world([leg[0],0,leg[1]])
           walk(x,z)
         }
       }
     }
     deck(edge);deck(near);hall(true)
     // Let the live camera stream the street even when the whole walk ran in one frame.
     const deadline=performance.now()+15000
     while(ground.surface(point.x,point.z,point.y).missing){
       if(performance.now()>deadline)throw Error('missing street tile '+label)
       await new Promise(requestAnimationFrame)
     }
     const dx=Math.sin(point.bearing),dz=-Math.cos(point.bearing)
     if(keys){
       walk(point.x-dx*.4,point.z-dz*.4)
       j.person.bearing=point.bearing
     }else{
       walk(point.x+dx*2,point.z+dz*2)
       if(a.metro||!a.game.walking)throw Error('no street')
       a.game.walker.bearing=point.bearing+Math.PI
     }
     window.inbound=street=>{
       if(keys)a.metro.journey.setWalkVelocity({x:0,z:0})
       else walk(point.x-dx*.35,point.z-dz*.35)
       if(!a.metro?.journey.walking)throw Error('no return')
       hall(false);deck(near);deck(edge);walk(door.x,door.z)
       const k=a.metro.journey
       if(!k.wait(direction)||!k.board(true)||k.direction!==direction||run===k.train.run.id)throw Error('boarding')
       for(let i=0;i<5*hz&&k.crossing;i++)k.advance(1/hz,{})
       if(k.mode!=='ride'||k.crossing)throw Error('crossing')
       arrive(k,index+1)
       return [run,street.x,street.y,street.z,k.train.run.id]
     }
   }
 }""", 'data:text/javascript;base64,' + b64encode(fixture).decode())
    for hz in args.hz:
        for direction in (0, 1):
            for label in args.doors:
                for lift in (True, False):
                    page.evaluate('args=>outbound(...args)', [direction, hz, label, lift, args.keys])
                    if args.keys:
                        cross(page, 'w', '!ratikka.metro && ratikka.game.walking')
                    street = page.evaluate('({...ratikka.game.walker})')
                    if lift and not direction and hz == args.hz[0]:
                        page.wait_for_function('!ratikka.loading && ratikka.game.walking && !ratikka.metro')
                        page.wait_for_timeout(300)
                        page.screenshot(path=args.output / f'street-{label}.jpg')
                    if args.keys:
                        cross(page, 's', '!!ratikka.metro?.journey.walking')
                    result = page.evaluate('inbound', street)
                    print(direction, hz, label, 'lift' if lift else 'belt', result, flush=True)


def cross(page, key, reached):
    page.keyboard.down(key)
    try:
        page.wait_for_function(reached, timeout=10000)
    finally:
        page.keyboard.up(key)


def interiors(page, url, output):
    # Fixed camera placements run in a fresh session after the movement assertions.
    launch(page, url, 'ride', 0)
    page.screenshot(path=output / 'train.jpg')
    page.keyboard.press('e')
    page.wait_for_function('ratikka.metro.journey.walking')
    views = [
        ('island', -12, -20, 0, 67.5), ('bank', 4, -20, 3, 67.5),
        ('lift', 39, -20, -2.45, 67.5), ('turn', 53, -1.5, 2, -22.5),
        ('hall', 52, 8.53, -31, -22.5), ('mall', 48, 8.53, -47, -22.5),
        ('bays', 40, 8.53, -66, -112.5), ('C', -59, 8.53, -71, -92),
        ('B', 60, 12.92, -71, 62), ('A', 39, 8.53, -14, 157.5),
        ('path', 38, 7.57, 12, 157.5), ('west', -9, -20, 0, -112.5),
        ('west-hall', 67, .28, 24, -112.5), ('D', 108, 8.6, 24, -112.5),
        ('E', 109.47, 8.6, 19, 157.5),
    ]
    for name, u, y, v, heading in views:
        page.evaluate('''async ([west,u,y,v,heading])=>{
          const world=west?(await import('/metro/matinkyla/west.js')).westWorld:
            (await import('/metro/matinkyla/east.js')).eastWorld
          const [x,,z]=world([u,y,v]),bearing=heading*Math.PI/180
          const {stage,metro}=ratikka
          Object.assign(metro.journey.person,{x,y,z,bearing,pitch:-.09})
          if(y>3)await stage.city.prepare({x,z,tx:Math.sin(bearing),tz:-Math.cos(bearing)})
          metro.render(stage.display,0,false)
        }''', [name.startswith('west') or name in ('D', 'E'), u, y, v, heading])
        page.wait_for_timeout(180)
        page.screenshot(path=output / f'{name}.jpg')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for key in ('local', 'terrain', 'matinkyla', 'kivenlahti', 'output'):
        parser.add_argument('--' + key, type=Path, required=True)
    parser.add_argument('--keys', action='store_true', help='use W and S for the live street crossings')
    parser.add_argument('--doors', default='ABCDE')
    parser.add_argument('--hz', type=int, nargs='+', choices=(15, 60), default=[15, 60])
    args = parser.parse_args()
    args.output.mkdir(parents=True, exist_ok=True)
    errors = []
    with western_city(args.local, args.matinkyla, args.kivenlahti, terrain=args.terrain) as url, chromium() as browser:
        page = browser.new_page(viewport={'width': 960, 'height': 540})
        page.on('pageerror', lambda error: errors.append(str(error)))
        replay(page, url, args)
        interiors(page, url, args.output)
        for direction in (0, 1):
            launch(page, url, 'drive', direction)
            page.screenshot(path=args.output / f'cab-{direction}.jpg')
    if errors:
        raise AssertionError(errors)


if __name__ == '__main__':
    main()
