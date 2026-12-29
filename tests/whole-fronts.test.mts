import test from 'node:test'
import assert from 'node:assert/strict'
import {paintedWalls} from '../web/town/buildings/index.js'

type P=[x:number,y:number,z:number]
const quad=(a:P,b:P,c:P,d:P)=>[...a,...b,...c,...a,...c,...d]
const X=1600,Z=600,TOP=1700
/** A house of 32 by 12 m, in centimetres. The top left corner of its front leans out by `lean`, and its middle stands `turn` before the ends. */
function house(lean:number,turn=0){
  const front=turn?[...quad([-X,0,Z],[0,0,Z+turn],[0,TOP,Z+turn],[-X,TOP,Z]),...quad([0,0,Z+turn],[X,0,Z],[X,TOP,Z],[0,TOP,Z+turn])]:
    quad([-X,0,Z],[X,0,Z],[X,TOP,Z],[-X,TOP,Z+lean])
  const tri=new Int16Array([...front,...quad([X,0,-Z],[-X,0,-Z],[-X,TOP,-Z],[X,TOP,-Z]),
    ...quad([X,0,Z],[X,0,-Z],[X,TOP,-Z],[X,TOP,Z]),...quad([-X,0,-Z],[-X,0,Z],[-X,TOP,Z],[-X,TOP,-Z]),
    ...quad([-X,TOP,Z],[X,TOP,Z],[X,TOP,-Z],[-X,TOP,-Z])])
  const {walls}=paintedWalls({id:'warped',kind:'apartment',seed:7,floors:5,year:1955,base:0,top:17,mesh:true,facade:null,tri},0,0)!
  return walls.filter(w=>w.at((w.lo+w.hi)/2,8).z>5.5)
}

test('a front that the survey bent along a diagonal has one row of windows on every floor',()=>{
  const [flat]=house(0),from=(wall:typeof flat,side:string)=>side==='left'||side==='right'?wall.lo:0
  for(const lean of [3,40,230]){
    const fronts=house(lean)
    assert.equal(fronts.length,1,`leans out by ${lean} cm`)
    assert.equal(fronts[0].openings.length,flat.openings.length)
    fronts[0].openings.forEach((o,i)=>{for(const side of ['left','right','bottom','top'] as const)
      assert.ok(Math.abs(o[side]-from(fronts[0],side)-flat.openings[i][side]+from(flat,side))<.2,`${side} of window ${i} at a lean of ${lean} cm`)})
  }
})

test('sills and frames lie on the bent part of a front too',()=>{
  const [front]=house(40)
  for(const u of [-14,-6,2,10])for(const y of [2,8,15]){
    const at=front.at(u,y),left=(1-(at.x+16)/32),above=y/17
    // The front is flat right of the diagonal and leans out towards the top left corner.
    assert.ok(Math.abs(at.z-6-.4*Math.max(0,above+left-1))<.002,`${at.x} ${y} ${at.z}`)
  }
})

test('a front that turns at an upright edge keeps two rows',()=>assert.equal(house(0,40).length,2))
