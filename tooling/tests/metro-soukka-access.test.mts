import assert from 'node:assert/strict'
import {test} from 'node:test'
import {Group,Raycaster,Vector3} from 'three'
import {StreetPortals} from '../web/metro/access/street-portal.js'
import {advanceWalkSupport,stationStep} from '../web/metro/access/walk-surface.js'
import {soukkaPlan} from '../web/metro/soukka/plan.js'
import {soukkaAccess,soukkaRoom} from '../web/metro/soukka/access.js'
import {alaHall} from '../web/metro/stations/ala.js'
import {signs} from '../web/metro/stations/finishes.js'
import {Batch,stationFrame,type Point,type Station} from '../web/metro/stations/frame.js'

const station:Station={id:'2000109',fi:'Soukka',sv:'Sökö',entrances:[],platform:[
  [-15391.1585,-13.7,3104.5951],[-15305.7039,-13.7,3132.8354],
  [-15300.2808,-13.7,3118.4169],[-15385.6244,-13.7,3089.8429]]}

for(const hz of [15,60])test('Soukka M to A, B and C and back at '+hz+' Hz',()=>{
  const high=hz===60,room=soukkaAccess(station,high?'high':'light')
  const {plan:{west,east,long,run,M,V,A,B,C},walk:{contact}}=room
  const scene=new Group(),frame=stationFrame(station)
  const solid=new Batch(frame.world),tiles=new Batch(frame.world),dots=new Batch(frame.world)
  alaHall('soukka',{frame,solid,tiles,dots,high,boards:signs(station,[station]),block(){},bench(){}},
    0xcccccc,room.openings)
  const releases=[solid,tiles,dots].map(b=>b.finish(scene))
  scene.add(room.group)
  room.update(0)
  scene.updateMatrixWorld(true)
  const ray=new Raycaster()
  const p={x:0,y:M,z:0,bearing:0,pitch:0},at=():Point=>[p.x,p.y,p.z]
  let ticks=0
  function clear(){
    for(const [a,b,c] of [[0,1,0],[1,0,0],[-1,0,0],[0,0,1],[0,0,-1]]){
      ray.set(new Vector3(p.x,p.y+(b?.22:1.32),p.z),new Vector3(a,b,c))
      ray.far=b?1.82:.24
      const hit=ray.intersectObject(scene,true)[0]
      assert.ok(!hit,JSON.stringify({p,a,b,c,hit:hit?.point}))
    }
  }
  function move(x:number,z:number){
    const q=stationStep(contact,p,x,z)
    assert.ok(q,JSON.stringify({p,x,z,west:west.local(x,z),east:east.local(x,z),long:long.local(x,z)}))
    ;[p.x,p.y,p.z]=q
    if(Math.abs(p.y-M)>.12||west.local(x,z)[0]>-.6||east.local(x,z)[0]>-.6)
      assert.ok(room.walk.contains(at()),JSON.stringify(p))
    if(++ticks%(hz*2)===0)clear()
  }
  function walk(axis:typeof east,u:number,v:number){
    const [x,,z]=axis.world(u,0,v)
    const n=Math.ceil(Math.hypot(x-p.x,z-p.z)*hz/1.6)
    for(let i=n;i>0;i--)move(p.x+(x-p.x)/i,p.z+(z-p.z)/i)
    clear()
  }
  const portals=new StreetPortals(room.portals('test'),new Set([station.id]),new Set(['test']))
  function street(label:string,threshold:Point,start:Point){
    const door=portals.doors.find(d=>d.label===label)!
    assert.deepEqual(door.threshold.point,threshold)
    assert.deepEqual(door.streetStart,start)
    const [x,y,z]=threshold,s=Math.sin(door.threshold.outward),c=Math.cos(door.threshold.outward)
    const inside:Point=[x-s*.7,y,z+c*.7]
    const axis=label==='C'?long:east
    walk(axis,...axis.local(inside[0],inside[2]))
    for(const inbound of [false,true]){
      const target=inbound?inside:start
      const n=Math.ceil(Math.hypot(target[0]-p.x,target[2]-p.z)*hz/1.6)
      let crossed=false
      for(let i=n;i>0;i--){
        const from=at(),u=p.x+(target[0]-p.x)/i,v=p.z+(target[2]-p.z)/i
        const streetHeight=portals.pavement(from,u,v)
        move(u,v)
        if(inbound!==crossed)assert.equal(streetHeight,p.y)
        const hit=portals.crossing(from,p,inbound,station.id)
        if(hit){
          assert.equal(hit.entrance,door.entrance)
          assert.equal(crossed,false)
          crossed=true
        }
      }
      assert.ok(crossed)
      assert.ok(Math.abs(target[1]-p.y)<.001)
      clear()
    }
    assert.equal(portals.pavement([x+c*1.6,y,z+s*1.6],x+c*1.6,z+s*1.6),false)
    assert.equal(portals.surface(start[0],start[2],start[1])?.y,start[1])
    assert.equal(portals.surface(start[0],start[2],y+1),undefined)
    assert.equal(portals.surface(start[0]+s,start[2]-c,start[1]),undefined)
  }
  function lift(axis:typeof east,u:number,v:number,to:number){
    function wait(){
      for(let i=0;i<(axis===long?85:25)*hz;i++){
        advanceWalkSupport(contact,p,1/hz)
        if(i%(hz*4)===0)clear()
      }
    }
    if(contact.interaction!(at(),true)?.handled)wait()
    walk(axis,u,v)
    assert.equal(contact.interaction!(at(),true)?.handled,true)
    wait()
    assert.ok(Math.abs(p.y-to)<.001)
  }
  function ride(axis:typeof west,v:number,up:boolean){
    const [start,end,low,high]=axis===west?[1,12.5,M,V]:[0,run,V,C]
    walk(axis,up?start-.6:end+.6,v)
    walk(axis,up?start+.01:end-.01,v)
    for(let i=0;i<150*hz;i++){
      const drift=advanceWalkSupport(contact,p,1/hz)
      if(!drift)break
      assert.equal(drift.x*axis.dx+drift.z*axis.dz>0,up)
      move(p.x+drift.x/hz,p.z+drift.z/hz)
    }
    assert.ok(Math.abs(p.y-(up?high:low))<.001)
    walk(axis,up?end+.8:start-.8,v)
  }
  function island(axis:typeof east){
    walk(axis,-5,-5.5)
    walk(axis,-5,5.5)
  }
  for(const u of [9.3,11.5,13.7,15.9]){
    const [x,,z]=east.world(u,A,-1.05)
    assert.equal(contact.floor(east.world(u,A,-1.15),x,z),undefined,'empty shaft at A')
    assert.equal(contact.floor(east.world(u,B,-1.15),x,z),undefined,'no stop at B')
  }
  for(const axis of [west,east]){
    assert.ok(room.walk.contains(axis.world(-.6,M,-2)))
    assert.ok(!room.walk.contains(axis.world(-.6,M,6)))
    for(const side of [-1,1])for(const offset of [7.95,9.3,10.8]){
      ray.set(new Vector3(...axis.world(-.5,M+1.6,side*offset)),new Vector3(axis.dx,0,axis.dz))
      ray.far=15
      assert.equal(ray.intersectObject(scene,true).length,0,'clear train portal')
    }
  }
  ;[p.x,p.y,p.z]=east.world(-5,M,-5.5)
  for(const u of [9.3,11.5,13.7,15.9]){
    walk(east,-5,3)
    walk(east,u,3)
    walk(east,u,1.7)
    lift(east,u,0,A)
    walk(east,u,-3)
    walk(east,4,-3)
    walk(east,0,-6)
    street('A',[-15301.837,31.72,3119.51],[-15311.45,31.74,3116.442])
    if(u===9.3)for(const local of [3.1,5.3]){
      walk(east,local,-9)
      lift(east,local,-10.7,B)
      walk(east,local,-3)
      walk(east,18.2,-3)
      street('B',[-15283.337,28.19,3130.019],[-15278.557,28.15,3131.486])
      walk(east,18.2,-3)
      walk(east,18.2,-7.4)
      walk(east,8,-7.4)
      assert.equal(p.y,A)
      walk(east,18.2,-7.4)
      walk(east,18.2,-3)
      assert.equal(p.y,B)
      walk(east,local,-3)
      walk(east,local,-9)
      lift(east,local,-10.7,A)
      walk(east,4,-3)
    }
    walk(east,u,-3)
    walk(east,u,-1.7)
    lift(east,u,0,M)
    walk(east,u,3)
    walk(east,-5,3)
    island(east)
  }
  ;[p.x,p.y,p.z]=west.world(-5,M,5.5)
  for(const lane of [0,1.8]){
    walk(west,-5,lane-2)
    ride(west,lane-2,true)
    walk(west,15,3)
    ride(long,lane,true)
    walk(long,run+8,1)
    walk(long,run+6,13)
    street('C',[-15419.609,25.59,3002.635],[-15414.27,25.53,3000.456])
    walk(long,run+8,-1.8)
    ride(long,-1.8,false)
    walk(west,15,3)
    ride(west,-3.8,false)
    walk(west,-5,-3.8)
    island(west)
  }
  for(const [v,d] of [[1.8,3.9],[4,6.05]]){
    walk(west,-5,v)
    walk(west,9.7,v)
    lift(west,11.4,v,V)
    walk(west,13.4,v)
    walk(west,14,6)
    walk(long,-.7,d)
    lift(long,.97,d,C)
    walk(long,run+1,d)
    walk(long,run+8,4)
    walk(long,run+6,13)
    street('C',[-15419.609,25.59,3002.635],[-15414.27,25.53,3000.456])
    walk(long,run+8,d)
    walk(long,run+.7,d)
    lift(long,run-.97,d,V)
    walk(long,-.7,d)
    walk(west,14,6)
    walk(west,13.1,v)
    lift(west,11.4,v,M)
    walk(west,-5,v)
    island(west)
  }
  room.dispose()
  for(const release of releases)release()
})

test('Soukka loopback stops at all three closed doors',()=>{
  const room=soukkaRoom([station],'light')
  const {contact,contains}=room.walk
  room.group.updateMatrixWorld(true)
  for(const {at,approach,label} of soukkaPlan(station).doors){
    const inside=at(-.7)
    assert.ok(contains(inside),label)
    assert.match(contact.interaction!(inside)?.hint??'',/Street closed/)
    for(const d of [-.15,0,.7]){
      const [x,,z]=at(d)
      assert.equal(contact.floor(inside,x,z),undefined,label)
      assert.ok(!contains(at(d)),label)
    }
    const ray=new Raycaster(new Vector3(...at(-.7,0,1.5)),new Vector3(approach.dx,0,approach.dz),0,.72)
    assert.ok(ray.intersectObject(room.group,true).length,label)
  }
  assert.equal(room.crossing(),undefined)
  assert.equal(room.streetSight(),false)
  room.dispose()
})
