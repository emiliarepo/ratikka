"""Capture the current game without touching the standalone film takes."""
from pathlib import Path
import argparse
import base64
import json
from cut import OUT, ROOT, FPS, source

metro=source('metro')
camera=metro.sys.modules['shoot']
# The two platform walk cuts skip travel time. The player moves at normal speed.
durations=dict(square=3.4,stairs=3.8,belt=4,hall=3.1,friends=2.7,headlights=4,
               orange=2,board=3.3,seated=2.6,cab=3,university=2.5,window=2.5,
               curve=1.8,sornainen=2.4,call=4,sun=9.6,glass=2.2,arrival=3.2,city=5)
walks=('stairs','belt','hall')
source_shots={s['name']:s for s in camera.shots}
shots=[]
for name,seconds in durations.items():
    shot=dict(source_shots.get(name,{}),name=name,seconds=seconds,frames=round(seconds*FPS))
    if name in walks:
        shot['view']='street'
        shot['walk']=True
    if name=='headlights':
        shot['offset']=-13.6
    if name=='friends':
        shot['dolly']=[-1.6,0,-.17]
    shots.append(shot)


def save(dest,index,data):
    name=dest/f'{index:04}.jpg'
    name.write_bytes(base64.b64decode(data))


def entrance(page,folder,proof):
    page.evaluate("""async ()=>{
      const a=ratikka,s=a.stage,c=a.subway
      const e=c.points.find(p=>p.entrance==='n189437356')
      Object.assign(a.settings,{quality:2,season:'summer',weather:'clear',muted:true,
        fov:68,resolution:1,shadows:true,optics:true,reflections:true,reduced:false})
      await a.start({mode:'walk',key:e.key,time:43200,
        point:{...e,x:e.x+4.35*Math.sin(e.bearing),z:e.z-4.35*Math.cos(e.bearing),bearing:e.bearing+Math.PI}})
      a.loading=true
      s.display.setPixelRatio(1)
      const dt=1/30
      let entered=false
      a.input.sample=()=>({forward:1})
      window.approach=()=>{
        if(!a.metro){s.frame(dt,{forward:1});c.surface()}
        else c.frame(performance.now(),dt)
        a.loading=true
        const w=a.metro?.journey.access
        if(w)entered=true
        if(s.gl.getError()||s.city.failed.size||s.gl.isContextLost())throw Error('walk render')
        return [s.display.domElement.toDataURL('image/jpeg',.98).split(',')[1],w?.s,w?.remaining,entered]
      }
      window.seekWalk=leg=>{
        const j=a.metro.journey,k=j.access
        if(!k)throw Error('No passage at '+leg)
        const limit=leg==='belt'?k.route.flights[0].s+3.1:k.route.length-5.9
        while(k.s<limit&&!k.reached)j.advance(dt,{forward:1})
        if(leg==='belt')j.person.pitch-=.14
        if(leg==='belt'&&!k.route.sample(k.s).carry)throw Error('belt missing')
        return [k.s,k.remaining,k.route.flights]
      }
    }""")
    for name in walks:
        dest=folder/name
        dest.mkdir(exist_ok=True,parents=True)
        if name!='stairs':
            print(name,page.evaluate('leg=>seekWalk(leg)',name),flush=True)
        frames=round(durations[name]*FPS)
        keep={round(i*(frames-1)/max(1,proof-1)):i for i in range(proof or 0)}
        for i in range(frames):
            data,s,remaining,entered=page.evaluate('approach()')
            if not proof or i in keep:
                save(dest,keep.get(i,i),data)
        assert entered and (remaining is None)==(name=='hall'),(name,s,remaining)
        print(name,'end',s,remaining,flush=True)
        (dest/'sound.json').write_text('[]')
    assert page.evaluate('ratikka.metro.journey.station.fi')=='Rautatientori'


def capture(args):
    chosen=[s for s in shots if not args.names or s['name'] in args.names]
    assert chosen and not set(args.names)-set(durations)
    folder=OUT/('proof' if args.proof else 'frames')
    width=704 if args.proof else 1920
    with camera.serve(args.web.resolve()) as url, camera.chromium() as browser:
        def newpage():
            p=browser.new_page(viewport=dict(width=width,height=width*9//16))
            p.on('pageerror',lambda e: errors.append(str(e)))
            p.add_init_script("localStorage.setItem('ratikka.v1.preferences',JSON.stringify({quality:2,muted:true}))")
            p.goto(url+'/?qa',wait_until='domcontentloaded')
            p.wait_for_function('window.__ratikkaSmoke',timeout=90000)
            assert p.evaluate('window.__ratikkaSmoke').startswith('PASS'),errors
            return p
        errors=[]
        if any(s['name'] in walks for s in chosen):
            p=newpage()
            entrance(p,folder,args.proof)
            p.close()
        rest=[s for s in chosen if s['name'] not in walks]
        if rest:
            p=newpage()
            p.evaluate((ROOT/'media/film/camera.js').read_text())
            p.route('**/live.mjs',lambda r:r.fulfill(path=OUT/'media/film/metro/live.mjs',content_type='text/javascript'))
            p.evaluate("async()=>{window.live=await (await import('/live.mjs')).setup()}")
            for sh in sorted(rest,key=lambda s:s['view']!='street'):
                dest=folder/sh['name']
                dest.mkdir(exist_ok=True,parents=True)
                street=sh['view']=='street'
                setup='sh=>director.start({...sh,view:"exterior",fullRaster:true})' if street else 'sh=>live.start(sh)'
                print(sh['name'],p.evaluate(setup,sh),flush=True)
                p.wait_for_timeout(250)
                n=sh['frames']
                samples=args.proof or n
                for i in range(samples):
                    frame=round(i*(n-1)/max(1,samples-1))
                    data=(p.evaluate('u=>director.render(u,1/30)',frame/(n-1)) if street
                          else p.evaluate('i=>live.render(i)',frame))
                    save(dest,i,data)
                audio=[] if street else p.evaluate('live.audio')
                (dest/'sound.json').write_text(json.dumps(audio))
                assert not errors,errors
        assert not errors,errors
        if args.proof:
            camera.contact(folder,chosen,args.proof)


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--web',type=Path,default=ROOT/'web')
    parser.add_argument('--proof',type=int)
    parser.add_argument('names',nargs='*')
    capture(parser.parse_args())
