"""Replay a street approach, ride a moving belt, walk to a train and return."""
from argparse import ArgumentParser
from pathlib import Path
from browser import ROOT, OUT, chromium, serve
from fleet_menu import ready

def check(browser, url, args):
    folder=args.out
    folder.mkdir(exist_ok=True,parents=True)
    page=browser.new_page(viewport=dict(width=960,height=540))
    errors=[]
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(url+'/?qa', wait_until='domcontentloaded')
    ready(page)
    page.wait_for_function('!!ratikka.subway')
    count=page.evaluate('ratikka.subway.points.length')
    page.evaluate("""hz=>{
       const a=ratikka,c=a.subway
       const step=c.frame.bind(c)
       c.frame=()=>{}
       window.drawWalk=()=>step(performance.now()+300000,0)
       window.stepWalk=(end,render=true)=>{
         const w=a.metro,draw=w.render,hall=c.hall.draw
         let ticks=0,limit=240*hz
         try{
           w.render=c.hall.draw=()=>{}
           while(a.metro&&ticks++<limit){
             const j=a.metro.journey,k=j.access
             if(end==='return'&&k||end!=='return'&&(!k||k.reached))break
             // Branch doors turn through a real junction. Steer at the
             // centreline; never overwrite the walker's position here.
             const hall=k?.route.hall
             if(hall&&!k.inSideCorridor&&k.s>hall.start&&k.s<hall.end){
               const leg=k.inbound?'in':'out'
               window.visited[leg]=hall.stationId
             }
             const link=k?.route.keila?.link
             const h=link??k?.route.harbour
             if(h&&h.b===window.requestedDoor&&!k.inSideCorridor&&window.turned!==k){
               // Approach the centre of the inbound lane (+0.90 m)
               // from either side. The other belt carries riders up.
               const inbound=k.inbound&&(link?(k.offset-.9)*link.sign<=0:k.offset<=.08)
               const outbound=!k.inbound&&k.s<=h.gateS+.04
               if(inbound||outbound){
                 j.person.bearing=k.route.sample(h.gateS).bearing+(outbound?(link?.sign??1)*Math.PI/2:0)
                 window.turned=k
               }
             }
             if(end==='ride'&&!k.inSideCorridor&&k.route.sample(k.s).carry&&k.s>4)break
             if(end==='landing'&&k.remaining<=4)break
             if(end==='threshold'&&k.remaining<1.6)break
             step(performance.now()+ticks*1000/hz,1/hz)
           }
         }finally{w.render=draw;c.hall.draw=hall}
         // Capture the handoff before the next requestAnimationFrame can
         // move the street walker while the W key is still held.
         if(!a.metro)window.arrival={...a.game.walker}
         if(a.metro&&render)step(performance.now()+300000,0)
         const j=a.metro?.journey,k=j?.access
         return [ticks,!!k,k?.s,k?.remaining,j?.exitDistance(),j?.station.fi]
       }
    }""",args.hz)
    for i in args.indices or range(count):
        def snap(tag):
            if args.frames:
                page.screenshot(path=folder/f'{i}-{tag}.png')
        page.evaluate("""async i=>{
           window.arrival=null
           const a=ratikka,e=a.subway.points[i]
           window.requestedDoor=e.entrance
           window.visited={}
           window.turned=null
           await a.start({mode:'walk',key:e.key,time:43200,
              point:{...e,x:e.x+2*Math.sin(e.bearing),z:e.z-2*Math.cos(e.bearing),bearing:e.bearing+Math.PI}})
        }""",i)
        page.wait_for_function('ratikka.playing&&ratikka.game.walking&&!ratikka.loading')
        page.wait_for_function("document.getElementById('load').hidden")
        page.wait_for_function('ratikka.subway.pickup?.entrance===window.requestedDoor',timeout=4000)
        snap('1-door')
        page.keyboard.down('w')
        page.wait_for_function('!!ratikka.metro?.journey.access',timeout=6500)
        page.evaluate("""()=>{
          const a=ratikka,w=a.metro,j=w.journey
          const k=j.access
          if(!k.inbound||k.entrance!==window.requestedDoor||k.route.station.id!==j.station.id)
            throw Error('wrong walk-in link '+window.requestedDoor)
          j.advance(.6,{forward:1})
          window.drawWalk()
        }""")
        snap('2-vestibule')
        belt=page.evaluate("window.stepWalk('ride')")
        assert belt[1] and belt[0]<args.hz*240,(i,belt)
        page.keyboard.up('w')
        delta=page.evaluate("""()=>{
            const a=ratikka,w=a.metro,j=w.journey,k=j.access,s=k.s
            j.advance(2,{})
            window.drawWalk()
            return k.s-s
        }""")
        assert .65<delta<1.6,(i,delta,belt)
        snap('3-belt')
        page.keyboard.down('w')
        # The old decorative stair bank filled the opening at four metres.
        # Read the middle of the live frame while the context still has it.
        opening=page.evaluate("""()=>{
          const [,inside,,,,name]=window.stepWalk('landing')
          const {gl,display}=ratikka.stage
          const pixels=new Uint8Array(64*40*4)
          gl.readPixels(gl.drawingBufferWidth/2-32,gl.drawingBufferHeight/2-20,
                        64,40,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
          let dark=0
          for(let k=0;k<pixels.length;k+=4)
            if(Math.max(pixels[k],pixels[k+1],pixels[k+2])<45)dark++
          return [inside,name,dark/(64*40),display.clippingPlanes.length]
        }""")
        assert opening[0] and opening[2]<.95 and opening[3]==0,(i,opening)
        snap('4-landing')
        page.evaluate("window.stepWalk('threshold')")
        snap('4-opening')
        station=page.evaluate("window.stepWalk('platform')")
        assert not station[1] and station[4]<.14,(i,station)
        page.keyboard.up('w')
        reached=page.evaluate('''i=>{
          const j=ratikka.metro.journey,e=ratikka.subway.points[i]
          const [x,y,z]=j.station.entrances.find(d=>d.id===e.entrance).landing
          return e.station===j.station.id&&window.visited.in===e.station&&
            Math.hypot(j.person.x-x,j.person.y-y,j.person.z-z)<.14
        }''',i)
        assert reached,(i,'wrong inbound hall or deck')
        snap('5-platform')
        page.evaluate("""()=>{
            const a=ratikka,j=a.metro.journey
            j.advance(.45,{forward:1})
            j.advance(.25,{})
            j.person.bearing+=Math.PI
        }""")
        page.keyboard.down('w')
        back=page.evaluate("window.stepWalk('return')")
        assert back[1] and back[0]<args.hz*5,(i,station,back)
        page.evaluate("window.stepWalk('threshold')")
        if page.evaluate("window.requestedDoor==='n1369465775'"):
            label=page.text_content('#metro-route')
            assert label.startswith('Via B · '),label
        correct=page.evaluate('''i=>{
          const k=ratikka.metro.journey.access,e=ratikka.subway.points[i]
          return !k.inbound&&window.visited.out===e.station&&k.exitEntrance===e.entrance&&k.exitLabel===e.label
        }''',i)
        assert correct,(i,'wrong outbound hall, street key or label')
        snap('6-return')
        page.evaluate("window.stepWalk('street')")
        page.keyboard.up('w')
        page.wait_for_function("""()=>{
          if(ratikka.metro)window.stepWalk('street',false)
          return !ratikka.metro&&ratikka.playing&&ratikka.game.walking
        }""",timeout=12000)
        drift=page.evaluate("""i=>{
          const a=ratikka,p=window.arrival,e=a.subway.points[i]
          return Math.hypot(p.x-e.x,p.y-e.y,p.z-e.z)
        }""",i)
        snap('7-street')
        print(i,station[5],round(delta,3),round(drift,3),flush=True)
        assert drift<.02 and not errors,(i,drift,errors)
    page.close()

if __name__=='__main__':
    parser=ArgumentParser()
    parser.add_argument('--web',type=Path,default=ROOT/'web')
    parser.add_argument('--out',type=Path,default=OUT/'passage-check')
    parser.add_argument('--hz',type=int,choices=(15,60),default=15)
    parser.add_argument('--frames',action='store_true')
    parser.add_argument('indices',nargs='*',type=int)
    args=parser.parse_args()
    with serve(args.web.resolve()) as url, chromium() as client:
        check(client,url,args)
