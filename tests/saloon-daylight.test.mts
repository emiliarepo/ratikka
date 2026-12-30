import assert from 'node:assert/strict'
import {test} from 'node:test'
import {complete} from '../web/core/works.js'
import {furniture} from '../web/vehicles/artic/saloon.js'
import {ACROSS,UP,cellOf,gather,type Hall} from '../web/vehicles/saloon/gather.js'

const from=-2.5,rows={'-1':[[0,1]],'1':[[0,1]]} as Record<number,[number,number][]>
const room=(hall:Partial<Hall>={}):Hall=>({from,to:2.5,open:[true,true],solids:furniture(rows),
  panes:[-1,1].flatMap(side=>[-2,-.6,.8].map(left=>({side,left,right:left+1.3,base:1.2,top:2.3}))),...hall})
const RIGHT=0,LEFT=1,ABOVE=2,BELOW=3
const look=(hall:Hall)=>{
  const light=complete(gather(hall))
  return (x:number,y:number,z:number,way:number)=>{
    const [i,j,k]=cellOf(x,y,z,hall.from).map(Math.floor),at=((k*UP+j)*ACROSS+i)*18+way*3
    return [...light.slice(at,at+3)]
  }
}
const lit=look(room())

test('no corner of the saloon is black by day, and none is as bright as the sky',()=>{
  for(const [name,...at] of [['ceiling',0,2.6,1,BELOW],['aisle',0,.45,1,ABOVE],['panel under a window',1,.9,1.2,LEFT],
    ['beside the seat box',.25,.5,0,LEFT],['cushion',.7,.95,0,ABOVE]] as const){
    const [r,g,b]=lit(...at as [number,number,number,number])
    assert.ok(Math.min(r,g,b)>.03&&Math.max(r,g,b)<.6,`${name}: ${[r,g,b]}`)
  }
})
test('the floor lies in the shade between two seats and is lit in the open',()=>{
  const near=lit(.55,.45,.36,ABOVE)[1],open=lit(.55,.45,1.6,ABOVE)[1]
  assert.ok(near<open*.9,`${near} ${open}`)
})
test('leather gives its colour to what stands beside it',()=>{
  const [r,,b]=lit(.7,.95,0,ABOVE),[R,,B]=lit(0,2.6,2,BELOW)
  assert.ok(r/b>R/B)
})
test('light comes from the side that has a window',()=>{
  const {panes}=room(),half=look(room({solids:[],panes:panes.filter(p=>p.side>0)}))
  assert.ok(half(0,1.5,0,RIGHT)[1]>2*half(0,1.5,0,LEFT)[1])
})
test('a saloon without windows stays dark',()=>{
  const dark=look(room({panes:[],open:[false,false]}))
  assert.ok(dark(0,1.5,0,ABOVE)[1]<.08)
})
