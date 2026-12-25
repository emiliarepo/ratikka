// Checks the shader on the graphics chip: node qa/street_scan/check.mjs [LIBRARY]
// It looks at a flat place with one house, which must be silent, and then breaks that place in several ways.
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {FACES,FAULTS,Gpu,Kind,LATTICE,type Run} from './gpu.mjs'

const library=resolve(process.argv[2]??'.local/dawn/node_modules/webgpu/index.js')

/** Upright walls round a square of 8 m, seen from outside in front, without a floor or a roof. */
function house(x:number,z:number,foot:number,turned=false){
  const at=[[x-4,z-4],[x-4,z+4],[x+4,z+4],[x+4,z-4]],data=new ArrayBuffer(4*6*16),f=new Float32Array(data),u=new Uint32Array(data)
  let n=0
  for(let i=0;i<4;i++){
    const [a,b]=at[i],[c,d]=at[(i+1)%4],p=[a,foot,b],q=[c,foot,d],r=[c,foot+9,d],s=[a,foot+9,b]
    for(const v of turned?[p,r,q,p,s,r]:[p,q,r,p,r,s]){
      f.set(v,4*n)
      u[4*n+3]=Kind.house
      n++
    }
  }
  return data
}

const gpu=await Gpu.open(2,pathToFileURL(library).href)
const look=async(solid:ArrayBuffer,spike=0,ahead=.3)=>{
  const points=new Uint32Array(LATTICE)
  // The house stands on flat ground, and 6 m east of the eye one point can stand up.
  points[96*193+102]=spike*100
  // Another tile, 30 m higher, lies in the first slot. It must not be drawn.
  gpu.setGround(0,0,0,new Uint32Array(LATTICE).fill(3000))
  gpu.setGround(1,0,0,points)
  gpu.setSlots(new Int32Array([0,0,1,1]))
  const buffer=gpu.triangles(solid),runs:Run[]=[]
  for(let slice=0;slice<FACES;slice++)runs.push({slice,from:0,count:192*192*6,slot:1},{slice,from:0,count:24,slot:0,buffer})
  const [found]=await gpu.scan([{x:96,y:1.6,z:96,ahead,tx:0,tz:-1,rise:0,foot:1.6}],runs)
  return Object.fromEntries(found.flatMap((f,n)=>f?[[FAULTS[n],f]]:[]))
}
assert.deepEqual(await look(house(96,82,-1)),{})
const gap=await look(house(96,82,.8))
assert.ok(Math.abs(gap['gap under a house'].size-.8)<.16)
assert.ok(Math.abs(gap['gap under a house'].z-86)<.1)
assert.deepEqual(Object.keys(gap),['gap under a house'])
assert.deepEqual(Object.keys(await look(house(96,82,-1,true))),['inside of a house'])
const spike=await look(house(96,82,-1),3)
assert.deepEqual(Object.keys(spike),['spike of ground'])
assert.ok(Math.abs(spike['spike of ground'].x-102)<1.5)
// The house stands 10 m ahead. Walking 8 m is fine, walking 12 m is not.
assert.deepEqual(await look(house(96,82,-1),0,8),{})
assert.deepEqual(Object.keys(await look(house(96,82,-1),0,12)),['house across'])
gpu.close()
console.log('The shader finds every fault, and nothing at a sound place.')
process.exit(0)
