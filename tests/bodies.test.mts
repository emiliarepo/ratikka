import test from 'node:test'
import assert from 'node:assert/strict'
import {Matrix4,Object3D,PerspectiveCamera} from 'three'
import {float,vec2,vec3} from 'three/tsl'
import {FACES,createBodies,faceShare,paintReturn,roofReturn,vehicleLight} from '../web/render/optics/bodies.js'
import {standsFor} from '../web/render/optics/space.js'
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

test('a parked car stands between the lamps and the wet road, from its wheels to its roof',()=>{
  const props=new Object3D(),told:number[][]=[]
  props.userData.parked=[{at:new Matrix4().makeRotationY(Math.PI/2).setPosition(6,2,-3),half:[.9,2.2]}]
  const bodies=createBodies({active:new Map([['0_0',{props}]])},{body:(...row)=>{told.push(row)}})
  bodies.update(new PerspectiveCamera(),[],[])
  const [[i,x,y,z,long,u,v,wide,high],end]=told
  assert.deepEqual([i,x,z],[0,6,-3])
  assert.ok(Math.abs(y-high-2)<1e-9&&high>.5,'its box ends above the road')
  assert.ok(long>2.1&&wide<.9&&Math.abs(u-1)<1e-9&&Math.abs(v)<1e-9)
  assert.deepEqual([told.length,end[0],end[4]],[2,1,0],'the list does not end after it')
})

test('the shade of a tram is deep below it and gone a street away',()=>{
  const tram:Three=[1.2,1.5,4],at=(x:number)=>hidden([x,-1.8,0],[0,1,0],tram)
  assert.ok(at(0)>.9)
  assert.ok(at(1.7)>.3&&at(1.7)<.55)
  assert.ok(at(12)<.03)
})

test('a painted flank gives light back to a face between trams but leaves the pavement dark',()=>{
  const box:Three=[1.2,1.5,4],side=hidden([2,0,0],[-1,0,0],box)
  const light=(share:number,sun:number,height:number,power=1.9)=>{
    const [below,beside]=valueOf(vehicleLight(float(share),float(share).mul(paintReturn(float(sun))),float(height)))
    return below**power*beside
  }
  const shade=light(side,-1,1.1),sun=light(side,.5,1.1)
  assert.ok(shade>.5&&shade<sun&&sun<1)
  assert.equal(shade,light(side,0,1.1,1.2))
  assert.equal(light(side,3,1.1),1)
  // Two flanks each occupying half that angle leave a soft penumbra.
  const between=light(side/2,-1,1.1)*light(side/2,.5,1.1)
  assert.ok(between>shade&&between<1)
  for(const height of [-.24,0,.1])for(const power of [1.9,1.2]){
    const pavement=light(.92,3,height,power)
    assert.ok(Math.abs(pavement-(1-.94*.92)**power)<1e-6)
  }
})

test('the roof of a tram in the sun sends light up to the bridge above it, and in the shade it sends none',()=>{
  const share=hidden([0,3,0],[0,-1,0],[1.2,1.5,9])
  const light=(sun:number)=>valueOf(vehicleLight(float(share),float(share).mul(roofReturn(float(sun))),float(4.5)))
  const bright=(sun:number)=>{const [below,beside]=light(sun);return below**1.9*beside}
  assert.ok(share>.3)
  assert.ok(bright(.8)>bright(0)*1.1&&bright(.8)<1)
  assert.equal(bright(-.8),bright(0))
})

test('the shade of a small picture belongs to one pixel, whether rows are counted from the top or from below',()=>{
  for(const high of [720,1080,1081])for(const parts of [2,4]){
    const rows=Math.floor(high/parts)
    for(let row=0;row<rows;row+=7){
      const middle=(row+.5)/rows,y=valueOf(standsFor(vec2(.5,middle),vec2(1/1920,1/high)))[1]
      assert.equal(high-1-Math.floor((1-y)*high),Math.floor(y*high),`row ${row} of ${rows}`)
      assert.ok(Math.abs(y-middle)*high<=1,`row ${row} of ${rows} stands for one far away`)
    }
  }
})
