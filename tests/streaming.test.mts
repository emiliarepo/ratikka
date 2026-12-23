import test from 'node:test'
import assert from 'node:assert/strict'
import {CityView} from '../web/scene/city.js'
import {Session} from '../web/travel/session.js'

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
  Object.assign(city,{travel:{x:0,z:0},fast:false,skipped:0,mobile:true,quality:0,ultra:false,origin:{x:0,z:0},force:false,generation:0,changed:0,stepCount:0,
    budget:{tiles:0,peak:0},landmarks:[],ground:{keys:all,tiles:new Map()},active:new Map(),loaded:new Map(),pending:new Map(),desired:new Map(),failed:new Set(),
    renderQueue:[],loadQueue:[],unready:new Map(),horizon:{update(){},flush(){},pump(){}},terrain:{cull(){},distant:{children:[]}},zoo:nothing,made,read,
    fit:{tileBytes:()=>undefined},reader:{read(key:string){read.push(key);return new Promise(()=>{})}},
    evict(key:string){city.active.delete(key)},
    make({key}:{key:string},level:number){made.push(key);city.active.set(key,{level});city.loaded.delete(key);Object.assign(city,{changed:made.length})}})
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
  Object.assign(city,{mobile:false,travel:{x:14,z:0}})
  city.select(96,96,1,0)
  const moving=[...city.desired]
  const still=phone()
  Object.assign(still,{mobile:false})
  still.select(96,96,1,0)
  assert.deepEqual(moving,[...still.desired])
})
