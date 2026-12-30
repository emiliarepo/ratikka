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

test('no fold runs over the hollow back of a seat',()=>{
  const group=new Group(),paint=new MeshBasicMaterial(),b=batch(group,{paint}),[middle,half]=places[0]
  seat(b,0xffffff,1,places[0],0,1)
  b.finish()
  const [mesh]=group.children
  assert(mesh instanceof Mesh)
  const {position,normal}=mesh.geometry.attributes,at=new Vector3(),n=new Vector3()
  let face=0
  for(let i=0;i<position.count;i++){
    at.fromBufferAttribute(position,i)
    n.fromBufferAttribute(normal,i)
    const u=at.x-middle
    // The leather in front of the shell, inside of its round rim.
    if(Math.abs(u)>half-.05||at.y<.9||at.y>1.35||at.z>.18)continue
    assert(n.z<0,'the face looks backwards')
    assert(Math.abs(n.x/n.z-.052*u/half**2)<.01,`${at.toArray()} faces ${n.toArray()}`)
    face++
  }
  assert(face>8)
})
