import assert from 'node:assert/strict'
import {test} from 'node:test'
import {Ground} from '../web/town/ground/spatial.js'
import {wallStreet} from '../web/stations/parts/access/street-walls.js'
import {matinkylaStreetWalls} from '../web/stations/metro/matinkyla/room.js'
import {hertsiGlassC} from '../web/stations/metro/hertsi/access.js'
import type {Point} from '../web/stations/parts/platforms/frame.js'

type Spot=[out:number,side:number]
/** Walk along the plan of a door, on open ground, and say where the walker ends. */
function walk(ground:Ground,{door,outward}:(typeof matinkylaStreetWalls)[number],path:Spot[],y=door[1]):Spot{
  const s=Math.sin(outward),c=Math.cos(outward)
  let [out,side]=path[0]
  const at=(o:number,v:number):Point=>[door[0]+o*s+v*c,y,door[2]-o*c+v*s]
  for(const [o,v] of path.slice(1)){
    const steps=Math.ceil(Math.hypot(o-out,v-side)/.05),du=(o-out)/steps,dv=(v-side)/steps
    for(let i=0;i<steps;i++){
      const [x,,z]=at(out+du,side+dv)
      if(ground.passageContact?.(at(out,side),x,z)===false)return [out,side]
      out+=du;side+=dv
    }
  }
  return [out,side]
}
const reaches=([a,b]:Spot,[c,d]:Spot)=>Math.hypot(a-c,b-d)<1e-6

test('At Matinkylä, people on the street go in by the doors and not through the walls beside them',()=>{
  const ground=new Ground({cells:[]},{bridges:[],platforms:[]}),release=wallStreet(ground,matinkylaStreetWalls)
  const [a,b,c]=matinkylaStreetWalls
  for(const door of [a,b,c])for(const side of [-1.1,0,1.1])
    assert.ok(reaches(walk(ground,door,[[4,side],[-.4,side]]),[-.4,side]),'the way in at '+side)
  for(const sign of [-1,1]){
    const beside=walk(ground,a,[[-1.5,sign*4.6],[-1.5,0]])
    assert.ok(Math.abs(beside[1])>2.65,'glass beside A: stopped at '+beside)
    const front=walk(ground,a,[[0,sign*5],[-6,sign*5]])
    assert.ok(front[0]>-2.75,'front beside A: stopped at '+front)
    const column=walk(ground,a,[[0,sign*7.6],[-6,sign*7.6]])
    assert.ok(column[0]>-2.3,'column beside A: stopped at '+column)
    for(const door of [b,c])assert.ok(Math.abs(walk(ground,door,[[.1,sign*3],[.1,0]])[1])>1.8,'door frame')
  }
  // Someone who starts against the glass can still leave it.
  assert.ok(reaches(walk(ground,a,[[-1,2.6],[-1,3.6]]),[-1,3.6]))
  // The bridge above A has walls of its own.
  assert.ok(reaches(walk(ground,a,[[0,5],[-6,5]],a.door[1]+4),[-6,5]))
  release()
  assert.equal(ground.passageContact,undefined)
})

test('The glass hall of Herttoniemi C opens to the street at its two doors only',()=>{
  const ground=new Ground({cells:[]},{bridges:[],platforms:[]}),hall=hertsiGlassC()
  wallStreet(ground,[hall])
  // Seen from the north door. The south door is 6.66 m behind it and 0.33 m to the side.
  for(const side of [-.42,0,.42]){
    assert.ok(reaches(walk(ground,hall,[[3,side],[-.5,side]]),[-.5,side]),'north door at '+side)
    assert.ok(reaches(walk(ground,hall,[[-9,side-.329],[-6.2,side-.329]]),[-6.2,side-.329]),'south door at '+side)
  }
  for(const side of [-2.5,-1,1,2.5,4])
    assert.ok(walk(ground,hall,[[3,side],[-3,side]])[0]>.2,'north glass at '+side)
  for(const side of [-2.5,-1.4,.8,2.5,4])
    assert.ok(walk(ground,hall,[[-9,side],[-3,side]])[0]<-6.85,'south glass at '+side)
  assert.ok(walk(ground,hall,[[-3.3,7],[-3.3,0]])[1]>4.4)
  assert.ok(walk(ground,hall,[[-3.3,-7],[-3.3,0]])[1]<-3.3)
})
