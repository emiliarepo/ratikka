import assert from 'node:assert/strict'
import {test} from 'node:test'
import {BoxGeometry,Group,Mesh,MeshBasicMaterial} from 'three'
import {Ground} from '../web/town/ground/spatial.js'
import {wallsAsDrawn} from '../web/stations/parts/access/drawn-walls.js'
import {matinkylaRoom} from '../web/stations/metro/matinkyla/room.js'
import {createHerttoniemiStudy} from '../web/stations/metro/hertsi/model.js'
import {hertsiOutward} from '../web/stations/metro/hertsi/access.js'
import {HERTSI_PORTALS} from '../web/stations/metro/hertsi/survey.js'
import type {Point} from '../web/stations/parts/platforms/frame.js'
import type {StreetThreshold} from '../web/stations/parts/access/street-portal.js'
import {withStationCanvas} from './fixtures/metro-geometry.mjs'

type Spot=[out:number,side:number]
const flat=()=>new Ground({cells:[]},{bridges:[],platforms:[]})
const reaches=([a,b]:Spot,[c,d]:Spot)=>Math.hypot(a-c,b-d)<1e-6
/** Walk along the plan of a door, on open ground, and say where the walker ends. */
function walk(ground:Ground,{point,outward}:StreetThreshold,path:Spot[],y=point[1]):Spot{
  const s=Math.sin(outward),c=Math.cos(outward)
  let [out,side]=path[0]
  const at=(o:number,v:number):Point=>[point[0]+o*s+v*c,y,point[2]-o*c+v*s]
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
function box(model:Group,x:number,y:number,z:number,w:number,h:number,d:number){
  const mesh=new Mesh(new BoxGeometry(w,h,d),new MeshBasicMaterial())
  mesh.position.set(x,y+h/2,z)
  model.add(mesh)
  mesh.updateMatrixWorld()
  return mesh
}

test('People on the street meet the walls that a station draws, and nothing else',()=>{
  // The door looks along +x. Its side axis runs along +z.
  const door:StreetThreshold={point:[0,0,0],outward:Math.PI/2,halfWidth:1},model=new Group(),ground=flat()
  box(model,0,0,3,.1,2.5,4)
  box(model,0,0,-3,.1,2.5,4)
  // A closed leaf in the doorway, a kerb, a hand rail and a sign.
  box(model,0,0,0,.05,2.2,2)
  box(model,3,0,3,.3,.3,4)
  box(model,4,.95,3,.05,.1,4)
  box(model,5,2.2,3,.3,.4,4)
  const release=wallsAsDrawn(ground,[{door,model}])
  assert.ok(reaches(walk(ground,door,[[6,0],[-1,0]]),[-1,0]),'the doorway stays open')
  for(const side of [3,-3,1.6,-1.6]){
    const [out]=walk(ground,door,[[6,side],[-1,side]])
    assert.ok(out>.2&&out<.35,'wall at '+side+': stopped at '+out)
  }
  assert.ok(walk(ground,door,[[.2,.9],[-1,.9]])[0]>=0,'the edge of the doorway is a frame')
  assert.ok(reaches(walk(ground,door,[[.1,3],[2,3]]),[2,3]),'somebody against the wall can leave it')
  assert.ok(reaches(walk(ground,door,[[6,3],[-1,3]],4),[-1,3]),'another level has walls of its own')
  // The station draws one more wall, for example when its room is built.
  const later=box(model,2.5,0,-3,.1,2.5,4)
  assert.ok(walk(ground,door,[[6,-3],[-1,-3]])[0]>2.6)
  later.visible=false
  assert.ok(walk(ground,door,[[6,-3],[-1,-3]])[0]<.4)
  release()
  assert.equal(ground.passageContact,undefined)
})

test('Matinkylä A, B and C and Herttoniemi C let people in by the doors and not through their walls',t=>{
  const ground=flat()
  const room=withStationCanvas(()=>matinkylaRoom([{id:'2000106',fi:'Matinkylä',sv:'Mattby',platform:[],entrances:[]}],'light'))
  const hall=withStationCanvas(()=>createHerttoniemiStudy('light','all',undefined,true))
  t.after(()=>{room.dispose();hall.dispose()})
  const east=(['C1','C2'] as const).map((name):StreetThreshold=>({point:HERTSI_PORTALS[name].position,outward:hertsiOutward(name),halfWidth:.65}))
  for(const {group} of [room,hall])group.updateMatrixWorld(true)
  const labelled=(label:string)=>room.thresholds[room.points.findIndex(p=>p.label===label)]
  wallsAsDrawn(ground,[...room.thresholds.map(door=>({door,model:room.group})),...east.map(door=>({door,model:hall.group}))])
  for(const door of [...['A','B','C'].map(labelled),...east])for(const side of [-.4,0,.4])
    assert.ok(reaches(walk(ground,door,[[3,side],[-.4,side]]),[-.4,side]),'the way in at '+side)
  const a=labelled('A')
  for(const sign of [-1,1]){
    assert.ok(Math.abs(walk(ground,a,[[-1.5,sign*4.6],[-1.5,0]])[1])>2.6,'side of the covered path at A')
    assert.ok(walk(ground,a,[[0,sign*5],[-6,sign*5]])[0]>-2.8,'front beside A')
    assert.ok(walk(ground,a,[[0,sign*7.6],[-6,sign*7.6]])[0]>-2.4,'column beside A')
    for(const door of east)assert.ok(walk(ground,door,[[3,sign*2],[-3,sign*2]])[0]>.15,'glass of Herttoniemi C')
  }
})
