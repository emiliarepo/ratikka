import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {Patrol,type Aboard,type Cabin,type Notice} from '../web/scene/inspectors/patrol.js'
import {InspectorDialogue,inCZone,lines as inspectorLines,pairs as inspectorPairs} from '../web/scene/inspectors/dialogue.js'
import {emptyWallet,holdsTicket,inspectorsBoard,readWallet,VALID} from '../web/scene/inspectors/ticket.js'
import {flight,slide} from '../web/scene/inspectors/landing.js'
import {escort,platformSlide,type Vehicle} from '../web/scene/inspectors/vehicle.js'
import {farDoor,shownOut} from '../web/scene/inspectors/far-door.js'
import {Route,type Point} from '../web/core/route.js'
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

test('the open door of a long-distance train leads back to the platform',()=>{
  const route=new Route('N32-0',{length:4000,first:58,last:3700,line:'IC',vehicle:'sm5',far:true,
    points:Array.from({length:2001},(_,i):Point=>[0,0,-i*2]),speed:Array<number>(2001).fill(160),
    stops:[{s:58,side:1,name:'Helsinki'},{s:3700,side:1,name:'Tampere',edge:true}]})
  const train={key:'N32-0',s:58,uid:'ic',stock:'kauko',doors:1,doorSide:1 as const,run:{trip:{cars:'Sr3 Ed Ed Eds ERd CEd Edo',length:178}}}
  // The first door is in the second vehicle. The platform is on the right of a train towards -z.
  const front=-(58+124),z=front+19.4+26.5/2-7.55
  const walker=(x:number,at:number)=>({x,y:.55,z:at,bearing:0,pitch:0})
  const at=(x:number,along:number,more={})=>farDoor({walker:walker(x,along),routes:{'N32-0':route},traffic:[{...train,...more}]})
  assert.equal(at(2.2,z)?.uid,'ic')
  assert.equal(at(2.2,z+5),null,'beside a wall')
  assert.equal(at(-2.2,z),null,'on the side without a platform')
  assert.equal(at(2.2,z,{doors:.3}),null,'before the doors are open')
  assert.equal(at(2.2,z,{stock:'sm5'}),null,'on a train the player can ride')
  const game={walker:walker(2.2,z)}
  const exit=shownOut(at(2.2,z)!,game,{surface:x=>({kind:x>1.7&&x<9?'platform':'track',y:.55})})
  assert.equal(exit?.kind,'slide')
  if(exit?.kind!=='slide')return
  const end=exit.at(exit.length)
  assert.ok(exit.length>2.4&&end.x>3&&end.x<9,JSON.stringify(end))
  assert.equal(shownOut(at(2.2,z)!,game,{surface:()=>({kind:'track',y:0})}),null,'without a platform they only explain')
})

test('inspector excuse and reply come as matched pairs and use the situation when known',()=>{
  const d=new InspectorDialogue(seeded(7))
  assert.equal(d.pair({fined:true,season:'winter'}).id,'fined')
  assert.equal(d.pair({expiredFor:12}).id,'expiredRecent')
  assert.equal(d.pair({expiredFor:3600}).id,'expiredOld')
  assert.equal(d.pair({train:true,stop:'Aviapolis'}).id,'wrongZone')
  for(const stop of ['Pasila','Martinlaakso','Vantaankoski'])assert.equal(inCZone(stop),false,stop)
  for(const stop of ['Tikkurila','Kauklahti'])assert.equal(inCZone(stop),true,stop)
  assert.equal(d.pair({season:'winter'}).id,'winter')
  assert.equal(d.pair({nearStop:true}).id,'nextStop')
  for(const p of inspectorPairs){
    assert.ok(p.excuse.includes(' / '),p.id)
    assert.ok(p.reply.includes(' / '),p.id)
  }
})

test('inspector dialogue never repeats a pair or line in a session until all have been seen',()=>{
  const d=new InspectorDialogue(seeded(11))
  const generalCount=inspectorPairs.filter(p=>!p.situation).length
  const firstRound=Array.from({length:generalCount},()=>d.pair({}).id)
  assert.equal(new Set(firstRound).size,generalCount)
  const nextAfterWrap=d.pair({}).id
  assert.notEqual(nextAfterWrap,firstRound.at(-1))

  const thanksCount=inspectorLines.thanks.length
  const thanksRound=Array.from({length:thanksCount},()=>d.line('thanks'))
  assert.equal(new Set(thanksRound).size,thanksCount)
})

test('dialogue RNG is independent of patrol RNG and sprinting sets Patrol.sprinted',()=>{
  const runPatrol=(withDialogue:boolean)=>{
    const rng=seeded(19),dialogue=new InspectorDialogue(seeded(99))
    const {now,patrol,run,lines}=ride(8,rng)
    run(120,()=>patrol.asking,()=>{
      now.open=0
      if(withDialogue)dialogue.line('hello')
    })
    return {asking:patrol.asking,sprinted:patrol.sprinted,z:patrol.officers.map(o=>o.z),lines}
  }
  assert.deepEqual(runPatrol(true),runPatrol(false))

  const sprint=ride(8,seeded(5))
  sprint.run(200,()=>sprint.patrol.asking,()=>{
    sprint.now.open=0
    sprint.now.player.speed=4
    sprint.now.player.z-=4/30
  })
  assert.equal(sprint.patrol.asking,true)
  assert.equal(sprint.patrol.sprinted,true)
})
