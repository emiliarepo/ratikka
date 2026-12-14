"""Fixed low-quality WebGL views of a full passenger exchange."""
from browser import ROOT, OUT, serve, chromium, hardware
import sys
import base64

tree = sys.argv[1] if len(sys.argv)>1 else 'web'
out = OUT/tree
out.mkdir(parents=True,exist_ok=True)
with serve(ROOT/tree) as server, chromium() as browser:
    p=browser.new_page(viewport=dict(width=1080,height=640))
    errors=[]
    p.on('pageerror',lambda e: errors.append(str(e)))
    p.goto(server+'/?qa',timeout=120000)
    p.wait_for_function('window.__ratikkaSmoke',timeout=120000)
    print(hardware(p),flush=True)
    assert p.evaluate('window.__ratikkaSmoke').startswith('PASS'), errors
    p.evaluate("""()=>{
      const a=window.ratikka,s=window.s=a.stage,g=window.g=a.game
      a.loading=true;a.settings.quality=0;s.resize()
      window.start=async ([key,code])=>{
        const r=s.routes[key],index=r.stops.findIndex(v=>v.code===code),d=r.stops[index]
        s.lens.free=null
        await s.prepare({mode:'drive',key,index,time:30600})
        s.frame(0,{})
        window.shot=(view,secs)=>{
          for(let i=0;i<Math.round(secs*15);i++){
            g.advance(1/15,{})
            s.life.update(g,s.ctx,s.camera,s.forward)
          }
          const inside=view==='inside',side=d.side
          const at=inside?7.51:6.9
          const p=r.pose(d.s+at,side*(inside?0:3.34)),q=r.pose(d.s+9.87,side*(inside?.74:1.75))
          s.lens.free=view==='cab'?null:{x:p.x,y:p.y+1.93,z:p.z,yaw:Math.atan2(p.x-q.x,p.z-q.z),pitch:-.235,fov:inside?68:59}
          s.frame(0,{})
          return [s.display.domElement.toDataURL().split(',')[1],s.display.info.render.calls,s.life.detail,
            s.life.people.filter(a=>a.aboard).map(a=>a.id),s.life.life.group.children.filter(m=>m.visible&&m.isInstancedMesh).length,s.gl.getError(),s.city.failed.size]
        }
      }
    }""")
    for key,code in [('12-0','H0342'),('13-0','H0870')]:
        p.evaluate('start',[key,code])
        p.evaluate('g.train.toggleDoors()')
        for view,t in [('cab',0),('street',2.8),('inside',0),('street',1.8),('inside',0),('street',2.0),('inside',0),('inside',1.4),('inside',2.4)]:
            data,*row=p.evaluate('([v,t])=>shot(v,t)',[view,t])
            name=f'{code}-{view}-{round(p.evaluate("g.clock")-30600,2)}'
            (out/(name+'.png')).write_bytes(base64.b64decode(data))
            print(name,row,flush=True)
            assert row[-2:]==[0,0]
    print(p.evaluate("""async()=>{
      await start(['12-0','H0342'])
      shot('inside',0)
      const ms=[]
      g.train.toggleDoors()
      for(let j=0;j<60;j++){
        const start=performance.now()
        for(let i=0;i<10;i++){g.advance(1/60,{});s.life.update(g,s.ctx,s.camera,s.forward)}
        ms.push((performance.now()-start)/10)
      }
      ms.sort((a,b)=>a-b)
      return [s.life.people.length,ms[29],ms[56]]
    }"""))
    for key,index,hz in [('12-0',5,15),('13-0',0,60)]:
        row=p.evaluate("""async ([key,index,hz])=>{
          const run=g.table.runs[key][0].find(r=>r.start>30000&&r.start<31200)
          const time=run.arrive[index]
          await s.prepare({mode:'ride',key,index,time,rideId:run.uid,offset:0,view:'aisle'})
          const r=s.routes[key],d=r.stops[index],p=r.pose(d.s,d.side*4.8)
          s.lens.free={x:p.x,y:p.y+2.2,z:p.z,yaw:-p.bearing+Math.PI*d.side/2,pitch:-.2,fov:92}
          s.frame(0,{})
          const aboard=()=>s.life.people.filter(a=>a.aboard).map(a=>a.id)
          const initial=aboard(),queue=s.life.people.filter(a=>!a.aboard).map(a=>a.id)
          let max=0,seen=[]
          for(let i=0;i<Math.ceil((run.depart[index]-time+2)*hz);i++){
            g.advance(1/hz,{})
            s.life.update(g,s.ctx,s.camera,s.forward)
            max=Math.max(max,g.train.doors)
            if(g.train.doors>.98)seen=aboard().filter(id=>queue.includes(id))
          }
          s.frame(0,{})
          return [key,hz,d.code,g.mode,max,initial,seen,aboard(),g.train.s-d.s,s.gl.getError()]
        }""",[key,index,hz])
        print(row,flush=True)
        assert row[3]=='ride' and row[4]==1 and row[-1]==0
        if tree=='web':
            assert row[6] and set(row[6])<=set(row[7]) and row[-2]>0
    assert not errors,errors
