import assert from 'node:assert/strict'
import test from 'node:test'
import {Mesh,Raycaster,Vector3,type Object3D} from 'three'
import type {StationContact} from '../web/stations/parts/access/walk-surface.js'
import {publicLifts} from '../web/stations/metro/tapiola/public-plan.js'
import {publicWalk} from '../web/stations/metro/tapiola/public-walk.js'
import {gyldenGround,gyldenHall,gyldenVertical} from '../web/stations/metro/lauttasaari/lifts.js'

function checkSill(car:Object3D,contact:StationContact,depth:number,y:number,side:number){
  const at=(x:number,h:number,d:number)=>car.localToWorld(new Vector3(x,y+h,side*(depth+d)))
  const wait=at(0,0,.5).toArray()
  contact.interaction!(wait,true)
  contact.advanceSupport!(wait,60)
  car.updateMatrixWorld(true)
  const meshes:Mesh[]=[]
  car.traverseVisible(node=>{if(node instanceof Mesh)meshes.push(node)})
  const below=(x:number,d:number)=>new Raycaster(at(x,.3,d),new Vector3(0,-1,0),0,.31).intersectObjects(meshes,false)
  for(const x of [-.42,.09,.43]){
    const [floor]=below(x,-.12)
    assert.ok(floor&&Math.abs(floor.point.y-y)<.001,`${car.name} cabin floor at ${y} m`)
    for(const d of [-.075,-.045,-.01,.12]){
      const hits=below(x,d)
      const label=`${car.name} at ${y} m, x=${x}, offset=${d}`
      assert.ok(hits.length,label)
      const top=hits[0].point.y-y
      assert.ok(top>.004&&top<.011,`${label} sill height ${top}`)
      if(d<0){
        assert.ok(hits.length>=2,label)
        assert.ok(Math.abs(hits[1].point.y-y)<.001,`${label} floor under sill`)
      }
    }
  }
}

test('Tapiola lift sills clear the cabin floor at every public stop',()=>{
  const walk=publicWalk()
  try{
    for(const spec of publicLifts){
      const car=walk.group.getObjectByName(spec.name)
      assert.ok(car,spec.name)
      for(const {y,side} of spec.stops)checkSill(car,walk.contact,spec.depth,y,side)
    }
  }finally{walk.dispose()}
})

test('Lauttasaari glazed lift sills clear the floor at both ends of each car',()=>{
  const lifts=gyldenVertical()
  try{
    for(const {group,contact} of lifts){
      checkSill(group,contact,.91,gyldenGround,1)
      checkSill(group,contact,.91,gyldenHall,-1)
    }
  }finally{for(const lift of lifts)lift.dispose()}
})
