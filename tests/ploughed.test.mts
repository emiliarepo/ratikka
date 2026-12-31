import {test} from 'node:test'
import assert from 'node:assert/strict'
import {startGraphics} from '../web/render/levels.js'

startGraphics(5)
const {layBanks,railMap}=await import('../web/life/winter/banks.js'),{CUT_OFF,crestAt,upon}=await import('../web/life/winter/ledge.js'),{laden}=await import('../web/render/winter-day.js')

/** A street from z=64 to 76 with lawns on both sides, a crossing at x=100 and a pavement without a kerb from x=150 on. */
function street(){
  const factor=1,dim=196,ground=new Uint8Array(dim*dim)
  for(let k=64;k<76;k++)for(let i=0;i<192;i++)ground[(k+1)*dim+i+1]=7
  for(let k=0;k<192;k++)if(k<64||k>=76)for(let i=150;i<170;i++)ground[(k+1)*dim+i+1]=2
  return {key:'0_0',x:0,z:0,dim,factor,h:new Int16Array(193*193),ground,blocked:new Uint8Array(Math.ceil(193**2/8)),
    props:[['zebra',100,0,70,0,12,1]]} as unknown as Parameters<typeof layBanks>[0]
}

test('a bank is cut open where a door is, and runs out in a low tongue elsewhere',()=>{
  const doors=[{x:50,z:80,nx:0,nz:-1}],heaps=layBanks(street(),railMap({}),undefined,undefined,undefined,doors as never)
  const beside=heaps.filter(h=>h.z>74&&Math.abs(h.x-50)<3.5)
  assert(beside.some(h=>h.high===CUT_OFF),'the shovel leaves a sheer end at the door')
  assert(beside.every(h=>Math.abs(h.x-50)>.6),'nothing lies before the door')
  for(const h of heaps)if(h.next&&h.next.high===0&&h.high>0)assert(h.high<.35,'the last heap of a tongue is low: '+h.high)
})

test('a cut end stands at its height again within half a step, and a tongue climbs evenly',()=>{
  assert.equal(crestAt(CUT_OFF,.4,0),0)
  assert(crestAt(CUT_OFF,.4,.1)>.15)
  assert.equal(crestAt(CUT_OFF,.4,.6),.4)
  assert.equal(crestAt(.4,CUT_OFF,.4),.4)
  assert(Math.abs(crestAt(0,.4,.25)-.1)<1e-9)
})

test('feet sink with a bank that has lain for days',()=>{
  laden.value=1
  const young=upon(.5,-.3)
  laden.value=.3
  assert(upon(.5,-.3)<young*.9)
  assert(upon(.5,-1.5)<0,'the road beside it stays free')
  laden.value=0
})
