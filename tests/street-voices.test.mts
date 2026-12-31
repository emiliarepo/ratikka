import assert from 'node:assert/strict'
import {test} from 'node:test'
import {Engine} from '../web/audio/engine/engine.js'
import {Bed} from '../web/audio/engine/bed.js'
import {Band,BLOCK,Noise,db} from '../web/audio/engine/dsp.js'
import {Doorway} from '../web/audio/engine/doors.js'
import {Water} from '../web/audio/engine/nature.js'
import {Steps,floors} from '../web/audio/engine/people.js'
import {soles} from '../web/audio/engine/shoes.js'
import {Packer} from '../web/audio/pack.js'
import type {Placed,SoundFrame} from '../web/audio/index.js'
import {puddle} from '../web/life/winter/puddle.js'
import {createEvents,singers} from '../web/scene/ears/events.js'
import {createEars,type Hearing} from '../web/scene/ears/index.js'

const RATE=48000,HZ=30,EYE=1.7
const level=(x:ArrayLike<number>,from=0,to=x.length)=>{let sum=0;for(let i=Math.round(from);i<to;i++)sum+=(x[i]??0)**2;return 100+10*Math.log10(sum/(to-from)+1e-14)}
const band=(x:Float32Array,hz:number)=>{const b=new Band(RATE,hz,.8);return x.map(v=>b.run(v))}
/** A few steps of one shoe. */
function walk(floor:typeof floors[number],sole:typeof soles[number],wet=0,deep=0){
  const steps=new Steps(RATE,new Noise(5),80),out=new Float32Array(RATE*4),f=floors.indexOf(floor)
  for(let b=0;b*BLOCK+BLOCK<=out.length;b++){
    if(b%200===20)steps.land(f,0,1,wet,0,soles.indexOf(sole),deep)
    out.set(steps.render(f,db(70)),b*BLOCK)
  }
  return out
}
test('a heel clicks, foam does not, and a puddle splashes',()=>{
  const heel=walk('stone','heel'),foam=walk('stone','rubber'),boot=walk('stone','boot')
  assert.ok(level(band(heel,2200))>level(band(foam,2200))+6)
  assert.ok(level(heel)>level(foam)+4)
  assert.ok(level(band(boot,110))>level(band(heel,110))+4,'a boot is heavy')
  assert.ok(level(band(walk('stone','rubber',1,1),2500))>level(band(walk('stone','rubber',1),2500))+3)
})
test('somebody goes through a door: the room behind it for two seconds, then the lock',()=>{
  for(const room of [0,1,2]){
    const door=new Doorway(RATE,new Noise(9)),out=new Float32Array(RATE*5)
    door.reset()
    for(let b=0;b*BLOCK+BLOCK<=out.length;b++)out.set(door.render(room),b*BLOCK)
    const at=(a:number,b:number)=>level(out,a*RATE,b*RATE)
    assert.ok(at(3.3,3.7)>at(1,1.6)+8,`${room} falls shut`)
    assert.ok(at(4.6,4.95)<at(1,1.6)-10,`${room} is over`)
  }
  const loud=(room:number)=>{const door=new Doorway(RATE,new Noise(9)),out=new Float32Array(RATE*2);for(let b=0;b*BLOCK+BLOCK<=out.length;b++)out.set(door.render(room),b*BLOCK);return level(out,.7*RATE,1.7*RATE)}
  assert.ok(loud(2)>loud(1)+4,'a pub is louder than a shop')
})
test('a pipe and a drain pour in the rain and drip after it',()=>{
  const run=(fall:'pipe'|'drain',flow:number)=>{const water=new Water(RATE,new Noise(3)),out=new Float32Array(RATE*10);for(let b=0;b*BLOCK+BLOCK<=out.length;b++)out.set(water[fall](flow,4),b*BLOCK);return out}
  /** Twentieths of a second in which it is still. */
  const still=(x:Float32Array)=>Array.from({length:200},(_,i)=>level(x,i*RATE/20,(i+1)*RATE/20)).filter(v=>v<30).length
  for(const fall of ['pipe','drain'] as const){
    assert.equal(still(run(fall,.6)),0)
    assert.ok(still(run(fall,.07))>100)
  }
})
/** The ears of somebody on foot at the middle of the world, with nothing in it but what is given. */
function ears(life:object,more:object={}){
  const {listen}=createEars({city:{active:new Map,horizon:null,ground:{tiles:new Map,surface:(x:number)=>({kind:x<0?'gravel':'setts',y:0})}},fleet:{visible:[],player:null},
    life:{roadUsers:[],people:[],wildlife:{visible:[]},...life},stops:[],fronts:undefined,...more} as unknown as Parameters<typeof createEars>[0])
  const elements=[1,0,0,0,0,1,0,0,0,0,1,0,0,EYE,0,1]
  return (now:Partial<Hearing>={})=>listen({game:{walking:true,clock:43200},camera:{matrixWorld:{elements}},dt:1/HZ,view:'walk',doors:0,hour:12,season:'summer',weather:'clouds',
    fall:0,density:0,watery:0,below:0,hall:false,...now} as unknown as Hearing)
}
const person=(id:number,x:number,z:number)=>({id,x,y:0,z,yaw:0,speed:1.4,pose:'walk'})
test('everybody walks on their own ground in their own shoes, and the rest of the street is counted',()=>{
  const people=[person(1,-3,-2),person(2,3,-2),...Array.from({length:14},(_,i)=>person(10+i,6+3*i,4))],{placed=[],rest}=ears({people})(),steps=placed.filter(({kind})=>kind==='steps')
  assert.deepEqual(steps.slice(0,2).map(({type})=>type).sort(),['grit','stone'])
  assert.ok(steps.every(({sole})=>sole))
  assert.ok(new Set(steps.map(({sole})=>sole)).size>1)
  assert.equal(steps.length,6)
  assert.equal(rest?.walk,10)
  assert.ok(rest!.near>0&&rest!.near<.2)
})
test('one pair of shoes in an empty street is heard from far away',()=>{
  const {placed=[],rest}=ears({people:[person(1,4,-55)]})()
  assert.equal(placed.filter(({kind})=>kind==='steps').length,1)
  assert.equal(rest?.walk,0)
  assert.equal(ears({people:[person(1,4,-55),person(2,2,-3),person(3,3,-5),person(4,3,5)]})().placed?.filter(({kind})=>kind==='steps').length,3)
})
test('two who pass each other say nothing, and two who walk together do',()=>{
  const people=[person(5,3,-2),person(10,3.6,-2.4)],now=ears({people})
  const talks=()=>now().placed?.some(({kind})=>kind==='talk')
  people[1]={...people[1]!,z:-12}
  for(let i=0;i<90;i++)now()
  people[1]={...people[1]!,z:-2.4}
  assert.ok(!talks())
  let said=false
  for(let i=0;i<120;i++)said=!!talks()||said
  assert.ok(said)
})
test('what is drawn on a house drips, beats and creaks there, and only when the weather makes it',()=>{
  const hung=[{kind:'pipe',x:4,y:0,z:-3},{kind:'pole',x:5,y:4,z:-3,flies:true},{kind:'sign',x:4,y:3,z:2},{kind:'drain',x:2,y:0,z:-2}],now=ears({},{fixtures:()=>hung})
  const kinds=(more:Partial<Hearing>)=>{const all=new Set<string>();for(let i=0;i<HZ*150;i++)for(const {kind,type} of now(more).placed??[])all.add(type??kind);return all}
  const dry=kinds({wind:.02})
  assert.ok(!dry.has('pipe')&&!dry.has('drain')&&!dry.has('pole')&&!dry.has('creak'),[...dry].join())
  const wild=kinds({wind:.5,weather:'rain',fall:.6,wet:1})
  assert.ok(wild.has('pipe')&&wild.has('drain')&&wild.has('pole')&&wild.has('creak'),[...wild].join())
})
test('a blackbird sings before the sun is up in spring, and crows come home in winter',()=>{
  assert.ok(singers(4.6,'spring').blackbird>.5&&singers(4.6,'spring').sparrow===0)
  assert.equal(singers(12,'spring').blackbird,0)
  assert.ok(singers(15.2,'winter').crow>singers(12,'winter').crow*4)
  for(const season of ['winter','autumn'])assert.ok(Object.values(singers(1.5,season)).every(v=>v===0),`${season} night`)
})
test('a siren belongs to the centre by day: it is a good deal rarer among few houses, and in the night',()=>{
  const sirens=(density:number,hour:number)=>{
    let last=-1,many=0
    const put:Parameters<typeof createEvents>[0]=(kind,id,x,y,z)=>{if(kind==='siren'&&id!==last){last=id;many++}return {id,kind,x,y,z,gain:1,cut:2e4}}
    const events=createEvents(put,{spots:[]} as unknown as Parameters<typeof createEvents>[1],{near:()=>[],pass(){}} as unknown as Parameters<typeof createEvents>[2])
    for(let t=0;t<200*3600;t+=.5)events({eye:{x:0,y:2,z:0},dt:.5,hour,season:'autumn',wet:false,density,watery:0,clock:hour*3600,wind:0,ahead:{x:0,y:0,z:-1},fixtures:[]})
    return many/200
  }
  const centre=sirens(.5,19),suburb=sirens(.15,19),night=sirens(.5,2)
  assert.ok(centre>3&&centre<7,`${centre} in an hour`)
  assert.ok(suburb<centre/5&&suburb>0,`${suburb} in a suburb`)
  assert.ok(night<centre/2.5&&night>0,`${night} at night`)
})
/** Runs the engine as a phone does. */
function hear(seconds:number,at:(t:number)=>SoundFrame){
  const engine=new Engine(RATE,true),packer=new Packer(10),n=Math.floor(seconds*RATE/BLOCK),out=new Float32Array(n*BLOCK)
  let steps=0
  for(let b=0;b<n;b++){
    if(b*BLOCK/RATE>=steps/HZ){const t=steps++/HZ;engine.take(packer.pack({dt:1/HZ,time:t,view:'walk',city:0,...at(t)}))}
    engine.render()
    out.set(engine.left,b*BLOCK)
  }
  return out
}
test('the bed is as busy as the street: silent when nobody is there',()=>{
  const run=(walk:number,tyres:number)=>{
    const bed=new Bed(RATE),left=new Float32Array(BLOCK),right=new Float32Array(BLOCK),out=new Float32Array(RATE*6)
    for(let b=0;b*BLOCK+BLOCK<=out.length;b++){left.fill(0);bed.run(left,right,walk,.1,tyres,.7,0);out.set(left,b*BLOCK)}
    assert.ok(out.every(Number.isFinite))
    return out
  }
  assert.ok(level(run(0,0))<0)
  assert.ok(level(run(6,0),RATE)>level(run(1,0),RATE)+3)
  assert.ok(level(run(0,.02),RATE)>level(run(0,.01),RATE)+5)
})
test('wheels in a puddle throw its water up for as long as they are in it',()=>{
  const car=(deep:number):Placed=>({id:1,kind:'road',type:'car',x:4,y:-1.2,z:2,gain:1,cut:2e4,speed:8,seed:3,deep}),out=hear(4,t=>({wet:1,placed:[car(t>2&&t<2.5?.9:0)]})),x=band(out,1700)
  assert.ok(level(x,2.15*RATE,2.5*RATE)>level(x,1.3*RATE,1.9*RATE)+3)
  assert.ok(puddle(10,20,0)===0)
})
