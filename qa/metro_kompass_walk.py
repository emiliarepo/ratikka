"""Follow both physical exits through Rautatientori without Skip or teleport."""
from browser import chromium
from fleet_menu import ready
from metro_planner import select_metro, launch_metro
from metro_east_admit import action
import sys
import json
import math

WALK="""async ([destination,hz,reloadAt])=>{
 const a=window.ratikka,c=a.subway,j=a.metro.journey;
 const {kompassFramePosition}=await import('/metro/central/kompass-walk.js');
 const point=c.points.find(q=>q.entrance==='n189437356');
 const route=c.layout(point,0);
 const end=route.sample(route.length);
 const start={x:end.x+Math.sin(end.bearing)*.24,y:end.y,z:end.z-Math.cos(end.bearing)*.24};
 // Side-on when crossing A, fully backwards when crossing B.
 const angle=end.bearing+Math.PI+(destination==='A'?Math.PI/2:Math.PI);
 start.x+=Math.cos(end.bearing)*.44;
 start.z+=Math.sin(end.bearing)*.44;
 Object.assign(j.person,{...start,bearing:angle,pitch:.16});
 if(reloadAt)a.save();
 const frame=c.frame.bind(c);
 c.frame=()=>{};
 window.restoredFrame=frame;
 const emerge=a.stage.emerge.bind(a.stage);
 a.stage.emerge=start=>{window.emerged=start;return emerge(start)};
 // Delay readiness even if caches are warm. A pending neighbourhood load
 // must not move the player or throw them back to the menu.
 const prepare=a.stage.prepareEmergence.bind(a.stage),gate={};
 const hold=new Promise(resolve=>gate.release=resolve);
 a.stage.prepareEmergence=async point=>{await hold;return prepare(point)};
 window.releaseStreet=gate.release;
 // Use the ordinary range, motion and doorway-crossing check.
 c.stepAccess(start.x+Math.sin(end.bearing)*.05,start.z-Math.cos(end.bearing)*.05);
 if(!j.access){
   // Move the player across the physical trigger plane from the deck.
   j.person.x=start.x-.195*Math.sin(end.bearing);
   j.person.z=start.z+.195*Math.cos(end.bearing);
   c.stepAccess(start.x,start.z);
 }
 if(!j.access)throw Error('Did not cross the platform trigger');
 if(j.person.bearing!==angle||j.person.pitch!==.16)throw Error('Camera snapped on entry');
 if(Math.hypot(j.person.x-start.x,j.person.z-start.z)>.2)
   throw Error('Entry lost the off-centre position');
 const dt=1/hz;
 const delta=x=>Math.atan2(Math.sin(x),Math.cos(x));
 const tick=(bearing,forward=1,right=0)=>{
   const p=j.person,epsilon=1e-8,pre=p.bearing,pitch=p.pitch;
   const turn=delta(bearing-pre)/dt;
   const {x,z}=p;
   j.advance(dt,{forward,right,turn});
   if(Math.abs(delta(p.bearing-pre-turn*dt))>epsilon||Math.abs(p.pitch-pitch)>epsilon)
     throw Error('The path steered the camera');
   if(a.metro)c.stepAccess(x,z);
 };
 const saveHere=()=>{
   a.save();
   return {station:j.station.fi,person:{...j.person},hall:!!j.access?.inKompassitaso};
 };
 for(let k=0;k<200*hz&&!j.access?.inKompassitaso;k++){
   const walk=j.access;
   tick(walk.route.sample(walk.s).bearing+Math.PI,.88);
   if(reloadAt==='stairs'&&j.person.y>end.y+2&&!walk.inKompassitaso)return saveHere();
 }
 if(reloadAt==='stairs')throw Error('Did not reach an inclined tread before entering the hall');
 if(!j.access?.inKompassitaso)throw Error('Did not reach the public hall: '+j.access?.s);
 const d=destination==='A'?10.45:-10.45;
 let furthest=0;
 const way=reloadAt==='hall'?[[-7,0],[-12,3]]:[[-7,0],[-20,0],[-20,d],[-11,d],[-8.75,d]];
 const bearing=route.sample(route.hall.end).bearing;
 for(const [u,v] of way){
   let hit=false;
   for(let k=0;k<18*hz;k++){
     if(!j.access?.inKompassitaso){hit=true;break}
     const pos=kompassFramePosition(route,j.person);
     furthest=Math.max(furthest,Math.abs(pos.v));
     const du=u-pos.u,dv=v-pos.v;
     if(Math.hypot(du,dv)<.06){hit=true;break}
     tick(bearing+Math.atan2(dv,du), Math.min(1,Math.hypot(du,dv)*9));
   }
   if(!hit)throw Error('Blocked at '+JSON.stringify([u,v,kompassFramePosition(route,j.person)]));
 }
 if(reloadAt==='hall')return saveHere();
 const exit=j.access;
 if(!exit||exit.inKompassitaso||exit.route.label!==destination)throw Error('Wrong stair '+exit?.route.label);
 const id=exit.entrance;
 for(let k=0;k<240*hz&&!exit.reached;k++)tick(exit.route.sample(exit.s).bearing+Math.PI,.84);
 if(exit.reached!=='street')throw Error('Exit route stopped at '+exit.s);
 const held={...j.person};
 for(let k=0;k<hz;k++)tick(held.bearing);
 if(!a.metro||window.emerged||JSON.stringify(held)!==JSON.stringify(j.person))
   throw Error('Wait for a cold street changed the pose');
 releaseStreet();
 return {station:j.station.fi,id,destination,furthest,at:[j.person.x,j.person.y,j.person.z]};
}"""

with chromium() as client:
    base=sys.argv[1]
    assert base.startswith('http://127.0.0.1:')
    check_reload='--require-reload' in sys.argv[2:]
    cases=[('A',15,'stairs'),('A',60,'hall')] if check_reload else [('A',15,None),('B',60,None)]
    failures=[]
    for exit,hz,reload_at in cases:
        mobile=hz==60
        page=client.new_page(viewport=dict(width=390,height=844) if mobile else dict(width=1320,height=820),
                             has_touch=mobile,is_mobile=mobile)
        page.add_init_script('localStorage.setItem("ratikka.v1.preferences",JSON.stringify({quality:0,muted:true}));')
        errors=[]
        page.on('pageerror',lambda e: errors.append(str(e)))
        page.goto(base+'/?qa',wait_until='domcontentloaded')
        ready(page)
        page.wait_for_function('ratikka.subway?.data.stations.length===16')
        select_metro(page,'walk',7,0,touch=mobile)
        launch_metro(page,'walk',touch=mobile)
        page.locator('#load').wait_for(state='hidden')
        result=page.evaluate(WALK,[exit,hz,reload_at])
        if reload_at:
            page.reload(wait_until='domcontentloaded')
            ready(page)
            page.wait_for_function('ratikka.subway?.data.stations.length===16')
            action(page,'continue')
            page.wait_for_function('ratikka.metro?.journey?.station?.id==="1000103"')
            actual=page.evaluate("""()=>{const j=ratikka.metro.journey;
                return {person:j.person,passage:!!j.access,hall:!!j.access?.inKompassitaso}}""")
            drift=math.dist([actual['person'][k] for k in ('x','y','z')],
                            [result['person'][k] for k in ('x','y','z')])
            print(reload_at,json.dumps(dict(before=result,after=actual,drift=drift,errors=errors)),flush=True)
            if (not actual['passage'] or actual['hall']!=result['hall'] or drift>.05
                or any(abs(actual['person'][k]-result['person'][k])>.005 for k in ('bearing','pitch'))
                or errors):
                failures.append(reload_at)
            page.close()
            continue
        if '--surface-witness' in sys.argv[2:]:
            # Diagnostic of current rendering/state ownership, not a
            # normal-street-start or continuity pass. Probe the actual
            # production render method on a held door frame.
            page.evaluate("""()=>{
              const stage=ratikka.stage,m=ratikka.metro,g=stage.game;
              const actors=[stage.fleet.group,stage.life.group,stage.signals.group];
              const before=actors.map(x=>x.visible);
              const separation=g.separation, render=stage.display.render;
              stage.display.render=function(scene,camera){
                if(scene===stage.scene)window.surfacePreview=actors.map(x=>x.visible);
                return render.call(this,scene,camera);
              };
              try{stage.surface(m.camera,m.journey.clock,0,true)}
              finally{stage.display.render=render}
              window.surfaceBefore=()=>({before,during:window.surfacePreview,
                after:actors.map(x=>x.visible),sameSeparation:g.separation===separation});
            }""")
        page.wait_for_function("""()=>{
          if(ratikka.metro)restoredFrame(performance.now(),0);
          return window.emerged && ratikka.game.walking && !ratikka.metro
        }""")
        result['street']=page.evaluate('ratikka.game.walker')
        if '--surface-witness' in sys.argv[2:]:
            result['surfaceWorld']=page.evaluate('surfaceBefore()')
            assert len(result['surfaceWorld']['during'])==3,result
        assert result['furthest']>10 and not errors,(result,errors)
        assert abs(result['street']['pitch']-.16)<1e-8,(result,errors)
        # Exact horizontal footprint, not the marker at the centre of the jamb.
        assert math.hypot(result['street']['x']-result['at'][0],
                          result['street']['z']-result['at'][2])<.001,(result,errors)
        print(hz, json.dumps(result),flush=True)
        page.close()

    assert not failures, ('Continue did not retain the passage pose',failures)
