import {levels} from '../web/render/levels.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {CityView} from '../web/scene/city.js'
import {Session} from '../web/travel/session.js'
import {streetsAhead} from '../web/scene/ahead.js'
import {routesFrom,type Paths,type Route} from '../web/core/route.js'
import {read,skip} from './fixtures/baseline.mjs'

const SIZE=192
type City={travel:{x:number;z:number};fast:boolean;mobile:boolean;origin:{x:number;z:number};force:boolean
  active:Map<string,{level:number}>;loaded:Map<string,object>;pending:Map<string,Promise<void>>;desired:Map<string,object>;failed:Set<string>
  renderQueue:{key:string;distance:number}[];loadQueue:{key:string}[];made:string[];read:string[];skipped:number
  select(x:number,z:number,tx?:number,tz?:number):void;process():void;pump():void;stands(at:{x:number;z:number}):boolean
  update(camera:object,forward:object,ctx:object,skip?:boolean,now?:number):void;follow(at:{x:number;z:number},now:number):void}

/** The streaming of a phone alone, on endless ground. A tile is read when the test says so. */
function phone():City{
  const nothing={},made:string[]=[],read:string[]=[],all=new Set<string>()
  for(let i=-20;i<40;i++)for(let k=-20;k<20;k++)all.add(i+'_'+k)
  const city=Object.create(CityView.prototype) as City
  Object.assign(city,{travel:{x:0,z:0},fast:false,skipped:0,level:levels[1],origin:{x:0,z:0},force:false,generation:0,changed:0,stepCount:0,
    budget:{tiles:0,peak:0},landmarks:[],ground:{keys:all,tiles:new Map()},active:new Map(),loaded:new Map(),pending:new Map(),desired:new Map(),failed:new Set(),
    renderQueue:[],loadQueue:[],unready:new Map(),hills:{update(){}},horizon:{update(){},flush(){},pump(){}},terrain:{cull(){},arrived(){return false},prepare(){},distant:{children:[]}},zoo:nothing,made,read,
    fit:{tileBytes:()=>undefined},reader:{read(key:string){read.push(key);return new Promise(()=>{})}},
    evict(key:string){city.active.delete(key)},
    *making({key}:{key:string},level:number){made.push(key);city.active.set(key,{level});city.loaded.delete(key);Object.assign(city,{changed:made.length})}})
  return city
}
const cell=(x:number,z:number)=>Math.floor(x/SIZE)+'_'+Math.floor(z/SIZE)
const arrive=(city:City,key:string)=>{city.pending.delete(key);if(city.desired.has(key))city.loaded.set(key,{key})}

test('at eight times the speed the tiles ahead come first, wherever the camera looks',()=>{
  const city=phone()
  Object.assign(city,{travel:{x:120,z:0},fast:true})
  // The camera looks back.
  city.select(96,96,-1,0)
  const order=[...city.desired.keys()]
  assert.equal(order[0],cell(96,96))
  for(const ahead of [96+SIZE,96+2*SIZE])assert(order.indexOf(cell(ahead,96))<order.indexOf(cell(96-SIZE,96)),order.join(' '))
})

test('a tile that was left behind leaves the queue and gives its place to the next',()=>{
  const city=phone()
  Object.assign(city,{travel:{x:120,z:0},fast:true})
  city.select(96,96,1,0)
  const first=[...city.read]
  assert(first.length)
  city.select(96+8*SIZE,96,1,0)
  assert(city.loadQueue.every(({key})=>!first.includes(key)))
  assert.equal(city.read[first.length],cell(96+8*SIZE,96),'the tile under the train is read at once, although the old ones still load')
  for(const key of first){arrive(city,key);assert(!city.loaded.has(key))}
})

test('a tile that is ready near the train is built, however busy the frames are',()=>{
  const city=phone(),frame=(skip:boolean)=>{
    // Only the part of a frame that decides about building.
    const {update}=CityView.prototype as unknown as City
    try{update.call(city,{position:{x:96,y:2,z:96}},{x:1,z:0},{},skip,performance.now())}catch{/* The rest of the city is not here. */}
  }
  Object.assign(city,{travel:{x:0,z:0}})
  city.select(96,96,1,0)
  city.loaded.set(cell(96,96),{key:cell(96,96)})
  frame(true)
  assert.deepEqual(city.made,[cell(96,96)])
  // What is farther away waits for two busy frames at most.
  const far=[...city.desired.keys()].find(key=>key===cell(96+SIZE,96)&&!city.active.has(key))!
  city.loaded.set(far,{key:far})
  for(let i=0;i<3;i++)frame(true)
  assert(city.made.includes(far))
})

test('a jump says nothing about speed, and a train that stops is slow again',()=>{
  const city=phone()
  for(let i=0;i<40;i++)city.follow({x:i*6,z:0},1000+i*50)
  assert(Math.abs(city.travel.x-120)<5,String(city.travel.x))
  city.follow({x:9000,z:0},3050)
  assert.equal(city.travel.x,0)
})

test('ground stands where its tile is there, and where the map has none',()=>{
  const city=phone()
  city.active.set(cell(10,10),{level:0})
  assert(city.stands({x:10,z:10}))
  assert(!city.stands({x:10+SIZE,z:10}))
  assert(city.stands({x:1e6,z:0}))
})

test('a ride that waits for its streets changes speed gently, and normal speed stays as it was',()=>{
  const ride=()=>Object.assign(Object.create(Session.prototype),{mode:'ride',rate:8,most:Infinity,brake:Infinity,paused:false,move(){}}) as Session
  const session=ride(),steps:number[]=[]
  const run=(seconds:number)=>{for(let t=0;t<seconds;t+=1/30){const from=session.tempo;session.advance(1/30);steps.push(Math.abs(session.tempo-from))}}
  run(1)
  assert.equal(session.tempo,8)
  session.most=1
  run(1.5)
  assert(session.tempo<1.05,String(session.tempo))
  session.most=Infinity
  run(.5)
  assert(session.tempo>2&&session.tempo<6,String(session.tempo))
  run(4)
  assert.equal(session.tempo,8)
  assert(Math.max(...steps)<1.2,String(Math.max(...steps)))
  // At normal speed nothing is held back, and a new choice counts at once.
  session.rate=1;session.most=1
  run(.1)
  assert.equal(session.tempo,1)
  session.rate=4;session.most=Infinity
  run(.1)
  assert(session.tempo>=1)
})

test('a slow eye on a computer asks for the same tiles as before',()=>{
  const city=phone()
  Object.assign(city,{level:levels[3],travel:{x:14,z:0}})
  city.select(96,96,1,0)
  const moving=[...city.desired]
  const still=phone()
  Object.assign(still,{level:levels[3]})
  still.select(96,96,1,0)
  assert.deepEqual(moving,[...still.desired])
})

test('a tile that could not be read is asked for again after a while',()=>{
  const city=phone(),own=city as City&{retry:number},key=cell(96+SIZE,96),wanted=()=>{city.select(96,96,1,0);return city.read.includes(key)||city.loadQueue.some(r=>r.key===key)}
  city.failed.add(key)
  assert(city.stands({x:96+SIZE,z:96}),'the ride goes on without it')
  own.retry=performance.now()+60000
  assert(!wanted())
  own.retry=0
  assert(wanted())
  assert(!city.failed.size)
})

/** Ride a real line at 8x while each tile takes a while to arrive, and tell the pace. */
function ride(route:Route,keys:ReadonlySet<string>,mobile:boolean,latency:(at:number)=>number,{seconds=60,from=route.first,kmh=0}={}){
  const city=phone(),session=Object.assign(Object.create(Session.prototype),{mode:'ride',rate:8,most:Infinity,brake:Infinity,paused:false,move(){}}) as Session
  Object.assign(city,{level:levels[mobile?1:3],ground:{keys,tiles:new Map()}})
  const arrivals=new Map<string,number>(),step=1/30,paces:number[]=[]
  let s=from,known=0,holes=0,longest=0,hole=0,game=0,worst=0
  const eye=()=>route.pose(s)
  const load=(now:number)=>{
    for(;known<city.read.length;known++)arrivals.set(city.read[known],now+latency(now))
    for(const [key,at] of arrivals)if(at<=now){arrivals.delete(key);arrive(city,key);city.pump()}
  }
  // As the loading page does.
  city.force=true
  const first=eye()
  city.select(first.x,first.z,first.tx,first.tz)
  for(let t=-10;t<0;t+=step){load(t);city.process()}
  for(let t=0;t<seconds&&s<route.last-60;t+=step){
    load(t)
    const speed=(kmh||route.speed.at(Math.round(s/route.step)))/3.6
    session.most=streetsAhead({mode:'ride',rate:8,train:{s,speed,direction:1},route} as unknown as Parameters<typeof streetsAhead>[0],at=>city.stands(at))
    const before=session.tempo
    session.advance(step)
    worst=Math.max(worst,Math.abs(session.tempo-before))
    paces.push(session.tempo)
    game+=session.tempo*step
    s+=speed*session.tempo*step
    const p=eye()
    try{CityView.prototype.update.call(city as unknown as CityView,{position:{x:p.x,y:5,z:p.z}} as never,{x:p.tx,z:p.tz} as never,{} as never,mobile,(t+100)*1000)}catch{/* The rest of the city is not here. */}
    if(city.stands(p)){hole=0}else{holes++;longest=Math.max(longest,hole+=step)}
  }
  return {pace:game/(paces.length*step),holes,longest,worst,metres:s-from}
}
test('trains and trams keep eight times the speed, also at 160 km/h and under the airport',{skip},()=>{
  const {cells}=read('city.json') as {cells:string[]},keys=new Set(cells),routes=routesFrom(read('paths.rc') as Paths)
  const before=(key:string)=>routes[key].stops.find(({name})=>name?.startsWith('Lentoasema'))!.s-5000
  for(const [key,from,kmh] of [['11-0'],['I-0',before('I-0')],['P-0',before('P-0')],['L-0'],['L-0',undefined,160]] as [string,number?,number?][])for(const mobile of [false,true]){
    const got=ride(routes[key],keys,mobile,()=>.25,{from,kmh}),told=`${key} ${mobile?'phone':'computer'} ${JSON.stringify(got)}`
    assert.equal(got.holes,0,told)
    // A phone may ease off for a moment, a computer hardly ever.
    assert(mobile?got.pace>7:got.pace>7.9,told)
  }
  // Tiles that take over a second each slow the ride down, and still nobody sees a hole.
  const slow=ride(routes['L-0'],keys,true,()=>1.2,{kmh:160})
  assert.equal(slow.holes,0,JSON.stringify(slow))
  assert(slow.pace<7&&slow.worst<1.3,JSON.stringify(slow))
})
test('without a network the ride goes on, and the ground comes back with it',{skip},()=>{
  const {cells}=read('city.json') as {cells:string[]},route=routesFrom(read('paths.rc') as Paths)['11-0']
  // Nothing arrives between seconds 20 and 40.
  const got=ride(route,new Set(cells),true,now=>now>19&&now<40?40-now+.25:.25,{seconds:80})
  assert(got.metres>5000,JSON.stringify(got))
  assert(got.pace<8&&got.worst<1.3,JSON.stringify(got))
})

test('a filming camera can hold the far side of the square without changing player levels',()=>{
  const city=phone()
  Object.assign(city,{level:levels[5]})
  const level=()=>{
    city.select(96,96)
    return (city.desired.get('2_0') as {level:number}).level
  }
  assert.equal(level(),1)
  Object.assign(city,{recording:{...levels[5].tiles,high:390,mid:520}})
  assert.equal(level(),0)
  Object.assign(city,{recording:undefined})
  assert.equal(level(),1)
})

test('street detail blends over solid ground without changing neighbouring paint',async()=>{
  const {StreetChanges}=await import('../web/scene/street.js')
  const {Mesh,CustomBlending,MeshBasicMaterial}=await import('three')
  const gone:unknown[]=[],streets=new StreetChanges(group=>gone.push(group))
  const paint=new MeshBasicMaterial(),coarse=new Mesh(undefined,paint),glass=new MeshBasicMaterial({transparent:true,opacity:.6})
  const rich=new Mesh(coarse.geometry,[paint,glass]),original=rich.material
  let freed=0
  paint.addEventListener('dispose',()=>freed++)
  for(const entering of [true,false]){
    const start=performance.now()
    streets.replace('square',entering?coarse:rich,entering?rich:coarse,entering)
    const [solid,pane]=rich.material
    assert.equal(solid.blending,CustomBlending)
    assert.equal('maskNode' in solid,false)
    assert.equal(coarse.material,paint)
    assert.equal(paint.transparent,false)
    assert.equal(glass.opacity,.6)
    let previous=entering?0:1
    for(const ms of [120,240,360,480]){
      streets.update(start+ms)
      const share=solid.blendColor.r
      assert(share>0&&share<1)
      assert.equal(solid.blendAlpha,share)
      assert.equal(Object.keys(solid).includes('blendAlpha'),false)
      assert(entering?share>previous:share<previous)
      assert.equal(pane.opacity,.6*share)
      previous=share
    }
    streets.update(start+600)
    streets.finish('square')
    assert.equal(rich.material,original)
    assert.equal(freed,0)
  }
  assert.deepEqual(gone,[coarse,rich])
})

test('a late shader still gets the entire street transition',async()=>{
  const {StreetChanges}=await import('../web/scene/street.js')
  const {Mesh,MeshBasicMaterial}=await import('three')
  const changes=new StreetChanges(()=>{}),paint=new MeshBasicMaterial(),rich=new Mesh(undefined,paint)
  let ready=false
  changes.replace('quay',null,rich,true,()=>ready)
  const late=performance.now()+1200
  changes.update(late)
  assert.equal(rich.visible,false)
  ready=true
  changes.update(late+100)
  assert.equal(rich.visible,true)
  changes.update(late+375)
  assert.ok(Math.abs(rich.material.blendColor.r-.5)<1e-9)
  changes.finish('quay')
  assert.equal(rich.material,paint)
})

test('a phone changes the form of a street at once, when it can be drawn, and in its own paint',async()=>{
  const {StreetChanges}=await import('../web/scene/street.js')
  const {Mesh,MeshBasicMaterial}=await import('three')
  const gone:unknown[]=[],changes=new StreetChanges(group=>gone.push(group),false),paint=new MeshBasicMaterial()
  const coarse=new Mesh(undefined,paint),rich=new Mesh(undefined,paint)
  let ready=false
  changes.replace('square',coarse,rich,true,()=>ready)
  changes.update(performance.now()+1200)
  assert.deepEqual([rich.visible,gone.length,changes.active],[false,0,true],'the old street stays until then')
  ready=true
  changes.update(performance.now()+1216)
  assert.deepEqual([rich.visible,rich.material===paint,changes.active],[true,true,false])
  assert.deepEqual(gone,[coarse])
  changes.replace('square',rich,coarse,false,()=>true)
  assert.deepEqual(gone,[coarse,rich])
  assert.equal(changes.active,false)
})
