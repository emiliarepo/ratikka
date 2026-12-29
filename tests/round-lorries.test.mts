import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {bus,lorry,tractor,trailer,van,wheel} from '../web/vehicles/cars/heavy.js'
import {createFleet} from '../web/life/traffic/flow/fleet.js'
import {PIN} from '../web/life/traffic/hitch.js'

test('round bodies keep the length, width and height that traffic counts on',()=>{
  const sizes:[string,T.BufferGeometry,number,number,number,number][]=[
    ['van',van(),-2.75,2.72,1.03,2.15],['bus',bus(),-6.08,5.98,1.3,3.2],['lorry',lorry(),-4.85,4.75,1.29,3.6],
    ['trailer',trailer(),-5.42,8.25,1.29,4],['tractor',tractor(PIN),PIN-8.35,1.22,1.26,3.95]]
  for(const [name,g,nose,tail,half,top] of sizes){
    const {position:p,normal:n,color:c}=g.attributes
    g.computeBoundingBox()
    const {min,max}=g.boundingBox!
    assert.ok(min.z>=nose&&max.z<=tail&&min.z<nose+.2&&max.z>tail-.2,`${name} from ${min.z} to ${max.z}`)
    assert.ok(max.y<=top&&min.y>=0,`${name} is ${max.y} high`)
    // At most eight of a kind are drawn round. A third of this goes into seams, lamps and pressings.
    assert.ok(g.index!.count/3<4300,name+' stays cheap')
    // Only the mirrors reach out beyond the sides, and the paint faces outwards.
    const drawn=new Set(g.index!.array)
    let out=0,all=0
    for(const i of drawn){
      assert.ok(Number.isFinite(p.getX(i)+p.getY(i)+p.getZ(i)+n.getX(i)))
      if(Math.abs(p.getX(i))>half)assert.ok(p.getY(i)>1.1&&Math.abs(p.getX(i))<half+.25,`${name} sticks out at ${p.getX(i)}, ${p.getY(i)}`)
      if(c.getX(i)>.99&&c.getZ(i)>.99&&Math.abs(p.getX(i))>half-.06){all++;if(p.getX(i)*n.getX(i)>-.01)out++}
    }
    assert.ok(all>8&&out/all>.95,`${name}: ${out} of ${all}`)
  }
  const rim=wheel(.5,true)
  rim.computeBoundingSphere()
  assert.ok(rim.boundingSphere!.radius<.62)
})

test('the side of a bus and a van reaches down to its lower edge between the wheels',()=>{
  const ray=new T.Raycaster()
  for(const [name,g,half] of [['bus',bus(),1.25],['van',van(),1]] as const){
    const mesh=new T.Mesh(g,new T.MeshBasicMaterial({side:T.DoubleSide}))
    for(const side of [-1,1])for(const z of [-2.4,-1,-.5,0,.8])for(const y of [.36,.45,.7]){
      if(name==='van'&&z< -1)continue
      ray.set(new T.Vector3(side*5,y,z),new T.Vector3(-side,0,0))
      const hit=ray.intersectObject(mesh)[0]
      assert.ok(hit&&Math.abs(hit.point.x)>half-.04,`${name}: a hole at ${y}, ${z}`)
    }
  }
})

test('the wall behind the driver of a van stays inside its paint',()=>{
  const ray=new T.Raycaster(),mesh=new T.Mesh(van(),new T.MeshBasicMaterial({side:T.DoubleSide})),{color}=mesh.geometry.attributes
  for(const side of [-1,1])for(const y of [1.6,1.8,1.95,2.03]){
    ray.set(new T.Vector3(side*5,y,-.6),new T.Vector3(-side,0,0))
    const hit=ray.intersectObject(mesh)[0]
    assert.ok(hit.face&&color.getX(hit.face.a)>.9,'something dark sticks out at '+y)
  }
})

const at=(fleet:ReturnType<typeof createFleet>,name:string)=>{
  const mesh=fleet.group.children.find(m=>m.name===name)
  assert.ok(mesh instanceof T.InstancedMesh)
  return Array.from({length:mesh.count},(_,i)=>{const m=new T.Matrix4();mesh.getMatrixAt(i,m);return m})
}
test('wheels stand on the slope under their vehicle and roll as far as it drives',()=>{
  const fleet=createFleet(),eye={x:0,y:2,z:0},speed=8
  for(const type of ['van','bus','lorry','artic'])for(const pitch of [0,.08]){
    const r=type==='van'?.35:type==='bus'?.54:.5,name=type==='van'?'alloy wheels':'steel wheels'
    const draw=(time:number)=>{
      const car={id:3,type,x:10-Math.sin(.7)*speed*time,y:5,z:-10-Math.cos(.7)*speed*time,yaw:.7,pitch,speed,bend:0,d:200}
      fleet.reset(time);fleet.add(car,eye,0);fleet.flush()
      return {car,wheels:at(fleet,name)}
    }
    draw(1)
    const {wheels:before}=draw(1.05),{car,wheels}=draw(1.1)
    assert.equal(wheels.length,{van:4,bus:4,lorry:6,artic:10}[type])
    const up=new T.Vector3(0,1,0).applyEuler(new T.Euler(pitch,.7,0,'YXZ'))
    for(const [i,m] of wheels.entries()){
      const hub=new T.Vector3().setFromMatrixPosition(m).sub(new T.Vector3(car.x,car.y,car.z))
      assert.ok(Math.abs(hub.dot(up)-r)<.01,`${type}: a wheel ${hub.dot(up)} m over the road`)
      // The top of a wheel moves forward when the vehicle does.
      const top=new T.Vector3().setFromMatrixColumn(before[i].clone().setPosition(0,0,0).invert().multiply(m.clone().setPosition(0,0,0)),1)
      assert.ok(Math.abs(Math.acos(Math.min(1,top.y))-speed*.05/r)<.01,type+' rolls by '+Math.acos(top.y))
      const spoke=new T.Vector3(0,1,0).applyQuaternion(new T.Quaternion().setFromRotationMatrix(before[i]))
      const turned=new T.Vector3(0,1,0).applyQuaternion(new T.Quaternion().setFromRotationMatrix(m))
      const right=new T.Vector3(Math.cos(.7),0,-Math.sin(.7))
      assert.ok(spoke.cross(turned).dot(right)<0,type+' rolls backwards')
    }
  }
  fleet.dispose()
})
