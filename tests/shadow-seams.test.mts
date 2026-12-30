import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {vec3} from 'three/tsl'
import {inDetail} from '../web/render/gpu/passes.js'
import {steadyAim,sunPosition} from '../web/render/weather.js'
import {valueOf} from './tsl-value.mjs'

const upright=new Vector3(0,1,0),SIDE=152,TEXEL=SIDE/2048

/** Where the points of the sun map lie on a place in the street, from 0 to 1 across one of them. */
function points(place:Vector3,eye:Vector3,clock:number){
  const sun=sunPosition(clock/3600,'summer'),aim=steadyAim(eye.clone(),sun,upright,TEXEL,TEXEL)
  const across=new Vector3().crossVectors(upright,sun).normalize(),along=new Vector3().crossVectors(sun,across)
  return [across,along].map(axis=>{const x=(place.dot(axis)-aim.dot(axis))/TEXEL;return x-Math.floor(x)})
}

test('the points of the sun map stay in place in a far suburb while a tram moves and the sun turns',()=>{
  const place=new Vector3(-3870,3,-7640),eye=new Vector3(-3823,5,-7591)
  for(const start of [9,13,18]){
    let before=points(place,eye,start*3600),most=0,total=0
    for(let i=1;i<=300;i++){
      eye.x+=.13;eye.z-=.09
      const now=points(place,eye,start*3600+i/30)
      const moved=Math.max(...now.map((x,k)=>{const d=Math.abs(x-before[k]);return Math.min(d,1-d)}))
      total+=moved
      most=Math.max(most,moved)
      before=now
    }
    // It may start to count from another place once in this ride.
    assert.ok(total-most<2,`${start} h: the points moved by ${total.toFixed(1)} of their width in ten seconds`)
  }
})

test('the middle of the sun map moves by less than one of its points',()=>{
  for(const [x,z] of [[0,0],[-3823,-7591],[8200,410]]){
    const eye=new Vector3(x,4,z)
    assert.ok(steadyAim(eye.clone(),sunPosition(15,'autumn'),upright,TEXEL,TEXEL).distanceTo(eye)<TEXEL)
  }
})

test('the two sun maps hand over without a step',()=>{
  const share=(metres:number)=>valueOf(inDetail(vec3(metres/SIDE,.5,.5)))[0]
  assert.equal(share(0),0)
  assert.equal(share(-2),0)
  assert.equal(share(13),1)
  for(let x=0;x<14;x+=.25)assert.ok(share(x+.25)-share(x)<.04)
})
