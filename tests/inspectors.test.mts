import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {Patrol,type Aboard,type Cabin,type Notice} from '../web/scene/inspectors/patrol.js'
import {emptyWallet,holdsTicket,inspectorsBoard,readWallet,VALID} from '../web/scene/inspectors/ticket.js'
import {flight,slide} from '../web/scene/inspectors/landing.js'
import {escort,platformSlide,type Vehicle} from '../web/scene/inspectors/vehicle.js'
import {audit,seeded} from '../qa/landings.mjs'

const cabin:Cabin={
  reach:[-12,12],half:1.2,doors:[-10,-3,4,10].map(z=>({z,side:1})),
  people:[-9,-7,-5.5,-4,-1,1,3,6,8].map((z,i)=>({x:i%2?.8:-.8,z})),
  lane:(_,x)=>Math.max(-.35,Math.min(.35,x))
}
function ride(z:number,random=seeded(4)){
  const now={player:{x:0,z,speed:0},open:1,stop:3},lines:Notice[]=[]
  const patrol=new Patrol(cabin,now,3,line=>lines.push(line),random)
  const run=(seconds:number,until=()=>false,each?:()=>void)=>{
    for(let t=0;t<seconds&&!until();t+=1/30){each?.();patrol.update(1/30,now)}
  }
  return {now:now as {player:{x:number;z:number;speed:number};open:number;stop:number},patrol,lines,run}
}

test('a ticket works from purchase until it runs out',()=>{
  const w=emptyWallet()
  assert.equal(holdsTicket(w,1000),false)
  w.bought=1000
  assert.equal(holdsTicket(w,1000),true)
  assert.equal(holdsTicket(w,999+VALID),true)
  assert.equal(holdsTicket(w,1000+VALID),false)
  assert.equal(holdsTicket(w,900),false,'the clock moved back')
  for(const value of [null,7,[],{bought:'x',rides:-3,rest:NaN}])assert.deepEqual(readWallet(value),emptyWallet())
  assert.deepEqual(readWallet({bought:5,rides:2.7,rest:9999}),{bought:5,rides:2,rest:24})
})
test('nobody is checked on the first ride, and later visits are rare',()=>{
  const w=emptyWallet(),random=seeded(9)
  for(let i=0;i<500;i++)assert.equal(inspectorsBoard(w,10,()=>0),false)
  w.rides=1
  let visits=0,last=-99
  for(let i=0;i<20000;i++)if(inspectorsBoard(w,10,random)){
    assert(i-last>24)
    visits++;last=i
  }
  assert(visits>300&&visits<700,String(visits))
  w.rest=0
  assert.equal(inspectorsBoard(w,1,()=>0),false,'too close to the last stop')
})
test('inspectors check other passengers before they reach the player',()=>{
  const {now,patrol,run,lines}=ride(8)
  let checks=0,was=false
  run(120,()=>patrol.asking,()=>{
    now.open=0
    const checking=patrol.officers.some(o=>o.checking)
    if(checking&&!was)checks++
    was=checking
  })
  assert(patrol.asking)
  assert(checks>=3,String(checks))
  assert.deepEqual(lines,['hello','ask'])
  patrol.answer(true)
  assert.equal(patrol.phase,'working')
  run(120,()=>patrol.phase==='leaving')
  now.open=1;now.stop=4
  run(60,()=>patrol.phase==='gone')
  assert.equal(patrol.phase,'gone')
  assert.deepEqual(lines,['hello','ask','thanks','goodbye'])
})
test('a player without a ticket gets time, one search and then the door',()=>{
  const {patrol,run,now}=ride(8)
  run(120,()=>patrol.asking,()=>{now.open=0})
  const before=patrol.patience
  patrol.search();patrol.search()
  assert.equal(patrol.patience,before+9)
  assert.equal(patrol.canSearch,false)
  run(60,()=>patrol.patience<=0)
  assert(patrol.patience<=0)
  patrol.answer(false)
  assert(patrol.holding)
  patrol.release()
  assert.equal(patrol.phase,'leaving')
})
test('a stroll behind their backs works and a sprint does not',()=>{
  const caught=(speed:number)=>{
    let count=0
    for(let seed=0;seed<30;seed++){
      const {patrol,run,now}=ride(8,seeded(seed))
      run(200,()=>patrol.asking||patrol.phase==='leaving',()=>{
        now.open=0
        // Wait until both are busy with other people, then pass.
        const ahead=patrol.officers.map(o=>({gap:now.player.z-o.z,busy:o.checking})).filter(o=>o.gap>-.2)
        const go=now.player.speed>0||ahead.some(o=>o.gap<3&&o.busy)
        now.player.speed=go?speed:0
        if(go)now.player.z-=speed/30
      })
      if(patrol.asking)count++
    }
    return count
  }
  const n=30,stroll=caught(1.6),sprint=caught(4)
  assert(stroll>1&&stroll<n*.8,'strolls caught: '+stroll)
  assert.equal(sprint,30)
})
test('a throw starts at the door, clears the roofs and ends exactly on target',()=>{
  const from={x:1,y:3,z:2},to={x:30,y:1,z:-8},arc=flight(from,to,18)
  assert(Math.abs(arc.at(0).y-from.y)<1e-9&&arc.at(0).x===from.x)
  assert.deepEqual(arc.at(arc.time),to)
  let top=0
  for(let i=0;i<=200;i++)top=Math.max(top,arc.at(arc.time*i/200).y)
  assert(Math.abs(top-21)<.05)
  assert(arc.time>3&&arc.time<5)
})
test('a slide stops before the end of the platform',()=>{
  const at=(d:number)=>d>-14&&d<6?{x:d,y:0,z:0,bearing:0,pitch:0}:null
  const run=slide(at)
  assert.equal(run.direction,-1)
  assert(run.length>11&&run.length<13)
  for(let d=0;d<40;d+=.5)assert(run.at(d))
  assert.equal(slide(d=>d===0?at(0):null).length,0)
})
test('the target stays inside the warning strip and shrinks on a narrow platform',()=>{
  const foot={x:0,y:0,z:.7,bearing:0,pitch:0},rail={x:0,z:-1}
  // The platform runs from its edge at z 0 to its far side.
  const run=(width:number)=>platformSlide(foot,rail,(along,inset)=>{
    const z=foot.z+inset
    return z>=0&&z<=width&&Math.abs(along)<40?{...foot,x:along,z}:null
  })
  for(const [width,house] of [[6,1.1],[3.6,1.1],[3.2,.9],[2.4,.5]] as const){
    const exit=run(width)
    assert(exit.kind==='slide')
    assert.equal(exit.house,house)
    const end=exit.at(exit.length)
    assert(end.z-house>=1.2&&end.z+house<=width,width+' '+end.z)
    assert(exit.length>=6)
    for(let d=0;d<exit.length;d+=.3){const p=exit.at(d);assert(p.z>=foot.z&&p.z<=width)}
  }
  const narrow=run(1.9)
  assert(narrow.kind==='slide')
  assert.equal(narrow.house,0)
  assert(narrow.length>20,'a slide without a target')
})
test('the same escort finds a door in any vehicle',()=>{
  const rider={x:-.3,y:0,z:7,bearing:0,pitch:0},now:{player:Aboard['player'];open:number;stop:number}={player:{x:0,z:7,speed:0},open:0,stop:1}
  const v:Vehicle={id:'x',cabin:{...cabin,doors:[...cabin.doors,{z:7.4,side:-1}]},now,rider,stopsLeft:3,speed:0,rate:1,
    rise(){},place:p=>({...p,y:0,yaw:0}),throwOut:()=>null}
  for(let i=0;i<300;i++)assert.equal(escort(v,1/30),false,'the doors are shut')
  now.open=1
  let there=false
  for(let i=0;i<300&&!there;i++)there=escort(v,1/30)
  assert(there)
  assert(Math.abs(rider.z-10)<.1||Math.abs(rider.z-4)<.1)
})
test('random catches across the city always land somewhere safe and walkable',
  {skip:existsSync('web/city/paths.rc')?false:'No local city'},()=>{
    const {catches,faults}=audit('web/city',400,2026)
    assert(catches.length>250)
    assert.deepEqual(faults,[])
    assert(catches.filter(c=>c.landing).length>catches.length*.6)
  })
