import assert from 'node:assert/strict'
import {test} from 'node:test'
import * as T from 'three'
import {stopCoords} from '../web/scene/metro-world.js'
import {setSmallCrowd} from '../web/life/people/budget.js'
import {Skins} from '../web/life/people/skin.js'
import {metroPeople} from '../web/life/metro-crowd/bodies.js'
import {createEscalator,createEscalatorView} from '../web/stations/parts/escalator/index.js'

test('stopCoords computes each stop pose once per route and returns identical coordinates',()=>{
  let calls=0
  const route={
    stops:[{s:100},{s:550},{s:1200}],
    pose(s:number){
      calls++
      return {x:s*2,z:-s*.5}
    },
  }
  const first=stopCoords(route)
  const second=stopCoords(route)
  assert.equal(calls,3,'pose is evaluated once per stop')
  assert.equal(first,second,'cached coordinate array is reused')
  assert.deepEqual(first,[{x:200,z:-50},{x:1100,z:-275},{x:2400,z:-600}])
})

test('createEscalatorView skips off-screen escalator tread updates and matches unconditionally on entry',()=>{
  const gated=createEscalator({run:18,rise:10,width:3,quality:'light'})
  const stock=createEscalator({run:18,rise:10,width:3,quality:'light'})
  const gatedTreads=gated.group.getObjectByName('Escalator treads') as T.InstancedMesh
  const stockTreads=stock.group.getObjectByName('Escalator treads') as T.InstancedMesh
  const cam=new T.PerspectiveCamera(55,16/9,.5,200)
  const withView=createEscalatorView(cam)

  // Initial pose at t=1.0
  gated.update(1)
  stock.update(1)
  const before=Array.from(gatedTreads.instanceMatrix.array)

  // Camera faces away from the escalator (+z looking further +z, escalator sits near x=0..18, z=0).
  cam.position.set(0,5,30)
  cam.lookAt(0,5,60)
  withView(()=>gated.update(5.5))
  stock.update(5.5)
  assert.deepEqual(Array.from(gatedTreads.instanceMatrix.array),before,'off-screen escalator skips tread update')

  // Camera turns back to face the escalator: first visible frame matches stock byte-for-byte.
  cam.lookAt(9,5,0)
  withView(()=>gated.update(5.5))
  assert.deepEqual(Array.from(gatedTreads.instanceMatrix.array),Array.from(stockTreads.instanceMatrix.array))
})

test('Skins.send skips DataTexture uploads when pose data is unchanged and uploads on any change',()=>{
  const group=new T.Group()
  const skins=new Skins(group)
  const tex=()=>skins.shelves[0].pages[0]?.mesh.userData.pose?.value as T.DataTexture|undefined

  skins.reserve(4)
  skins.shelves[0].take(true)
  const firstTex=tex()!
  assert.ok(firstTex)
  const v0=firstTex.version

  // First send after reserve always uploads.
  skins.place(0,1,2,3,.5,0,1)
  assert.equal(skins.send(),true)
  assert.equal(firstTex.version,v0+1)

  // Identical place on next frame: zero upload.
  skins.place(0,1,2,3,.5,0,1)
  assert.equal(skins.send(),false)
  assert.equal(firstTex.version,v0+1)

  // Bone matrix mutation in skins.data triggers upload.
  skins.data[skins.bones(0)]=1.25
  assert.equal(skins.send(),true)
  assert.equal(firstTex.version,v0+2)

  // No-op frame again: zero upload.
  assert.equal(skins.send(),false)
  assert.equal(firstTex.version,v0+2)

  // Hiding a row triggers upload once, then stops.
  skins.hide(0)
  assert.equal(skins.send(),true)
  assert.equal(firstTex.version,v0+3)
  skins.hide(0)
  assert.equal(skins.send(),false)
  assert.equal(firstTex.version,v0+3)

  // Growing the texture via reserve allocates a new DataTexture and uploads once.
  skins.reserve(16)
  const grownTex=tex()!
  assert.notEqual(grownTex,firstTex)
  const g0=grownTex.version
  assert.equal(skins.send(),true)
  assert.equal(grownTex.version,g0+1)
  assert.equal(skins.send(),false)
  assert.equal(grownTex.version,g0+1)

  skins.dispose()
})

test('a phone sends the limbs of people whom a camera sees, once, and only when a change would show',()=>{
  setSmallCrowd(true)
  const group=new T.Group(),skins=new Skins(group),sent:{row:number;wide:number;tall:number;bytes:number}[]=[]
  const writeTexture=(to:{origin:number[]},data:Float32Array,_layout:object,[wide,tall]:number[])=>{sent.push({row:to.origin[1],wide,tall,bytes:data.byteLength})}
  const card:{texture?:object}={},display={backend:{device:{queue:{writeTexture}},get:()=>card}}
  const ahead=new T.PerspectiveCamera(60,.5,.1,400),behind=ahead.clone()
  behind.rotation.y=Math.PI
  const look=(camera:T.Camera)=>{
    sent.length=0
    camera.updateMatrixWorld()
    mesh.onBeforeRender(display as never,new T.Scene(),camera,mesh.geometry,mesh.material,undefined as never)
    mesh.onAfterRender(display as never,new T.Scene(),camera,mesh.geometry,mesh.material,undefined as never)
    return sent.map(({row,wide,tall,bytes})=>{
      assert.equal(bytes,wide*tall*16)
      return wide===2?'places':`${row}-${row+tall-1}`
    })
  }
  // Rows 0 to 3 stand ahead, 3 to 60 m away, and rows 4 to 7 behind.
  skins.reserve(8)
  const {page}=skins.shelves[0].take(true)!,{mesh}=page,far=[3,6,20,60,-3,-6,-20,-60]
  far.forEach((metres,row)=>{page.rows[row]=row;skins.place(row,0,0,-metres,0,0)})
  page.finish(new Set(page.rows))
  const poses=mesh.userData.pose as {value:T.DataTexture},limb=(row:number,by:number)=>{skins.data[skins.bones(row)+3]+=by}
  try{
    assert.deepEqual(look(ahead),[],'Three sends a map that is new')
    card.texture={}
    const {version}=poses.value
    assert.deepEqual(look(ahead),['places','0-3'])
    assert.deepEqual(look(ahead),[],'nobody moved')
    assert.deepEqual(look(behind),['4-7'])
    for(let row=0;row<8;row++)limb(row,.004)
    assert.deepEqual(look(ahead),['0-2'],'4 mm do not show 60 m away')
    assert.deepEqual(look(ahead),[],'nor does a mirror send them again')
    limb(3,.01)
    limb(1,.01)
    assert.deepEqual(look(ahead),['1-1','3-3'])
    assert.deepEqual(look(behind),['4-6'])
    // Somebody out of view who walks off leaves nobody where they stood.
    skins.hide(5)
    assert.deepEqual(look(ahead),['places'])
    assert.equal(skins.send(),false)
    assert.equal(poses.value.version,version)
  }finally{setSmallCrowd(false);skins.dispose()}
})

test('metroPeople skips pose texture upload when standing riders are unchanged between frames',()=>{
  const people=metroPeople()
  const rider={id:42,x:10,y:-20,z:5,yaw:0,pose:'stand' as const,speed:0}
  const eye={x:12,y:-18,z:5}

  people.begin()
  people.draw(rider,100,'summer',2,eye)
  people.finish()
  const mesh=people.group.children.find(c=>c instanceof T.Mesh&&c.userData.pose) as T.Mesh
  assert.ok(mesh,'metroPeople created a skinned page mesh')
  const poseTex=mesh.userData.pose.value as T.DataTexture
  const vAfterFirst=poseTex.version

  // Exact same frame (e.g. paused or standing still at same clock): no texture upload.
  people.begin()
  people.draw(rider,100,'summer',2,eye)
  people.finish()
  assert.equal(poseTex.version,vAfterFirst,'unchanged pose skips GPU texture upload')

  // Moving the rider triggers an upload.
  people.begin()
  people.draw({...rider,x:10.5},100.5,'summer',2,eye)
  people.finish()
  assert.equal(poseTex.version,vAfterFirst+1,'moved rider uploads pose texture')

  people.dispose()
})
