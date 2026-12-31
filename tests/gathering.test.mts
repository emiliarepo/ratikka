import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {AT_ONCE,ENOUGH,GATHERS,Gathering} from '../web/render/optics/gathering.js'

/** Pictures until nobody waits any more, while the eye moves `step` metres in each. */
function pictures(light:Gathering,from:Vector3,{step=0,daylight=true,complete=()=>true}:{step?:number;daylight?:boolean;complete?:(n:number)=>boolean}={}){
  for(let n=1;n<1000;n++){
    from.x+=step
    light.picture(from,daylight,complete(n))
    if(!light.waits)return n
  }
  return Infinity
}

test('a cover waits for the light of a new place, and again after a jump',()=>{
  const light=new Gathering(),place=new Vector3(100,3,0),whole=GATHERS/AT_ONCE
  assert.equal(pictures(light,place),whole)
  assert.equal(pictures(light,place,{step:2}),1,'a ride goes on without another wait')
  assert.equal(light.picture(place,true,true),1,'and with one round of rays in each picture')
  place.x+=900
  assert.equal(pictures(light,place),whole)
})

test('the count starts once the houses close by are there',()=>{
  assert.equal(pictures(new Gathering,new Vector3,{complete:n=>n>20}),GATHERS/AT_ONCE+20)
})

test('nobody waits for ever, nor below the street',()=>{
  assert.equal(pictures(new Gathering,new Vector3,{complete:()=>false}),ENOUGH)
  assert.equal(pictures(new Gathering,new Vector3,{daylight:false}),1)
})
