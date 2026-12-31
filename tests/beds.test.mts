import test from 'node:test'
import assert from 'node:assert/strict'
import {complete} from '../web/core/works.js'
import {BED,bedSteps,flowers,setting,type Flower} from '../web/town/flora/beds.js'

const FACTOR=3,DIM=192*FACTOR+2
/** A flat tile, painted by the metre. */
function tile(paint:(x:number,z:number)=>number){
  const ground=new Uint8Array(DIM*DIM)
  for(let j=0;j<DIM;j++)for(let i=0;i<DIM;i++)ground[j*DIM+i]=paint((i-.5)/FACTOR,(j-.5)/FACTOR)
  return {key:'0_0',x:0,z:0,dim:DIM,factor:FACTOR,ground,h:new Int16Array(193*193),blocked:new Uint8Array(193*193/8+1)}
}
const round=tile((x,z)=>Math.hypot(x-30,z-30)<5?BED:9)
const kindsOf=(season:'spring'|'summer'|'autumn'|'winter')=>{
  const found=new Set<Flower>()
  for(let x=0;x<300;x+=1.7)for(let z=0;z<300;z+=1.7)for(const deep of [2,.1]){const plant=setting(x,z,deep,season);if(plant)found.add(plant[0])}
  return [...found].sort()
}

test('a bed is planted inside its edge, with gaps, and the same way every time',()=>{
  const rows=complete(bedSteps(round,2,2,'summer'))
  let n=0
  for(const kind of flowers){
    const row=rows[kind]
    if(!row)continue
    n+=row.n
    for(let i=0;i<row.n;i++){
      const [x,,z,rank]=row.root.subarray(i*4,i*4+4)
      assert.ok(Math.hypot(x-30,z-30)<5.5,`${kind} at ${x} ${z}`)
      assert.ok(rank>0&&rank<1)
    }
  }
  assert.ok(n>200&&n<1100,`${n} plants on 79 square metres`)
  assert.deepEqual(complete(bedSteps(round,2,2,'summer')),rows)
})

test('each season has its own plants',()=>{
  assert.deepEqual(kindsOf('summer'),['begonia','cosmos','lobelia','petunia','plume','salvia','tagetes'])
  assert.deepEqual(kindsOf('spring'),['daffodil','tulip'])
  assert.deepEqual(kindsOf('autumn'),['cabbage','heather','plume'])
  assert.deepEqual(kindsOf('winter'),['twig'])
})

test('nothing grows where the ground is gone, or beside a bed',()=>{
  assert.deepEqual(complete(bedSteps(round,2,2,'summer',()=>true)),{})
  assert.deepEqual(complete(bedSteps(tile(()=>1),2,2,'summer')),{})
})

test('a box on a square is planted too',()=>{
  const {tulip}=complete(bedSteps(tile(()=>9),2,2,'spring',undefined,[[25,.6,25,'tulip',.8],[60,.6,25,'tulip',.8]]))
  assert.equal(tulip?.n,1)
})
