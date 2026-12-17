import assert from 'node:assert/strict'
import {test} from 'node:test'
import {CanvasTexture,Group,Mesh,Raycaster,Texture,Vector3} from 'three'
import {accessPoints} from '../web/metro/entrances/index.js'
import {passage} from '../web/metro/passage/index.js'
import {Batch,stationFrame,type Station} from '../web/metro/stations/frame.js'
import {harbourPlatform} from '../web/metro/west/harbour.js'
import {harbourClock} from '../web/metro/west/clock.js'
import {WestPanels} from '../web/metro/west/panels.js'
import {iceField} from '../web/metro/west/platform.js'

// The ten-stop and eight-stop packs share Ruoholahti. Keep a small, actual
// ten-stop geometry fixture so a shorter service cannot silently skip this QA.
const koivu:Station={
  id:'1000119',fi:'Koivusaari',sv:'Björkholmen',
  entrances:[{id:'n4107592801',label:'A',x:-5041,z:734,y:.34,landing:[-5074.212,-30,706.639]}],
  platform:[[-5165.2984,-30,688.297],[-5074.5716,-30,719.6762],[-5069.0336,-30,703.9838],[-5159.4551,-30,671.7355]]
}
const lautta:Station={
  id:'1000118',fi:'Lauttasaari',sv:'Drumsö',
  entrances:[
    {id:'n4169114696',label:'A',x:-3847,z:1227,y:3.53,landing:[-3793.34,-25,1175.133]},
    {id:'n4709018766',label:'B',x:-3648,z:1113,y:4.74,landing:[-3708.556,-25,1150.696]}
  ],
  platform:[[-3793.0859,-25,1187.3685],[-3703.1488,-25,1153.7928],[-3708.6435,-25,1138.9121],[-3798.7514,-25,1172.0267]]
}
const ruoho:Station={
  id:'1000101',fi:'Ruoholahti',sv:'Gräsviken',
  entrances:[
    {id:'n2399857026',label:'A',x:-1769,z:746,y:3.73,landing:[-1692.751,-22,741.534]},
    {id:'n4734044267',label:'B',x:-1765,z:753,y:3.85,landing:[-1692.751,-22,741.534]}
  ],
  platform:[[-1741.528,-22,761.0298],[-1617.8555,-22,752.0243],[-1619.9719,-22,724.5491],[-1743.6898,-22,732.9086]]
}

function routes(station:Station){
  return accessPoints([station]).map(p=>{
    const route=passage(station,p,0)
    const {hall,flights,sample}=route
    assert.ok(hall)
    assert.equal(hall.activeExit,p.label)
    assert.ok(hall.end-hall.start>=10)
    const level=sample(hall.start).y
    for(let s=hall.start+.01;s<hall.end;s+=.07){
      assert.ok(Math.abs(sample(s).y-level)<.0001)
      assert.equal(sample(s).carry,0)
    }
    const lifts=hall.fixtures.filter(f=>f.kind==='lift')
    assert.equal(lifts.length,2)
    assert.equal(hall.end,flights.at(-1)?.s)
    for(const lift of lifts){
      const o=hall.obstacles.find(q=>q.s===lift.s&&q.offset===lift.offset)
      assert.ok(o)
      assert.ok(Math.abs(o.s+o.halfS-hall.end)<1e-6)
      assert.ok(Math.abs(o.offset)+o.halfOffset<=hall.halfWidth+.1)
    }
    assert.ok(hall.obstacles.every(o=>Math.abs(o.offset)-o.halfOffset>1.65))
    return {hall,flights,lifts,sample}
  })
}

test('Sotkatie has a single continuous descent, with lifts to the left',()=>{
  const [{flights,lifts,hall,sample}]=routes(koivu)
  assert.ok(hall.obstacles.some(o=>o.offset>0&&o.halfS>3&&o.halfOffset>2))
  assert.equal(flights.length,1)
  const {s,run}=flights[0]
  // HKL's section gives a 30° slope. Treat OSM way 489577771 as an
  // axis, not the full incline: its literal 40.94 m would give 38°.
  const gateSlope=sample(s+run/2).slope
  assert.ok(Math.abs(gateSlope+Math.tan(Math.PI/6))<.001,'retain the designed 30° incline')
  assert.ok(Math.abs(run-54.7)<.01,'packed vertical drop and two level transitions')
  assert.ok(hall.start<53,'keep the lead shorter than the previous 66 m connector')
  const near=(p:{x:number;z:number},x:number,z:number)=>Math.hypot(p.x-x,p.z-z)
  assert.ok(near(sample(s+run-40.94),-5030.415,721.193)<.2,'drift at upper OSM point')
  assert.ok(near(sample(s+run),-5069.298,708.373)<.2,'lower comb drifts from trace')
  // Historic packs with eight stations do not contain this route.
  const count=Math.ceil((s+run)*20)
  for(let i=1;i<=count;i++){
    const d=i*(s+run)/count
    assert.ok(Math.abs(sample(d).bearing-sample(d-(s+run)/count).bearing)<.016)
    assert.ok(Math.abs(sample(d).slope)<.7)
  }
  // The shortened approach bends around the outside of its hall. An
  // intersection here would paint and collide as one route but visibly put
  // station fixtures through the other. Sample the full traversable width.
  const gate=sample(hall.start),yaw=gate.bearing
  for(let u=.25;u<hall.start-.55;u+=.05){
    for(const offset of [-1.52,0,1.52]){
      const p=sample(u,offset)
      const dx=p.x-gate.x,dz=p.z-gate.z
      const x=dx*Math.sin(yaw)-dz*Math.cos(yaw)
      const z=dx*Math.cos(yaw)+dz*Math.sin(yaw)
      assert.ok(x<0||x>hall.end-hall.start||Math.abs(z)>=hall.halfWidth,
        'the upper corridor must not intersect the hall at '+u)
    }
  }
  assert.ok(lifts.every(f=>f.offset<0))
})

test('Gyldénintie changes banks at -1; Lauttis runs direct to the other end',()=>{
  const [a,b]=routes(lautta)
  assert.equal(a.flights.length,2)
  assert.ok(a.hall.start===a.flights[0].s+a.flights[0].run)
  assert.equal(a.hall.end,a.flights[1].s)
  assert.ok(a.sample(a.hall.start).y<a.sample(0).y-4)
  assert.equal(b.flights.length,1)
  assert.equal(b.hall.end,b.flights[0].s)
  assert.ok(b.hall.fixtures.some(f=>f.kind==='pillar'))
  const {local,length}=stationFrame(lautta)
  const [x,y]=lautta.entrances.map(e=>local(e.landing)[0])
  assert.ok(x<length*.15&&y>length*.85)
  const lights=iceField(length)
  assert.equal(lights.length,700)
  assert.ok(lights.every(([u,h,v])=>u>5&&u<length-5&&h>4&&Math.abs(v)<6))
})

test('both Ruoholahti doors converge on the same hall and escalator alignment',()=>{
  const [a,b]=routes(ruoho)
  assert.deepEqual(a.hall.exits,['A','B'])
  for(const entry of [a,b])assert.ok(entry.lifts.every(f=>f.offset>0))
  for(let offset=-12;offset<46;offset+=.25){
    const p=a.sample(a.hall.end+offset),q=b.sample(b.hall.end+offset)
    assert.ok(Math.hypot(p.x-q.x,p.z-q.z)<.001)
    assert.ok(Math.abs(p.y-q.y)<.042)
  }
})

for(const high of [false,true])test('Ruoholahti has enclosed galleries and a real crossing at the landing, high='+high,()=>{
  const f=stationFrame(ruoho),landing=f.local(ruoho.entrances[0].landing)
  const kit=new Group(),map=new Texture()
  const solids=new Batch(f.world,undefined,{floor:0}),rock=new Batch(f.world,map)
  const discs:{x:number;z:number;r:number}[]=[]
  harbourPlatform(f,landing,solids,rock,(x,z,r)=>discs.push({x,z,r}),()=>{},high)
  const dispose=[solids.finish(kit),rock.finish(kit)]
  try{
    function free(x:number,z:number){
      return discs.every(o=>Math.hypot(x-o.x,z-o.z)>o.r+.27)
    }
    function sight(x:number,s:number){
      const start=new Vector3(...f.world([x,1.58,s*(f.half(x)-.85)]))
      const end=new Vector3(...f.world([x,1.58,-s*(f.half(x)-.85)]))
      return new Raycaster(start,end.sub(start).normalize(),0,2*f.half(x)-1.7)
        .intersectObject(kit)[0]?.distance??Infinity
    }
    for(const s of [-1,1]){
      for(const x of [20,96]){
        assert.ok(free(x,s*(f.half(x)-2.2)))
        assert.equal(free(x,7*s),false)
        const hit=sight(x,s)
        assert.ok(hit>3.7&&hit<4.2,'a wall should bound a single gallery at eye level, got '+hit)
      }
      assert.equal(sight(58,s),Infinity)
    }
    for(let z=-12.5;z<=12.5;z+=.25)assert.ok(free(58,z),'blocked crossing '+z)
    for(let x=landing[0];x<=58;x+=.25)assert.ok(free(x,landing[2]),'blocked approach '+x)
  }finally{
    for(const release of dispose)release()
    map.dispose()
  }
})

test('Ruoholahti hall clock tracks the game minute and releases the hands',()=>{
  const [{hall}]=routes(ruoho)
  const group=new Group(),map=new CanvasTexture(),skin=new WestPanels(p=>p,map)
  const clock=harbourClock(hall,new Batch(p=>p),skin,p=>p,group)
  try{
    const hands=group.children[0]
    assert.ok(hands instanceof Mesh)
    const position=hands.geometry.getAttribute('position')
    clock.update(43200)
    const noon=Array.from(position.array)
    clock.update(43259)
    assert.deepEqual(Array.from(position.array),noon)
    clock.update(44100)
    // Quarter past: the minute hand points to the right, with its tip
    // level with the pivot. No new geometry should be allocated.
    assert.equal(hands.geometry.getAttribute('position'),position)
    assert.ok(position.getZ(6)>position.getZ(4)+.19)
    assert.ok(Math.abs(position.getY(6)-position.getY(5))<1e-5)
    clock.update(86400)
    assert.deepEqual(Array.from(position.array),noon)
  }finally{
    clock.dispose()
    map.dispose()
  }
  assert.equal(group.children.length,0)
})
