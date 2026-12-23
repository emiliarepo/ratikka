// The graphics chip looks at a flat place with one house. Skipped without the optional library, see docs/street-scan.md.
import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import test from 'node:test'
import {FACES,FAULTS,Gpu,Kind,LATTICE,type Run} from '../qa/street_scan/gpu.mjs'
import {encloses} from '../qa/street_scan/shell.mjs'

const library=process.env.RATIKKA_DAWN??resolve('.local/dawn/node_modules/webgpu/index.js')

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

test('a sound place is silent, and each fault shows',{skip:!existsSync(library)&&'Dawn for Node is not installed'},async()=>{
  const gpu=await Gpu.open(1,pathToFileURL(library).href)
  const look=async(solid:ArrayBuffer,spike=0,ahead=.3)=>{
    const points=new Uint32Array(LATTICE)
    // The house stands on flat ground, and 6 m east of the eye one point can stand up.
    points[96*193+102]=spike*100
    gpu.setGround(0,0,0,points)
    gpu.setSlots(new Int32Array([0,0,1,0]))
    const buffer=gpu.triangles(solid),runs:Run[]=[]
    for(let slice=0;slice<FACES;slice++)runs.push({slice,from:0,count:192*192*6,slot:0},{slice,from:0,count:24,slot:0,buffer})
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
})

test('a wall that faces the wrong way does not open a house, and a missing one does',()=>{
  // A block of 10 m without a floor.
  const at=[[0,0],[10,0],[10,10],[0,10]],walls=at.map(([a,b],i)=>{
    const [c,d]=at[(i+1)%4]
    return [a,0,b, c,0,d, c,10,d, a,0,b, c,10,d, a,10,b]
  }),roof=[0,10,0, 10,10,0, 10,10,10, 0,10,0, 10,10,10, 0,10,10]
  const turned=walls.map((wall,i)=>i?wall:[5,4,3,2,1,0].flatMap(n=>wall.slice(3*n,3*n+3)))
  for(const block of [[...walls.flat(),...roof],[...turned.flat(),...roof],[...walls.slice(1).flat(),...roof]]){
    assert.ok(encloses(block,[4,2,3]))
    assert.ok(!encloses(block,[4,2,-1]))
    assert.ok(!encloses(block,[4,11,3]))
  }
})
