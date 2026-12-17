"""Ruoholahti: actual surface triggers, one common hall and the two public doors."""
from base64 import b64decode

from browser import ROOT, OUT, chromium, serve
from fleet_menu import ready

INIT = """()=>{
  const a=ratikka,c=a.subway,frame=c.frame.bind(c)
  // Use real client/input/scene logic at a controlled cadence.
  c.frame=()=>{}
  window.hallFrame=(dt)=>frame(performance.now()+300000,dt)
  window.hallMotion=(condition,hz)=>{
    const done={
      deck:()=>!!a.metro&&!a.metro.journey.access,
      gate:()=>a.metro.journey.access.s>=a.metro.journey.access.route.harbour.gateS,
      escape:()=>!a.metro||a.metro.journey.access?.reached==='street',
      side:()=>a.metro.journey.access.inSideCorridor,
      main:()=>!a.metro.journey.access.inSideCorridor,
      centre:()=>a.metro.journey.access.offset<=.08,
      fromDeck:()=>a.metro.journey.access?.s<=a.metro.journey.access?.route.harbour.gateS
    }[condition]
    const w=a.metro,draw=w.render,view=c.hall.draw
    try{
      w.render=c.hall.draw=()=>{}
      for(let i=0;i<hz*185&&!done();i++)frame(performance.now()+i*1000/hz,1/hz)
      if(!done())throw Error('Did not reach '+condition+': '+JSON.stringify(
        [a.metro?.journey.access?.s,a.metro?.journey.access?.offset,a.metro?.journey.person]))
    }finally{w.render=draw;c.hall.draw=view}
    window.hallFrame(0)
  }
}"""

RAYS = """async ()=>{
  const T=await import('three')
  const {createPassage,passage}=await import('/metro/passage/index.js')
  const c=ratikka.subway,point=c.points.find(p=>p.station==='1000101'&&p.label==='A')
  const st=c.data.stations.find(s=>s.id===point.station),route=passage(st,point,0)
  const {side,sideLength,gateS,gateZ}=route.harbour,out={}
  for(const quality of ['light','high']){
    const model=createPassage(route,quality),group=model.group
    group.updateMatrixWorld(true)
    let clearance=7
    function probe(p){
      const o=new T.Vector3(p.x,p.y+1.63,p.z)
      const floor=new T.Raycaster(o,new T.Vector3(0,-1,0),0,1.66).intersectObject(group)[0]
      if(!floor||Math.abs(floor.distance-1.63)>.03)throw Error('Floor: '+JSON.stringify(p))
      const roof=new T.Raycaster(o,new T.Vector3(0,1,0),0,7).intersectObject(group)[0]
      if(roof)clearance=Math.min(clearance,roof.distance+1.63)
      for(const q of [-1,1]){
        const v=new T.Vector3(q*Math.cos(p.bearing),0,q*Math.sin(p.bearing))
        const wall=new T.Raycaster(o,v,0,.255).intersectObject(group)[0]
        if(wall)throw Error('Occupied at eye level: '+JSON.stringify(p))
      }
    }
    for(let s=.24;s<sideLength-.25;s+=.07){
      for(const d of [-.79,0,.79])probe(side(s,d))
    }
    // Both sides of the actual doorway plane, not merely one path's
    // metadata. Probe the common room's threshold and the B approach back.
    for(const d of [-.70,0,.70]){
      for(let v=-.32;v<=.32;v+=.04)
        probe(v<0?side(sideLength+v,d):route.sample(gateS+d,gateZ-v))
    }
    if(clearance<2.43)throw Error('Low roof '+clearance)
    out[quality]=clearance
    model.dispose()
  }
  return out
}"""

def exercise(page, url, output, q, src, dest, hz):
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.add_init_script("localStorage.setItem('ratikka.v1.preferences'," +
                         "JSON.stringify({muted:true,quality:%d,season:'summer',weather:'clouds',fov:66}))" % q)
    page.goto(url+'/?qa', wait_until='domcontentloaded')
    ready(page)
    page.wait_for_function('!!ratikka.subway')
    if src=='A' and dest=='B' and hz==15 and q==0:
        print('rays',page.evaluate(RAYS),flush=True)

    page.evaluate("""async src=>{
      const a=ratikka,e=a.subway.points.find(p=>p.station==='1000101'&&p.label===src)
      await a.start({mode:'walk',key:e.key,time:43200,
        point:{...e,x:e.x+2*Math.sin(e.bearing),z:e.z-2*Math.cos(e.bearing),bearing:e.bearing+Math.PI}})
    }""",src)
    page.wait_for_function('ratikka.playing&&ratikka.game.walking&&!ratikka.loading')
    page.wait_for_function("document.getElementById('load').hidden")
    def capture(tag, command=""):
        data=page.evaluate("()=>{"+command+
          ";return document.querySelector('#world').toDataURL().split(',')[1]}")
        (output/f'{q}-{src}-{dest}-{hz}-{tag}.png').write_bytes(b64decode(data))
    capture('outside',"""const a=ratikka,e=a.subway.points.find(p=>p.station==='1000101'&&p.label==='"""+src+"""'),
        sign=a.stage.scene.getObjectByName(e.entrance),normal=-sign.rotation.y;
        a.game.start({mode:'walk',key:e.key,time:43200,point:{x:sign.position.x+6*Math.sin(normal),
          z:sign.position.z-6*Math.cos(normal),bearing:normal+Math.PI,pitch:.12}});
        a.stage.lens.reset();a.subway.surface();a.stage.frame(0,{})""")
    page.evaluate("""src=>{
      const a=ratikka,e=a.subway.points.find(p=>p.station==='1000101'&&p.label===src)
      a.game.start({mode:'walk',key:e.key,time:43200,
        point:{...e,x:e.x+1.55*Math.sin(e.bearing),z:e.z-1.55*Math.cos(e.bearing),bearing:e.bearing+Math.PI}})
    }""",src)
    page.keyboard.down('w')
    page.wait_for_function('!!ratikka.metro?.journey.access',timeout=6500)
    page.evaluate(INIT)
    def advance(goal):
        page.evaluate("([goal,hz])=>window.hallMotion(goal,hz)", [goal,hz])
    def look(offset):
        page.evaluate("""offset=>{
          const j=ratikka.metro.journey,w=j.access,r=w.route
          j.person.bearing=r.sample(r.harbour.gateS).bearing+offset
          j.person.pitch=.06
          window.hallFrame(0)
        }""",offset)
    if src=='B':
        advance('main')
        if q and hz==60:
            capture('junction-in',"window.hallFrame(0)")
        advance('centre')
        look(3.141592653589793 if dest=='A' else 0)
        if q and hz==60 and dest=='platform':
            capture('shared-hall',"window.hallFrame(0)")
    elif dest=='B':
        advance('gate')
        look(1.5707963267948966)
        if q and hz==60:
            capture('junction-out',"window.hallFrame(0)")
        advance('side')
    if dest=='platform':
        advance('deck')
        assert page.evaluate("""()=>{
          const j=ratikka.metro.journey,[x,y,z]=j.station.entrances[0].landing
          return Math.hypot(j.person.x-x,j.person.y-y,j.person.z-z)<.15
        }""")
    else:
        advance('escape')
        page.wait_for_function("!ratikka.metro||ratikka.subway.ready===ratikka.metro.journey.access")
        page.evaluate("window.hallFrame(0)")
        page.wait_for_function("!ratikka.metro&&ratikka.playing&&ratikka.game.walking")
        assert page.evaluate("""label=>{
          const a=ratikka,e=a.subway.points.find(p=>p.station==='1000101'&&p.label===label)
          return Math.hypot(a.game.walker.x-e.x,a.game.walker.z-e.z)<.2
        }""",dest)
    page.keyboard.up('w')
    assert not errors,errors
    print(q,src,dest,hz,'PASS',flush=True)

if __name__=='__main__':
    out=OUT/'metro-ruoholahti-ab'
    out.mkdir(parents=True,exist_ok=True)
    with serve(ROOT/'web') as host,chromium() as client:
        for q in (0,2):
            for src,dest in [('A','B'),('B','A'),('A','platform'),('B','platform')]:
                for hz in (15,60):
                    page=client.new_page(viewport={'width':1280,'height':720})
                    try:
                        exercise(page,host,out,q,src,dest,hz)
                    finally:
                        page.close()
