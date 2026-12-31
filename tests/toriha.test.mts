import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {gunzipSync} from 'node:zlib'
import {BufferAttribute,BufferGeometry,Mesh,MeshLambertMaterial,Texture} from 'three'
import {hydrate,localSurface} from '../web/town/ground/spatial.js'
import {group,Batch,paint} from '../web/render/mesh.js'
import {addToriha,corners,furnitureHit,pavilionId,seats} from '../web/town/landmarks/toriha/index.js'
import {occupied} from '../web/town/landmarks/halli/market.js'
import {HALL,seenInside} from '../web/town/landmarks/toriha/inside.js'
import {float,vec3} from 'three/tsl'
import {valueOf} from './tsl-value.mjs'

test('market aisle and east bypass pass at both walking step sizes',()=>{
  for(const [x,,z] of seats)assert.ok(furnitureHit(x,z))
  for(const [x,z] of [[284,-1058],[270.15,-1054.58],[278.92,-1055.04]])assert.ok(furnitureHit(x,z))
  for(const hz of [15,60])for(const x of [285.5,286,286.5,296]){
    for(let z=-1100;z< -1035;z+=2/hz)assert.ok(!furnitureHit(x,z)&&!occupied(x,z))
  }
})

test('one shared atlas, finite buffers and price signs owned by trading group',t=>{
  const noop=()=>{}
  const ctx=new Proxy({createLinearGradient:()=>({addColorStop:noop})},{get:(o,k)=>Reflect.get(o,k)??noop})
  const previous=Object.getOwnPropertyDescriptor(globalThis,'document')
  Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>({getContext:()=>ctx})}})
  t.after(()=>{
    if(previous)Object.defineProperty(globalThis,'document',previous)
    else Reflect.deleteProperty(globalThis,'document')
  })
  const root=group('test'),b=new Batch()
  b.quad([0,0,0],[1,0,0],[1,1,0],[0,1,0],0xffffff)
  const market=b.add(root,paint(),'test stall')
  assert.ok(market)
  const square=addToriha(root,market)
  const signs=part(market.children[0])
  const pavilion=part(root.getObjectByName('Hakaniemi – Hagnäs C'))
  assert.ok(signs.material.map instanceof Texture)
  assert.equal(signs.material.map,pavilion.material.map)
  let triangles=0
  root.traverse(o=>{
    if(!(o instanceof Mesh))return
    const {geometry}=part(o)
    const {position,uv:rawUV}=geometry.attributes
    assert.ok(position instanceof BufferAttribute)
    const uv:unknown=rawUV
    for(const n of position.array)assert.ok(Number.isFinite(n))
    if(uv){
      assert.ok(uv instanceof BufferAttribute)
      assert.equal(uv.count,position.count)
      for(const n of uv.array)assert.ok(n>=0&&n<=1)
    }
    assert.ok(geometry.index)
    triangles+=geometry.index.count/3
  })
  assert.ok(triangles<4000)
  square.update(1)
  assert.ok(signs.material.emissiveIntensity>0)
  let disposed=0
  signs.geometry.addEventListener('dispose',()=>disposed++)
  signs.material.map.addEventListener('dispose',()=>disposed++)
  square.dispose()
  root.userData.dispose()
  assert.equal(disposed,2)
})

const path=new URL('../web/city/tiles/1_-6.rc',import.meta.url)
const data=existsSync(path)&&readFileSync(path)
const tile=data&&hydrate(JSON.parse(gunzipSync(data).toString()))
test('RATU 2063 corners match the RC shell',{skip:!tile},()=>{
  assert.ok(tile)
  const b=tile.buildings.find(o=>o.id===pavilionId)
  assert.ok(b)
  assert.equal(b.ratu,2063)
  assert.deepEqual(b.rings[0][0].slice().reverse(),corners)
})
// Older local bundles retain the excavated worksite under the court.
const pit=data&&createHash('sha256').update(data).digest('hex')===
  '269d1ce03c7c60e39b850736d3220fc0a4be7b3ef02b247ab189ecce843e4631'
test('seats remain on restored public setts',{skip:!tile||(pit&&'requires the market grade rebuild')},()=>{
  assert.ok(tile)
  for(const [x,y,z] of seats){
    for(let dx=-1.67;dx<=1.68;dx+=.1)for(const dz of [-.32,.32]){
      const p=localSurface(tile,x+dx,z+dz)
      assert.ok(!p.blocked&&p.id===11&&Math.abs(p.y-y)<.15,JSON.stringify(p))
    }
  }
})

function part(input:unknown){
  assert.ok(input instanceof Mesh)
  const geometry:unknown=input.geometry,material:unknown=input.material
  assert.ok(geometry instanceof BufferGeometry && material instanceof MeshLambertMaterial)
  return {geometry,material}
}

test('one looks through the Metro entrance at Hakaniemi, past the lift and up to its lamps',()=>{
  const street=.5,look=(from:readonly [number,number,number],to:readonly [number,number,number],lamp=.4,day=.02)=>{
    const d=to.map((v,i)=>v-from[i]!+1e-4),l=Math.hypot(...d)
    return valueOf(seenInside({from:vec3(...from),way:vec3(d[0]!/l,d[1]!/l,d[2]!/l),lamp:float(lamp),day:float(day),beyond:vec3(street,street,street),away:float(8)}))[1]!
  }
  const pane=HALL.half[0],eye=5
  // Across the free end of the hall the street shows through both sheets of glass.
  assert.ok(Math.abs(look([pane,eye,8.4],[-pane,eye,8.1])-street*.62)<.03)
  // The shaft of the lift stands before it, lit but not white.
  const shaft=look([pane,eye,3.6],[-pane,eye,3.7])
  assert.ok(shaft>.02&&shaft<.12,`${shaft}`)
  // Only a tube is as bright as a lamp. All the rest of the hall stays below a grey street.
  assert.ok(look([pane,3,8.4],[1.7,HALL.ceiling,8.4])>.8)
  for(const x of [-6,-3.4,0,3.4])for(const y of [HALL.floor,HALL.ceiling])assert.ok(look([pane,eye,8.4],[x,y,8.4])<.2,`${x} ${y}`)
  // Without lamps, in a winter night, it is dark.
  assert.ok(look([pane,3,8.4],[1.7,HALL.ceiling,8.4],0,0)<.001)
})
