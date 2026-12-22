"""Real, controlled WebGL snapshots of the same journeys before and after lens changes."""
from browser import ROOT, OUT, chromium, serve, hardware
from argparse import ArgumentParser
import json
from math import dist


def exercise(browser, url, label, keys):
    out = OUT / 'ikkuna' / label
    out.mkdir(parents=True, exist_ok=True)
    page = browser.new_page(viewport={'width': 960, 'height': 600})
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.add_init_script("""localStorage.setItem('ratikka.v1.preferences',
        JSON.stringify({muted:true,quality:1,weather:'clouds',season:'summer',fov:66,reduced:false}))""")
    if label=='before':
        baseline = (ROOT / '.local' / 'original-lens.js').read_text()
        page.route('**/scene/lens.js', lambda route: route.fulfill(body=baseline,content_type='text/javascript'))
    page.goto(url + '/?qa')
    page.wait_for_function('window.__ratikkaSmoke')
    print(hardware(page), page.evaluate('window.__ratikkaSmoke'), flush=True)
    assert page.evaluate('window.__ratikkaSmoke.startsWith("PASS")'), errors
    page.evaluate("""async()=>{
      window.a=ratikka; window.s=a.stage; window.g=a.game
      a.frame=()=>{}
      window.T=await import('three')
      window.cam=s.camera
      window.car=()=>s.fleet.player
      window.pose=()=>({seat:g.seat,stock:g.stock,number:g.number,s:g.train.s,
        position:cam.position.toArray(),forward:cam.getWorldDirection(new T.Vector3()).toArray()})
    }""")
    data = {}
    def shot(name):
        page.wait_for_timeout(80)
        page.locator('#world').screenshot(path=out / (name + '.png'))
        assert page.evaluate('!s.gl.isContextLost()&&!s.gl.getError()&&!s.city.failed.size')
        assert not errors, errors
        data[name] = page.evaluate('pose()')
        print(name, data[name],flush=True)

    for key in keys:
        page.evaluate("""async key=>{
          const stock=key.startsWith('12')?'x54':'valmet'
          const run=s.table.runs[key][0].find(r=>r.next&&r.start>42000&&!r.flip)
            ??s.table.runs[key][0].find(r=>r.next&&r.start>42000)
          window.startOpts={mode:'ride',queue:[],key,stock,time:run.start-12,rideId:run.uid,offset:0}
          await a.start(startOpts)
          if(!g.seated||g.stock!==stock)throw Error('wrong service')
          g.paused=true
          s.frame(0,{})
        }""",key)
        page.wait_for_selector('#load',state='hidden')
        shot(key+'-default')
        data[key+'-rays'] = page.evaluate('''()=>{
          const ray = new T.Raycaster(), samples=[]
          const saved=g.seat
          for(const [i,p] of g.interior.seats.entries()){
            if(p.fold||(Math.abs(p.x)<.7&&i>2))continue
            g.seat=i
            s.lens.update(g,s.fleet,0,{...a.settings,reduced:true},{})
            let count=0,center=''
            for(let j=-4;j<=4;j++){
              ray.setFromCamera(new T.Vector2(j*.1,0),cam)
              ray.far=1.5
              const hits=ray.intersectObject(car().sections[p.section].group,true)
              const hit=hits.find(h=>h.object.name!=='glass')?.object.name
              const clear=hits.some(h=>h.object.name==='glass')&&!hit
              if(clear)count++
              if(!j)center=clear?'glass':hit??'miss'
            }
            samples.push([i,center,count])
          }
          g.seat=saved
          s.lens.update(g,s.fleet,0,{...a.settings,reduced:true},{})
          return samples
        }''')
        print(key,data[key+'-rays'],flush=True)
        if key.endswith('0'):
            for seat in ([0,1,2,3,7,11,15,16,17,18,19,23,32,35,67] if key.startswith('12') else [0,2,3,5,6,8,18,23,30,39,45,48]):
                page.evaluate('i=>{g.seat=i;s.lens.reset();a.settings.reduced=true;s.frame(0,{});a.settings.reduced=false}',seat)
                shot(f'{key}-seat{seat}')
        if label!='before':
            assert all(hit=='glass' for _,hit,_ in data[key+'-rays'])
        page.evaluate("""()=>{
          window.tick=(dt,input={})=>{
            g.advance(dt,input)
            if(!g.walking)car().pose(g.train.s,g.train,s.ctx)
            s.lens.update(g,s.fleet,dt,a.settings,{})
          }
          window.render=()=>{g.paused=true;s.frame(0,{});g.paused=false}
          window.frames=(n,hz,input)=>{for(let i=0;i<n;i++)tick(1/hz,input)}
          window.check=(ok,why)=>{if(!ok)throw Error(why)}
          window.startDoor=()=>{
            g.start({...startOpts,view:'aisle'})
            const d=g.interior.portals(g.route,g.train)[0]
            g.rider=g.interior.aisle(d.z+(d.entryOffset??0),d.side*Math.PI/2,-.08,d.side*.98)
            s.lens.reset()
            tick(0)
            window.door=d
          }
          window.curve=()=>{
            const run=s.table.byId.get(startOpts.rideId)
            let best=-1,choice
            for(let t=run.start+6;t<run.start+160;t+=.5){
              const {s:dist,speed}=s.table.charts[g.key].sample(run,t)
              const k=Math.abs(g.route.pose(dist).curvature)
              if(speed>2&&k>best){best=k;choice={...startOpts,time:t,s:dist}}
            }
            return choice
          }
          window.change=()=>{
            const seat=g.interior.seats.findIndex((p,i)=>p.section===1&&Math.abs(p.x)>.7&&!p.fold&&!g.interior.occupied(g.number,i))
            check(seat>=0,'no free window')
            g.seat=seat
            s.lens.choose(g,'saloon')
            return seat
          }
        }""")
        for hz in (15,60):
            for reduced in (False,True):
                name=f'{key}-{hz}'+('-reduced' if reduced else '')
                data[name+'-door']=page.evaluate("""([hz,reduced])=>{
                  a.settings.reduced=reduced
                  startDoor()
                  const trace=[]
                  const step=input=>{
                    const was=g.walking
                    tick(1/hz,input)
                    if(was!==g.walking)a.transition()
                    const {out,along}=door.project(cam.position)
                    if(out>1&&out<1.38)check(Math.abs(along)<door.width/2-.14,'jamb')
                    trace.push([out,along,cam.position.y])
                  }
                  for(let i=0;i<hz&&!g.walking;i++)step({forward:1})
                  check(g.walking,'exit')
                  for(let i=0;i<hz;i++)step({})
                  const split=trace.length
                  for(let i=0;i<hz*2&&!g.standing;i++)step({forward:-1})
                  check(g.standing,'reboard')
                  for(let i=0;i<hz;i++)step({})
                  return {trace,split,door:door.z}
                }""",[hz,reduced])
                if label!='before' and not reduced:
                    door=data[name+'-door']
                    for rows in (door['trace'][:door['split']],door['trace'][door['split']:]):
                        assert any(1.03<r[0]<1.36 for r in rows), (name,rows)
        page.evaluate("""()=>{
          a.settings.reduced=false
          startDoor()
          render()
        }""")
        shot(key+'-inside')
        page.evaluate("""()=>{
          check(g.alight(true),'no landing')
          a.transition()
          frames(3,15)
          render()
        }""")
        shot(key+'-threshold')
        page.evaluate('()=>{frames(5,15);render()}')
        shot(key+'-outside')
        page.evaluate('''()=>{
          startDoor()
          g.rider.bearing-=.92
          g.rider.pitch=-.62
          tick(0)
          check(g.alight(true),'no landing')
          a.transition()
          frames(7,60)
          render()
        }''')
        shot(key+'-sill60')
        page.evaluate("""async()=>{
          window.turn=curve()
          check(turn,'missing curve')
          await a.start(turn)
          g.paused=true
          s.frame(0,{})
        }""")
        page.wait_for_selector('#load',state='hidden')
        shot(key+'-curve')
        # Keep road traffic from accumulating at the crossing during repeated
        # timetable seeks. The same chosen duty moves in every replay.
        page.evaluate('()=>{window.roads=g.roads;g.roads=undefined}')
        for hz in (15,60):
            for reduced in (False,True):
                name=f'{key}-{hz}'+('-reduced' if reduced else '')
                data[name+'-moving']=page.evaluate("""([hz,reduced])=>{
                  a.settings.reduced=reduced
                  g.start(turn)
                  s.lens.reset()
                  tick(0)
                  const initial=pose(),startSpeed=g.train.speed,curvature=g.route.pose(g.train.s).curvature
                  check(startSpeed>0,'not on moving service')
                  const saved=g.save()
                  g.stand()
                  a.transition()
                  const trace=[]
                  const sample=()=>{
                    tick(1/hz)
                    const q=pose()
                    check(q.position.every(Number.isFinite),'invalid eye')
                    trace.push(q.position)
                  }
                  for(let i=0;i<hz;i++)sample()
                  const standing=pose()
                  const seat=change()
                  for(let i=0;i<6*hz;i++)sample()
                  check(g.seated&&g.seat===seat,'seat changed')
                  const selected=pose()
                  check(selected.s>initial.s+1,'stalled replay '+initial.s+' '+selected.s)
                  const reload=JSON.parse(JSON.stringify(g.save()))
                  g.start(reload)
                  s.lens.reset()
                  tick(0)
                  const restored=pose()
                  check(g.seat===seat&&JSON.stringify(g.rider)===JSON.stringify(reload.rider),'restore')
                  check(new T.Vector3(...selected.position).distanceTo(cam.position)<.004,'restore pose')
                  g.start(saved)
                  tick(0)
                  check(g.seat===initial.seat,'previous seat lost')
                  return {startSpeed,curvature,initial,standing,selected,restored,trace}
                }""",[hz,reduced])
        page.evaluate("""()=>{
          a.settings.reduced=false
          g.start(turn);s.lens.reset();tick(0)
          g.stand();a.transition()
          frames(4,15);render()
        }""")
        shot(key+'-rise')
        page.evaluate('()=>{frames(11,15);render()}')
        shot(key+'-standing')
        page.evaluate('()=>{change();frames(24,15);render()}')
        shot(key+'-changing')
        page.evaluate('()=>{frames(66,15);render()}')
        shot(key+'-selected')
        page.evaluate('''()=>{
          g.start(turn);s.lens.reset();tick(0)
          g.stand();a.transition()
          frames(16,60);render()
        }''')
        shot(key+'-rise60')
        page.evaluate('''()=>{
          frames(44,60)
          change()
          frames(96,60);render()
        }''')
        shot(key+'-changing60')
        page.evaluate('''()=>{
          a.settings.reduced=true
          g.stand();a.transition();frames(1,60);render()
        }''')
        shot(key+'-reduced60')
        page.evaluate('''()=>{
          a.settings.reduced=false
          const p=g.interior.seats[g.seat]
          g.rider.bearing=Math.sign(p.x)*Math.PI/2
          g.rider.pitch=-.9
          tick(0)
          s.lens.choose(g,'saloon');frames(8,15);render()
        }''')
        shot(key+'-sit')
        page.evaluate('()=>{g.roads=roads}')
        for suffix in ('','-reduced'):
            lo,hi=(data[f'{key}-{hz}{suffix}-moving']['trace'] for hz in (15,60))
            drift=max(dist(a,b) for a,b in zip(lo,hi[3::4],strict=True))
            data[key+suffix+'-maxDrift']=drift
            assert drift<.004, (key,suffix,drift)
        (out/'poses.json').write_text(json.dumps(data,indent=2))

    page.close()


if __name__ == '__main__':
    parser = ArgumentParser()
    parser.add_argument('label')
    parser.add_argument('keys', nargs='*', default=['12-0','12-1','13-0','13-1'])
    args = parser.parse_args()
    with serve(ROOT / 'web') as url, chromium() as browser:
        exercise(browser, url, args.label, args.keys)
