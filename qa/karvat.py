"""Fixed WebGL character views plus low-quality touch viewport comparisons."""
from browser import ROOT, OUT, serve, chromium, hardware
import base64

out=OUT/'karvat'
out.mkdir(parents=True,exist_ok=True)
with serve(ROOT/'web') as server, chromium() as browser:
    p=browser.new_page(viewport=dict(width=1000,height=620),has_touch=True)
    errors=[]
    p.on('pageerror',lambda e: errors.append(str(e)))
    p.goto(server+'/?qa',timeout=120000)
    p.wait_for_function('window.__ratikkaSmoke',timeout=120000)
    print(hardware(p),flush=True)
    assert p.evaluate('window.__ratikkaSmoke').startswith('PASS'), errors
    mode="async()=> (await import('/life/costumes.js')).costumesEnabled()"
    assert not p.evaluate(mode)
    p.keyboard.press('Shift+Y')
    p.keyboard.type('furXrymode')
    assert not p.evaluate(mode)
    p.evaluate("()=>document.body.appendChild(document.createElement('input')).focus()")
    p.keyboard.type('furrymode')
    assert not p.evaluate(mode)
    p.evaluate("()=>document.activeElement.remove()")
    p.keyboard.type('furrymode')
    assert p.evaluate(mode)
    p.keyboard.type('furrymode')
    assert not p.evaluate(mode)
    p.evaluate("""async()=>{
      const a=window.ratikka,s=window.s=a.stage,g=window.g=a.game
      a.loading=true;a.settings.quality=0;s.resize()
      window.toggle=(await import('/life/costumes.js')).setCostumes
      window.capture=()=>{
        const {calls,triangles}=s.display.info.render
        return [s.display.domElement.toDataURL().split(',')[1],calls,triangles,s.gl.getError(),s.city.failed.size]
      }
      window.start=async(key,mode)=>{
        s.lens.free=null
        const r=s.routes[key],index=mode==='drive'?0:r.stops.findIndex(v=>v.name===(key==='12-0'?'Kaisaniemenkatu':'Kaisaniemenpuisto'))
        await s.prepare({mode,key,index,time:30600,view:mode==='drive'?'cab':'follow'})
        const d=r.stops[index]
        if(g.walking)g.walker.bearing=r.pose(d.s+4.1).bearing+Math.PI
        s.frame(0,{})
        window.shot=(view,secs)=>{
          for(let i=0;i<Math.round(secs*15);i++){
            g.advance(1/15,{})
            s.life.update(g,s.ctx,s.camera,s.forward)
          }
          const inside=view==='inside',side=d.side
          const p=r.pose(d.s+(inside?7.51:6.9),side*(inside?0:3.34)),q=r.pose(d.s+9.87,side*(inside?.74:1.75))
          s.lens.free=view==='cab'?null:{x:p.x,y:p.y+1.93,z:p.z,yaw:Math.atan2(p.x-q.x,p.z-q.z),pitch:-.235,fov:inside?68:59}
          s.frame(0,{})
          return capture()
        }
      }
      const T=await import('three'),{createLife}=await import('/life/index.js'),{seed}=await import('/life/kit.js')
      const cast=createLife(),scene=new T.Scene(),camera=new T.PerspectiveCamera(33,1000/620,.01,20)
      scene.background=new T.Color(0x73949b)
      const key=new T.DirectionalLight(0xfff0db,2.1)
      key.position.set(-2,4,-3)
      scene.add(cast.group,key,new T.HemisphereLight(0xfffaff,0xffdbca,2))
      const ids=[]
      for(let i=0;i<8;i++){
        let id=1
        while((seed(id+117)>>>4)%4!==i%4||(seed(id+533)%3===1)!==(i<4))id++
        ids.push(id)
      }
      window.pose=(offset,back)=>{
        const people=ids.slice(offset,offset+4).map((id,i)=>({id,x:(i-1.5)*.81,y:0,z:0,yaw:back?2.8:-.18,pose:'stand',speed:0}))
        camera.position.set(0,1.22,-3.66);camera.lookAt(0,1,0)
        cast.update({time:2,people,season:'autumn',eye:camera.position})
        s.display.info.reset();s.display.render(scene,camera)
        return capture()
      }
      toggle(true)
    }""")
    def save(name,js):
        data,*row=p.evaluate(js)
        (out/(name+'.png')).write_bytes(base64.b64decode(data))
        print(name,row,flush=True)
        assert row[-2:]==[0,0]
        return row
    for i in (0,4):
        for back in (0,1):
            save(f'cast-{i}-{back}',f'pose({i},{back})')
    for key,hz in [('12-0',15),('12-1',60)]:
        p.evaluate(f"start('{key}','walk')")
        for n in range(3):
            save(f'{key}-{n}',f'''()=>{{for(let i=0;i<{hz//3};i++)s.frame(1/{hz},{{forward:1}})
              if(!s.life.people.some(a=>a.id===98231&&a.speed>0))throw Error('Missing moving player')
              return capture()}}''')
    p.set_viewport_size(dict(width=844,height=390))
    p.evaluate("s.resize(); start('12-0','drive')")
    p.evaluate('g.train.toggleDoors()')
    for view,t in [('cab',0),('street',2.8),('inside',1.8),('street',2),('inside',3.8)]:
        save(f'{view}-{t}',f"shot('{view}',{t})")
    for view in ['street','inside','cab']:
        for label,on in [('off','false'),('on','true'),('restored','false')]:
            save(f'{view}-{label}',f"toggle({on});shot('{view}',0)")
        assert (out/f'{view}-off.png').read_bytes()==(out/f'{view}-restored.png').read_bytes()
    assert not errors,errors
