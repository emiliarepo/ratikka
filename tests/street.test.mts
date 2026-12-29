import type {Session} from '../web/travel/session.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {BufferAttribute,Group,Mesh,MeshLambertMaterial,PerspectiveCamera,Raycaster,Vector3} from 'three'
import {MeshBasicNodeMaterial,MeshStandardNodeMaterial} from 'three/webgpu'
import {Ground,type Tile} from '../web/town/ground/spatial.js'
import {initialLevel,levels,startGraphics} from '../web/render/levels.js'
import {Gait} from '../web/core/gait.js'
import {markSetts} from '../web/town/streets/paint.js'
import {streetScene,Neighbours} from '../web/scene/street.js'

function digest(roots:readonly Group[],rows:readonly Neighbours['people'][]) {
  const sha=createHash('sha256')
  sha.update(JSON.stringify(rows))
  for(const root of roots){
    sha.update(JSON.stringify(root.userData.lamps??null))
    root.traverse(mesh=>{
      if(!(mesh instanceof Mesh))return
      const {geometry,material}=mesh
      if(mesh.name==='contact shade'){
        assert.ok(material instanceof MeshBasicNodeMaterial&&material.transparent&&!material.depthWrite)
        assert.equal(geometry.attributes.position.count,4)
        geometry.computeBoundingBox()
        const bounds=geometry.boundingBox
        assert.ok(bounds&&bounds.min.x<7&&bounds.max.x>7&&bounds.min.z<17&&bounds.max.z>17)
        assert.ok(bounds.min.y>3.2&&bounds.max.y<3.25)
        return
      }
      // Street materials that take lamplight are made of nodes, and just as plain otherwise.
      assert.ok(material instanceof MeshLambertMaterial||material instanceof MeshStandardNodeMaterial)
      // Road paint reads the colours of its corners in its own shader.
      const painted=material.vertexColors||material instanceof MeshStandardNodeMaterial&&!!material.colorNode
      sha.update(JSON.stringify([mesh.name,mesh.castShadow,'MeshLambertMaterial',painted]))
      for(const attr of [...Object.values(geometry.attributes),geometry.index]){
        assert.ok(attr instanceof BufferAttribute)
        const {array}=attr
        sha.update(Buffer.from(array.buffer,array.byteOffset,array.byteLength))
      }
    })
  }
  return sha.digest('hex')
}

test('street furniture, baked grade and neighbours stay deterministic',()=>{
  const tile:Tile={version:1,i:0,k:0,edgePixels:null,buildings:[],plants:[],key:'0_0',x:0,z:0,dim:194,factor:1,
    h:new Int16Array(193**2).fill(320),ground:new Uint8Array(194**2).fill(7),
    blocked:new Uint8Array(4657),walls:[],rails:[],
    roadside:{signals:[{id:'s',x:15,y:3.2,z:31,tx:1,tz:0,sx:0,sz:1,half:4,width:2,
      approaches:[{x:11.6,y:3.2,z:33,dx:1,dz:0,half:2,rank:5,heads:[{x:12,y:3.2,z:36,dx:1,dz:0},{x:12,y:3.2,z:36,dx:1,dz:0,reach:3}]}],
      walks:[{x:12,y:3.2,z:36,dx:0,dz:1}],trams:[{x:12,y:3.2,z:24,dx:1,dz:0,railX:12,railZ:22}]}],
      signs:[{x:30,y:3.2,z:40,dx:1,dz:0,kind:'walk',lean:.02,over:'yield'}]},
    props:[['light',7,3.2,17,1.3,.62,'l'],      ['zebra',60,3.2,58,1.59,4,'z'],['seat',45,3.2,120,-.3,1,'b'],
      ['rack',70,3.2,80,-1.3,1,'r'],['bin',44,3.2,82,.2,1,'w']]}
  const near=streetScene(tile,0),mid=streetScene(tile,1)
  assert.ok(near&&mid)
  assert.ok(near.getObjectByName('contact shade'))
  assert.ok(!mid.getObjectByName('contact shade'))
  const roots=[near,mid]
  assert.equal(roots[0].userData.lamps.length,1)
  const ordinary=streetScene({...tile,props:[['light',7,3.2,17,1.3,1,'street']]},0)!
  const [x,y,z]=ordinary.userData.lamps[0] as number[]
  assert.ok(Math.abs(Math.hypot(x-7,z-17)-1.035)<1e-6)
  assert.ok(Math.abs(y-3.2-7.89)<1e-6)
  assert.equal(streetScene(tile,2),null)
  const ground=new Ground({cells:[]},{bridges:[],platforms:[]})
  ground.surface=(x,z)=>({x,y:3.2,z,kind:'walk',blocked:false,tile:'fixture'})
  const walks:NonNullable<ConstructorParameters<typeof Neighbours>[4]>={version:1,loops:[
    {hot:true,points:[[8,10,31,0,1,1],[83,10,32],[83,81,33],[8,81,34]]}
  ]}
  const crowd=new Neighbours({ground},{},{platforms:[]},null,walks)
  const camera=new PerspectiveCamera()
  camera.position.set(45,4.7,31)
  const direction=new Vector3(1,0,0)
  const rows=[],gait=new Gait()
  for(let i=0;i<36;i++){
    const walker={x:22+i*.45,y:3.2,z:33,bearing:.6,pitch:0}
    gait.advance(walker,1/30,{cut:true})
    const train={s:0,speed:0,doors:0,doorSide:1 as const,traction:0,brake:0}
    crowd.update({clock:28800+i/30,traffic:[],others:[],unit:0,car:train,table:{} as Session['table'],mode:'walk',view:'follow',pace:1.6,walker,walking:true,
        controlled:null,displaced:null,key:'fixture',stock:'x54',number:638,
        train},
      {night:0,season:'summer'},camera,direction,gait)
    rows.push(crowd.people.map(person=>{
      if(person.dog){
        const {dog,hands,...walker}=person
        assert.equal(dog.rise,0)
        assert.deepEqual(hands?.right,[.29,1,-.23])
        return walker
      }
      if(person.id!==98231)return person
      const {id,x,y,z,yaw,pose,speed,d,footing,look}=person
      assert.ok(footing?.feet&&look)
      assert.deepEqual([speed,footing.effort,footing.bow,footing.lean,footing.hips].map(v=>Math.abs(v??1)),[0,0,0,0,0])
      return {id,x,y,z,yaw,pose,speed:1.6,d}
    }))
  }
  assert.ok(rows.every(people=>people.some(a=>a.id===98231)&&people.length>2))
  assert.equal(digest(roots,rows),'c03f444fdfc204bdcd1c9b4a7ec7d3b8595e9e9465227ec61f68758e32705043')
  crowd.life.dispose()
})

for(const step of [2,5])test(`street bins and bollards have closed tops at step ${step}`,()=>{
  const tile:Tile={version:1,i:0,k:0,edgePixels:null,buildings:[],plants:[],key:'0_0',x:0,z:0,dim:194,factor:1,
    h:new Int16Array(193**2).fill(320),ground:new Uint8Array(194**2).fill(7),
    blocked:new Uint8Array(4657),walls:[],rails:[],props:[['bin',44,3.2,82,.2,1,'w'],['bollard',46,3.2,82,0,1,'p']]}
  const before=levels.indexOf(initialLevel)
  try{
    startGraphics(step-1)
    const metal=streetScene(tile,0)?.getObjectByName('street furniture')
    assert.ok(metal instanceof Mesh)
    const down=new Vector3(0,-1,0)
    for(const [x,roof] of [[44,4.199],[46,4.12]]){
      const ray=new Raycaster(new Vector3(x+.012,5,82.01),down)
      const [hit]=ray.intersectObject(metal)
      assert.ok(hit&&hit.point.y>roof-.019&&hit.point.y<=roof+.001)
    }
    const opening=new Raycaster(new Vector3(44,4.06,81),new Vector3(0,0,1))
    assert.equal(opening.intersectObject(metal).length,0)
    metal.geometry.dispose()
  }finally{startGraphics(before)}
})

test('only paint on setts is marked, and its other colours stay',()=>{
  const ground=new Uint8Array(194**2).fill(7)
  for(let row=0;row<194;row++)ground.fill(22,row*194+97,(row+1)*194)
  const tile={key:'0_0',x:0,z:0,dim:194,factor:1,h:new Int16Array(193**2),blocked:new Uint8Array(4657),ground}
  const paint={p:[20,0,50, 150,0,50],c:[.8,.7,.6, .8,.7,.6]}
  markSetts(paint,tile)
  assert.deepEqual(paint.c,[.8,.7,.6, .8,.7,0])
})
