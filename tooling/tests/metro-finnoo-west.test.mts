import assert from 'node:assert/strict'
import {test} from 'node:test'
import {Group,Raycaster,Texture,Vector3} from 'three'
import {advanceWalkSupport,StationWalkSurface} from '../web/metro/access/walk-surface.js'
import {createFinnooWest} from '../web/metro/finnoo/west.js'
import {pesInterior} from '../web/metro/stations/finnoo-kaitaa.js'
import {Batch,stationFrame,type Station,type Point} from '../web/metro/stations/frame.js'
import {signs} from '../web/metro/stations/finishes.js'

// Packed 2000107, 14 December 2026 service week.
const station:Station={id:'2000107',fi:'Finnoo',sv:'Finno',entrances:[],platform:[
  [-13041.1799,-35.7,1864.996],[-12958.9599,-35.7,1828.3917],
  [-12964.574,-35.7,1815.436],[-13046.9339,-35.7,1851.7243],
]}

function walker(scene:ReturnType<typeof createFinnooWest>,start:Point){
  const {contact,plan:{world,local}}=scene
  const p={x:start[0],y:start[1],z:start[2],bearing:0,pitch:0}
  const at=():Point=>[p.x,p.y,p.z]
  const surface=new StationWalkSurface(contact,{x:0,z:0})
  function walk(u:number,v:number){
    const [x,,z]=world(u,p.y,v)
    const n=Math.ceil(Math.hypot(x-p.x,z-p.z)/.065)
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

test('three belts carry walkers across both combs with clear overhead and solid steps',t=>{
  const scene=createFinnooWest(station,'high')
  t.after(scene.dispose)
  const {world,local,low,high,head,foot,lanes}=scene.plan
  scene.group.updateMatrixWorld(true)
  for(const [i,v] of lanes.entries()){
    const down=i===0,start=down?head:foot,finish=down?foot:head
    const {walk,p,surface,at}=walker(scene,world(start+(down?1:-1),down?high:low,v))
    walk(start+(down?-.1:.1),v)
    for(let step=0;step<550;step++){
      const drift=advanceWalkSupport(scene.contact,p,1/15)
      if(!drift)break
      assert.ok(surface.move(p,drift.x/15,drift.z/15))
      if(step%30===0){
        scene.update(step/15)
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
