import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {InstancedMesh} from 'three'
import type {Ground} from '../web/town/ground/spatial.js'
import {createHetki,type HetkiFrame} from '../web/life/encounters/index.js'
import {castPose} from './fixtures/cast.mjs'
import {createTimeline,interpolateWaypoints,isGateOpen} from '../web/life/encounters/choreography.js'
import {setPieceSites,type SetPieceSite} from '../web/life/encounters/setpieces.js'
import {lawns,programme} from '../web/life/encounters/popups.js'

/** The people first, then every kind of prop. */
function snapshot({group,cast}:ReturnType<typeof createHetki>){
  const props=group.children
    .filter((m):m is InstancedMesh=>m instanceof InstancedMesh&&m.visible)
    .map(m=>{
      const values=Array.from(m.instanceMatrix.array.subarray(0,m.count*16))
      assert.ok(values.every(Number.isFinite),'all matrix entries must be finite')
      return values
    })
  const people=castPose(cast)
  assert.ok(people.every(Number.isFinite))
  return people.length?[people,...props]:props
}

function makeFixture(blocked=false){
  const ground:Pick<Ground,'surface'>={
    surface:(x,z,y=0)=>({x,z,kind:'pavement',source:'plaza',blocked,y,tile:'fixture'})
  }
  return createHetki({paths:{platforms:[]},routes:{},ground})
}

function activeCtx(site:SetPieceSite,clock:number):HetkiFrame{
  const season=site.gate.seasons?.[0]??'summer'
  const hour=site.gate.fromHour!==undefined?site.gate.fromHour+1:12
  const weather=site.gate.weather?.[0]??(site.gate.dry===false?'rain':'clear')
  const wind=site.gate.minWind!==undefined?site.gate.minWind+.15:.3
  return {time:clock,clock,hour:hour%24,season,weather,wind}
}

test('choreography timeline loops deterministically across all beats',()=>{
  const tl=createTimeline([
    {phase:'approach',duration:2},
    {phase:'buildup',duration:3},
    {phase:'punchline',duration:1},
    {phase:'reset',duration:2}
  ])
  assert.equal(tl.duration,8)
  assert.equal(tl.sample(0).phase,'approach')
  assert.equal(tl.sample(1.99).phase,'approach')
  assert.equal(tl.sample(2.01).phase,'buildup')
  assert.equal(tl.sample(5.5).phase,'punchline')
  assert.equal(tl.sample(7.5).phase,'reset')
  assert.deepEqual(tl.sample(10.5),tl.sample(2.5))
  const wp=interpolateWaypoints([{x:0,z:0},{x:10,z:0}],.5)
  assert.equal(wp.x,5)
  assert.equal(wp.z,0)
})

test('gate evaluation handles seasons, overnight hours, weather and wind',()=>{
  assert.equal(isGateOpen({seasons:['winter'],fromHour:16,toHour:8},{hour:20,season:'winter'}),true)
  assert.equal(isGateOpen({seasons:['winter'],fromHour:16,toHour:8},{hour:3,season:'winter'}),true)
  assert.equal(isGateOpen({seasons:['winter'],fromHour:16,toHour:8},{hour:12,season:'winter'}),false)
  assert.equal(isGateOpen({seasons:['winter'],fromHour:16,toHour:8},{hour:20,season:'summer'}),false)
  assert.equal(isGateOpen({weather:['rain'],minWind:.7},{hour:12,season:'summer',weather:'rain',wind:.2}),true)
  assert.equal(isGateOpen({weather:['rain'],minWind:.7},{hour:12,season:'summer',weather:'clear',wind:.8}),true)
  assert.equal(isGateOpen({weather:['rain'],minWind:.7},{hour:12,season:'summer',weather:'clear',wind:.3}),false)
})

test('all 24 multi-beat set-pieces progress across beats and match at 15 Hz vs 60 Hz',()=>{
  assert.equal(setPieceSites.length,24)
  const h=makeFixture()
  try {
    for(const site of setPieceSites){
      const eye={x:site.x+6,y:site.y+2,z:site.z+6}
      // Sample each beat midpoint and verify poses progress
      let cursor=0
      const beatSnapshots:number[][][]=[]
      for(const beat of site.timeline.beats){
        const t=cursor+beat.duration*.5
        cursor+=beat.duration
        h.update(activeCtx(site,t),eye,{})
        assert.equal(h.group.visible,true,`${site.id} should be visible during ${beat.phase}`)
        const snap=snapshot(h)
        assert.ok(snap.length>0,`${site.id} should emit meshes during ${beat.phase}`)
        beatSnapshots.push(snap)
      }
      // At least two beats must produce distinct geometry/poses
      const distinct=new Set(beatSnapshots.map(s=>JSON.stringify(s)))
      assert.ok(distinct.size>=2,`${site.id} must animate across beats`)

      // 15 Hz vs 60 Hz determinism at the same simulation clock
      const targetTime=site.timeline.duration*.42
      const run=(hz:number)=>{
        for(let i=0;i<=hz;i++){
          const t=targetTime-1+i/hz
          h.update(activeCtx(site,t),eye,{})
        }
        return snapshot(h)
      }
      const at15=run(15)
      const at60=run(60)
      assert.deepEqual(at15,at60,`${site.id} must match identically at 15 Hz and 60 Hz`)

      // Pause holds pose (same clock, different frame time)
      h.update({...activeCtx(site,targetTime),time:targetTime+99,clock:targetTime},eye,{})
      assert.deepEqual(snapshot(h),at60,`${site.id} must hold pose when paused`)
    }
  } finally {
    h.dispose()
  }
})

test('set-pieces respect season/weather/hour gating, clearance, culling and disposal',()=>{
  const h=makeFixture()
  const lucia=setPieceSites.find(s=>s.id==='lucia-procession')!
  const umbrella=setPieceSites.find(s=>s.id==='harbour-umbrella')!
  const queue=setPieceSites.find(s=>s.id==='wrong-queue')!

  // Lucia: winter dark only (Stockmann window is nearby all day in winter, so compare emitted instances)
  const luciaEye={x:lucia.x+5,y:lucia.y+2,z:lucia.z+5}
  h.update({time:4,clock:4,hour:20,season:'winter'},luciaEye,{})
  assert.equal(h.group.visible,true)
  const darkCount=snapshot(h).reduce((n,m)=>n+m.length,0)
  h.update({time:4,clock:4,hour:12,season:'winter'},luciaEye,{})
  const dayCount=snapshot(h).reduce((n,m)=>n+m.length,0)
  assert.ok(darkCount>dayCount,'Lucia procession should add instances in winter darkness')
  h.update({time:4,clock:4,hour:20,season:'summer'},luciaEye,{})
  assert.equal(h.group.visible,false)

  // Harbour umbrella: rain or high wind
  const umbEye={x:umbrella.x+5,y:umbrella.y+2,z:umbrella.z+5}
  h.update({time:6,clock:6,hour:14,season:'summer',weather:'rain',wind:.85},umbEye,{})
  assert.equal(h.group.visible,true)
  h.update({time:6,clock:6,hour:14,season:'summer',weather:'clear',wind:.2},umbEye,{})
  assert.equal(h.group.visible,false)

  // Walker clearance & distance culling
  const qEye={x:queue.x+5,y:queue.y+2,z:queue.z+5}
  h.update(activeCtx(queue,5),qEye,{})
  assert.equal(h.group.visible,true)
  h.update(activeCtx(queue,5),qEye,{walker:{x:queue.x,y:queue.y,z:queue.z}})
  assert.equal(h.group.visible,false)
  h.update(activeCtx(queue,5),{x:queue.x+200,y:queue.y+2,z:queue.z},{})
  assert.equal(h.group.visible,false)

  // Clean disposal
  h.dispose()
  assert.equal(h.group.children.length,0)

  // Blocked ground surface prevents land set-piece from spawning
  const blocked=makeFixture(true)
  blocked.update(activeCtx(queue,5),qEye,{})
  assert.equal(blocked.group.visible,false)
  blocked.dispose()
})

test('voiced set-pieces match media/score/voices/lines.tsv and emit a nearby speaker within 18 m',()=>{
  const tsv=readFileSync(new URL('../media/score/voices/lines.tsv',import.meta.url),'utf8')
  const roles=new Set(tsv.trim().split('\n').slice(1).map(line=>line.split('\t')[0].replace(/-(fi|en|sv)$/,'')))
  const voiced=setPieceSites.filter(s=>s.voice)
  assert.equal(voiced.length,10,'Expected 10 voiced set-pieces')
  const h=makeFixture()
  for(const site of voiced){
    assert.ok(roles.has(site.voice!),`Missing voice role ${site.voice} in media/score/voices/lines.tsv`)
    const nearEye={x:site.x+6,y:site.y+1.6,z:site.z+4}
    const speaker=h.update(activeCtx(site,5),nearEye,{})
    assert.ok(speaker,`Expected speaker for ${site.id}`)
    assert.equal(speaker.role,site.voice)
    assert.equal(speaker.visible,true)
    const farEye={x:site.x+25,y:site.y+1.6,z:site.z}
    const silent=h.update(activeCtx(site,5),farEye,{})
    assert.equal(silent,undefined,`Speaker for ${site.id} must stay silent beyond 18 m`)
  }
  h.dispose()
})

test('city gatherings rotate between visits and hold their site across midnight',()=>{
  const schedule=(hour:number,seed:number)=>lawns.map((_,i)=>programme(i,hour,seed))
  for(const seed of [0,1,79,0xffffffff]){
    const night=schedule(21,seed)
    assert.deepEqual(night,schedule(.75,seed))
    assert.equal(night.filter(act=>act==='rave').length,3)
    assert.equal(new Set([...night,...schedule(13,seed)].filter(Boolean)).size,12)
    assert.ok(schedule(2,seed).every(act=>!act))
  }
  assert.notDeepEqual(schedule(21,0),schedule(21,1))
})

test('all gatherings render on local meadows, clear on departure and reject blocked sites',t=>{
  let blocked=false
  const ground:Pick<Ground,'surface'>={surface:(x,z)=>({x,z,kind:'meadow',y:7,tile:'fixture',blocked})}
  const h=createHetki({paths:{platforms:[]},routes:{},ground,visitSeed:0})
  t.after(()=>h.dispose())
  const sets=new Set<string>()
  for(const [i,[x,z]] of lawns.entries()){
    for(const [xx,zz] of lawns.slice(i+1))assert.ok(Math.hypot(xx-x,zz-z)>290)
    for(const hour of [13,21]){
      if(!programme(i,hour,0))continue
      const frame={season:'summer',hour,time:hour*3600+2}
      const eye={x,y:9,z:z+14}
      h.update(frame,eye)
      const cue=h.rave
      if(programme(i,hour,0)==='rave'){
        assert.ok(cue)
        assert.deepEqual([cue.x,cue.y,cue.z],[x,8.5,z])
        sets.add(cue.set)
        h.update({...frame,hour:2},eye)
        assert.equal(h.rave,undefined)
        h.update(frame,eye)
      }else assert.equal(cue,undefined)
      // Bodies are made over a few frames, and headphones come with their owner.
      const settle=()=>{for(let k=0;k<40;k++)h.update(frame,eye)}
      settle()
      const active=snapshot(h)
      assert.ok(active.length>0,programme(i,hour,0))
      h.update(frame,{x:30000,y:9,z:30000})
      assert.deepEqual(snapshot(h),[])
      assert.equal(h.rave,undefined)
      settle()
      assert.deepEqual(snapshot(h),active)
      assert.deepEqual(h.rave,cue)
      blocked=true
      h.update(frame,eye)
      assert.deepEqual(snapshot(h),[])
      assert.equal(h.rave,undefined)
      blocked=false
    }
  }
  assert.deepEqual(sets,new Set(['helios','switchyard','orchid']))
})

test('stages and rinks light themselves at night only',t=>{
  const h=makeFixture()
  t.after(()=>h.dispose())
  for(const [id,least] of [['outdoor-concert',5],['ice-rink',4]] as const){
    const site=setPieceSites.find(s=>s.id===id)
    assert.ok(site)
    const at=(night:number)=>{
      h.update({...activeCtx(site,6),hour:20,night},{x:site.x,y:site.y+1.7,z:site.z+9})
      return h.lamps.map(lamp=>[...lamp] as const)
    }
    assert.deepEqual(at(0),[],id+' by day')
    const lamps=at(1)
    // The passes hold 80 lamps or more for the whole view.
    assert.ok(lamps.length>=least&&lamps.length<=8,`${id} lit ${lamps.length} lamps`)
    for(const [x,y,z,reach,power] of lamps){
      assert.ok(Math.hypot(x-site.x,z-site.z)<7.5&&y>site.y+4&&y<site.y+6,id+' lamp stands on its scene')
      assert.ok(reach>0&&reach<=12&&power>0&&power<40)
    }
    assert.ok(Math.abs(at(.5)[0][4]/lamps[0][4]-.5)<1e-9,'lamps rise with dusk')
  }
  h.update({season:'summer',hour:20,time:0,night:1},{x:30000,y:9,z:30000})
  assert.deepEqual(h.lamps,[],'no lamp stays on behind the player')
})

test('light from the front of the stage falls on the band',t=>{
  const h=makeFixture(),site=setPieceSites.find(s=>s.id==='outdoor-concert')
  assert.ok(site)
  t.after(()=>h.dispose())
  h.update({...activeCtx(site,6),hour:20,night:1},{x:site.x,y:site.y+1.7,z:site.z+9})
  const s=Math.sin(site.yaw),c=Math.cos(site.yaw)
  for(const side of [-2.1,0,2.1]){
    // The chest of each musician, facing the audience.
    const x=site.x+side*c+.2*s,z=site.z-side*s+.2*c,y=site.y+2.4
    let light=0
    for(const [lx,ly,lz,reach,power] of h.lamps){
      const dx=lx-x,dy=ly-y,dz=lz-z,d=dx*dx+dy*dy+dz*dz
      if(d>=reach*reach)continue
      light+=(1-d/reach**2)**2*power/(3.5+d)*Math.max(0,dx*s+dz*c)/Math.sqrt(d)
    }
    assert.ok(light>.5,`the musician at ${side} m gets ${light.toFixed(2)}`)
  }
})

test('sauna steam follows the opening door and the people coming out',()=>{
  const site=setPieceSites.find(s=>s.id==='sauna-break')!
  const h=makeFixture()
  const at=(clock:number)=>{
    const emitted:string[]=[]
    h.update({...activeCtx(site,clock),steam:(_x,_y,_z,_dx,_dz,from)=>emitted.push(from)},
      {...site,z:site.z-6},{})
    return emitted
  }
  assert.deepEqual(at(4),[])
  assert.deepEqual(at(9),['door'])
  assert.ok(at(15).includes('skin'))
  assert.deepEqual(at(22),[])
  h.dispose()
})

test('soft smoke rises from the flue of the sauna raft, wherever the raft has drifted',()=>{
  const site=setPieceSites.find(s=>s.id==='sauna-raft')!
  const h=makeFixture()
  for(const clock of [3,9,17]){
    const emitted:[number,number,number,string][]=[]
    h.update({...activeCtx(site,clock),steam:(x,y,z,_dx,_dz,from)=>emitted.push([x,y,z,from])},{...site,z:site.z-6},{})
    assert.equal(emitted.length,1)
    const [x,y,z,from]=emitted[0]!
    assert.equal(from,'flue')
    assert.ok(Math.hypot(x-site.x,z-site.z)<8&&y>site.y+3,`${x-site.x} ${y-site.y} ${z-site.z}`)
  }
  h.dispose()
})

test('the snow crew reserves the roof edge, pauses for a shortcut and leaves walking lines open',()=>{
  const shell={id:'flat',base:0,top:11,mesh:false,rings:[],tri:new Int16Array()}
  const tile={x:0,z:0,plants:[],props:[],buildings:[shell]}
  const ground={surface:(x:number,z:number)=>({x,z,y:0,kind:'pavement',blocked:false,tile:'0_0'}),
    tiles:new Map([['0_0',tile]])}
  const fronts={flat:[{wall:[10,10,24,10],doors:[],shops:[]}]}
  const make=(through:boolean)=>createHetki({paths:{platforms:[]},routes:{},ground,fronts,pieces:[],
    ways:()=>through?[[10,11,24,11]]:[]})
  const scene=make(false),path=make(true),eye={x:16,y:1.6,z:22}
  let calls=0
  function at(time:number,season='winter',h=scene){
    h.update({season,time,hour:10,whistle:()=>calls++},eye)
    return h.cast.filter(p=>p.wears==='hardhat')
  }
  assert.equal(at(2,'summer').length,0)
  assert.equal(at(2,'winter',path).length,0)
  assert.deepEqual(at(5).map(p=>p.y),[0,11])
  assert.ok(scene.cast.some(p=>p.pose==='walk'&&p.z>13))
  at(11.6);at(11.9)
  assert.equal(calls,1)
  assert.equal(at(16)[1].bow,.16)
  assert.ok(scene.cast.some(p=>p.pose==='walk'&&p.z<11))
  assert.ok(snapshot(scene).length>1)
  scene.dispose()
  path.dispose()
})

test('the shore path overlooks level inland ice, away from open sea and bridge decks',async()=>{
  const {fishingBay}=await import('../web/life/encounters/fishing.js')
  const shore=()=>[[70,80,110,80] as const]
  const water=(y:number,bridge=false)=>({surface:(x:number,z:number)=>({
    x,z,y:z<83?y+.4:y,kind:z<83?'gravel':bridge&&x>85?'bridge':'water',
    id:z<83?9:255,blocked:z>=83,tile:'0_0'})})
  const bay=fishingBay(water(23),shore,0,0)
  assert.ok(bay&&bay.y===23)
  assert.equal(fishingBay(water(0),shore,0,0),null)
  assert.equal(fishingBay(water(23,true),shore,0,0),null)
  assert.equal(fishingBay(water(23),()=>[],0,0),null)
  const tile={x:0,z:0,plants:[],props:[],ground:new Uint8Array([255])}
  const ground={...water(23),tiles:new Map([['0_0',tile]])}
  const h=createHetki({paths:{platforms:[]},routes:{},ground,ways:shore,pieces:[]})
  const at=(time:number,season='winter')=>{
    h.update({season,time,hour:11},{...bay.bank,y:25})
    return h.cast.map(p=>[p.id,p.x,p.z,p.pose])
  }
  assert.equal(at(0,'spring').length,0)
  const still=at(2)
  assert.equal(still.length,3)
  assert.deepEqual(at(32),still)
  assert.equal(at(40)[0][3],'walk')
  assert.equal(at(44)[0][3],'stand')
  assert.deepEqual(at(54),still)
  h.dispose()
})
