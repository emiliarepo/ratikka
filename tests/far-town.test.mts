import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3,type InstancedBufferGeometry,type Mesh} from 'three'
import {number} from '../web/render/gpu/nodes.js'
import {uniform} from 'three/tsl'
import {calm} from './calm-sky.mjs'
import {FarGround} from '../web/town/ground/far-ground.js'
import {terrainKit} from '../web/town/ground/terrain.js'
import {hills} from '../web/town/ground/hills.js'
import {farCity,levels} from '../web/render/levels.js'
import {TOWN_ENDS,cover,farTown,pick,shows,skylineFrom} from '../web/town/far/town.js'
import type {HouseList,HouseSquare} from '../web/town/far/houses.js'

const SIDE=1536,STEP=.25
/** Square houses of 20 m from x, z, base and height in metres. */
function square(i:number,k:number,rows:readonly (readonly [x:number,z:number,base:number,height:number])[]):HouseSquare{
  const n=rows.length,same=(v:number)=>new Uint8Array(n).fill(v)
  return {x:i*SIDE,z:k*SIDE,houses:n,corners:4*n,base:Int16Array.from(rows,r=>r[2]/STEP),height:Int16Array.from(rows,r=>r[3]/STEP),
    count:same(4),kind:same(0),seed:same(1),wall:same(0),roof:same(0),
    ring:Int16Array.from(rows.flatMap(([x,z])=>[x,z,x+20,z,x+20,z+20,x,z+20].map((v,j)=>(v-(j%2?k:i)*SIDE)/STEP)))}
}
const listOf=(...squares:HouseSquare[]):HouseList=>({square:SIDE,step:STEP,kinds:['classic'],inks:[],squares})
/** Water everywhere but where `of` gives a ground and a house, both in metres. */
function land(of:(x:number,z:number)=>readonly [ground:number,house:number]|undefined){
  const bounds=[-9600,-9600,9600,9600] as const,wide=601,hills=new Uint8Array(wide*wide*2)
  for(let r=0;r<wide;r++)for(let c=0;c<wide;c++){
    const at=of(bounds[0]+c*32,bounds[1]+r*32)
    if(at){hills[(r*wide+c)*2]=(at[0]+8)*2;hills[(r*wide+c)*2+1]=at[1]?128+at[1]:0}
  }
  return {hills,step:8,bounds,columns:2401,rows:2401}
}
const sky=()=>({night:number(),snow:number(),awake:uniform(new Vector3()),shutter:number(1),skyMid:uniform(new Vector3()),haze:number(.0002)}) as unknown as Parameters<typeof farTown>[2]
function settle(town:ReturnType<typeof farTown>,eye:Vector3){
  for(let i=0;i<50;i++)town.update(eye,1/900,50)
  return town.count().houses
}

test('across water all far houses show, and behind a town only what stands out over it',()=>{
  const list=listOf(square(3,0,[[5000,300,3,60],[5100,300,3,18],[5200,300,3,18]])),eye=new Vector3(0,3,300)
  assert.equal(settle(farTown(list,land(x=>x>4900?[3,18]:undefined),sky()),eye),3)
  assert.equal(settle(farTown(list,land(()=>[3,24]),sky()),eye),1)
  // From high over the same town all of them show again.
  assert.equal(settle(farTown(list,land(()=>[3,24]),sky()),new Vector3(0,300,300)),3)
})

test('houses leave behind the end of sight and come back',()=>{
  const list=listOf(square(3,0,[[5000,300,3,60],[5100,300,3,18]])),town=farTown(list,land(()=>undefined),sky()),eye=new Vector3(0,3,300)
  assert.equal(settle(town,eye),2)
  assert.equal(settle(town,new Vector3(5000-TOWN_ENDS-1500,3,300)),0)
  assert.equal(settle(town,eye),2)
})

test('a house in sight does not go because of a small step',()=>{
  const steep=skylineFrom(cover(land(x=>x>2000?[3,20]:undefined)),0,5,0),piece={x:5000,z:0,reach:200,top:22}
  const edge=Array.from({length:400},(_,i)=>i/10).find(top=>shows(steep,{...piece,top},new Vector3(0,5,0)))!
  assert.ok(edge>5&&!shows(steep,{...piece,top:edge-2},new Vector3(0,5,0)))
  assert.ok(shows(steep,{...piece,top:edge-2},new Vector3(0,5,0),.01))
})

test('the parts of a square hold each house once, with its own corners',()=>{
  const s=square(0,0,[[100,100,3,60],[300,200,3,18],[500,300,3,40]])
  const tall=pick(s,STEP,true,h=>h!==1)!,low=pick(s,STEP,false,h=>h===1)!
  assert.deepEqual([tall.square.houses,low.square.houses],[2,1])
  assert.deepEqual([...low.square.ring],[...s.ring.subarray(8,16)])
  assert.deepEqual([...tall.square.ring],[...s.ring.subarray(0,8),...s.ring.subarray(16)])
  assert.equal(pick(s,STEP,true,()=>false),undefined)
})

const TILES=new Set(['0_0'])
/** The far ground around a ride, with a file of houses that arrives when `send` is called. */
function ride(){
  const bounds=[-9600,-9600,9600,9600] as const,relief=Buffer.from(land(()=>[3,24]).hills).toString('base64')
  const far=new FarGround(bounds,8,new Set(),()=>Promise.reject(Error('No land')),undefined,relief),light=calm()
  let asked=0,answer:(list:HouseList|Error)=>void=()=>{}
  const layer=hills(far,light.u,terrainKit({bounds,cells:[...TILES]},far,light),()=>{asked++;return new Promise((send,fail)=>{answer=v=>v instanceof Error?fail(v):send(v)})})
  return {layer,get asked(){return asked},async send(v:HouseList|Error){answer(v);await new Promise(setImmediate)}}
}

test('the far city is fetched once a ride is under way, never before, and replaces the invented blocks',async()=>{
  const r=ride(),eye=new Vector3(0,3,300)
  const blocks=()=>(r.layer.mesh.children as Mesh[]).filter(o=>o.name==='Kaupunkikuva').reduce((n,{geometry})=>n+(geometry as InstancedBufferGeometry).instanceCount,0)
  r.layer.update(2600,0,300)
  r.layer.follow(0,300)
  for(let i=0;i<5;i++)r.layer.look(eye,1/900)
  assert.equal(r.asked,0)
  assert.ok(blocks()>100)
  r.layer.begin()
  r.layer.begin()
  assert.equal(r.asked,1)
  await r.send(listOf(square(3,0,[[5000,300,3,60]])))
  assert.ok(blocks()>100&&!r.layer.built)
  for(let i=0;i<20;i++)r.layer.look(eye,1/900,50)
  assert.ok(r.layer.built)
  assert.equal(blocks(),0)
})

test('without its file the city keeps the invented blocks and asks again later',async t=>{
  t.mock.timers.enable({apis:['setTimeout']})
  t.mock.method(console,'warn',()=>{})
  const r=ride()
  r.layer.begin()
  await r.send(Error('offline'))
  r.layer.begin()
  assert.equal(r.asked,1)
  t.mock.timers.tick(20000)
  r.layer.begin()
  assert.equal(r.asked,2)
})

test('High and Ultra have the far city, and no level of a phone does',async()=>{
  assert.deepEqual(levels.map(farCity),[false,false,false,false,true,true])
  const file='../web/render/levels.js?phone',before=globalThis.matchMedia
  globalThis.matchMedia=()=>({matches:true}) as MediaQueryList
  const phone=await (import(file) as Promise<{levels:typeof levels;limitedMemory:boolean}>).finally(()=>{globalThis.matchMedia=before})
  assert.ok(phone.limitedMemory&&phone.levels.length>3)
  assert.ok(!phone.levels.some(farCity))
})
