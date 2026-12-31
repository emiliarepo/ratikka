import assert from 'node:assert/strict'
import {test} from 'node:test'
import {Group,Matrix4,PerspectiveCamera,Vector3} from 'three'
import {Engine} from '../web/audio/engine/engine.js'
import {lasts,things} from '../web/audio/engine/things.js'
import {Packer} from '../web/audio/pack.js'
import type {Placed,SoundFrame} from '../web/audio/index.js'
import {Suspension} from '../web/core/suspension.js'
import {createWake} from '../web/life/winter/wake.js'
import {puddle} from '../web/life/winter/puddle.js'
import {freeze} from '../web/render/frost.js'
import {createArcs} from '../web/life/winter/arcs.js'
import {Route,type Point} from '../web/core/route.js'
import {Trackbed,type Meeting} from '../web/core/trackbed.js'
import {random} from '../web/core/random.js'
import {Cab,FixedClock} from '../web/travel/drive.js'
import {skyUniforms} from '../web/render/weather.js'
import {Happenings} from '../web/scene/ears/happenings.js'
import {createEars,type Hearing} from '../web/scene/ears/index.js'
import {LooseThings} from '../web/vehicles/desk/loose.js'
import {carSpec,pathOf} from '../web/vehicles/springs.js'
import {Straps,strap} from '../web/vehicles/straps.js'

const RATE=48000,HZ=30
function hear(seconds:number,at:(t:number)=>SoundFrame){
  const engine=new Engine(RATE,true),packer=new Packer(10),n=Math.floor(seconds*RATE/128),left=new Float32Array(n*128),right=new Float32Array(n*128)
  let steps=0
  for(let b=0;b<n;b++){
    if(b*128/RATE>=steps/HZ){const t=steps++/HZ;engine.take(packer.pack({dt:1/HZ,time:t,...at(t)}))}
    engine.render()
    left.set(engine.left,b*128)
    right.set(engine.right,b*128)
  }
  return {left,right}
}
const energy=(x:Float32Array,a:number,b:number)=>x.subarray(a*RATE,b*RATE).reduce((sum,v)=>sum+v*v,0)
/** The largest jump from one sample to the next, next to the largest sample. */
function jump(x:Float32Array){
  let most=0,peak=1e-9
  for(let i=1;i<x.length;i++){most=Math.max(most,Math.abs(x[i]!-x[i-1]!));peak=Math.max(peak,Math.abs(x[i]!))}
  return most/peak
}

test('each thing sounds once, from its side, and begins without a tick',()=>{
  for(const type of things)if(type!=='beeper'&&type!=='rails'&&type!=='pole'){
    const thing=(on:boolean):Placed[]=>on?[{id:7,kind:'thing',type,x:4,y:0,z:1,gain:1,cut:2e4,long:type==='wings'?1.4:.2,pace:5}]:[]
    // An alarm goes on for longer than the others.
    const over=Math.max(3.5,lasts[type]+1.5),{left,right}=hear(over+1,t=>({view:'walk',placed:thing(t>=1&&t<over+.5)}))
    const before=energy(right,.4,.9),during=energy(right,1,2),after=energy(right,over,over+.5)
    assert.ok(during>before*4,`${type} ${during/before}`)
    assert.ok(energy(right,1,2)>energy(left,1,2)*1.3,`${type} comes from the right`)
    assert.ok(after<during*.25,`${type} does not begin again`)
    // An arc is made of snaps.
    assert.ok(type==='arc'||jump(right)<.9,`${type} ${jump(right)}`)
  }
})
/** The ears of somebody on foot at the middle of the world, with nothing in it but what is given. */
function ears(life:Partial<Parameters<typeof createEars>[0]['life']>,happenings=new Happenings()){
  const {listen}=createEars({city:{active:new Map,horizon:null,ground:{tiles:new Map,surface:()=>({kind:'setts',y:0})}},fleet:{visible:[],player:null},
    life:{roadUsers:[],people:[],wildlife:{visible:[]},...life},stops:[],fronts:undefined,happenings} as unknown as Parameters<typeof createEars>[0])
  const elements=[1,0,0,0,0,1,0,0,0,0,1,0,0,1.7,0,1]
  return (more:Partial<Hearing>={})=>listen({game:{walking:true,clock:43200},camera:{matrixWorld:{elements}},dt:1/HZ,view:'walk',doors:0,hour:12,season:'summer',weather:'clouds',
    fall:0,density:0,watery:0,below:0,hall:false,...more} as unknown as Hearing).placed??[]
}
const walker={id:11,x:3,y:0,z:-2,yaw:0,speed:1.4,pose:'walk'}
type People=NonNullable<Parameters<typeof createEars>[0]['life']['people']>
const people=(...list:object[])=>list as unknown as People

test('a step is heard when the drawn shoe lands, and by metres when nobody tells',()=>{
  let shoes:number|undefined=4
  const now=ears({people:people(walker),footfalls:()=>shoes}),steps=()=>now().filter(({kind,foot})=>kind==='steps'&&foot!==undefined).length
  let count=0
  for(let i=0;i<60;i++){
    // The shoe comes down every fifteenth picture.
    if(i%15===14)shoes=(shoes??0)+1
    const fell=steps()
    assert.equal(fell,i%15===14?1:0,`picture ${i}`)
    count+=fell
  }
  assert.equal(count,4)
  // Behind the back nobody draws the legs, and the walk goes on.
  count=0
  for(let i=0;i<150;i++)count+=steps()
  assert.ok(count>5&&count<9,`${count}`)
  shoes=undefined
  count=0
  for(let i=0;i<90;i++)count+=steps()
  assert.ok(count>4&&count<8,`${count}`)
})
test('a pram and a pushed bicycle roll over the setts, and nobody walks in a wheelchair',()=>{
  const heard=(aid:object)=>{
    const now=ears({people:people({...walker,...aid})}),all:Placed[]=[]
    for(let i=0;i<60;i++)all.push(...now().map(p=>({...p})))
    return all
  }
  for(const [aid,type] of [[{aid:'pram'},'pram'],[{aid:'chair'},'chair'],[{cityBike:'pushing'},'cycle']] as const){
    const all=heard(aid),wheels=all.find(p=>p.kind==='road')
    assert.equal(wheels?.type,type)
    assert.ok((wheels?.setts??0)>0)
    assert.equal(all.some(p=>p.foot!==undefined),type!=='chair')
  }
  assert.ok(!heard({}).some(p=>p.kind==='road'))
})
test('a crossing ticks as its lamp says, only for somebody on foot close by',()=>{
  const row={walk:'stop',signals:{walks:[{x:4,y:0,z:-3},{x:4,y:0,z:-13}]}},life={lights:{rows:[row]}} as unknown as Parameters<typeof ears>[0],now=ears(life)
  const beeps=(more?:Partial<Hearing>)=>now(more).filter(p=>p.type==='beeper')
  assert.equal(beeps().length,1)
  assert.equal(beeps()[0]?.pace,0)
  row.walk='go'
  assert.equal(beeps()[0]?.pace,1)
  row.walk='blink'
  assert.equal(beeps()[0]?.pace,0,'who has not begun waits')
  row.signals.walks=[{x:40,y:0,z:0}]
  assert.equal(beeps().length,0)
  const count=(pace:number)=>{
    const {left}=hear(8,()=>({view:'walk',placed:[{id:3,kind:'thing',type:'beeper',x:2,y:0,z:2,gain:1,cut:2e4,pace}]})),part=RATE/50
    let on=false,ticks=0
    const loud=Array.from({length:left.length/part|0},(_,i)=>energy(left,i/50,(i+1)/50)),line=Math.max(...loud.slice(50))*.2
    for(const v of loud.slice(50)){if(v>line&&!on)ticks++;on=v>line}
    return ticks/7
  }
  assert.ok(count(0)>.5&&count(0)<1.1,`${count(0)}`)
  assert.ok(count(1)>4,`${count(1)}`)
})
test('a bird is heard as it takes off, once, and its sound goes with it',()=>{
  const bird={species:'pigeon',seed:1,x:5,y:0,z:-5,flight:undefined as {elapsed:number;duration:number}|undefined}
  const now=ears({wildlife:{visible:[bird]}} as unknown as Parameters<typeof ears>[0]),flaps=()=>now().filter(p=>p.type==='wings')
  assert.equal(flaps().length,0)
  bird.flight={elapsed:.03,duration:1.5}
  const [first]=flaps()
  assert.ok(first)
  const {id,x}=first
  bird.x=9
  const [next]=flaps()
  assert.ok(next)
  assert.equal(next.id,id)
  assert.ok(next.x>x+3)
  for(let i=0;i<90;i++)now()
  assert.equal(flaps().length,0)
})
test('a wheel in the middle of a deep puddle splashes there, and not on every wet stone',()=>{
  const heard:{type:string;x:number;z:number;strong:number}[]=[]
  const wake=createWake(new Map,{},{u:skyUniforms()},undefined,(type,{x,z},strong)=>{heard.push({type,x,z,strong})})
  const drive=(weather:Parameters<typeof wake.update>[2],from:number)=>{
    heard.length=0
    for(let i=1;i<=1800;i++){
      const z=-i/3
      wake.update(from+i/30,1/30,weather,new Vector3(0,1,z),[{id:1,x:0,y:0,z,yaw:0,speed:10}],[])
    }
    return heard.slice()
  }
  const wet=drive({weather:'rain',wet:1,season:'summer',night:0},0)
  assert.ok(wet.length>=1&&wet.length<=6,`${wet.length} in a minute`)
  for(const {type,x,z,strong} of wet){
    assert.equal(type,'splash')
    assert.ok(puddle(x,z,1)>.9&&strong>.5&&strong<=1)
  }
  assert.ok(drive({weather:'snow',wet:0,season:'winter',night:0},100).every(({type})=>type==='slush'))
  assert.equal(drive({weather:'clear',wet:0,season:'summer',night:0},200).length,0)
  wake.dispose()
})
test('keys strike in a jolt, and do not tick along on a steady track',()=>{
  const loose=new LooseThings([{slack:'keys',from:0,to:1,frame:new Matrix4}],()=>new Float32Array(3)),heard:number[]=[]
  loose.stir=type=>{if(type==='keys')heard.push(1)}
  const push=(seconds:number,side:(t:number)=>number)=>{
    heard.length=0
    for(let i=0;i<seconds*120;i++)loose.push(1/120,0,side(i/120),0)
    return heard.length
  }
  assert.equal(push(5,()=>0),0)
  push(8,t=>.9*Math.sin(6.6*t))
  assert.equal(push(40,t=>.9*Math.sin(6.6*(t+8))),0,'the same swing over and over')
  push(20,()=>0)
  assert.ok(push(6,t=>t<.5?2:0)>=1,'a jolt')
})
test('straps creak in a hard bend and not on a straight track',()=>{
  const straps=new Straps(Array.from({length:12},(_,n)=>strap(n%2?.6:-.6,n*.5-3,n)),2),car=new Suspension(carSpec([8.8],[2,-2],{axle:.87,weight:1.2})),heard:number[]=[]
  straps.show(true,car,0)
  const push=(seconds:number,side:(t:number)=>number)=>{
    heard.length=0
    for(let i=0;i<seconds*60;i++){
      for(const load of car.loads)for(const _ of [0,1])load.push(1/120,0,side(i/60),0,0)
      straps.sway(1/60,(_,__,strong)=>heard.push(strong))
    }
    return heard.length
  }
  assert.equal(push(10,t=>.15*Math.sin(t)),0)
  const bend=push(12,t=>t<4?1.8:0)
  assert.ok(bend>=1&&bend<=4,`${bend}`)
})

/** Eight kilometres with a stop every 400 m, a bend of 25 to 90 m between two of them, and points on the way. */
function line(){
  const points:Point[]=[],speed:number[]=[],stops:{s:number;side:1}[]=[],length=8000
  let x=0,z=0,way=0
  for(let s=0;s<=length;s++){
    const at=s%400,k=Math.floor(s/400),radius=[25,60,90,40][k%4]!,bends=at>180&&at<180+radius*1.2
    points.push([x,0,z])
    speed.push(bends?Math.min(40,3.6*Math.sqrt(.8*radius)):42)
    if(at===0&&s>0)stops.push({s,side:1})
    if(bends)way+=(k%2?1:-1)/radius
    x+=Math.sin(way);z-=Math.cos(way)
  }
  const meetings:Meeting[]=Array.from({length:26},(_,i)=>({s:150+i*300,kind:i%3?'crossing':'points'}))
  return {route:new Route('line',{length,first:0,last:length,points,speed,stops}),bed:new Trackbed('line',meetings)}
}
test('over a whole ride what is rare stays rare',t=>{
  t.mock.method(Math,'random',random(7))
  const {route,bed}=line(),HZ=30,counts:Record<string,number>={},add=(type:string)=>{counts[type]=(counts[type]??0)+1}
  const car=new Suspension(carSpec([8.8,5.15,6.1,5.15,8.8],[12.319,5.625,-5.625,-12.319],{axle:.87,weight:1.2})),cab=new Cab(route,5,{speed:0,holding:false}),clock=new FixedClock
  const loose=new LooseThings([{slack:'keys',from:0,to:1,frame:new Matrix4},{slack:'coffee',from:0,to:1,frame:new Matrix4}],()=>new Float32Array(3))
  loose.along=13
  loose.stir=add
  car.loads.add(loose)
  const straps=new Straps(Array.from({length:14},(_,n)=>strap(n%2?.6:-.6,n*.5-3,n)),2)
  straps.show(true,car,2)
  const camera=new PerspectiveCamera,tram=new Group,sections=[{length:17},{length:17}],routes={line:route}
  const wet=createWake(new Map,routes,{u:skyUniforms()},undefined,add),frosty=(hour:number)=>{
    const found:number[]=[]
    return {found,arcs:createArcs({puffs:{add(){}} as unknown as Parameters<typeof createArcs>[0]['puffs'],bed:()=>bed,happen:()=>found.push(1)}),hour}
  }
  const evening=frosty(22),morning=frosty(4.5)
  let dwell=0,served=0,now=0
  for(;cab.s<route.last-60&&now<2400;now+=1/HZ){
    const next=route.stops.find(({s})=>s>served+1)?.s??route.last
    let goal=route.limitAt(cab.s)/3.6
    for(let d=0;d<90;d+=6)goal=Math.min(goal,Math.sqrt((route.limitAt(cab.s+d)/3.6)**2+1.6*d))
    goal=Math.min(goal,Math.sqrt(1.6*Math.max(0,next-cab.s))+.05)
    if(dwell>0)dwell-=1/HZ
    else{
      clock.add(1/HZ,dt=>cab.step(dt,cab.speed<goal-.4?{power:.7}:cab.speed>goal+.1?{brake:Math.min(1,.3+(cab.speed-goal)*.5)}:{}))
      if(cab.speed<.15&&next-cab.s<1.5){dwell=5;served=next}
    }
    const speed=dwell>0?0:cab.speed,own={entry:{uid:'own',key:'line',s:cab.s,speed},train:{sections}},{x,y,z}=route.pose(cab.s)
    car.advance(pathOf(route),bed,{s:cab.s,facing:1,speed,acceleration:dwell>0?0:cab.acceleration},1/HZ)
    straps.sway(1/HZ,add)
    wet.update(now,1/HZ,{weather:'rain',wet:1,season:'summer',night:0},new Vector3(x,y,z),[],[],own)
    tram.position.set(x,y,z)
    camera.position.set(x,y,z)
    for(const {arcs,hour} of [evening,morning]){
      freeze({season:'winter',weather:'clear',hour})
      arcs.update(now,1/HZ,hour,camera,[{uid:'own',train:{group:tram},key:'line',s:cab.s,speed}])
    }
  }
  wet.dispose()
  const minutes=now/60,text=JSON.stringify({...counts,minutes,evening:evening.found.length,morning:morning.found.length})
  assert.ok(cab.s>7500&&minutes>10,text)
  const within=(n=0,least:number,most:number)=>assert.ok(n>=least&&n<=most,text)
  within(counts.keys,0,15)
  within(counts.spill,0,6)
  // A hard bend and a quick brake make them creak, and a calm driver may have neither.
  within(counts.strap,0,30)
  within(counts.splash,20,80)
  within(evening.found.length,0,5)
  within(morning.found.length,1,5)
  t.diagnostic(text)
})
