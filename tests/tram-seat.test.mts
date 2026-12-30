import assert from 'node:assert/strict'
import test from 'node:test'
import {Group,Mesh,MeshBasicMaterial,Vector3} from 'three'
import {outline,places,seat} from '../web/vehicles/artic/seat.js'
import {batch,gasket} from '../web/vehicles/artic/geometry.js'

/** The sharpest turn along a closed line, in degrees. */
function sharpest(points:readonly (readonly [number,number])[]){
  const line=points.filter(([x,y],i)=>{const [a,b]=points[(i+1)%points.length];return Math.hypot(a-x,b-y)>1e-6})
  const way=line.map(([x,y],i)=>{const [a,b]=line[(i+1)%line.length];return Math.atan2(b-y,a-x)})
  return Math.max(...way.map((a,i)=>{const d=Math.abs(way[(i+1)%way.length]-a);return Math.min(d,2*Math.PI-d)}))*180/Math.PI
}

test('the pads of a tram seat have round corners on every ring and close in the middle',()=>{
  const pad={across:.187,along:.3025,corner:.07,thick:.08,bends:4}
  for(const inset of [0,.019,.045]){
    const ring=outline(pad,inset)
    assert(sharpest(ring)<=23,`${inset}: ${sharpest(ring)}`)
    for(const [u,v] of ring)assert(Math.abs(u)<=pad.across-inset+1e-9&&Math.abs(v)<=pad.along-inset+1e-9)
  }
  for(const [u] of outline(pad,1))assert(Math.abs(u)<1e-9,'the face has a slit')
})

test('the rubber of a tram window turns its corners in small steps',()=>{
  const rings:(readonly [number,number])[][]=[]
  gasket((_,lower,upper)=>{for(const line of [lower,upper])rings.push(line.slice(0,-1).map(([,y,z])=>[z,y]))},1,1.19,0,1.4,1.17,2.37,.022)
  assert.equal(rings.length,4)
  for(const ring of rings)assert(sharpest(ring)<=12,`${sharpest(ring)}`)
})

test('nothing but a soft bend runs down the middle of a seat back',()=>{
  const group=new Group(),paint=new MeshBasicMaterial(),b=batch(group,{paint})
  seat(b,0xffffff,1,places[0],0,1)
  b.finish()
  const [mesh]=group.children
  assert(mesh instanceof Mesh)
  const {position,normal}=mesh.geometry.attributes,met=new Map<string,Vector3>()
  let shared=0
  for(let i=0;i<position.count;i++){
    const at=new Vector3().fromBufferAttribute(position,i),n=new Vector3().fromBufferAttribute(normal,i)
    if(Math.abs(at.x-places[0][0])>1e-4||at.y<.95||at.y>1.3)continue
    const spot=at.toArray().map(v=>v.toFixed(4)).join(),other=met.get(spot)
    if(other)assert(n.angleTo(other)<.05,`${spot} bends by ${n.angleTo(other)}`)
    met.set(spot,n)
    shared++
  }
  assert(shared>3)
})
