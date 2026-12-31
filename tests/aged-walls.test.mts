import test from 'node:test'
import assert from 'node:assert/strict'
import {complete} from '../web/core/works.js'
import {KINDS,SIDE,STEEP,grains} from '../web/town/buildings/aged/grains.js'
import {FOOT,HIGH,LEDGE,PIPE,SILL,SPANS,WIDE,rain} from '../web/town/buildings/aged/runs.js'

const runs=complete(rain()),stuff=complete(grains())
const mean=(of:Uint8Array,start:number,wide:number,across:[number,number],down:[number,number],part:number)=>{
  let sum=0,n=0
  for(let y=down[0];y<down[1];y+=2)for(let x=across[0];x<across[1];x++){sum+=of[start+4*(y*wide+x)+part];n++}
  return sum/n/255
}
const stain=(kind:number,across:[number,number],down:[number,number],part:number)=>
  mean(runs,kind*WIDE*HIGH*4,WIDE,across.map(x=>Math.round(x*WIDE)) as [number,number],down.map(y=>Math.round(y*HIGH)) as [number,number],part)

test('rain leaves the same stains on every computer',()=>{
  const again=complete(rain())
  assert.ok(runs.every((v,i)=>v===again[i]))
})

test('soot runs from the ends of sills and gets thinner on its way down',()=>{
  const {lots}=SPANS[SILL]
  for(let lot=0;lot<lots;lot++){
    const at=(u:number)=>(lot+u)/lots
    const near=stain(SILL,[at(.4),at(.6)],[0,.2],0),low=stain(SILL,[at(.4),at(.6)],[.8,1],0),beside=stain(SILL,[at(.92),at(1)],[0,.4],0)
    assert.ok(near>low&&near>beside*2,`sill ${lot}: ${near}, ${low}, ${beside}`)
    // Nothing reaches the picture of the next sill.
    assert.ok(stain(SILL,[at(0),at(.01)],[0,1],0)<.05,`edge of sill ${lot}`)
  }
})

test('a leaking pipe is dark in its middle and green beside it',()=>{
  const {lots}=SPANS[PIPE]
  for(let lot=0;lot<lots;lot++){
    const at=(u:number)=>(lot+u)/lots,part=(from:number,to:number,which:number)=>stain(PIPE,[at(from),at(to)],[.15,.5],which)
    assert.ok(part(.46,.54,0)>part(.1,.2,0)*2,`soot ${lot}`)
    assert.ok(part(.2,.4,2)>=0&&part(.2,.42,3)>part(.48,.52,3),`algae ${lot}`)
  }
})

test('street dirt and rising water stay at the foot of a wall',()=>{
  assert.ok(stain(FOOT,[0,1],[.9,1],0)>stain(FOOT,[0,1],[0,.2],0)*4)
  assert.ok(stain(FOOT,[0,1],[.95,1],1)>.5&&stain(FOOT,[0,1],[0,.2],1)<.05)
})

test('a ledge and the pavement go round without a seam',()=>{
  for(const kind of [LEDGE,FOOT]){
    const step=(a:number,b:number)=>{let sum=0;for(let y=0;y<HIGH;y++)sum+=Math.abs(runs[4*(WIDE*(HIGH*kind+y)+a)]-runs[4*(WIDE*(HIGH*kind+y)+b)]);return sum/HIGH}
    const usual=Array.from({length:40},(_,i)=>step(i*25,i*25+1)).sort((a,b)=>a-b)
    assert.ok(step(WIDE-1,0)<=usual[39]*1.5+1,`${kind}: ${step(WIDE-1,0)} beside ${usual[20]}`)
  }
})

test('materials lean to no side, keep their mean shade and repeat without a seam',()=>{
  for(let kind=0;kind<KINDS;kind++){
    const start=kind*SIDE*SIDE*4,all:[number,number]=[0,SIDE]
    for(const part of [0,1])assert.ok(Math.abs(mean(stuff,start,SIDE,all,all,part)*255-128)/STEEP<.03,`lean ${part} of ${kind}`)
    assert.ok(Math.abs(mean(stuff,start,SIDE,all,all,2)*255-128)/127<.08,`shade of ${kind}`)
    const jump=(a:number,b:number)=>{let sum=0;for(let y=0;y<SIDE;y++)sum+=Math.abs(stuff[start+4*(y*SIDE+a)+2]-stuff[start+4*(y*SIDE+b)+2]);return sum/SIDE}
    const usual=Array.from({length:40},(_,i)=>jump(i*25,i*25+1)).sort((a,b)=>a-b)
    assert.ok(jump(SIDE-1,0)<=usual[39]*1.3+1,`seam of ${kind}: ${jump(SIDE-1,0)} beside ${usual[20]}`)
  }
})
