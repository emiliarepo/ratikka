import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Ground,hydrate,type Tile} from '../web/town/ground/spatial.js'
import {MetroJourney} from '../web/travel/metro/journey.js'
import {metroService} from '../web/travel/metro/service.js'
import {westernTracks} from '../web/scene/west-extension.js'
import {archivedTrunk} from './fixtures/metro-trunk.mjs'
import {platformModels} from './fixtures/metro-geometry.mjs'
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {Group,Mesh,MeshBasicMaterial,Raycaster,Texture,Vector3} from 'three'
import {advanceWalkSupport} from '../web/stations/parts/access/walk-surface.js'
import {StationWalkSurface} from './fixtures/walk-surface.mjs'
import {StreetPortals} from '../web/stations/parts/access/street-portal.js'
import {finnooWestPortals} from '../web/stations/metro/finnoo/finnoonsilta.js'
import {escalatorHeight} from '../web/stations/parts/escalator/index.js'
import {meritiePortals} from '../web/stations/metro/finnoo/meritie.js'
import {createFinnooWest,open,finnooWestRoom,fitFinnooWest} from '../web/stations/metro/finnoo/west.js'
import {pesInterior} from '../web/stations/parts/platforms/finnoo-kaitaa.js'
import {Batch,stationFrame,type Station,type Point} from '../web/stations/parts/platforms/frame.js'
import {signs} from '../web/stations/parts/platforms/finishes.js'

// Packed 2000107, 14 December 2026 service week.
const station:Station={id:'2000107',fi:'Finnoo',sv:'Finno',entrances:[],platform:[
  [-13041.1799,-35.7,1864.996],[-12958.9599,-35.7,1828.3917],
  [-12964.574,-35.7,1815.436],[-13046.9339,-35.7,1851.7243],
]}

// C is laid out along its façade. Give its points in the platform frame.
function atStreet({plan:{local},finnoonsilta:{silta}}:ReturnType<typeof createFinnooWest>){
  return (u:number,v:number):[number,number]=>{
    const [x,,z]=silta.world(u,0,v)
    return [...local(x,z)] as [number,number]
  }
}

function walker(scene:ReturnType<typeof createFinnooWest>,start:Point,step=.065){
  const {contact,plan:{world,local}}=scene
  const p={x:start[0],y:start[1],z:start[2],bearing:0,pitch:0}
  const at=():Point=>[p.x,p.y,p.z]
  const surface=new StationWalkSurface(contact,{x:0,z:0})
  function walk(u:number,v:number){
    const [x,,z]=world(u,p.y,v)
    const n=Math.ceil(Math.hypot(x-p.x,z-p.z)/step)
    for(let i=n;i>0;i--)assert.ok(surface.move(p,(x-p.x)/i,(z-p.z)/i),
      'blocked at '+local(p.x,p.z)+' toward '+[u,v])
  }
  return {p,at,walk,surface}
}

test('Finnoo opens two west bays and keeps the central pier and eastern service wall',t=>{
  const scene=createFinnooWest(station,'light')
  t.after(scene.dispose)
  const {world,half,low,dx,dz}=scene.plan
  const frame=stationFrame(station),group=new Group()
  const solid=new Batch(frame.world),tiles=new Batch(frame.world),dots=new Batch(frame.world),art=new Batch(frame.world,new Texture())
  pesInterior('finnoo',{frame,solid,tiles,dots,boards:signs(station,[station]),openFinnooWest:true,
    block(){},bench(){}},0xaaaaaa,art)
  for(const batch of [solid,tiles,dots,art])t.after(batch.finish(group))
  group.add(scene.group)
  group.updateMatrixWorld(true)
  function clear(v:number,h:number){
    return new Raycaster(new Vector3(...world(-.5,low+h,v)),new Vector3(dx,0,dz),0,1).intersectObject(group).length===0
  }
  for(const s of [-1,1]){
    const v=s*half*.42
    for(const z of [v-.95,v,v+.95])for(const h of [.12,1.65,2.2])assert.ok(clear(z,h))
    const {walk}=walker(scene,world(-.25,low,v))
    walk(2,v)
    walk(-.25,v)
    assert.ok(!clear(s*half*.72,1.5))
    assert.ok(!clear(v,2.65))
  }
  assert.ok(!clear(0,1.5))
  const [x,,z]=world(0,low,0)
  assert.equal(scene.contact.floor(world(.5,low,0),x,z),undefined)
  const east=new Vector3(...frame.world([frame.length-1,1.2,0]))
  const ray=new Raycaster(east,new Vector3(...frame.world([frame.length,1.2,0])).sub(east).normalize())
  assert.ok(Math.abs(ray.intersectObject(group)[0].distance-.93)<.01)
})

for(const hz of [15,60])test('three belts carry walkers across both combs at '+hz+' Hz',t=>{
  const scene=createFinnooWest(station,'high')
  t.after(scene.dispose)
  const {world,local,low,high,head,foot,bank}=scene.plan,lanes=bank.lanes.map(l=>bank.v+l)
  scene.group.updateMatrixWorld(true)
  for(const [i,v] of lanes.entries()){
    const down=i===0,start=down?head:foot,finish=down?foot:head
    const {walk,p,surface,at}=walker(scene,world(start+(down?1:-1),down?high:low,v))
    walk(start+(down?-.1:.1),v)
    for(let step=0;step<37*hz;step++){
      const drift=advanceWalkSupport(scene.contact,p,1/hz)
      if(!drift)break
      assert.ok(surface.move(p,drift.x/hz,drift.z/hz))
      if(step%(2*hz)===0){
        scene.update(step/hz)
        const eye=new Vector3(...at())
        eye.y+=1.6
        const hit=(dy:number)=>new Raycaster(eye,new Vector3(0,dy,0)).intersectObject(scene.group)[0]
        assert.ok(Math.abs(hit(-1).distance-1.6)<.13)
        assert.ok(hit(1).distance>.65)
      }
    }
    assert.ok(Math.abs(local(p.x,p.z)[0]-finish)<.05)
    assert.ok(Math.abs(p.y-(down?low:high))<.001)
    walk(finish+(down?-2:2),v)
    walk(finish+(down?-2:2),2.85)
  }
  const [x,,z]=world(foot+1,low,lanes[0]+.9)
  assert.equal(scene.contact.floor(world(foot+1,low,lanes[0]),x,z),undefined)
})

test('each lift carries a walker both ways and shuts off the empty shaft',t=>{
  const scene=createFinnooWest(station,'light')
  t.after(scene.dispose)
  const {contact,plan:{world,low,high,head,cars,depth}}=scene
  const centre=head-depth
  for(const v of cars){
    const {walk,at,p}=walker(scene,world(-.2,low,2.9))
    walk(2,2.9)
    walk(2,v)
    walk(centre,v)
    for(const target of [high,low]){
      assert.ok(contact.interaction!(at(),true)?.handled)
      for(let i=0;i<480;i++){
        advanceWalkSupport(contact,p,1/60)
        if(i===150){
          assert.ok(p.y>low&&p.y<high)
          assert.ok(contact.obstructed(at(),world(head,p.y,v)))
        }
      }
      assert.equal(p.y,target)
      const direction=target===high?1:-1
      walk(centre+direction*(depth+1),v)
      const other=target===high?low:high
      assert.ok(contact.obstructed(world(centre-direction*(depth+.06),other,v),world(centre-direction*(depth-.06),other,v)))
      if(target===high){
        walk(head+3,v)
        walk(head+3,-2.95)
        walk(head+3,v)
        walk(centre,v)
      }
    }
    walk(2,v)
    walk(2,2.9)
    walk(-.2,2.9)
  }
})

test('calling one car at V leaves the other open at M',t=>{
  const scene=createFinnooWest(station,'light')
  t.after(scene.dispose)
  const {contact,plan:{world,low,high,head,cars,depth,dx,dz}}=scene
  function doorway(v:number,top:boolean){
    scene.group.updateMatrixWorld(true)
    const s=top?1:-1
    const eye=world(head-depth+s*(depth+.55),(top?high:low)+1.4,v)
    return new Raycaster(new Vector3(...eye),new Vector3(-s*dx,0,-s*dz),0,1.25)
      .intersectObject(scene.group).length===0
  }
  const {at,p,walk}=walker(scene,world(head+.55,high,cars[0]))
  assert.ok(!doorway(cars[0],true))
  assert.ok(contact.interaction!(at(),true)?.handled)
  for(let i=0;i<120;i++)advanceWalkSupport(contact,p,1/15)
  assert.ok(doorway(cars[0],true))
  assert.ok(!doorway(cars[0],false))
  assert.ok(doorway(cars[1],false))
  assert.ok(!doorway(cars[1],true))
  walk(head-depth,cars[0])
  assert.equal(p.y,high)
})

test('the lift corridor backing stays behind the escalator wall',t=>{
  const room=createFinnooWest(station,'high')
  t.after(room.dispose)
  const {world,low,dx,dz}=room.plan
  room.group.updateMatrixWorld(true)
  for(const u of [6.25,7.85,9.45]){
    const ray=new Raycaster(new Vector3(...world(u,low+3.33,-.25)),new Vector3(-dz,0,dx),0,.45)
    const hits=ray.intersectObject(room.group).filter(hit=>hit.distance>=.249) // exclude raised trim
    assert.ok(Math.abs(hits[0].distance-.25)<.001)
    assert.ok(hits.length>1&&hits[1].distance-hits[0].distance>.02)
  }
})

test('Meritie spans the mapped V–B traces with full headroom on all three lanes',t=>{
  const scene=createFinnooWest(station,'high')
  t.after(scene.dispose)
  scene.group.updateMatrixWorld(true)
  const {long,V,B,run,flights}=scene.meritie
  for(const {axis,u:start,v,run:span,low,rise,lanes} of flights){
    const y=low+escalatorHeight(span/2,span,rise)
    for(const lane of lanes.map(l=>v+l)){
      const on=axis.world(start+span/2,y,lane)
      const [x,,z]=axis.world(start+span/2,y,lane+.9)
      assert.equal(scene.contact.floor(on,x,z),undefined)
      assert.equal(scene.contact.carry?.([x,y,z]),undefined)
    }
  }
  const [x,,z]=long.world(run,B,0)
  assert.ok(Math.hypot(x+13117.73555,z-1933.3011)<.01)
  assert.equal(B-V,34.5)
  const height=(d:number)=>escalatorHeight(d,run,B-V)
  // Follow the curved walking profile. The operator's 78 m includes the full frame.
  let distance=0
  for(let i=1;i<=1000;i++)
    distance+=Math.hypot(run/1000,height(run*i/1000)-height(run*(i-1)/1000))
  assert.ok(Math.abs(distance-74.78)<.02)
  assert.equal(flights[0].lanes.length,3)
  for(const lane of flights[0].lanes)for(let d=0;d<=run;d+=1.5){
    const from=long.world(d,V+height(d)+.25,lane)
    const ray=new Raycaster(new Vector3(...from),new Vector3(0,1,0),0,4.1)
    const ceiling=ray.intersectObject(scene.group)[0]
    assert.ok(ceiling&&ceiling.distance>2, 'missing or low ceiling at '+[d,lane])
  }
})

for(const hz of [15,60])for(const route of ['first lift','second lift','middle belt','outer belt']){
  const accessible=route.endsWith('lift')
  test(`Finnoo M to B and A and back by ${route} at ${hz} Hz`,t=>{
    const scene=createFinnooWest(station,'light')
    t.after(scene.dispose)
    const {plan,contact,meritie:{hall,long,A,B,V,run,cars}}=scene
    const {p,at,surface}=walker(scene,plan.world(-.2,plan.low,accessible?2.95:-2.95))
    function go([x,,z]:Point){
      const n=Math.ceil(Math.hypot(x-p.x,z-p.z)*hz/1.5)
      for(let i=n;i>0;i--){
        assert.ok(surface.move(p,(x-p.x)/i,(z-p.z)/i),
          'blocked at '+at()+' heading to '+[x,z])
        if(plan.local(p.x,p.z)[0]>=0)assert.ok(contact.ownsFloor!(at()))
      }
    }
    function ride(y:number){
      if(accessible)assert.ok(contact.interaction!(at(),true)?.handled)
      for(let i=0;i<130*hz;i++){
        const drift=advanceWalkSupport(contact,p,1/hz)
        if(!accessible){
          if(!drift)break
          assert.ok(surface.move(p,drift.x/hz,drift.z/hz))
        }else if(Math.abs(p.y-y)<.00001&&contact.interaction!(at())?.label==='Ride lift'){
          for(let j=0;j<2*hz;j++)advanceWalkSupport(contact,p,1/hz)
          break
        }
      }
      assert.ok(Math.abs(p.y-y)<.00001,'arrived at '+at()+' expected '+y)
    }
    const localCar=cars[route==='first lift'?0:1],v=accessible?1.45:route==='middle belt'?-2.95:-1.15
    go(plan.world(2,plan.low,accessible?2.95:-2.95))
    go(plan.world(2,plan.low,v))
    go(plan.world(accessible?18.3:5.1,plan.low,v))
    ride(V)
    go(plan.world(22.5,V,v))
    go(plan.world(22.5,V,-15))
    go(plan.world(26,V,-24))
    const lane=accessible?4.5:route==='middle belt'?0:1.8
    go(long.world(-3,V,lane))
    go(long.world(accessible?.97:.1,V,lane))
    ride(B)
    go(long.world(70,B,lane))
    go(hall.world(-6,B,11))
    go(hall.world(0,B,5))
    go(hall.world(0,B,.08))
    assert.ok(Math.hypot(p.x+13148.4135,p.z-1954.3186)<.1)
    go(hall.world(0,B,-3))
    const up=accessible?localCar:10.25
    go(hall.world(0,B,up))
    go(hall.world(accessible?12.7:6.45,B,up))
    ride(A)
    go(hall.world(22,A,up))
    go(hall.world(29.17,A,8.82))
    assert.ok(Math.hypot(p.x+13175.4229,p.z-1940.0386)<.12)
    go(hall.world(35,A,8.82))
    go(hall.world(29,A,8.82))
    const down=accessible?localCar:8.45
    go(hall.world(22,A,down))
    go(hall.world(accessible?12.7:19,A,down))
    ride(B)
    go(hall.world(0,B,down))
    go(hall.world(-6,B,11))
    const back=accessible?4.5:-1.8
    go(long.world(70,B,back))
    go(long.world(run-(accessible?.97:.1),B,back))
    ride(V)
    go(long.world(-3,V,back))
    go(plan.world(26,V,-24))
    go(plan.world(22.5,V,-15))
    const m=accessible?1.45:-4.75
    go(plan.world(22.5,V,m))
    go(plan.world(accessible?18.3:19.3,V,m))
    ride(plan.low)
    go(plan.world(2,plan.low,m))
    go(plan.world(2,plan.low,accessible?2.95:-2.95))
    go(plan.world(-.2,plan.low,accessible?2.95:-2.95))
  })
}

for(const hz of [15,60])test('Meritie empty landing doors block entry at '+hz+' Hz',t=>{
  const scene=createFinnooWest(station,'high')
  t.after(scene.dispose)
  const {contact,meritie:{hall,long,A,B,run,cars}}=scene
  for(const [outside,inside,wait] of [
    [long.world(run+.55,B,4.5),long.world(run-.97,B,4.5),75],
    ...cars.map(v=>[hall.world(14.35,A,v),hall.world(12.7,A,v),9] as const),
  ] as const){
    const {at,p,surface}=walker(scene,outside)
    const dx=(inside[0]-outside[0])/24,dz=(inside[2]-outside[2])/24
    assert.match(contact.interaction!(at())!.label!,/^Call/)
    assert.ok(contact.interaction!(at(),true)?.handled)
    for(let i=0;i<12;i++)surface.move(p,dx,dz)
    assert.ok(Math.hypot(p.x-inside[0],p.z-inside[2])>.95)
    for(let i=0;i<wait*hz;i++)advanceWalkSupport(contact,p,1/hz)
    for(let i=24;i>0;i--)assert.ok(surface.move(p,(inside[0]-p.x)/i,(inside[2]-p.z)/i))
    assert.ok(contact.interaction!(at(),true)?.handled)
  }
})

for(const hz of [15,60])test('Finnoo plazas to halls and back at '+hz+' Hz',t=>{
  const scene=createFinnooWest(station,'light')
  t.after(scene.dispose)
  scene.group.updateMatrixWorld(true)
  const {meritie:{hall:{world},A,B},contact}=scene
  const doors=finnooWestPortals(scene,'15-0')
  const streets=new StreetPortals(doors,new Set([station.id]),new Set(['15-0']))
  assert.equal(streets.components.length,1)
  for(const door of doors){
    const {C,silta}=scene.finnoonsilta
    const upper=door.label==='A',y=door.label==='C'?C:upper?A:B
    const path=door.label==='C'?[door.streetStart!,silta.world(0,C,2)]:upper?[door.streetStart!,world(36,A,14.95),world(36,A,8.82),world(27,A,8.82)]:
      [door.streetStart!,world(0,B,-3.09),world(0,B,2)]
    const [x,,z]=path[0],p={x,y,z,bearing:.7,pitch:-.1}
    const surface=new StationWalkSurface(contact,{x:0,z:0})
    assert.equal(streets.surface(x,z,y)?.y,y)
    // The lower bike plaza continues underneath the raised A approach.
    if(upper)assert.equal(streets.surface(x,z,B)?.y,B)
    else assert.equal(streets.surface(x,z,A),undefined)
    assert.equal(streets.surface(x,z,(A+B)/2),undefined)
    let inside=false
    for(const inbound of [true,false]){
      for(const [a,,b] of path.slice(1)){
        const n=Math.ceil(Math.hypot(a-p.x,b-p.z)*hz/1.5)
        for(let i=n;i>0;i--){
          const from:Point=[p.x,y,p.z],dx=(a-p.x)/i,dz=(b-p.z)/i
          if(inside)assert.ok(surface.move(p,dx,dz))
          else{
            assert.equal(streets.pavement(from,p.x+dx,p.z+dz),y,door.label+' at '+from)
            p.x+=dx
            p.z+=dz
          }
          const hit=streets.crossing(from,p,!inside,station.id)
          if(hit){
            assert.equal(hit,door)
            assert.equal(inside,!inbound)
            inside=!inside
          }
          if(i%Math.ceil(hz/5)===0||i===1){
            const eye=new Vector3(p.x,y+1.6,p.z)
            const down=new Raycaster(eye,new Vector3(0,-1,0)).intersectObject(scene.group)[0]
            assert.ok(Math.abs(down.distance-1.6)<.02)
            assert.equal(new Raycaster(eye,new Vector3(0,1,0),0,.65).intersectObject(scene.group).length,0)
          }
        }
      }
      assert.equal(inside,inbound)
      path.reverse()
    }
    assert.equal(p.bearing,.7)
    assert.equal(p.pitch,-.1)
  }
  for(const [x,y,z] of [world(42,A,10),world(34.25,A,11.94),world(5.4,B,-1.6),
    world(52,A,15),world(0,B,-5.4)]){
    assert.equal(streets.surface(x,z,y),undefined)
    assert.equal(contact.floor([x,y,z],x,z),undefined)
  }
  for(const [from,to] of [[world(29.35,A,10.4),world(29.15,A,10.4)],[world(1.6,B,-.1),world(1.6,B,.1)]]){
    assert.equal(streets.pavement(from,to[0],to[2]),false)
  }
})

test('Meritie door leaves flank a clear opening and the upper deck leaves the stairwell open',t=>{
  const scene=createFinnooWest(station,'high')
  t.after(scene.dispose)
  scene.group.updateMatrixWorld(true)
  for(const {threshold:{outward,point}} of meritiePortals(scene,'15-0')){
    const direction=new Vector3(Math.sin(outward),0,-Math.cos(outward))
    const across=new Vector3(-direction.z,0,direction.x)
    for(const side of [-1.6,-1.08,0,1.08,1.6])for(const h of [.1,1.6,2.25]){
      const start=new Vector3(...point).addScaledVector(across,side).addScaledVector(direction,-.5)
      start.y+=h
      const hits=new Raycaster(start,direction,0,1).intersectObject(scene.group)
      assert.equal(hits.length===0,Math.abs(side)<=1.08)
    }
  }
  const {hall,A}=scene.meritie
  const over=new Vector3(...hall.world(42,A+1.6,10))
  assert.equal(new Raycaster(over,new Vector3(0,-1,0),0,2).intersectObject(scene.group).length,0)
})

test('the street shows through the glass of both Finnoo halls, and rock and floors stay hidden',t=>{
  const scene=createFinnooWest(station,'high')
  t.after(scene.dispose)
  scene.group.updateMatrixWorld(true)
  const {meritie:{hall,A,B},finnoonsilta:{silta,C}}=scene
  const panes=(from:Point,to:Point)=>{
    const a=new Vector3(...from),b=new Vector3(...to)
    const hits=new Raycaster(a,b.clone().sub(a).normalize(),0,a.distanceTo(b)).intersectObject(scene.group)
    return hits.map(({object})=>(object as Mesh<never,MeshBasicMaterial>).material.transparent)
  }
  // Frames and printed reeds hide a few lines, so most of many looks must pass.
  const clear=({world}:Pick<typeof hall,'world'>,inside:[number,number],outside:[number,number],y:number)=>{
    let open=0
    for(let i=0;i<40;i++){
      const s=i*.071,along=inside[0]===outside[0]?[s,0]:[0,s]
      const h=y+.4+(i%7)*.29,at=([u,v]:[number,number])=>world(u+along[0],h,v+along[1])
      const seen=panes(at(inside),at(outside))
      if(seen.length&&seen.every(Boolean))open++
    }
    return open/40
  }
  assert.ok(clear(hall,[-9,.6],[-9,-.6],B)>.6,'Meritie B')
  assert.ok(clear(hall,[20,.6],[20,-.6],A)>.6,'Meritie A')
  assert.ok(clear(hall,[28.8,1.5],[30,1.5],A)>.6,'the side of Meritie A')
  assert.ok(clear(silta,[12,.6],[12,-.6],C)>.6,'Finnoonsilta')
  assert.equal(clear(hall,[20,.6],[20,-.6],A-4.4),0,'earth under the hall at A')
  assert.equal(clear(silta,[-4.6,12],[-6,12],C),0,'the closed side at Finnoonsilta')
})

test('Meritie canopy supports clear walkers beside each post',t=>{
  const scene=createFinnooWest(station,'high')
  t.after(scene.dispose)
  scene.group.updateMatrixWorld(true)
  const {hall,posts,plaza}=scene.meritie
  const across=new Vector3(-hall.dz,0,hall.dx)
  for(const [u,y,v] of posts)for(const side of [-1,1]){
    for(const h of [1.6,1.9,2.25])for(const offset of [.45,.7,1]){
      const x=u+side*offset
      if(plaza(x,v,y)===undefined)continue
      const eye=new Vector3(...hall.world(x,y+h,v-.2))
      assert.equal(new Raycaster(eye,across,0,.4).intersectObject(scene.group).length,0)
    }
  }
})

for(const hz of [15,60])test('Finnoonsilta C changes lifts at V in both directions at '+hz+' Hz',t=>{
  for(let i=0;i<4;i++){
    const scene=createFinnooWest(station,'light')
    t.after(scene.dispose)
    const {plan:{world,low,head,cars,depth},finnoonsilta:{lobby:hub,C,V,cars:street,rearPath,depth:carDepth},contact}=scene
    const place=atStreet(scene),door=place(0,0),lobby=place(...hub)
    const {offset}=street[i],common=cars[i%2]
    const {at,p,walk}=walker(scene,finnooWestPortals(scene,'15-0')[2].streetStart!,1.4/hz)
    function activate(label:RegExp,seconds:number,y:number){
      assert.match(contact.interaction!(at())?.label??'',label)
      assert.ok(contact.interaction!(at(),true)?.handled)
      for(let j=0;j<hz*seconds;j++)assert.equal(advanceWalkSupport(contact,p,1/hz),undefined)
      assert.equal(p.y,y)
    }
    walk(...door)
    walk(...place(0,5.15))
    walk(...lobby)
    walk(...offset(carDepth+.6))
    const [x,z]=offset(1)
    assert.ok(contact.obstructed(at(),world(x,C,z)))
    function opening(side:number){
      scene.group.updateMatrixWorld(true)
      for(const w of [-.5,0,.5])for(const h of [.12,1.6,2.1]){
        const [u,v]=offset(0,w),[a,b]=offset(side*(carDepth+.5),w)
        const eye=new Vector3(...world(u,p.y+h,v))
        const dir=new Vector3(...world(a,p.y+h,b)).sub(eye).normalize()
        const ray=new Raycaster(eye,dir,0,carDepth+.5)
        assert.equal(ray.intersectObject(scene.group).length,0)
        ray.ray.direction.negate()
        assert.ok(ray.intersectObject(scene.group).length)
      }
    }
    activate(/Call lift/,38,C)
    opening(1)
    walk(...offset(0))
    activate(/Ride lift/,38,V)
    opening(-1)
    walk(...offset(-carDepth-.6))
    const path=rearPath(i)
    for(const point of [...path].reverse())walk(...point)
    walk(66,94.1)
    // Cross from the centre stripe into the recessed dark paving and back.
    walk(44.06,52.8)
    walk(39.9,54.8)
    walk(44.06,52.8)
    walk(22.12,11.5)
    walk(22.7,common)
    walk(head+.6,common)
    activate(/Call lift/,8,V)
    walk(head-depth,common)
    activate(/Ride lift/,8,low)
    walk(2,common)
    walk(2,2.9)
    walk(-.2,2.9)
    walk(2,2.9)
    walk(2,common)
    walk(head-depth,common)
    activate(/Ride lift/,8,V)
    walk(22.7,common)
    walk(22.12,11.5)
    walk(66,94.1)
    for(const point of path)walk(...point)
    walk(...offset(-carDepth-.6))
    walk(...offset(0))
    activate(/Ride lift/,38,C)
    walk(...offset(carDepth+.6))
    walk(...lobby)
    walk(...place(0,5.15))
    walk(...door)
    walk(...place(0,-3))
  }
})

for(const hz of [15,60])test('Finnoonsilta plaza and vestibule clear both ways at '+hz+' Hz',t=>{
  const scene=createFinnooWest(station,'light')
  t.after(scene.dispose)
  scene.group.updateMatrixWorld(true)
  const {finnoonsilta:{C,silta,lobby:hub,frontCars:cars,depth},contact}=scene
  const place=atStreet(scene)
  const streets=new StreetPortals(finnooWestPortals(scene,'15-0'),new Set([station.id]),new Set(['15-0']))
  for(const s of [-1,1]){
    const start=silta.world(s*5,C,-4)
    assert.equal(streets.surface(start[0],start[2],C)?.y,C)
    const {walk}=walker(scene,start,1.4/hz)
    const route:[number,number][]=[[s*1.35,-4],[s*1.35,2.7],[0,3.45],[0,5.15],hub]
    for(const point of [...route,...[...route].reverse(),[s*5,-4] as [number,number]])walk(...place(...point))
    for(const [w,d] of [[6.1,-4],[0,-6.1],[2.35,-1],[2.35,1],[2.1,2.2],[2.75,3.45]]){
      const point=silta.world(w*s,C,d)
      assert.equal(contact.floor(point,point[0],point[2]),undefined)
      assert.equal(streets.surface(point[0],point[2],C),undefined)
    }
  }
  function clear([x,z]:[number,number],[a,b]:[number,number],width:number){
    const len=Math.hypot(a-x,b-z)
    for(const w of [-width,0,width])for(const h of [.12,1.6,2.2]){
      const dx=w*(b-z)/len,dz=w*(x-a)/len
      const eye=new Vector3(...silta.world(x+dx,C+h,z+dz))
      const dir=new Vector3(...silta.world(a+dx,C+h,b+dz)).sub(eye).normalize()
      assert.equal(new Raycaster(eye,dir,0,len).intersectObject(scene.group).length,0)
    }
  }
  clear([0,-5],[0,4.7],1.6)
  clear([0,5.15],hub,.65)
  for(const car of cars)clear(hub,car.offset(depth+.6),.65)
})

test('Finnoonsilta rear guide clears the walls, signs and shafts on both sides',t=>{
  const scene=createFinnooWest(station,'high')
  t.after(scene.dispose)
  scene.group.updateMatrixWorld(true)
  const {plan:{world},finnoonsilta:{V,rearPath}}=scene
  const path=rearPath(3)
  for(let i=1;i<path.length;i++){
    const [x,z]=path[i-1],[u,v]=path[i]
    const len=Math.hypot(u-x,v-z)
    for(const w of [-.65,0,.65])for(const h of [.12,1.6,2.1]){
      const a=w*(v-z)/len,b=w*(x-u)/len
      const eye=new Vector3(...world(x+a,V+h,z+b))
      const dir=new Vector3(...world(u+a,V+h,v+b)).sub(eye).normalize()
      assert.equal(new Raycaster(eye,dir,0,len).intersectObject(scene.group).length,0)
    }
  }
})

test('Finnoo loopback overlaps both platform bays and closes all three street thresholds',t=>{
  const room=finnooWestRoom([station],'light'),scene=createFinnooWest(station,'light')
  t.after(room.dispose)
  t.after(scene.dispose)
  const {walk:{contact,contains}}=room,{world,low}=scene.plan
  for(const v of [-2.9,2.9]){
    const p=world(-.6,low,v)
    assert.ok(contains(p))
    assert.equal(contact.floor(p,p[0],p[2]),low)
    assert.equal(contains(world(-1,low,v)),false)
    assert.equal(contact.interaction!(world(-1,low,v)),undefined)
  }
  const pier=world(0,low,0)
  assert.equal(contact.floor(pier,pier[0],pier[2]),undefined)
  room.group.updateMatrixWorld(true)
  for(const {threshold:{point:[x,y,z],outward}} of finnooWestPortals(scene,'')){
    const direction=new Vector3(Math.sin(outward),0,-Math.cos(outward))
    const inside:Point=[x-direction.x*.3,y,z-direction.z*.3]
    assert.equal(contact.interaction!(inside),undefined)
    assert.ok(contact.obstructed(inside,[x,y,z]))
    const eye=new Vector3(...inside)
    eye.y+=1.6
    assert.ok(new Raycaster(eye,direction,0,.4).intersectObject(room.group).length)
  }
})

test('Finnoonsilta relief stays behind the walking edge and closes the bend at V',t=>{
  const scene=createFinnooWest(station,'high')
  t.after(scene.dispose)
  scene.group.updateMatrixWorld(true)
  const {world,high}=scene.plan
  for(const offset of [-2.9,-1.5,-.9,0,.9,1.5,2.9]){
    const p=world(66+offset,high,94.1)
    const open=Math.abs(offset)<1
    assert.equal(scene.contact.floor(p,p[0],p[2]),open?high:undefined)
    for(const h of [.15,1.6,2.25]){
      const eye=new Vector3(...world(66+offset,high+h,93.6))
      const dir=new Vector3(...world(66+offset,high+h,94.6)).sub(eye).normalize()
      assert.equal(new Raycaster(eye,dir,0,1).intersectObject(scene.group).length===0,open)
    }
  }
  // The added rock bay must not pull the centre stripe toward its wall.
  for(const t of [.25,.5,.75]){
    const x=22.12+43.88*t,z=11.5+82.6*t
    for(const offset of [-.8,0,.8]){
      const ray=new Raycaster(new Vector3(...world(x+offset,high+1,z)),new Vector3(0,-1,0))
      const hit=ray.intersectObject(scene.group)[0]
      assert.ok(Math.abs(hit.distance-(offset===0?.98:1))<.002)
    }
  }
  for(const [x,z,u,v] of [[20,5.95,20,12],[17.8,13.02,59,92.98]]){
    const len=Math.hypot(u-x,v-z)
    const depths:number[]=[],shoulder:number[]=[]
    for(let i=1;i<40;i++){
      const a=x+(u-x)*i/40,b=z+(v-z)*i/40
      for(const h of [.3,1.6,2.2,3.8]){
        const eye=new Vector3(...world(a+(v-z)/len,high+h,b-(u-x)/len))
        const dir=new Vector3(...world(a,high+h,b)).sub(eye).normalize()
        const hit=new Raycaster(eye,dir,0,3).intersectObject(scene.group)[0]
        if(h>3){
          assert.ok(hit)
          shoulder.push(hit.distance)
          continue
        }
        assert.ok(hit&&hit.distance>=.998,'no opening or protrusion into path')
        depths.push(hit.distance)
      }
    }
    const mean=(row:number[])=>row.reduce((a,b)=>a+b)/row.length
    assert.ok(mean(depths)-mean(shoulder)>.3,'rock curves inward over the path')
    assert.ok(Math.max(...depths)-Math.min(...depths)>.4)
  }
})

test('Finnoo requires finished surfaces across all approaches before fitting street levels',t=>{
  assert.equal(fitFinnooWest(station,'light',()=>2.1),undefined)
  const survey=(x:number,z:number,layer:string)=>layer==='deck'?9.63:z>1900?3.48:2.11
  for(const missing of [undefined,NaN,Infinity,2.1]){
    assert.equal(fitFinnooWest(station,'light',(x,z,layer)=>
      layer==='deck'&&x<-13185?missing:survey(x,z,layer)),undefined)
  }
  for(const north of [true,false]){
    assert.equal(fitFinnooWest(station,'light',(x,z,layer)=>
      layer==='plaza'&&(z<1900)===north?undefined:survey(x,z,layer)),undefined)
  }
  const slope=(grade:number)=>fitFinnooWest(station,'light',(x,z,layer)=>
    z<1900?2.02-grade*Math.hypot(x+13138.7944,z-1799.2806):survey(x,z,layer))
  assert.equal(slope(.1),undefined)
  const sloping=slope(.065)
  assert.ok(sloping)
  t.after(sloping.dispose)
  assert.ok(Math.abs(sloping.finnoonsilta.C-2.02)<.001)
  const fitted=fitFinnooWest(station,'light',survey)
  assert.ok(fitted)
  t.after(fitted.dispose)
  assert.deepEqual(finnooWestPortals(fitted,'test').map(p=>p.threshold.point[1]),[9.63,3.48,2.11])
  assert.equal(fitted.meritie.B-fitted.plan.high,34.5)
  assert.equal(fitted.finnoonsilta.V,fitted.plan.high)
})

test('The raised Meritie deck runs out onto the bridge at its end and nowhere else',t=>{
  const scene=createFinnooWest(station,'light')
  t.after(scene.dispose)
  scene.group.updateMatrixWorld(true)
  const {meritie:{hall:{world},A}}=scene
  const streets=new StreetPortals(finnooWestPortals(scene,'15-0'),new Set([station.id]),new Set(['15-0']))
  const step=(from:[number,number],to:[number,number])=>{
    const [x,,z]=world(to[0],A,to[1])
    return streets.pavement(world(from[0],A,from[1]),x,z)
  }
  for(const v of [11,14,16.5]){
    // Undefined leaves the step to the city, which has the bridge there.
    assert.equal(step([50.7,v],[50.95,v]),undefined)
    const eye=world(49,A+.8,v),end=world(52,A+.8,v)
    const along=new Vector3(end[0]-eye[0],0,end[2]-eye[2]).normalize()
    assert.equal(new Raycaster(new Vector3(...eye),along,0,3).intersectObject(scene.group).length,0,'something stands across the deck at '+v)
  }
  for(const [from,to] of [[[45,12.6],[45,12.1]],[[50,16.8],[50,17.2]],[[45,16.8],[45,17.2]]] as const)
    assert.equal(step([...from],[...to]),false)
})

for(const hz of [15,60])test('Meritie exterior stair turns between the raised deck and lower plaza at '+hz+' Hz',t=>{
  const scene=createFinnooWest(station,'light')
  t.after(scene.dispose)
  scene.group.updateMatrixWorld(true)
  const {meritie:{hall:{world,local},A,B,plaza,piers},contact}=scene
  assert.deepEqual([A,B],[9.7,3.4])
  const path=[[36,8.82],[36,14],[42,14],[42,7.58],[47.6,7.58],[47.6,-2.8],[0,-2.8],[0,2]]
  const {p,surface,at}=walker(scene,world(36,A,8.82))
  for(const target of [B,A]){
    for(const [u,v] of path.slice(1)){
      const [x,,z]=world(u,0,v)
      const n=Math.ceil(Math.hypot(x-p.x,z-p.z)*hz/1.5)
      for(let j=n;j>0;j--){
        const old=p.y
        assert.ok(surface.move(p,(x-p.x)/j,(z-p.z)/j),'blocked at '+[...local(p.x,p.z),p.y])
        assert.ok(Math.abs(old-p.y)<.2)
        assert.ok(contact.ownsFloor!(at()))
        if(old===p.y&&j%hz!==0)continue
        // At a riser either tread can win the ray after float32 packing.
        const [a,b]=local(p.x,p.z)
        const tread=scene.meritie.stair.find(t=>Math.abs(t.y-p.y)<1e-6&&
          Math.abs(t.x-a)<t.w/2+.001&&Math.abs(t.z-b)<t.d/2+.001)
        const eye=tread?new Vector3(...world(tread.x,p.y+1.6,tread.z)):new Vector3(p.x,p.y+1.6,p.z)
        const down=new Raycaster(eye,new Vector3(0,-1,0)).intersectObject(scene.group)[0]
        assert.ok(down&&Math.abs(down.distance-1.6)<.02,'floor at '+[...local(p.x,p.z),p.y])
        assert.equal(new Raycaster(eye,new Vector3(0,1,0),0,.65).intersectObject(scene.group).length,0)
      }
    }
    assert.ok(Math.abs(p.y-target)<1e-6)
    path.reverse()
  }
  for(const [x,z] of piers)assert.equal(plaza(x,z,B),undefined)
  assert.equal(plaza(44.7,10,B),undefined)
  assert.equal(plaza(8,-1,B),undefined)
  assert.equal(plaza(46,7.58,B),undefined)
  assert.equal(plaza(42,7.58,B),undefined)
  assert.equal(plaza(47.6,5,B),undefined)
  assert.equal(plaza(41.1,11,A-.7),undefined)
  assert.equal(plaza(45,12.25,A),undefined)
  assert.equal(plaza(42,14,B),B)
  assert.equal(plaza(42,14,A),A)
})

test('Finnoo signs face arrivals and point back to the common bank from opposite sides',t=>{
  const prior=Object.getOwnPropertyDescriptor(globalThis,'document')
  t.after(()=>{
    if(prior)Object.defineProperty(globalThis,'document',prior)
    else Reflect.deleteProperty(globalThis,'document')
  })
  const lettering=new Map<unknown,string[]>()
  function createElement(){
    const words:string[]=[]
    const gradient=()=>({addColorStop(){}})
    const ctx=new Proxy({measureText:()=>({width:150}),createLinearGradient:gradient,createRadialGradient:gradient,
      fillText:(s:string)=>words.push(s),
      moveTo(x:number,y:number){
        if(y===50&&(x===23||x===77))words.push(x===23?'→':'←')
      },
    },{get:(o,k)=>Reflect.has(o,k)?Reflect.get(o,k):()=>{}})
    const canvas={getContext:()=>ctx}
    lettering.set(canvas,words)
    return canvas
  }
  Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement}})
  const scene=createFinnooWest(station,'light')
  t.after(scene.dispose)
  scene.group.updateMatrixWorld(true)
  function read(from:Point,to:Point,expected:RegExp){
    const eye=new Vector3(...from),dir=new Vector3(...to).sub(eye)
    const hit=new Raycaster(eye,dir.normalize(),0,10).intersectObject(scene.group)[0]
    assert.ok(hit?.object instanceof Mesh&&hit.object.material instanceof MeshBasicMaterial)
    const canvas=hit.object.material.map?.image
    assert.match(lettering.get(canvas)?.join(' ')??'',expected,from+' toward '+to)
  }
  const {plan:{world,high:V},meritie:{hall,long,A,B,run},finnoonsilta:{silta,C}}=scene
  read(world(22.7,V+1.6,-4),world(22.7,V+2.8,-7),/Meritie.*Sjövägen/)
  read(world(22.7,V+1.6,-11),world(22.7,V+2.8,-7.08),/→/)
  read(world(22.7,V+1.6,4),world(22.7,V+2.8,7),/Finnoonsilta.*Finnobron/)
  read(world(22.7,V+1.6,11),world(22.7,V+2.8,7.08),/←/)
  read(world(66,V+1.6,91),world(66,V+2.8,94.1),/C .*Vaihda hissiä.*Byt hiss/)
  read(world(66,V+1.6,97),world(66,V+2.8,94.18),/M .*Vaihda hissiä.*Byt hiss/)
  read(silta.world(0,C+1.6,-5),silta.world(0,C+2.8,-2.18),/Finno C/)
  read(silta.world(0,C+1.6,7),silta.world(0,C+2.8,4.08),/Ulos C/)
  read(hall.world(33,A+1.6,8.82),hall.world(29.5,A+2.9,8.82),/Finno A/)
  read(hall.world(24,A+1.6,8.82),hall.world(29,A+2.9,8.82),/Ulos A/)
  read(hall.world(0,B+1.6,-4),hall.world(0,B+2.9,-.25),/Finno B/)
  read(hall.world(0,B+1.6,4),hall.world(0,B+2.9,.25),/Ulos B/)
  read(long.world(-3,V+1.6,0),long.world(-.75,V+2.8,0),/Ulos A, B/)
  read(long.world(run-2,B+.7,0),long.world(run+.64,B+2.8,0),/Ulos A, B/)
})

const inner=process.env.METRO_WEST_FILE,outer=process.env.METRO_KIVENLAHTI_FILE
const city=process.env.KIVENLAHTI_CITY
function finnooGround(packed?:string){
  const cells=['-69_9','-69_10']
  const ground=new Ground({cells,sea:0,materials:['ground']},{bridges:[],platforms:[]})
  for(const key of cells){
    const [i,k]=key.split('_').map(Number)
    const tile:Tile=packed?hydrate(JSON.parse(gunzipSync(readFileSync(packed+'/tiles/'+key+'.rc')).toString())):
      {version:1,key,i,k,x:192*i,z:192*k,factor:1,dim:194,h:new Int16Array(193**2).fill(204),
        ground:new Uint8Array(194**2),blocked:new Uint8Array(4657),edgePixels:null,props:[],plants:[],buildings:[],walls:[]}
    assert.equal(tile.key,key)
    ground.tiles.set(key,tile)
  }
  return ground
}

test('Finnoo opens on the planned plaza and refuses ground between the two levels',async()=>{
  for(const [level,doors] of [[204,3],[337,3],[280,0]]){
    const ground=finnooGround(),copy=structuredClone(station)
    ground.tiles.get('-69_10')!.h.fill(level)
    const reader={read:async(key:string)=>ground.tiles.get(key)!}
    const room=await open({stations:[copy],quality:'light',ground,reader,suppressed:new Set()})
    assert.equal(room.points.length,doors,String(level))
    room.dispose()
  }
})

test('Finnoo M1 passenger crosses all street doors and reboards',{skip:!inner||!outer},async t=>{
  const data=await archivedTrunk()
  const bytes=(path:string)=>Uint8Array.from(readFileSync(path)).buffer
  Object.assign(data,await westernTracks(data,bytes(inner!),bytes(outer!)))
  const stop=data.stations.find(s=>s.id===station.id)!
  const service=metroService(data)
  const island=platformModels([stop],'light',false,[stop],new Map([[station.id,[]]]))
  t.after(island.dispose)
  const model=createFinnooWest(stop,'light')
  t.after(model.dispose)
  const {plan:{world,local,low,high:V},meritie:{hall,long,A,B,run},finnoonsilta:c}=model
  for(const hz of [15,60])for(const direction of [0,1] as const)for(const route of ['C','B and A','escalators']){
    const north=route==='C',belts=route==='escalators'
    const car=direction*2+(hz===60?1:0)
    const common=direction?3.95:1.45,up=belts?-1.15:common,down=belts?-4.75:common
    await t.test([hz+' Hz',direction?'west':'east',route].join(' '),async t=>{
      const ground=finnooGround(city)
      if(!city)ground.tiles.get('-69_9')!.h.fill(211)
      const room=finnooWestRoom([stop],'light',ground)
      t.after(room.dispose)
      for(const [key,tile] of ground.tiles)ground.tiles.set(key,await room.street.fitTile!(tile))
      assert.deepEqual(room.points.map(p=>p.label),['A','B','C'])
      const journey=new MetroJourney(service,island.obstacles,undefined,new Map([[station.id,room.walk]]))
      const index=(d:number)=>service.routes[d].stations.indexOf(stop)
      journey.start({mode:'ride',direction,index:index(direction)-1,time:43200,line:'M1'})
      const first=journey.train!.run.trip.id
      for(let i=0;i<240*hz&&!journey.walking;i++){
        journey.advance(1/hz,{})
        if(journey.station===stop)journey.alight()
      }
      assert.ok(journey.walking&&journey.station===stop)
      const p=journey.person,door:Point=[p.x,p.y,p.z]
      let outside=false
      const crossings:string[]=[]
      function go([x,,z]:Point){
        const n=Math.ceil(Math.hypot(x-p.x,z-p.z)*hz/1.5)
        for(let i=n;i>0;i--){
          const from:Point=[p.x,p.y,p.z],dx=(x-p.x)/i,dz=(z-p.z)/i
          assert.ok((outside?ground:journey).move(p,dx,dz),JSON.stringify({from,x,z,outside}))
          if(outside&&city&&!ground.passageSurface?.surface(p.x,p.z,p.y))assert.ok(Math.abs(from[1]-p.y)<.035)
          const hit=room.crossing(from,p,outside)
          if(hit){
            crossings.push(hit.label)
            if(outside)journey.start({mode:'walk',direction:0,index:index(0),time:journey.clock,entrance:hit.id},
              {person:p,velocity:{x:0,z:0}})
            else{
              const deck=ground.surface(p.x,p.z,p.y)
              assert.ok(!deck.blocked&&Math.abs(deck.y-p.y)<.15)
            }
            outside=!outside
          }
          if(outside)journey.clock+=1/hz
          else journey.advance(1/hz,{})
        }
      }
      function street(path:Point[]){
        assert.ok(outside)
        assert.equal(ground.passageSurface?.canSave?.(p),false)
        path.forEach(go)
        assert.equal(ground.passageSurface?.surface(p.x,p.z,p.y),undefined)
        assert.equal(ground.passageSurface?.canSave?.(p),true)
        const native=ground.surface(p.x,p.z,p.y)
        assert.ok(!native.blocked&&Math.abs(native.y-p.y)<.01)
        path.slice(0,-1).reverse().forEach(go)
      }
      function ride(y:number){
        assert.equal(journey.save(),null)
        if(belts){
          for(let i=0;i<140*hz;i++){
            const {x,z}=p
            journey.advance(1/hz,{})
            if(x===p.x&&z===p.z)break
          }
          assert.ok(Math.abs(p.y-y)<.00001,JSON.stringify({p,y}))
          return
        }
        assert.ok(journey.lift(true)?.handled,JSON.stringify(p))
        for(let i=0;i<130*hz;i++){
          journey.advance(1/hz,{})
          if(Math.abs(p.y-y)<.00001)break
        }
        journey.advance(2,{})
        assert.ok(Math.abs(p.y-y)<.00001)
      }
      const [u,v]=local(p.x,p.z),side=Math.sign(v)*2.95
      go(world(u,low,side))
      go(world(2,low,side))
      go(world(2,low,up))
      go(world(belts?5.1:18.3,low,up))
      ride(V)
      go(world(22.5,V,up))
      if(north){
        const {offset}=c.cars[car]
        const path:[number,number][]=[[22.12,11.5],[66,94.1],...c.rearPath(car),offset(0)]
        for(const [a,b] of path)go(world(a,V,b))
        const C=room.points.find(p=>p.label==='C')!.y
        if(!city)assert.ok(Math.abs(C-2.11)<.00001)
        ride(C)
        const place=atStreet(model)
        const lobby=[offset(0),offset(c.depth+.6),place(...c.lobby),place(0,5.15),place(0,0)]
        for(const [a,b] of lobby)go(world(a,C,b))
        go(c.path[1])
        if(city)street([c.path[1],c.silta.world(0,C,-10)])
        for(const [a,b] of lobby.reverse())go(world(a,C,b))
        ride(V)
        for(const [a,b] of path.reverse())go(world(a,V,b))
      }else{
        const lane=belts?1.8:4.5,back=belts?-1.8:4.5
        const localUp=belts?10.25:model.meritie.cars[direction],localDown=belts?8.45:localUp
        const bottom=[world(22.5,V,-15),world(26,V,-24),long.world(-3,V,lane),long.world(belts?.1:.97,V,lane)]
        bottom.forEach(go)
        ride(B)
        const middle=[long.world(70,B,lane),hall.world(-6,B,11),hall.world(0,B,5)]
        middle.forEach(go)
        go(hall.world(0,B,-3))
        const path=[[0,-3],[-3,-3],[-9,-3],[-20,-7],[-42,-6]].map(([u,v])=>hall.world(u,B,v))
        if(city)street(path)
        go(hall.world(0,B,localUp))
        go(hall.world(belts?6.45:12.7,B,localUp))
        ride(A)
        const top=[hall.world(22,A,localUp),hall.world(29,A,8.82),hall.world(35,A,8.82)]
        top.forEach(go)
        if(city){
          const stair=[[36,8.82],[36,14],[42,14],[42,7.58],[47.6,7.58],[47.6,-2.8],[0,-2.8]]
          street([...stair.map(([u,v])=>hall.world(u,A,v)),...path])
        }
        go(hall.world(29,A,8.82))
        go(hall.world(22,A,localDown))
        go(hall.world(belts?19:12.7,A,localDown))
        ride(B)
        go(hall.world(0,B,localDown))
        go(hall.world(-6,B,11))
        go(long.world(70,B,back))
        go(long.world(run-(belts?.1:.97),B,back))
        ride(V)
        go(long.world(-3,V,back))
        go(world(26,V,-24))
        go(world(22.5,V,-15))
      }
      assert.deepEqual(crossings,north?['C','C']:['B','B','A','A'])
      go(world(22.5,V,down))
      go(world(belts?19.3:18.3,V,down))
      ride(low)
      go(world(2,low,down))
      go(world(2,low,side))
      go(world(u,low,side))
      go(door)
      const next=service.routes[direction].next(index(direction),journey.clock+10)
      journey.advance(next.depart-8-journey.clock,{})
      assert.ok(journey.board())
      assert.equal(journey.train!.run.trip.id,next.trip.id)
      journey.advance(4,{})
      assert.equal(journey.mode,'ride')
      assert.equal(journey.direction,direction)
      assert.notEqual(next.trip.id,first)
      t.diagnostic(first+' to '+next.trip.id)
    })
  }
})

test('Finnoo checks resident street grades, obstructions and neighbouring contacts before opening',async t=>{
  const model=createFinnooWest(station,'light')
  t.after(model.dispose)
  const portals=finnooWestPortals(model,'15-0')
  for(const fault of ['missing','high','low','mismatch','blocked','water','wall','path wall','clear']){
    const ground=finnooGround(),meritie=ground.tiles.get('-69_10')!,north=ground.tiles.get('-69_9')!
    const [x,,z]=fault==='path wall'?model.finnoonsilta.path[1]:model.meritie.paths.B[1]
    if(fault==='missing')ground.tiles.delete(north.key)
    if(fault==='high')north.h.fill(310)
    if(fault==='low')meritie.h.fill(80)
    if(fault==='mismatch')meritie.h.fill(235)
    if(fault==='water')north.ground.fill(255)
    if(fault==='blocked'){
      const i=Math.round(x-meritie.x)+193*Math.round(z-meritie.z)
      meritie.blocked[i>>3]|=1<<(i&7)
    }
    if(fault.endsWith('wall'))(fault==='wall'?meritie:north).walls=[['other',[[[x-1,z-1],[x+1,z-1],[x+1,z+1],[x-1,z+1]]]]]
    const existing:NonNullable<Ground['passageSurface']>={
      surface:(x,z,y)=>x===0?{x,y,z,blocked:false,kind:'neighbour'}:undefined,
      canSave:p=>p.x!==0,
      advanceStreetLifts:p=>{if(p.x===0)p.y++},
    }
    ground.passageSurface=existing
    ground.passageContact=(_,x)=>x===0?false:undefined
    const reader={async read(key:string){
      const tile=ground.tiles.get(key)
      if(!tile)throw Error('Missing fixture')
      return tile
    }}
    const suppressed=new Set(['other']),copy=structuredClone(station)
    const room=await open({stations:[copy],quality:'light',ground,reader,suppressed})
    const clear=fault==='clear'
    assert.equal(room.points.length,clear?3:0,fault)
    assert.equal(copy.entrances.length,clear?3:0)
    if(clear){
      const {hall,B}=model.meritie
      const [a,,b]=hall.world(-5,B,-3),[c,,d]=hall.world(-5,B,.4),[e,,f]=hall.world(-9,B,-3)
      const edge=ground.surface(a,b,B)
      assert.equal(edge.kind,'metro-access')
      assert.equal(ground.move({...edge},c-a,d-b),false)
      // Unbanked ground leaves the plaza standing above the street.
      assert.equal(ground.move({...edge},e-a,f-b),false)
      for(const [key,tile] of ground.tiles)ground.tiles.set(key,await room.street.fitTile!(tile))
      const pose={...edge}
      assert.ok(ground.move(pose,e-a,f-b))
      assert.ok(ground.move(pose,a-e,b-f))
      assert.equal(pose.y,B)
    }
    assert.equal(suppressed.size,clear?3:1)
    for(const {threshold:{point:[a,b,c],outward}} of portals){
      const from:Point=[a-.3*Math.sin(outward),b,c+.3*Math.cos(outward)]
      assert.equal(room.walk.contact.interaction!(from),undefined)
      assert.equal(room.walk.contact.obstructed(from,[a,b,c]),!clear,fault)
    }
    const p={x:0,y:0,z:0}
    assert.equal(ground.passageSurface.surface(0,0,0)?.kind,'neighbour')
    assert.equal(ground.passageSurface.canSave?.(p),false)
    ground.passageSurface.advanceStreetLifts?.(p,.1)
    assert.equal(p.y,1)
    assert.equal(ground.passageContact([0,0,0],0,0),false)
    const before=ground.passageContact
    const later:NonNullable<Ground['passageContact']>=(p,x,z)=>x===1?10:before(p,x,z)
    ground.passageContact=later
    room.dispose()
    assert.deepEqual([...suppressed],['other'])
    assert.equal(copy.entrances.length,0)
    assert.equal(ground.passageSurface,existing)
    assert.equal(ground.passageContact,later)
    assert.equal(later([x,3.4,z],x,z),undefined)
  }
})
