import test from 'node:test'
import assert from 'node:assert/strict'
import {vec3} from 'three/tsl'
import {FACES,faceShare} from '../web/render/optics/bodies.js'
import {valueOf} from './tsl-value.mjs'

type Three=readonly [number,number,number]
/** As the shader sums it: only the faces that are turned towards the place. */
const hidden=(q:Three,m:Three,r:Three)=>FACES.reduce((sum,face,k)=>
  Math.abs(q[k])>r[k]?sum+valueOf(faceShare(vec3(...q),vec3(...m),vec3(...r),face))[0]:sum,0)
/** The same from rays, spread as light from all around arrives on a surface. */
function counted(q:Three,m:Three,r:Three){
  const across:Three=m[1]?[1,0,0]:[0,1,0],up=[1,2,0].map((i,k)=>m[i]*across[3-i-k]-m[3-i-k]*across[i]),side=240
  let met=0
  for(let i=0;i<side;i++)for(let j=0;j<side;j++){
    const w=Math.sqrt((i+.5)/side),a=(j+.5)/side*2*Math.PI
    let near=0,far=Infinity
    for(let k=0;k<3;k++){
      const d=across[k]*w*Math.cos(a)+up[k]*w*Math.sin(a)+m[k]*Math.sqrt(1-w*w)+1e-9,one=(-r[k]-q[k])/d,two=(r[k]-q[k])/d
      near=Math.max(near,Math.min(one,two))
      far=Math.min(far,Math.max(one,two))
    }
    if(near<far)met++
  }
  return met/side**2
}

test('a tram and a car hide as much of the sky from the street as rays find',()=>{
  const tram:Three=[1.2,1.5,4],car:Three=[.9,.5,2.2],up:Three=[0,1,0]
  for(const [name,q,m,r] of [
    ['below the middle of a tram',[0,-1.8,0],up,tram],['half a metre beside it',[1.7,-1.8,0],up,tram],['two metres beside it',[3.2,-1.8,1],up,tram],
    ['at its corner',[1.6,-1.8,4.4],up,tram],['on a wall two metres away',[3.2,0,0],[-1,0,0],tram],['beside a car',[1.1,-.7,0],up,car],
  ] as const){
    const exact=hidden(q,m,r),rays=counted(q,m,r)
    assert.ok(Math.abs(exact-rays)<.006,`${name}: ${exact} and ${rays}`)
  }
})

test('the shade of a tram is deep below it and gone a street away',()=>{
  const tram:Three=[1.2,1.5,4],at=(x:number)=>hidden([x,-1.8,0],[0,1,0],tram)
  assert.ok(at(0)>.9)
  assert.ok(at(1.7)>.3&&at(1.7)<.55)
  assert.ok(at(12)<.03)
})
