import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {MeshPhongNodeMaterial} from 'three/webgpu'
import {color,uniform} from 'three/tsl'
import {bePage,createCard} from './fixtures/gpu-card.mjs'

bePage()
const {createDisplay}=await import('../web/render/gpu/display.js'),{KNOWN}=await import('../web/render/gpu/moved.js')
const {createTram}=await import('../web/vehicles/artic/index.js'),{ownNumber,steady}=await import('../web/render/gpu/nodes.js')
type Shape=T.Mesh<T.BufferGeometry,T.Material|T.Material[]>

/** A small street with one of everything that can be drawn. */
async function world(short:boolean,record:boolean){
  const card=createCard()
  card.plug()
  const display=await createDisplay(card.canvas),{moved,recorder}=display
  assert.equal(display.api,'WebGPU')
  assert.ok(moved&&recorder)
  moved.on&&=short
  recorder.on=record
  display.setSize(320,180,false)
  const scene=new T.Scene(),eye=new T.PerspectiveCamera(60,16/9,.1,900),mirror=new T.PerspectiveCamera(80,1,.1,900)
  eye.position.set(0,12,40);eye.lookAt(0,0,0)
  mirror.position.set(30,9,0);mirror.lookAt(0,0,0)
  const sun=new T.DirectionalLight(0xffffff,2),fill=new T.HemisphereLight(0xffffff,0x334455,1)
  sun.position.set(20,50,10);sun.castShadow=true;sun.shadow.mapSize.set(256,256)
  scene.add(sun,fill)
  const map=()=>{
    const picture=new T.DataTexture(new Uint8Array(16),2,2)
    picture.needsUpdate=true
    return picture
  }
  const own={level:{value:.5}},level=ownNumber<T.Material&{own:typeof own}>(m=>m.own.level.value)
  const lit=Object.assign(new MeshPhongNodeMaterial(),{own}),spun=new MeshPhongNodeMaterial()
  lit.colorNode=color(0x88aa44).mul(level)
  spun.colorNode=color(0xffffff).mul(uniform(0,'float').onObjectUpdate(({object})=>object?.position.x??0))
  const paints={plain:new T.MeshLambertMaterial({color:0x336699}),shiny:new T.MeshPhongMaterial({map:map()}),sign:new T.MeshBasicMaterial({map:map()}),
    glass:new T.MeshPhongMaterial({transparent:true,opacity:.5}),both:new T.MeshBasicMaterial({transparent:true,side:T.DoubleSide}),lit:steady(lit,own.level),spun}
  const box=new T.BoxGeometry(2,2,2),shapes:Shape[]=[]
  for(const [i,m] of Object.values(paints).entries())for(const j of [0,1,2]){
    const mesh:Shape=new T.Mesh<T.BufferGeometry,T.Material|T.Material[]>(box,m)
    mesh.position.set(i*3-9,1,j*4-6)
    mesh.castShadow=mesh.receiveShadow=j>0
    shapes.push(mesh)
  }
  const striped:Shape=new T.Mesh<T.BufferGeometry,T.Material|T.Material[]>(box.clone(),box.groups.map((_,i)=>i%2?paints.plain:paints.shiny))
  const crowd=new T.InstancedMesh(new T.BoxGeometry(),paints.plain,5),tram=createTram()
  striped.position.set(0,5,0)
  for(let i=0;i<5;i++)crowd.setMatrixAt(i,new T.Matrix4().setPosition(i*2,8,0))
  scene.add(...shapes,striped,crowd,tram.group)
  return {card,display,moved,scene,eye,mirror,sun,paints,own,shapes,striped,crowd,tram,map,target:new T.RenderTarget(64,64),time:0,
    draw(){
      scene.updateMatrixWorld()
      for(const camera of [eye,mirror])camera.updateMatrixWorld()
      display.beginFrame()
      display.setRenderTarget(this.target)
      display.render(scene,mirror)
      display.setRenderTarget(null)
      display.render(scene,eye)
      return card.take()
    }}
}
type World=Awaited<ReturnType<typeof world>>
/** All that moves, a little further. */
function step(w:World){
  w.time+=.05
  for(const [i,o] of w.shapes.entries())if(i%4){
    o.position.y=1+Math.sin(w.time+i)*.4
    o.rotation.y=w.time*i*.1
  }
  w.tram.group.position.z=Math.sin(w.time)*8
  w.tram.update({speed:4,time:w.time})
  w.eye.position.x=Math.sin(w.time)
}
/** What must reach the graphics card in the very next picture. The fourth shape casts
 * no shadow, whose picture would bring its geometry up to date in passing. */
const changes:Record<string,(w:World)=>void>={
  'nothing else':()=>{},
  'the colour of a material':w=>{w.paints.plain.color.setHex(0xff8800)},
  'the shine and opacity of materials':w=>{w.paints.shiny.shininess=90;w.paints.glass.opacity=.8},
  'a number of a steady material':w=>{w.own.level.value=.9},
  'another picture on a material':w=>{w.paints.sign.map=w.map()},
  'a picture painted again':w=>{w.paints.shiny.map!.needsUpdate=true},
  'a picture shifted on its shape':w=>{w.paints.sign.map!.offset.set(.25,.5)},
  'a material without its picture':w=>{w.paints.shiny.map=null;w.paints.shiny.needsUpdate=true},
  'what a pipeline is made for':w=>{w.paints.plain.depthWrite=false;w.paints.lit.side=T.BackSide},
  'glass that turns solid':w=>{w.paints.glass.transparent=false;w.paints.glass.needsUpdate=true},
  'another material on a shape':w=>{w.shapes[1].material=w.paints.sign},
  'another geometry on a shape':w=>{w.shapes[3].geometry=new T.SphereGeometry(1,8,6)},
  'a list replaced in a geometry':w=>{
    const {geometry}=w.shapes[3],place=geometry.attributes.position.clone()
    place.setY(1,2)
    geometry.setAttribute('position',place)
  },
  'a list changed in place':w=>{
    const place=w.shapes[3].geometry.attributes.position
    place.setY(0,3)
    place.needsUpdate=true
  },
  'other triangles in a geometry':w=>{
    const {geometry}=w.shapes[3]
    geometry.setIndex(geometry.index!.clone())
    geometry.index!.setX(0,7)
  },
  'triangles changed in place':w=>{
    const {index}=w.shapes[3].geometry
    index!.setX(1,5)
    index!.needsUpdate=true
  },
  'a part of a geometry':w=>{w.shapes[3].geometry.setDrawRange(6,12)},
  'a shape turned inside out':w=>{w.shapes[5].scale.x=-1},
  'a hidden shape':w=>{w.shapes[6].visible=false},
  'a shape that is back':w=>{w.shapes[6].visible=true},
  'a shape out of the shadows':w=>{w.shapes[9].receiveShadow=!w.shapes[9].receiveShadow},
  'fewer in a crowd':w=>{w.crowd.count=3},
  'a crowd that moved':w=>{w.crowd.setMatrixAt(1,new T.Matrix4().setPosition(1,2,3));w.crowd.instanceMatrix.needsUpdate=true},
  'a part of a striped shape':w=>{w.striped.geometry.groups[0].count=3;w.striped.position.x=2},
  'the light':w=>{w.sun.intensity=.7;w.sun.color.setHex(0xffaa66)},
  'one more light':w=>{const lamp=new T.PointLight(0xff0000,30);lamp.position.set(0,6,3);w.scene.add(lamp)},
  'no shadows':w=>{w.sun.castShadow=false},
  'fog':w=>{w.scene.fog=new T.Fog(0x99aabb,10,200)},
  'thicker fog':w=>{(w.scene.fog as T.Fog).far=90},
  'a larger picture':w=>{w.display.setSize(480,270,false)},
  'a larger mirror':w=>{w.target.setSize(128,96)},
  'another mirror':w=>{w.target=new T.RenderTarget(64,64)},
  'another eye':w=>{w.eye.fov=30;w.eye.updateProjectionMatrix()},
  'textures made anew':w=>{w.display.rebind()},
  'a geometry thrown away':w=>{w.shapes[3].geometry.dispose()},
  'a material thrown away':w=>{w.paints.lit.dispose()},
  'open doors at night, on the way back':w=>{w.tram.update({doors:.6,doorSide:1,night:1,reverse:true,weather:'rain',time:w.time})},
  'another line on the sign':w=>{w.tram.update({line:'13',destination:'Nihti',time:w.time})},
}

// Shaders that a vehicle shares with the next one are built from the first one's pictures.
{
  const first=await world(false,false)
  step(first)
  first.draw()
}

for(const record of [false,true])
  test('a shape that only moved is drawn as with all of Three'+(record?', also beside recorded draws':''),async t=>{
    const full=await world(false,record),short=await world(true,record),both=[full,short]
    const compare=(what:string)=>{
      const [a,b]=both.map(w=>w.draw())
      assert.ok(a.length>100,what+': only '+a.length)
      assert.equal(b.length,a.length,what)
      for(let i=0;i<a.length;i++)assert.equal(b[i],a[i],what+', draw '+i)
    }
    for(let i=0;i<14;i++){
      for(const w of both)step(w)
      compare('warming up')
    }
    for(const [what,change] of Object.entries(changes))await t.test(what,()=>{
      const before=short.moved.shortened
      for(const w of both){step(w);change(w)}
      compare(what)
      // And after it, while things move and while they stand.
      for(const moves of [true,true,false,true]){
        if(moves)for(const w of both)step(w)
        compare('after '+what)
      }
      assert.ok(short.moved.shortened-before>200,'too few took the short way')
    })
    assert.equal(full.moved.shortened,0)
    assert.deepEqual(both.map(w=>w.display.faults),[[],[]])
  })

test('the short way is only taken with the version of Three it was written for',()=>{
  assert.equal(T.REVISION,KNOWN,'Read RenderObjects.get, NodeMaterialObserver.needsRefresh, Bindings._update and WebGPUBackend.needsRenderUpdate again, and compare them with src/render/gpu/moved.ts')
})
