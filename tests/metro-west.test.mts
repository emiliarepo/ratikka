import {complete} from '../web/core/works.js'
import { islandCanopy } from '../web/stations/parts/platforms/islands.js';
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {CanvasTexture,Group,Mesh,Raycaster,Texture,Vector3} from 'three'
import {accessPoints} from '../web/stations/parts/entrances/index.js'
import {passage} from '../web/stations/parts/passage/layout.js'
import {PassageWalk} from './fixtures/passage-walk.mjs'
import {harbourMouth} from '../web/stations/metro/ruoholahti/junction.js'
import {Batch,stationFrame,type Station} from '../web/stations/parts/platforms/frame.js'
import {harbourPlatform} from '../web/stations/metro/ruoholahti/harbour.js'
import {suspendedClock} from '../web/stations/metro/west/clock.js'
import {WestPanels} from '../web/stations/metro/west/panels.js'
import {iceField} from '../web/stations/metro/west/platform.js'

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

const harbourRoutes=()=>accessPoints([ruoho]).map(p=>passage(ruoho,p,0))

test('Ruoholahti has exact common floor/shaft geometry and physically joined side walls',()=>{
  const [a,b]=harbourRoutes()
  for(const route of [a,b]){
    assert.ok(route.hall&&route.harbour)
    assert.deepEqual(route.hall.exits,['A','B'])
    assert.equal(route.hall.fixtures.filter(f=>f.kind==='lift').length,2)
  }
  assert.ok(a.hall&&b.hall&&a.harbour&&b.harbour)
  for(let s=0;s<a.length;s+=.07){
    for(const d of [-1.4,0,1.4])assert.deepEqual(a.sample(s,d),b.sample(s,d))
  }
  const h=a.harbour,{gateS,gateZ}=h
  // The narrow opening is a perpendicular jamb in the SAME world plane,
  // at the same elevation. Every point across it joins, not just its centre.
  for(const d of [-1.22,-.47,0,.47,1.22]){
    const q=h.side(h.sideLength,d),p=a.sample(gateS+d,gateZ)
    assert.ok(Math.hypot(p.x-q.x,p.y-q.y,p.z-q.z)<1e-8)
    assert.ok(Math.abs(Math.cos(p.bearing-q.bearing))<1e-8)
  }
  const p=h.side(0),origin=h.street(h.b)
  assert.ok(Math.hypot(p.x-origin.x,p.y-origin.y,p.z-origin.z)<1e-8)
  assert.equal(h.street(h.a).y,a.sample(0).y)
  assert.equal(h.street(h.b).y,3.771)
  assert.ok(Math.abs(Math.sin(a.sample(0).bearing-p.bearing))>.96)
  // The brace is a small-world tool; it may not cross itself or briefly
  // enter the shared hall before reaching the marked jamb.
  for(let s=.02;s<h.sideLength-.18;s+=.02){
    for(const d of [-1.2,0,1.2]){
      const p=h.side(s,d)
      const g=h.project(p.x,p.z)
      assert.ok(g.offset>=gateZ-.04,'B wall clips inside hall prematurely')
    }
  }
})

test('Ruoholahti walks from either real door, across the hall, and to the deck and back at 15/60 Hz',()=>{
  const [a,b]=harbourRoutes(),hub=a.harbour!
  for(const hz of [15,60])for(const src of [a,b])for(const target of ['other','platform','reverse-deck'] as const){
    const fromDeck=target==='reverse-deck'
    const p={...(fromDeck?src.sample(src.length):src===a?src.sample(0):hub.side(0)),pitch:.01}
    const walk=new PassageWalk(src,src.entrance,!fromDeck,p)
    const advance=(stop:()=>boolean)=>{
      for(let tick=0;!stop()&&!walk.reached&&tick<hz*185;tick++){
        for(let frame=0;frame<60/hz&&!stop()&&!walk.reached;frame++){
          const {x,y,z,bearing}=p
          walk.step(p,{forward:1},1/60)
          assert.ok(Math.hypot(p.x-x,p.y-y,p.z-z)<.1,'walker jumped across the door')
          assert.ok(Math.abs(Math.atan2(Math.sin(bearing-p.bearing),Math.cos(bearing-p.bearing)))<.13,
            'walker yaw snapped across the door')
        }
      }
      assert.ok(stop(),src.label+' '+target+' '+hz+' '+walk.s)
    }
    const yaw=src.sample(hub.gateS).bearing
    if(fromDeck){
      advance(()=>walk.s<=hub.gateS+.015)
      if(src===b){
        p.bearing=yaw+Math.PI/2
        advance(()=>walk.inSideCorridor)
      }
    }else if(src===b){
      advance(()=>!walk.inSideCorridor)
      advance(()=>walk.offset<.1)
      p.bearing=yaw+(target==='other'?Math.PI:0)
    }else if(target==='other'){
      advance(()=>walk.s>=hub.gateS-.015)
      p.bearing=yaw+Math.PI/2
      advance(()=>walk.inSideCorridor)
    }
    advance(()=>!!walk.reached)
    if(target==='platform'){
      assert.equal(walk.reached,'platform')
      const q=src.sample(src.length)
      assert.ok(Math.hypot(p.x-q.x,p.y-q.y,p.z-q.z)<.1)
    }else{
      const to=(src===a)===(target==='other')?b:a
      assert.equal(walk.reached,'street')
      assert.equal(walk.exitEntrance,to.entrance)
      const q=hub.street(to.entrance)
      assert.ok(Math.hypot(p.x-q.x,p.y-q.y,p.z-q.z)<.1)
    }
  }
})

test('Ruoholahti side-wall lip blocks a near miss, not the signed doorway',()=>{
  const [a]=harbourRoutes(),h=a.harbour!
  const s=h.gateS-harbourMouth.half+.022,pose=a.sample(s,1.19)
  const p={...pose,pitch:0},walk=new PassageWalk(a,a.entrance,true,p)
  walk.s=s;walk.offset=1.19
  Object.assign(p,pose,{bearing:pose.bearing+Math.PI/2})
  for(let i=0;i<240;i++)walk.step(p,{forward:1},1/60)
  assert.equal(walk.inSideCorridor,false)
  assert.ok(walk.offset<=h.gateZ-harbourMouth.clearance+.0001)
})

for(const high of [false,true])test('Ruoholahti has enclosed galleries and a real crossing at the landing, high='+high,()=>{
  const f=stationFrame(ruoho),landing=f.local(ruoho.entrances[0].landing)
  const kit=new Group(),map=new Texture()
  const solids=new Batch(f.world,undefined,{floor:0}),rock=new Batch(f.world,map)
  const discs:{x:number;z:number;r:number}[]=[]
  complete(harbourPlatform(f,landing,solids,rock,(x,z,r)=>discs.push({x,z,r}),()=>{},high))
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

test('West entrance lettering and maps keep their proportions on tall and wide frames',()=>{
  const g=new Group(),skin=new WestPanels(([x,y,z])=>[x*1.35,y,z],new CanvasTexture())
  for(const [key,w,h] of [['map',2.2,.83],['blade',2.64,.42],['board',1.81,.31]] as const)
    skin.panel(key,[0,0,0],[w,0,0],[w,h,0],[0,h,0])
  const release=skin.finish(g)
  try{
    const panel=g.children[0]
    assert(panel instanceof Mesh)
    const p=panel.geometry.getAttribute('position'),uv=panel.geometry.getAttribute('uv')
    let printed=0
    for(let i=0;i<p.count;i+=4){
      const w=uv.getX(i+1)-uv.getX(i),h=uv.getY(i+3)-uv.getY(i)
      if(w<.01||h<.01)continue
      const ratio=(p.getX(i+1)-p.getX(i))/(p.getY(i+3)-p.getY(i))
      assert(Math.abs(ratio*h/w-1)<.001,`physical ${ratio}, artwork ${w/h}`)
      printed++
    }
    assert.equal(printed,3)
  }finally{release()}
})

test('Ruoholahti hall clock tracks the game minute and releases the hands',()=>{
  const group=new Group(),clock=suspendedClock([0,3,1.38],new Batch(p=>p),p=>p,group)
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
  }
  assert.equal(group.children.length,0)
})

test('western island vaults retain low track edges and open above the boarding aisle', () => {
    assert.ok(islandCanopy('ice', 0) > islandCanopy('sea', 0));
    for (const theme of ['ice', 'sea'] as const) {
        assert.ok(islandCanopy(theme, 0) - islandCanopy(theme, 1) > 1);
        assert.equal(islandCanopy(theme, -.5), islandCanopy(theme, .5));
        assert.ok(islandCanopy(theme, .5) > 6.7);
        assert.ok(islandCanopy(theme, 1) < 6);
    }
});
