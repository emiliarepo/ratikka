import test from 'node:test'
import assert from 'node:assert/strict'
import {BoxGeometry,Group,InstancedMesh,Mesh,MeshBasicMaterial,MeshStandardMaterial,Matrix4,PerspectiveCamera,Plane,Vector3} from 'three'
import {createBehind,facesOf,type Roofs} from '../web/render/behind.js'
import {chill,isPacked} from '../web/render/cold.js'

/** One tile with a street along x from the eye, and a row of houses 20 m high and 12 m deep across it at x=100, with or without a gap. */
function street(gap=false){
  const skyline=new Float32Array(48*48).fill(-99),root=new Group(),camera=new PerspectiveCamera()
  for(let k=0;k<48;k++)for(let i=25;i<28;i++)if(!gap||k!==24)skyline[k*48+i]=20
  camera.position.set(4,2,98)
  camera.updateMatrixWorld()
  let time=0
  const behind=createBehind(new Map<string,Roofs>([['0_0',{tile:{x:0,z:0},house:{userData:{skyline}}}]]),()=>0,[root],()=>time)
  const thing=(x:number,height:number,z=98,wide=10)=>{
    const mesh=new Mesh(new BoxGeometry(4,height,wide),new MeshBasicMaterial())
    mesh.position.set(x,height/2,z)
    root.add(mesh)
    mesh.updateMatrixWorld()
    return mesh
  }
  const hides=(o:Mesh)=>{time+=1000;behind.begin(camera,true);return behind.hides(o)}
  return {camera,root,thing,hides,skyline,behind}
}

test('what stands lower than the houses before it is left out, and what rises over them is not',()=>{
  const {thing,hides}=street()
  assert.equal(hides(thing(180,10)),true)
  assert.equal(hides(thing(180,60)),false,'its top shows over the roofs')
  assert.equal(hides(thing(90,10)),false,'it stands before the houses')
})

test('one gap between the houses is enough to see it',()=>{
  const {thing,hides}=street(true)
  assert.equal(hides(thing(180,10)),false)
})

test('an eye behind a mirror looks out from the glass, also when it stands in a house itself',()=>{
  const {camera,behind,skyline,thing}=street(),far=thing(180,10)
  // The mirrored eye is in a row of houses, and the glass is at x=20.
  for(let k=0;k<48;k++)for(let i=0;i<5;i++)skyline[k*48+i]=20
  const glass=new Plane(new Vector3(1,0,0),-20)
  behind.begin(camera,true,false,glass)
  assert.equal(behind.hides(far),true,'the row across the street hides it')
  for(let k=0;k<48;k++)for(let i=25;i<28;i++)skyline[k*48+i]=-99
  const open=thing(181,10)
  behind.begin(camera,true,false,glass)
  assert.equal(behind.hides(open),false,'the houses behind the glass hide nothing')
})

test('copies that stay where they are can be behind the houses, and others never are',()=>{
  const {root,hides}=street(),row=new InstancedMesh(new BoxGeometry(2,1,1),new MeshBasicMaterial(),3)
  for(let i=0;i<3;i++)row.setMatrixAt(i,new Matrix4().makeTranslation(180,1,94+4*i))
  root.add(row)
  row.updateMatrixWorld()
  assert.equal(hides(row),false)
  row.userData.still=true
  assert.equal(hides(row),true)
})

test('a thing is not behind its own roof',()=>{
  const {thing,hides,skyline}=street()
  skyline.fill(-99)
  for(let k=20;k<30;k++)for(let i=25;i<40;i++)skyline[k*48+i]=20
  const house=thing(130,20,98,40)
  house.scale.x=15
  house.updateMatrixWorld()
  assert.equal(hides(house),false)
})

test('from a roof, under a roof and near by everything is in view',()=>{
  const {camera,thing,hides,skyline}=street(),far=thing(180,10)
  camera.position.y=40
  camera.updateMatrixWorld()
  assert.equal(hides(far),false)
  camera.position.y=2
  camera.updateMatrixWorld()
  assert.equal(hides(far),true)
  skyline[24*48+1]=6
  assert.equal(hides(far),false)
})

test('a shape that was packed before anybody measured it stays in view',()=>{
  const {hides,thing}=street(),known=thing(180,10)
  const many=new BoxGeometry(4,10,10,40,40,40)
  known.geometry=many
  chill(many.attributes.position as never)
  assert.equal(hides(known),false)
})

test('the ground hides a hall below the street, but not the stairs that come up from it',()=>{
  const {thing,hides,skyline}=street(),hall=thing(180,4),stairs=thing(180,4)
  skyline.fill(-99)
  assert.equal(hides(hall),false)
  hall.position.y=-8
  hall.updateMatrixWorld()
  stairs.position.y=-1
  stairs.updateMatrixWorld()
  const {thing:again,hides:sees,skyline:none}=street(),deep=again(180,4)
  none.fill(-99)
  deep.position.y=-8
  deep.updateMatrixWorld()
  assert.equal(sees(deep),true)
  assert.equal(hides(stairs),false)
})

test('from a vehicle in the street a hall deep below it is left out, also near by, and a shallow one is not',()=>{
  const {camera,behind,thing}=street(),hall=thing(10,3),passage=thing(12,3)
  // Their tops are 3.6 m below the street, as in the hall of Helsingin yliopisto, and 1.5 m.
  hall.position.y=-5.1
  passage.position.y=-3
  for(const o of [hall,passage])o.updateMatrixWorld()
  behind.begin(camera,true,true)
  assert.deepEqual([hall,passage].map(o=>[behind.under(o),behind.hides(o)]),[[true,true],[false,false]])
  behind.begin(camera,true)
  assert.deepEqual([behind.under(hall),behind.hides(hall)],[false,false],'somebody on foot may stand on the stairs')
  camera.position.y=-6
  camera.updateMatrixWorld()
  behind.begin(camera,true,true)
  assert.deepEqual([behind.under(hall),behind.hides(hall)],[false,false],'the tram is in a tunnel')
})

test('a list for the city is drawn without what is hidden, and another view of it whole',()=>{
  const {camera,thing,behind}=street(),far=thing(180,10),near=thing(90,10),list=[{object:far},{object:near}]
  behind.begin(camera,true)
  assert.deepEqual(behind.clear(list,camera),[list[1]])
  assert.equal(behind.hides(far),true,'repeated lookup in the same frame keeps the hidden result')
  assert.equal(behind.hides(near),false,'repeated lookup in the same frame keeps the visible result')
  assert.deepEqual(behind.clear(list,new PerspectiveCamera()),list)
})

test('the sides of a shape are measured, packed or not, and it stays packed',()=>{
  const box=new BoxGeometry(2,4,6,30,30,30),turned=new Matrix4().makeRotationY(.7).setPosition(9,9,9),open=facesOf(box,turned)
  assert.ok(Math.abs(open.side-2*(4*2+4*6))<.01)
  assert.ok(Math.abs(open.flat-2*2*6)<.01)
  assert.equal(open.triangles,6*30*30*2)
  chill(box.attributes.position as never)
  chill(box.index as never,true)
  assert.deepEqual(facesOf(box,turned),open)
  assert.ok(isPacked(box.attributes.position))
  const large=facesOf(new BoxGeometry(2,4,6,90,90,90),turned)
  assert.equal(large.triangles,6*90*90*2)
  assert.ok(Math.abs(large.side/open.side-1)<.02&&Math.abs(large.flat/open.flat-1)<.02,'a sample is enough')
})

test('a fine railing far away is left out, near by it is not, and neither is a lamp or a plain wall',()=>{
  const {camera,root,hides,skyline}=street()
  skyline.fill(-99)
  const add=(x:number,parts:number,material=new MeshStandardMaterial())=>{
    const mesh=new Mesh(new BoxGeometry(.1,.4,40,1,1,parts),material)
    mesh.position.set(x,1,98)
    root.add(mesh)
    mesh.updateMatrixWorld()
    return mesh
  }
  const railing=add(1500,1000)
  assert.equal(hides(railing),true)
  assert.equal(hides(add(1500,20)),false,'few triangles cost nothing')
  assert.equal(hides(add(1500,1000,new MeshStandardMaterial({emissive:0xffc577,emissiveIntensity:0}))),false,'it glows at night')
  camera.position.x=1350
  camera.updateMatrixWorld()
  assert.equal(hides(railing),false)
})

test('a longer lens brings back what was too fine',()=>{
  const {camera,root,hides,skyline}=street()
  skyline.fill(-99)
  const railing=new Mesh(new BoxGeometry(.1,.4,40,1,1,1000),new MeshStandardMaterial())
  railing.position.set(1500,1,98)
  root.add(railing)
  railing.updateMatrixWorld()
  assert.equal(hides(railing),true)
  camera.fov=4
  camera.updateProjectionMatrix()
  assert.equal(hides(railing),false)
})

test('houses far away hide things too, until their own tile takes over',()=>{
  const {camera,root,thing}=street(),far=new Int8Array(48*48).fill(-99),behindFar=thing(480,10)
  // A row of houses across the street, 104 m into the second tile.
  for(let k=0;k<48;k++)for(let i=26;i<30;i++)far[k*48+i]=20
  const near=new Map<string,Roofs>(),behind=createBehind(near,()=>0,[root],()=>0,undefined,key=>key==='1_0'?far:undefined)
  behind.begin(camera,true)
  assert.equal(behind.hides(behindFar),true)
  near.set('1_0',{tile:{x:192,z:0},house:null})
  const again=createBehind(near,()=>0,[root],()=>0,undefined,key=>key==='1_0'?far:undefined)
  again.begin(camera,true)
  assert.equal(again.hides(behindFar),false,'the houses near by are not there yet')
})
