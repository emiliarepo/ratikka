"""Mobile captures and desk interaction on a private loopback preview."""
import argparse
import json

from browser import ROOT, serve, hardware, sync_playwright

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("engine", choices=["chromium", "webkit"])
parser.add_argument("mode", choices=["controls", "motion", "reduced", "baseline"])
parser.add_argument("routes", nargs="+", choices=["12-0","12-1","11-0","11-1","13-0","13-1"])
args = parser.parse_args()
engine = args.engine
version = "original" if args.mode == "baseline" else "web"
out = ROOT / ".local" / "captures" / "puhelin" / version
out.mkdir(exist_ok=True, parents=True)
sizes = [(420,912),(912,420),(320,568),(568,320),(820,1180),(1180,820)]

with serve(ROOT/version) as url,sync_playwright() as pw:
    browser=getattr(pw,engine).launch(**(dict(channel='chromium',args=['--enable-gpu','--use-angle=metal']) if engine=='chromium' else {}))
    key=args.routes[0]
    p=browser.new_page(viewport=dict(width=420,height=912),is_mobile=True,has_touch=True,device_scale_factor=3)
    errors=[]
    p.on('pageerror',lambda e: errors.append(str(e)))
    print(hardware(p))
    p.goto(url+'/?qa')
    p.wait_for_function('window.ratikka && document.querySelector("#load").hidden')
    def js(code):
        return p.evaluate('async()=>{const a=ratikka,s=a.stage,g=a.game,key="'+key+'";'+code+'}')
    def shot(name):
        p.wait_for_selector('#load',state='hidden');p.wait_for_timeout(360)
        p.screenshot(path=out/f'{engine}-{key}-{name}.png',scale='css')
    if args.mode=="controls":
        js("await a.start({mode:'drive',key,time:63120,s:0})")
        p.set_default_timeout(5000)
        def tap(selector):
            p.locator(selector).tap()
        shot('start')
        for w,h in sizes:
            p.set_viewport_size(dict(width=w,height=h))
            p.wait_for_timeout(100)
            shot(f'cab-{w}')
            assert js("""return [...document.querySelectorAll('#hud-tools button,#touch button,#touch-doors')]
              .filter(b=>b.getClientRects().length).every(b=>b.offsetWidth>=44&&b.offsetHeight>=44)""")
            coords=js("""const T=await import('three'),{instruments}=await import('./vehicles/desk/parts.js')
              const section=s.fleet.player.sections[0],parts=instruments(section)
              const body=section.group.children.find(o=>o.children.some(m=>m.name==='paint'))
              const ray=new T.Raycaster(),out=[]
              for(const part of parts.parts){
                if(part.action!=='doors')continue
                const v=part.bounds.getCenter(new T.Vector3()).applyMatrix4(body.matrixWorld).project(s.camera)
                ray.setFromCamera(v,s.camera)
                const x=(v.x+1)*innerWidth/2,y=(1-v.y)*innerHeight/2
                if(parts.pick(ray.ray)===part&&document.elementFromPoint(x,y)?.id==='world')out.push([x,y])
              }
              return out""")
            assert coords,(w,coords)
            p.touchscreen.tap(*coords[0])
            p.wait_for_function('ratikka.game.train.open')
            tap('#touch-doors')
            p.wait_for_function('!ratikka.game.train.open')
            print('desk',w,coords)
            tap('#hud-tools [data-do=trip]')
            shot(f'map-{w}')
            # A spot on the map opens beside or under it, and Close returns to the trip.
            p.evaluate("ratikka.pages.map.focus(ratikka.game.pose.x+60,ratikka.game.pose.z+60,300)")
            p.wait_for_timeout(300)
            x,y=js("""const p=document.querySelector('#page').getBoundingClientRect(),m=document.querySelector('#atlas').getBoundingClientRect()
              const beside=p.width<innerWidth*.8
              return [((beside?p.right:0)+m.right)/2,beside?(m.top+m.bottom)/2:(m.top+p.top)/2]""")
            p.touchscreen.tap(x,y)
            shot(f'pin-{w}')
            assert js("""const b=document.querySelector('#page.spot #heading'),r=b?.getBoundingClientRect()
              return r&&r.bottom<=innerHeight&&r.top>0""")
            tap('#page [data-do=close]')
            tap('#hud-tools [data-do=pause]')
            tap('[data-do=bird]')
            shot(f'bird-{w}')
            tap('#bird [data-do=cruise]')
            assert js('return s.lens.bird.help.hidden&&s.lens.bird.cruise')
            tap('#bird [data-do=guide]')
            assert js('return !s.lens.bird.help.hidden')
            tap('#altitude [data-hold=up]')
            assert js('return s.lens.bird.help.hidden')
            shot(f'flight-{w}')
            tap('#bird [data-do=bird]')
            p.wait_for_function('!ratikka.stage.lens.bird')
            print(w,errors)
        p.set_viewport_size(dict(width=420,height=912))
        for action in ['power','brake']:
            r=p.locator(f'#pedals [data-hold={action}]').bounding_box()
            p.mouse.move(r['x']+20,r['y']+20)
            p.mouse.down()
            p.wait_for_function(f'ratikka.input.axes.{action}===1')
            p.wait_for_timeout(700)
            print(action,js('return [g.train.s,g.train.speed,g.train.brake]'))
            p.mouse.up()
            p.wait_for_function(f'ratikka.input.axes.{action}===0')
        tap('#hud-tools [data-do=camera]')
        p.wait_for_function("ratikka.game.view==='saloon'")
    elif args.mode=="reduced":
        js("""const frame=a.frame.bind(a)
          window.ticks=[]
          a.frame=t=>{
            if(t-a.last<66)requestAnimationFrame(n=>a.frame(n))
            else {ticks.push(t);frame(t)}
          }""")
        for key in args.routes:
            js("await a.start({mode:'drive',key,time:63120,s:35,manual:{speed:5,holding:false}})")
            p.wait_for_selector('#load',state='hidden')
            for w,h in sizes[:2]:
                p.set_viewport_size(dict(width=w,height=h))
                data=js("""const start=g.train.s
                  ticks.length=0
                  await new Promise(r=>setTimeout(r,1400))
                  return {start,end:g.train.s,ticks,width:innerWidth,view:g.view}""")
                assert data['end']>data['start'] and 5<len(data['ticks'])<=23,data
                print(key,w,len(data['ticks']),data['end']-data['start'])
                shot(f'reduced-{w}')
    elif args.mode=="motion":
        for key in args.routes:
            frames=sizes if key.startswith('12') else sizes[:2]
            js("await a.start({mode:'drive',key,time:63120,s:key.startsWith('13')?330:35,manual:{speed:5,holding:false}})")
            p.wait_for_selector('#load',state='hidden')
            for w,h in frames:
                p.set_viewport_size(dict(width=w,height=h))
                p.wait_for_timeout(450)
                data=js("""const times=[],t=g.train,start=t.s
                await new Promise(resolve=>requestAnimationFrame(function tick(now){
                  times.push(now)
                  if(now-times[0]<1800)requestAnimationFrame(tick)
                  else resolve()
                }))
                return {key,start,end:t.s,speed:t.speed,width:innerWidth,height:innerHeight,times,
                  view:g.view,fov:s.camera.fov,touch:a.settings.touch,buttons:[...document.querySelectorAll('#hud-tools button,#touch button')].map(b=>[b.offsetWidth,b.offsetHeight])}""")
                assert data['end']>data['start'] and data['view']=='cab' and data['touch'],data
                intervals=sorted(b-a for a,b in zip(data['times'],data['times'][1:]))
                data.update(fps=round(1000*len(intervals)/sum(intervals),1),p95=round(intervals[int(len(intervals)*.95)],2),worst=round(max(intervals),2))
                print(engine,key,w,data['fps'],data['p95'],data['worst'],data['speed'],errors)
                (out/f'{engine}-{key}-{w}.json').write_text(json.dumps(data))
                shot(f'moving-{w}')
            js("""const run=s.table.runs[key][0].find(r=>r.next&&r.start>42000)
            await a.start({key,mode:'ride',time:run.start+12,rideId:run.uid,offset:0,view:'saloon'})""")
            print(js('return [g.view,g.seat,s.fleet.player.seats[g.seat]]'))
            for w,h in frames:
                p.set_viewport_size(dict(width=w,height=h))
                shot(f'ride-{w}')
            assert not errors,errors
    else:
        def capture_all(name):
            for w,h in sizes:
                p.set_viewport_size(dict(width=w,height=h))
                shot(f'{name}-{w}')
        js("await a.start({mode:'drive',key,time:63120,s:0})")
        capture_all('cab')
        js("a.action('bird')")
        shot('bird')
        js("a.action('bird');a.action('trip')")
        capture_all('map')
        js("""a.back();const run=s.table.runs[key][0].find(r=>r.next&&r.start>42000)
        await a.start({key,mode:'ride',time:run.start+12,rideId:run.uid,offset:0,view:'saloon'})""")
        print(js('return [g.view,g.seat,s.fleet.player.seats[g.seat]]'))
        capture_all('ride')
    browser.close()
    assert not errors,errors
