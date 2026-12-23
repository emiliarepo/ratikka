import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import test from 'node:test'
import {gunzipSync} from 'node:zlib'
import {PerspectiveCamera} from 'three'
import {ringBerths} from '../web/stations/rail/berths.js'
import {createWaiting,demand} from '../web/stations/rail/waiting.js'

// A straight track to the north with one platform on its right, 1.7 to 8 metres away.
const paths={routes:{'I-0':{line:'I',length:400,points:Array.from({length:201},(_,i)=>[0,10,-2*i]),
  stops:[{name:'Malmi',s:200,side:1,platform:'3'},{name:'Lentoasema',s:390,side:1}]}}}
const [berth]=ringBerths(paths),start=berth.at(0),sign=start.tz*-1*berth.side
const column=(x:number,z:number)=>Math.hypot(x*sign-3,z+200)<.4
const surface=(x:number,z:number)=>x*sign>=1.7&&x*sign<=8?{y:10.55,kind:'platform',blocked:column(x,z)}:{y:9,kind:'ground'}
type Moment=Parameters<ReturnType<typeof createWaiting>['update']>[0]
type People=Moment['people']

function scene(city:unknown=paths){
  const waiting=createWaiting(city,surface),camera=new PerspectiveCamera(70,1.6,.1,400)
  let clock=8*3600
  return {join:waiting.join,jump(hour:number){clock=hour*3600},look(x:number,z:number,tx:number,tz:number){
    camera.position.set(x,12,z);camera.lookAt(tx,11,tz);camera.updateMatrixWorld(true)
  },step(seconds:number,train?:{key?:string,s:number,doors:number},far?:Moment['far']){
    let people:People=[]
    for(let t=0;t<seconds;t+=.1){
      people=[]
      clock+=.1
      waiting.update({dt:.1,clock,camera,people,share:1,trains:train?[{key:'I-0',speed:0,...train}]:[],far})
    }
    return people
  }}
}

test('people wait on the platform, clear of its edge and columns',()=>{
  const s=scene()
  s.look(sign*5,-140,sign*4,-200)
  const people=s.step(3)
  assert.ok(people.length>=6,`only ${people.length}`)
  for(const p of people){
    assert.equal(p.y,10.55)
    assert.ok(p.x*sign>2.6&&p.x*sign<7.7&&!column(p.x,p.z))
    assert.equal(p.pose,'stand')
    // They look roughly at the track.
    assert.ok(-Math.sin(p.yaw)*sign< -.6)
  }
})

test('they step in through open doors and nobody appears in view',()=>{
  const s=scene()
  s.look(sign*5,-140,sign*4,-200)
  const before=s.step(3).length
  assert.ok(s.step(1.5,{s:200,doors:1}).some(p=>p.pose==='walk'))
  assert.equal(s.step(9,{s:200,doors:1}).length,0)
  assert.equal(s.step(300).length,0)
  // The platform fills up again behind the player's back.
  s.look(sign*5,-140,sign*4,0)
  assert.equal(s.step(200).length,0)
  s.look(sign*5,-140,sign*4,-200)
  // The morning peak has passed its highest point by now.
  assert.ok(before-s.step(.1).length<=1)
})

test('doors that close send the last people back to where they stood',()=>{
  const s=scene()
  s.look(sign*5,-140,sign*4,-200)
  const homes=new Map(s.step(3).map(p=>[p.id,p]))
  s.step(1.5,{s:200,doors:1})
  for(const p of s.step(8)){
    const home=homes.get(p.id)
    assert.ok(home&&Math.hypot(home.x-p.x,home.z-p.z)<.01&&p.pose==='stand')
  }
  s.jump(3)
  assert.ok(s.step(.1).length<=1)
  assert.ok(demand(3*3600)<.1&&demand(8*3600)===1&&demand(24*3600)===demand(0))
})

const city=process.env.RATIKKA_CITY??'web/city'
test('every I and P stop of the city has a berth with a track to stand beside',t=>{
  if(!existsSync(city+'/paths.rc'))return t.skip('No local city')
  const berths=ringBerths(JSON.parse(gunzipSync(readFileSync(city+'/paths.rc')).toString()))
  if(!berths.length)return t.skip('No ring line')
  assert.equal(new Set(berths.map(b=>b.name)).size,24)
  for(const b of berths)assert.ok(Math.abs(b.side)===1&&Math.abs(Math.hypot(b.at(0).tx,b.at(0).tz)-1)<1e-6)
})

test('somebody who comes down the stairs walks to a place, waits and boards',()=>{
  const s=scene()
  s.look(sign*5,-140,sign*4,-200)
  const others=new Set(s.step(3).map(p=>p.id)),id=13_800_007
  assert.equal(s.join(id,sign*5,-165,30),false)
  assert.equal(s.join(id,sign*40,-165,10.5),false)
  assert.ok(s.join(id,sign*5,-165,10.5))
  const mine=(people:People)=>people.find(p=>p.id===id)
  let last=mine(s.step(.1))
  assert.ok(last&&Math.hypot(last.x-sign*5,last.z+165)<.3)
  for(let i=0;i<600&&last?.pose==='walk';i++){
    const now=mine(s.step(.1))
    assert.ok(now&&Math.hypot(now.x-last.x,now.z-last.z)<.15&&!column(now.x,now.z))
    last=now
  }
  assert.equal(last?.pose,'stand')
  assert.ok(others.size>=6)
  assert.equal(s.step(9,{s:200,doors:1}).length,0)
  assert.equal(mine(s.step(60)),undefined)
})

test('they walk to the few doors of a long-distance train, and to the usual ones of the next commuter train',()=>{
  const s=scene(),z=-200,far=(open:number,leaves=true)=>[{uid:'a',track:3,leaves,ends:false,doors:[{x:sign*1.6,y:10.5,z,out:[sign,0] as [number,number],open}]}]
  s.look(sign*5,-140,sign*4,-200)
  const homes=new Map(s.step(3).map(p=>[p.id,p]))
  const near=[...homes.values()].filter(p=>Math.hypot(p.x-sign*1.6,p.z-z)<=22).length
  assert.ok(near>=3&&near<homes.size)
  assert.ok(!s.step(5,undefined,far(0)).some(p=>p.speed),'a shut door')
  assert.ok(!s.step(5,undefined,far(1,false)).some(p=>p.speed),'a train that ends here')
  s.step(.2)
  const last=new Map<number,People[number]>()
  for(let i=0;i<300;i++)for(const p of s.step(.1,undefined,far(1)))if(p.speed)last.set(p.id,p)
  assert.ok(last.size>=2&&last.size<=near,last.size+' of '+near)
  for(const p of last.values())assert.ok(Math.hypot(p.x-sign*1.6,p.z-z)<.4,p.x+' '+p.z)
  // The others stayed where they were.
  const left=s.step(.1,undefined,far(1))
  assert.equal(left.length,homes.size-last.size)
  for(const p of left)assert.ok(p.pose==='stand'&&homes.get(p.id)?.z===p.z)
  s.step(1)
  assert.equal(s.step(30,{s:200,doors:1}).length,0)
})

test('people board every line that stops at their platform, wherever its own route starts',()=>{
  const ring=paths.routes['I-0'],points=ring.points
  // I-0b comes from another track, 40 m further away. A comes the same way from 100 m further, and K only passes the time here.
  const other=(line:string,more:number,rest:object={})=>({vehicle:'sm5',line,length:400+more,destination:'Helsinki',
    points:[...Array.from({length:more/2},(_,i)=>[0,10,more-2*i]),...points],
    stops:[{name:'Malmi',s:200+more,side:1,platform:'3'},{name:'Lentoasema',s:390+more,side:1}],...rest})
  const shared={routes:{...paths.routes,'I-0b':other('I',40,{of:'I-0'}),'A-1':other('A',100),'A-1b':other('A',120,{of:'A-1'}),'K-1':other('K',100,{passing:true})}}
  const left=(city:unknown,key:string,at:number)=>{
    const s=scene(city)
    s.look(sign*5,-140,sign*4,-200)
    const before=s.step(3).length
    assert.ok(before>=6)
    return s.step(12,{key,s:at,doors:1}).length/before
  }
  for(const [key,at] of [['I-0',200],['I-0b',240],['A-1',300],['A-1b',320]] as const)assert.equal(left(shared,key,at),0,key)
  // A train that is not at the platform, or takes nobody, leaves them where they are.
  for(const [key,at] of [['I-0b',200],['A-1',200],['K-1',300]] as const)assert.equal(left(shared,key,at),1,key)
  assert.equal(left(paths,'I-0',200),0)
  assert.equal(left(paths,'A-1',300),1)
})
