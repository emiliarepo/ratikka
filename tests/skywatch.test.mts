import test from 'node:test'
import assert from 'node:assert/strict'
import {Ground} from '../web/town/ground/spatial.js'
import {ageOf} from '../web/life/people/body/look.js'
import {createWalkers,roomToStop} from '../web/life/walkers/index.js'
import {createAttention} from '../web/life/people/attention.js'
import {createSkywatch,gather,watchingTogether,type Gathering} from '../web/life/people/skywatch.js'
import {Route} from '../web/core/route.js'
import type {StreetPerson} from '../web/life/people/index.js'

const focus={x:0,y:0,z:0},midnight={busy:1,burst:{x:12,y:62,z:-98}}
const loops=Array.from({length:12},(_,i)=>({hot:true,points:[[-60,i-6,4*i+1],[60,i-6,4*i+2],[60,30+i,4*i+3],[-60,30+i,4*i+4]] as [number,number,number][]}))
const ground=new Ground({cells:[]},{bridges:[],platforms:[]})
ground.surface=(x,z)=>({x,y:0,z,blocked:false,kind:'pavement',tile:'fixture'})

test('a few stop, lift their heads and walk on, in the same order at 15 and 60 Hz',()=>{
  function see(hz:number){
    const walkers=createWalkers({version:1,loops},ground,{},{platforms:[]}),attend=createAttention()
    const first=new Map<number,number>(),stopped=new Set<number>(),going=new Set<number>(),passed=new Set<number>()
    for(let i=0;i<8*hz;i++){
      const clock=86400+i/hz,people=walkers.update({clock,focus,midnight,limit:80})
      attend(people,{trams:[]},focus,clock)
      for(const p of people){
        if(p.sky&&!first.has(p.id))first.set(p.id,i/hz)
        const up=(p.heed?.[1]??0)*(p.heed?.[2]??0)
        if(p.pose==='stand'&&up>.33)stopped.add(p.id)
        if(i===2*hz&&p.speed>.9&&!p.sky)passed.add(p.id)
        if(i>6*hz&&stopped.has(p.id)&&p.speed>.8&&up<.2)going.add(p.id)
      }
    }
    walkers.dispose()
    assert.ok(stopped.size>=2&&passed.size>1&&going.size>=2,JSON.stringify([first.size,stopped.size,passed.size,going.size]))
    assert.ok(new Set(first.values()).size>1&&Math.min(...first.values())>=.15)
    return first
  }
  const slow=see(15),fast=see(60)
  assert.deepEqual(new Set(slow.keys()),new Set(fast.keys()))
  for(const [id,t] of slow)assert.ok(Math.abs((fast.get(id)??0)-t)<=1/15+.001)
})

for(const hz of [15,60])test(`at ${hz} Hz companions settle beside a sky watcher instead of shuffling into line`,()=>{
  const walkers=createWalkers({version:1,loops},ground,{},{platforms:[]})
  const stopped=new Set<number>()
  for(let i=0;i<5*hz;i++){
    const clock=86400+i/hz,people=walkers.update({clock,focus,midnight,season:'winter',weather:'clear',limit:80})
    for(const p of people){
      if(!p.sky||p.leader===undefined||clock-p.sky.from<1.6)continue
      const other=people.find(q=>q.id===p.leader)
      if(other?.pose!=='stand')continue
      assert.equal(p.pose,'stand')
      assert.ok(Math.hypot(p.x-other.x,p.z-other.z)>.6)
      stopped.add(p.id)
    }
  }
  walkers.dispose()
  assert.ok(stopped.size>=2)
})

test('no extra stop on a crossing, a road, the rails or beside open tram doors',()=>{
  const length=160,points=Array.from({length:length+1},(_,x):[number,number,number]=>[x-80,0,0])
  const route=new Route('4-0',{length,first:0,last:length,points,speed:points.map(()=>20),stops:[]})
  const tram={key:'4-0',s:80,uid:'t',speed:0,stock:'x54',number:400,player:true,doors:1,doorSide:1} as const
  for(const party of [undefined,{crowd:()=>1,brightest:()=>midnight.burst}])for(const kind of ['crossing','road','tracks','doors','pavement']){
    const land=new Ground({cells:[]},{bridges:[],platforms:[]})
    land.surface=(x,z)=>({x,y:0,z,blocked:false,kind:kind==='road'||kind==='tracks'?kind:'pavement',tile:'fixture'})
    const paths=loops.map(l=>({hot:true,points:l.points.map(([x,z,id])=>[x,z-1.6,id,0,kind==='crossing'] as const)}))
    const sim=createWalkers({version:1,loops:paths},land,{'4-0':route},{platforms:[]})
    let near=0,stops=0
    for(let i=0;i<32;i++){
      const people=sim.update({clock:86400+i/15,focus,limit:80,midnight:{...midnight,party},season:party?'winter':undefined,trams:kind==='doors'?[tram]:[]})
      for(const p of people)if((p.id>=1000000||p.leader!==undefined)&&Math.abs(p.x)<12&&Math.abs(p.z)<3.8){
        near++
        if(p.sky)stops++
      }
    }
    sim.dispose()
    assert.ok(near>0,kind)
    assert.equal(stops>0,kind==='pavement',kind)
  }
})

for(const hz of [15,60])test(`${hz} Hz: passengers watch through their own window, then settle back`,()=>{
  const watch=createSkywatch(),people:StreetPerson[]=Array.from({length:48},(_,id)=>({...focus,id,yaw:0,pose:'sit',speed:0,windowSide:1}))
  const sky={busy:1,burst:{x:82,y:60,z:-38}}
  const noticed=new Set<number>(),last=new Map<number,number>()
  for(let i=0;i<=6*hz;i++){
    watch.begin(sky,86400+i/hz)
    for(const p of people){
      const [turn,nod,share]=watch.windowLook(p)??[0,0,0]
      const yaw=turn*share
      assert.ok(Math.abs(yaw-(last.get(p.id)??0))*hz<3)
      last.set(p.id,yaw)
      if(share>.8){
        assert.ok(turn<-.8&&turn>=-1.15&&nod>.25&&nod<=.4)
        noticed.add(p.id)
      }
      if(share>0)for(const skip of [{reads:true},{driving:true},{drowsy:true},{windowSide:0}])assert.equal(watch.windowLook({...p,...skip}),undefined)
    }
  }
  assert.ok(noticed.size>5&&noticed.size<40)
  assert.ok([...last.values()].every(t=>t===0))
  for(let i=0;i<2*hz;i++){
    watch.begin(sky,20+i/hz)
    for(const p of people)assert.equal(watch.windowLook({...p,windowSide:-1}),undefined)
  }
})

test('a changing sky does not whip the head around, and the last look fades when the sky empties',()=>{
  const watch=createSkywatch(),people:StreetPerson[]=Array.from({length:24},(_,id)=>({...focus,id,yaw:0,speed:0,pose:'sit',windowSide:1}))
  const sky={busy:1,burst:{x:82,y:60,z:-38}}
  watch.begin(sky,0)
  for(const p of people)watch.windowLook(p)
  watch.begin(sky,.9)
  watch.begin(sky,1.6)
  const p=people.find(p=>watch.windowLook(p)?.[2]===1)
  assert.ok(p)
  const before=watch.windowLook(p)
  watch.begin({busy:1,burst:{x:-82,y:60,z:-38}},1.7)
  assert.deepEqual(watch.windowLook(p),before)
  watch.begin(undefined,1.8)
  assert.equal(watch.windowLook(p)?.[2],1)
  watch.begin(undefined,2.2)
  assert.ok(Math.abs((watch.windowLook(p)?.[2]??0)-.5)<.01)
  watch.begin(undefined,2.7)
  assert.equal(watch.windowLook(p),undefined)
  watch.begin(sky,1)
  assert.equal(watch.windowLook(p),undefined)
})

test('one view per group, with time for the others to notice it and a walk home after a minute or two',()=>{
  const first={x:26,y:68,z:-62},second={x:-71,y:46,z:-83}
  for(const hz of [15,60]){
    let calls=0,target=first
    const party={crowd:()=>1,brightest:()=>{calls++;return target}}
    const group:Gathering={check:0,changed:0}
    const start:number[]=[],turn:number[]=[]
    for(let i=0;i<125*hz;i++){
      const clock=i/hz
      if(clock>=1.5)target=second
      gather(group,party,742932976,focus,0,clock,()=>true)
      for(let n=0;n<5;n++){
        const g=watchingTogether(group,clock,n*.17)
        if(g)start[n]??=clock
        if(g?.target===second)turn[n]??=clock
        if(clock>121)assert.ok(!g)
      }
      if(i===hz)assert.equal(calls,1)
      if(i===3*hz)assert.equal(calls,2)
      if(i===60*hz)assert.equal(watchingTogether(group,clock)?.target,second)
    }
    assert.equal(new Set(start).size,5)
    assert.equal(new Set(turn).size,5)
    assert.ok(1.6<=turn[0]&&turn[4]<=2.6)
    assert.ok(calls<=76)
  }
})

for(const hz of [15,60])test(`neighbours come out and turn to a local light at ${hz} Hz`,()=>{
  const walkers=createWalkers({version:1,loops},ground,{},{platforms:[]}),attend=createAttention()
  const here={x:12,y:62,z:-98},away={x:-36,y:63,z:-122}
  let target=here
  const party={crowd:()=>1,brightest:()=>target}
  const night={busy:1,party},input={season:'winter',weather:'clear',focus,limit:120} as const
  const empty=walkers.update({...input,clock:86400,midnight:{busy:1,party:{crowd:()=>0,brightest:()=>assert.fail()}}})
  walkers.update({...input,clock:86398})
  assert.deepEqual(empty.map(p=>p.id),walkers.update({...input,clock:86400}).map(p=>p.id))
  walkers.update({...input,clock:86395})
  const seen=new Map<number,number>()
  for(let i=0;i<=4*hz;i++){
    const clock=86400+i/hz
    if(i===hz)target=away
    const people=walkers.update({...input,clock,midnight:night})
    attend(people,{trams:[]},focus,clock)
    assert.equal(new Set(people.map(p=>p.id)).size,people.length)
    for(const p of people)if(p.sky&&!seen.has(p.id))seen.set(p.id,i/hz)
    if(i!==4*hz)continue
    assert.ok(people.length>empty.length&&people.length<=input.limit)
    const groups=people.filter(p=>p.sky&&p.leader===undefined).map(p=>[p,...people.filter(q=>q.leader===p.id)])
    assert.ok(groups.some(g=>g.some(p=>p.pointing)))
    for(const group of groups){
      const raising=group.filter(p=>p.pointing)
      assert.ok(raising.length<=1)
      if(group.some(p=>ageOf(p.id)<13)&&raising.length)assert.ok(ageOf(raising[0].id)<13)
    }
    assert.ok(groups.some(g=>g.length===1)&&groups.every(g=>g.length<=5))
    const friends=groups.find(g=>g.length>=4)!
    assert.ok(friends)
    assert.ok(people.some(p=>!p.sky&&p.speed>.9))
    const turns=friends.map(p=>seen.get(p.id)!)
    assert.equal(new Set(turns).size,turns.length)
    for(const p of friends){
      assert.equal(p.sky?.target,away)
      assert.ok((p.heed?.[1]??0)>.3)
      assert.ok(p.speed<.15)
    }
  }
  walkers.dispose()
})

test('when a wall cuts off the view, people keep walking',()=>{
  const land=new Ground({cells:[]},{bridges:[],platforms:[]})
  land.surface=(x,z)=>({x,y:0,z,blocked:z< -7,kind:'pavement',tile:'fixture'})
  const party={crowd:()=>1,brightest:()=>midnight.burst}
  const walkers=createWalkers({version:1,loops},land,{},{platforms:[]})
  let near=0
  for(let i=0;i<45;i++){
    const people=walkers.update({clock:86400+i/15,season:'winter',focus,midnight:{...midnight,party},limit:80})
    for(const p of people)if(p.z<3){
      near++
      assert.ok(!p.sky)
    }
  }
  walkers.dispose()
  assert.ok(near>0)
})

test('alternating clear and hidden bursts make one stop, then six seconds of empty sky send the group home',()=>{
  const visible={x:10,y:55,z:-10},hidden={x:0,y:68,z:20}
  let clock=0,stops=0,going=0,watching=false
  const party={crowd:()=>1,brightest:()=>clock>=40||clock<30&&Math.floor(clock/2)%2===0?visible:hidden}
  const group:Gathering={check:0,changed:0}
  for(let i=0;i<125*15;i++){
    clock=i/15
    gather(group,party,742932976,focus,0,clock,(_,p)=>p===visible)
    const look=watchingTogether(group,clock)
    if(look){
      assert.equal(look.target,visible)
      if(!watching)stops++
    }else if(watching)going=clock
    watching=!!look
  }
  assert.equal(stops,1)
  assert.ok(going>=36&&going<38,String(going))
})

test('leave half a metre at the station railing, its end and the post behind a group',()=>{
  const tiles=new Map([['-2_-1',{x:-384,z:-192,barriers:[[0,75,[9426,9918,-1155,71]]]}]])
  const place={x:-300.23,y:4.37,z:-92.05}
  assert.equal(roomToStop(tiles,place),false)
  assert.equal(roomToStop(tiles,{...place,z:-91.61}),true)
  assert.equal(roomToStop(tiles,{...place,x:-301.7}),false)
  assert.equal(roomToStop(tiles,{...place,x:-301.85}),true)
  assert.equal(roomToStop(undefined,place,()=>[{ahead:.04,along:.1,across:0,wide:.1}]),false)
  const deck=new Map([['-2_-1',{x:-384,z:-192,barriers:[[0,75,[9426,9918,-1155,71],[1150,1150]]]}]])
  assert.equal(roomToStop(deck,place),true)
})
