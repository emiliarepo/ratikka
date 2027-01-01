import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readRC} from '../qa/ajot.mjs'
import {decodeWalkers,walkerNetwork} from '../web/scene/scene-data.js'
import {Ground} from '../web/town/ground/spatial.js'
import {besideOf,createFade} from '../web/life/walkers/fade.js'
import {createWalkers,type WalkerBundle} from '../web/life/walkers/index.js'
import {x54} from '../web/life/walkers/exchange.js'
import {Route} from '../web/core/route.js'
import {bodySections} from '../web/travel/duties.js'

test('walker identity, yielding, density and clock resets give the same people every time',()=>{
  const bundle:Parameters<typeof createWalkers>[0]={version:1,loops:[
    {hot:true,points:[[0,0,31,0,1,1],[63,0,32],[63,66,33],[0,66,34]]},
    {hot:false,points:[[7,-13,41],[7,84,42],[19,84,43],[19,-13,44]]}
  ]}
  const ground=new Ground({cells:[]},{bridges:[],platforms:[]})
  ground.surface=(x,z)=>({x,y:Math.abs(z)*.013,z,blocked:x>58&&z>13,kind:'walk',tile:'fixture'})
  const hash=createHash('sha256')
  const walkers=createWalkers(bundle,ground,{}, {platforms:[]})
  try {
    let count=0,dogs=0
    for(const start of [28800,28805,3600,28800]){
      for(let i=0;i<60;i++){
        const focus={x:22+i*.2,y:0,z:13},forward=i%2?{x:1,z:0}:undefined
        const cars=i>=8&&i<19?[{x:16+i*.9,y:0,z:1,yaw:-Math.PI/2,speed:14,kind:'car'}]:[]
        const walker=i<38?{x:12+i*.2,y:0,z:14}:null
        const people=walkers.update({clock:start+i/30,focus,cars,walker,forward,limit:8})
        assert.ok(people.length<=8)
        count+=people.length
        for(const actor of people)if(actor.dog){
          dogs++
          assert.ok(actor.hands?.right)
          assert.equal(actor.aid,undefined)
        }
        // Accessories and crossing claims leave the original paths intact.
        hash.update(JSON.stringify(people.map(({crossing,dog,hands,...p})=>p)))
      }
    }
    assert.ok(count>400&&dogs>0)
    assert.equal(hash.digest('hex'),'d61794f42d70f80b80ef5d6544e944d0ccb771d57f40d38bfcb3800d26a0867a')
  } finally {walkers.dispose()}
})

test('strangers walk round a player who stands in their way, and nobody is lost',()=>{
  const ground=new Ground({cells:[]},{bridges:[],platforms:[]})
  ground.surface=(x,z)=>({x,y:0,z,blocked:false,kind:'pavement',tile:'fixture'})
  const loops=Array.from({length:6},(_,i)=>({hot:true,points:[[-60,i*.01,i*4+1],[60,i*.01,i*4+2],[60,30,i*4+3],[-60,30,i*4+4]] as [number,number,number][]}))
  for(const hz of [15,60]){
    const sim=createWalkers({version:1,loops},ground,{},{platforms:[]}),player={x:0,y:0,z:0}
    let before=new Map<number,{x:number;z:number;speed:number}>(),passed=0,closest=9,slide=0,steps=0
    for(let i=0;i<60*hz;i++){
      const people=sim.update({clock:28800+i/hz,focus:player,walker:player,limit:60})
      const now=new Map(people.map(p=>[p.id,{...p}]))
      if(i>hz)for(const [id,p] of now){
        const was=before.get(id)
        assert.ok(was||Math.hypot(p.x,p.z)>80,`${id} appeared ${Math.hypot(p.x,p.z).toFixed(1)} m away`)
        if(!was)continue
        if(Math.abs(p.z)<4&&was.x*p.x<0)passed++
        if(p.speed>.1)closest=Math.min(closest,Math.hypot(p.x,p.z))
        const x=(p.x-was.x)*hz,z=(p.z-was.z)*hz
        assert.ok(Math.hypot(x,z)<3.6,`${id} jumped`)
        steps++
        // Feet that go another way than the body slide over the ground.
        if(Math.abs(x*-Math.cos(p.yaw)+z*Math.sin(p.yaw))>.25&&Math.abs(p.x)<40)slide++
      }
      if(i>hz)for(const [id,p] of before)assert.ok(now.has(id)||Math.hypot(p.x,p.z)>80,`${id} vanished ${Math.hypot(p.x,p.z).toFixed(1)} m away`)
      before=now
    }
    assert.ok(passed>8,`${passed} passed at ${hz} Hz`)
    assert.ok(closest>.7,`somebody came within ${closest.toFixed(2)} m at ${hz} Hz`)
    assert.ok(slide<.02*steps,`${slide} of ${steps} steps slid at ${hz} Hz`)
    // Whoever has been out of view follows the clock again.
    const away={clock:28900,focus:{x:800,y:0,z:0}},fresh=createWalkers({version:1,loops},ground,{},{platforms:[]})
    assert.deepEqual(sim.update(away),[])
    fresh.update(away)
    assert.deepEqual(sim.update({clock:28901.5,focus:player}),fresh.update({clock:28901.5,focus:player}))
  }
})

for(const half of [undefined,.35])test('nobody is run over by a tram on a curve, or appears in front of it'+(half?', seen from its cab':''),()=>{
  // Straight, a bend to the right with a radius of 20 m, and straight on. People cross the bend.
  const radius=20,bend=radius*Math.PI/2,length=160,before=70
  const points=Array.from({length:length+1},(_,s):[number,number,number]=>{
    if(s<before)return [s,0,0]
    if(s>before+bend)return [before+radius,0,radius+s-before-bend]
    const turn=(s-before)/radius
    return [before+radius*Math.sin(turn),0,radius*(1-Math.cos(turn))]
  })
  const key='4-0',route=new Route(key,{length,first:0,last:length,points,speed:points.map(()=>20),stops:[]})
  const ground=new Ground({cells:[]},{bridges:[],platforms:[]})
  ground.surface=(x,z)=>({x,y:0,z,blocked:false,kind:'walk',tile:'fixture'})
  const walkers=createWalkers({version:1,loops:[
    {hot:true,points:[[74,-12,51],[74,30,52],[82,30,53],[82,-12,54]]},
    {hot:true,points:[[60,8,61],[100,8,62],[100,14,63],[60,14,64]]}
  ]},ground,{[key]:route},{platforms:[]})
  const dt=1/10,speed=5.3
  let seen=0
  for(let drive=0;drive<80;drive++){
    let clock=28800+drive*13.7,before=new Set<number>()
    for(let s=drive%2?35:62;s<115;s+=speed*dt){
      clock+=dt
      const pose=route.pose(s),focus={...pose,y:2},forward={x:pose.tx,y:0,z:pose.tz}
      const people=walkers.update({clock,focus,limit:200,...half&&{forward,beside:besideOf(focus,forward,half)},
        trams:[{key,s,uid:'t',speed,stock:'x54',number:400,player:true,doors:0,doorSide:1}]})
      const [nose]=bodySections(route,s,x54.lengths),u=-Math.sin(nose.yaw),v=-Math.cos(nose.yaw)
      for(const {id,x,z} of people)if(id>=1000000){
        seen++
        // Whoever is new does not stand where the tram will be within three seconds.
        if(!before.has(id))for(let later=0;later<=3;later+=.25){
          const [then]=bodySections(route,s+speed*later,x54.lengths),dx=x-then.x,dz=z-then.z,c=Math.cos(then.yaw),e=Math.sin(then.yaw)
          assert.ok(Math.abs(dx*e+dz*c)>x54.lengths[0]/2||Math.abs(dx*c-dz*e)>1.2,`drive ${drive}: somebody appears in front at ${s.toFixed(0)} m`)
        }
        const ahead=(x-nose.x)*u+(z-nose.z)*v-x54.lengths[0]/2,aside=(x-nose.x)*v-(z-nose.z)*u
        assert.ok(ahead<-.6||ahead>.6||Math.abs(aside)>1.2,`drive ${drive}: hit at ${s.toFixed(0)} m`)
      }
      before=new Set(people.map(p=>p.id))
    }
  }
  assert.ok(seen>10000)
})

const city=process.env.RATIKKA_WALKER_CITY
if(city)test('packed walker memory and pose digest',()=>{
  function memory(){
    assert.ok(global.gc,'run with --expose-gc')
    global.gc();global.gc()
    return process.memoryUsage()
  }
  function build(dir:string){
    const bundle=readRC(dir,'walkers')
    assert.ok(walkerNetwork(bundle))
    const ground=new Ground({cells:[]},{bridges:[],platforms:[]})
    ground.surface=(x,z)=>({x,y:0,z,blocked:false,kind:'walk',tile:'fixture'})
    const focus=bundle.loops.filter((_,i)=>i%23===0).map(({points:[[x,z]]})=>({x,y:0,z}))
    return {walkers:createWalkers(bundle,ground,{},{platforms:[]}),focus}
  }
  const before=memory(),{walkers,focus}=build(city),after=memory()
  const hash=createHash('sha256')
  let count=0
  for(const point of focus)for(const hz of [15,60])for(let i=0;i<4;i++){
    const people=walkers.update({clock:30000+i/hz,focus:point})
    count+=people.length
    hash.update(JSON.stringify(people))
  }
  assert.ok(count>0)
  console.log({city,count,digest:hash.digest('hex'),heap:after.heapUsed-before.heapUsed,
    buffers:after.arrayBuffers-before.arrayBuffers})
  walkers.dispose()
})

test('streamed pedestrian batches preserve loop order and reject a malformed tail',async()=>{
  const bundle={version:1,loops:Array.from({length:5000},(_,i)=>({
    hot:i%2===0,points:[[i,0,i],[i,50,i+1],[i+10,50,i+2]]
  }))}
  const json=JSON.stringify(bundle)
  assert.ok(walkerNetwork(bundle))
  const ground=new Ground({cells:[]},{bridges:[],platforms:[]})
  ground.surface=(x,z)=>({x,y:0,z,blocked:false,kind:'walk',tile:'fixture'})
  const bytes=new TextEncoder().encode(json)
  const gzip=await new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer()
  for(const source of [bytes.buffer,gzip]){
    const ordinary=createWalkers(bundle,ground,{},{platforms:[]})
    const streamed=createWalkers(await decodeWalkers(source),ground,{},{platforms:[]})
    for(const x of [0,2100,3050,4999,0]){
      const frame={focus:{x,y:0,z:30},clock:28800}
      const expected=ordinary.update(frame)
      assert.ok(expected.length)
      assert.deepEqual(streamed.update(frame),expected)
    }
    streamed.dispose()
  }
  await assert.rejects(decodeWalkers(bytes.slice(0,-1).buffer))
  await assert.rejects(decodeWalkers(new TextEncoder().encode(json.slice(0,-2)+',{"points":[null]}]}').buffer))
})

test('rush hour fills busy places near the eye, and nobody appears close by',()=>{
  // A block of streets with a stop in the middle.
  const loops=Array.from({length:9},(_,n)=>{
    const x=(n%3)*60-90,z=Math.floor(n/3)*60-90
    return {hot:true,points:[[x,z,n*4+1],[x+58,z,n*4+2],[x+58,z+58,n*4+3],[x,z+58,n*4+4]] as [number,number,number][]}
  })
  const ground=new Ground({cells:[]},{bridges:[],platforms:[]})
  ground.surface=(x,z)=>({x,y:0,z,blocked:false,kind:'walk',tile:'fixture'})
  const line=(x:number)=>({stops:[{s:0,code:'H1'}],pose:()=>({x,y:0,z:0,yaw:0})})
  const town=(lines:readonly string[],stop=0)=>createWalkers({version:1,loops},ground,
    Object.fromEntries(lines.map(l=>[l+'-0',line(stop)])) as unknown as Parameters<typeof createWalkers>[2],{platforms:[]})
  const focus={x:0,y:0,z:0},near=(people:readonly {d:number}[])=>people.filter(p=>p.d<30**2).length
  const many=['3','6','7','9'],rushAt=17*3600
  const show=(lines:readonly string[],clock:number,rush:boolean)=>{
    const walkers=town(lines)
    try{return walkers.update({clock,focus,limit:50,rush})}finally{walkers.dispose()}
  }
  const usual=show(many,rushAt,false),full=show(many,rushAt,true)
  assert.ok(near(full)>=1.8*near(usual),`${near(usual)} people within 30 m became ${near(full)}`)
  assert.ok(full.length<=50)
  assert.deepEqual(show(many,rushAt,true),full,'the same people at the same time')
  assert.ok(near(show(many,13*3600,true))<near(full),'fewer in the middle of the day')
  assert.deepEqual(show(many,3*3600,true),show(many,3*3600,false),'and no more than usual at night')
  assert.deepEqual(show(['3','6','6T','9'],rushAt,true),show(['3','6','6T','9'],rushAt,false),'only where many lines call')
  const walkers=town(many)
  let before=new Map(walkers.update({clock:rushAt,focus,limit:50,rush:true}).map(p=>[p.id,p.d]))
  for(let i=1;i<=1800;i++){
    // The rush ends in the middle of it.
    const now=new Map(walkers.update({clock:rushAt+(i>900?3540:0)+i/30,focus,limit:50,rush:i<=1500}).map(p=>[p.id,p.d]))
    if(i!==901){
      for(const [id,d] of now)assert.ok(before.has(id)||d>55**2,`${id} appeared ${Math.sqrt(d).toFixed(1)} m away in step ${i}`)
      for(const [id,d] of before)assert.ok(now.has(id)||d>55**2,`${id} vanished ${Math.sqrt(d).toFixed(1)} m away in step ${i}`)
    }
    before=now
  }
  walkers.dispose()
  // A tram rides through the streets. In the middle of them, 200 m before the stop, the place becomes busy.
  const tram=town(many,210),fade=createFade()
  let seen=new Map<number,number>(),met=0
  for(let i=0;i<=900;i++){
    const clock=rushAt+i/30,at={x:-120+8*i/30,y:0,z:0}
    const now=fade(tram.update({clock,focus:at,limit:50,rush:true,forward:{x:1,z:0}}),clock,50)
    assert.ok(now.length<=50)
    const shares=new Map(now.map(p=>[p.id,p.fade??1]))
    if(i)for(const {id,x,z} of now)if(!seen.has(id)){
      met++
      assert.ok(x<at.x||Math.hypot(x-at.x,z)>40,`${id} appeared ${Math.hypot(x-at.x,z).toFixed(1)} m ahead after ${i/30} s`)
    }
    // Nobody changes by more than one step, neither coming nor going.
    if(i)for(const id of new Set([...seen.keys(),...shares.keys()]))
      assert.ok(Math.abs((shares.get(id)??0)-(seen.get(id)??0))<.05,`${id} pops after ${i/30} s`)
    seen=shares
  }
  assert.ok(met>20,`${met} people came into view`)
  tram.dispose()
})

test('people on a marked crossing walk round a stopped bonnet and clear the lane',()=>{
  const ground=new Ground({cells:[]},{bridges:[],platforms:[]})
  ground.surface=(x,z)=>({x,y:0,z,blocked:false,kind:'setts',tile:'fixture'})
  const walkers=createWalkers({version:1,loops:[
    {hot:true,points:[[-15,0,31,0,1],[15,0,32],[15,10,33],[-15,10,34]]}
  ]},ground,{},{platforms:[]})
  const cars=[{x:0,y:0,z:-2.3,yaw:Math.PI,speed:0,kind:'car'}],focus={x:0,y:1,z:0}
  const entered=new Map<number,number>()
  let passed=0
  for(let i=0;i<600;i++){
    const people=walkers.update({clock:43200+i/10,focus,cars})
    for(const p of people){
      if(!p.crossing)continue
      if(Math.abs(p.x)<1.35)assert.ok(p.z>.4,'clear of the bumper')
      if(Math.abs(p.x)>4){
        if(p.x*(entered.get(p.id)??0)<0)passed++
        entered.set(p.id,p.x)
      }
    }
  }
  assert.ok(passed>0)
})

test('school runs, snowy paths and quiet evenings change the mix on the same loops',()=>{
  const ground=new Ground({cells:[]},{bridges:[],platforms:[]})
  ground.surface=(x,z)=>({x,y:0,z,blocked:false,kind:'meadow',tile:'fixture'})
  const loops=Array.from({length:35},(_,i)=>({points:[[0,i*3,i],[90,i*3,i+40],[90,i*3+1,i+80],[0,i*3+1,i+120]] as const}))
  const sim=createWalkers({version:1,loops},ground,{},{platforms:[]})
  const at=(hour:number,season:string)=>sim.update({clock:hour*3600,focus:{x:45,y:0,z:50},limit:200,season})
  const morning=at(8,'summer')
  assert.ok(morning.some(p=>p.routine==='school'))
  assert.ok(morning.some(p=>p.routine==='run'&&p.speed>1.65&&p.dress?.kind==='kit'))
  assert.ok(morning.some(p=>p.routine==='poles'&&p.hands?.left&&p.hands.right))
  assert.ok(!morning.some(p=>p.routine==='pulkka'||p.routine==='kick'))
  const snow=at(8,'winter')
  assert.ok(snow.some(p=>p.routine==='kick'))
  const sleds=snow.filter(p=>p.routine==='pulkka')
  assert.ok(sleds.length)
  for(const adult of sleds){
    const rider=snow.find(p=>p.leader===adult.id)
    assert.ok(rider&&rider.pose==='sit'&&rider.stage==='child')
    assert.ok(Math.abs(Math.hypot(adult.x-rider.x,adult.z-rider.z)-1.14)<.001)
  }
  assert.ok(at(22,'summer').length<at(19,'summer').length)
  sim.dispose()
})

test('the shopping trip uses mapped pavements in the afternoon and leaves evenings alone',()=>{
  const ground=new Ground({cells:[]},{bridges:[],platforms:[]})
  ground.surface=(x,z)=>({x,y:0,z,blocked:false,kind:'pavement',tile:'fixture'})
  const loops=[{points:[[0,0,1],[90,0,2],[90,6,3],[0,6,4]] as const}]
  const sim=createWalkers({version:1,loops},ground,{},{platforms:[]})
  const shops=[{id:42,x:45,y:0,z:0,kind:'shop',yaw:0,look:[0,0] as const}]
  const at=(hour:number,windows:typeof shops)=>sim.update({clock:hour*3600,focus:{x:12,y:0,z:2},forward:{x:1,z:0},season:'summer',windows}).filter(p=>p.id!==42)
  const sample=(windows:typeof shops)=>Array.from({length:12},(_,i)=>at(17+i/60,windows)).flat()
  const afternoon=sample(shops)
  assert.ok(afternoon.some(p=>p.routine==='shopping'))
  assert.ok(afternoon.length>sample([]).length)
  assert.deepEqual(at(22,shops).map(p=>p.id),at(22,[]).map(p=>p.id))
  sim.dispose()
})

test('nobody brushes along a wall, not even company that passes the player',()=>{
  // A pavement between a wall and a kerb, and the player in the middle of it.
  const ground=new Ground({cells:[]},{bridges:[],platforms:[]}),WALL=1.6
  ground.surface=(x,z)=>({x,y:0,z,blocked:z>WALL,kind:z<-1.4?'asphalt':'pavement',tile:'fixture'})
  const loops=Array.from({length:8},(_,i)=>({points:[[-60,.9,i],[60,.9,i+40]] as const}))
  const sim=createWalkers({version:1,loops},ground,{},{platforms:[]}),player={x:0,y:0,z:0},hz=15
  let company=0,seen=0,least=9
  for(let i=0;i<60*hz;i++)for(const p of sim.update({clock:46800+i/hz,focus:player,walker:player,season:'summer',weather:'clear',limit:60})){
    // The path turns back on itself at its ends.
    if(i<hz*4||p.speed<.1||Math.abs(p.x)>55)continue
    seen++
    if(p.leader!==undefined)company++
    least=Math.min(least,WALL-p.z)
  }
  assert.ok(company>.1*seen,`${company} of ${seen} came along with somebody`)
  assert.ok(least>.25,`${least} m from the wall`)
  sim.dispose()
})
test('people walk in company, change their pace, slow down before a kerb and stop now and then',()=>{
  const ground=new Ground({cells:[]},{bridges:[],platforms:[]})
  ground.surface=(x,z)=>({x,y:0,z,blocked:false,kind:'pavement',tile:'fixture'})
  const loops=Array.from({length:14},(_,i)=>({points:[[-60,i*7,i,0,0],[-4,i*7,i+40,0,1],[4,i*7,i+60,0,0],[60,i*7,i+80,0,0],[60,i*7+3,i+120,0,0],[-60,i*7+3,i+160,0,0]] as const}))
  const sim=createWalkers({version:1,loops},ground,{},{platforms:[]}),focus={x:0,y:0,z:45},hz=15
  const paces=new Map<number,number[]>(),company=new Set<number>(),alone=new Set<number>(),kerb:number[]=[],free:number[]=[]
  let stood=0,all=0
  for(let i=0;i<90*hz;i++)for(const p of sim.update({clock:46800+i/hz,focus,season:'summer',weather:'clear',limit:200})){
    if(p.id<0||Math.hypot(p.x,p.z-45)>44)continue
    ;(p.mate?company:alone).add(p.id)
    all++
    if(p.speed<.1)stood++
    else if(p.kerb)kerb.push(p.speed)
    else free.push(p.speed)
    const own=paces.get(p.id)
    if(own)own.push(p.speed)
    else paces.set(p.id,[p.speed])
  }
  const mean=(list:readonly number[])=>list.reduce((a,b)=>a+b,0)/list.length
  assert.ok(company.size>.25*(company.size+alone.size),`${company.size} with somebody, ${alone.size} alone`)
  assert.ok(stood>.01*all&&stood<.12*all,`${stood/all} of the time standing`)
  assert.ok(mean(kerb)<.85*mean(free),`${mean(kerb)} m/s before a kerb, ${mean(free)} elsewhere`)
  const steady=[...paces.values()].filter(v=>v.length>300&&Math.max(...v)-Math.min(...v)<.05)
  assert.equal(steady.length,0,'nobody walks like a clock')
  sim.dispose()
})

test('a child can join their parent within arm’s reach without displacing other walkers',async t=>{
  const {startGraphics,initialLevel,levels}=await import('../web/render/levels.js')
  const before=levels.indexOf(initialLevel)
  startGraphics(5)
  t.after(()=>{startGraphics(before)})
  const ground=new Ground({cells:[]},{bridges:[],platforms:[]})
  ground.surface=(x,z)=>({x,y:0,z,blocked:false,kind:'pavement',tile:'fixture'})
  const loops:WalkerBundle['loops']=Array.from({length:6},(_,k)=>{
    const z=k*7,id=91+k*4
    return {hot:true,points:[[0,z,id],[110,z,id+1],[110,z+4,id+2],[0,z+4,id+3]] as const}
  })
  const sim=createWalkers({version:1,loops},ground,{}, {platforms:[]})
  t.after(()=>sim.dispose())
  let pair:number|undefined,matched=0
  for(let i=0;i<=60;i++){
    const people=sim.update({clock:43100+i/30,season:'summer',focus:{x:55,y:1,z:22},limit:60})
    const child=people.find(p=>p.stage==='child'&&p.leader!==undefined&&p.hands?.left&&(pair===undefined||p.id===pair))
    assert.ok(child)
    pair=child.id
    const parent=people.find(p=>p.id===child.leader)
    assert.ok(parent?.hands?.right)
    assert.ok(Math.hypot(parent.x-child.x,parent.z-child.z)<.72)
    if(i>10&&parent.speed>.8&&Math.abs(parent.speed-child.speed)<.02)matched++
  }
  assert.ok(matched>=45)
})
