import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import {createScreen,Horizon,type Box} from '../web/render/screen.js'
import {blocksOf} from '../web/render/blocks.js'

const soup=(g:T.BufferGeometry)=>Array.from(g.toNonIndexed().attributes.position.array,v=>v*100)
const block=(w:number,h:number,d:number,x:number,y:number,z:number)=>new T.BoxGeometry(w,h,d).translate(x,y,z)
const boxAt=(x:number,y:number,z:number,r=1):Box=>({x,y,z,rx:r,ry:r,rz:r})
const around=(blocks:number[],x=0,y=2,z=0)=>{
  const h=new Horizon()
  h.start(x,y,z)
  h.add(blocks)
  h.finish()
  return (box:Box)=>h.hides(box)
}

test('a house hides what stands wholly behind it and nothing else',()=>{
  const hides=around(blocksOf(soup(block(40,20,10,0,10,-30))))
  assert.equal(hides(boxAt(0,2,-60)),true)
  assert.equal(hides(boxAt(0,2,-20)),false,'in front')
  assert.equal(hides(boxAt(0,2,-30)),true,'inside')
  assert.equal(hides(boxAt(0,2,-25)),false,'on the wall')
  assert.equal(hides(boxAt(0,60,-60)),false,'over the roof')
  assert.equal(hides(boxAt(0,35,-60,8)),false,'partly over the roof')
  assert.equal(hides(boxAt(60,2,-60)),false,'beside')
  assert.equal(hides(boxAt(47,2,-60,6)),false,'partly beside')
  assert.equal(hides(boxAt(0,-20,-60)),false,'under the foot of the wall')
  assert.equal(hides(boxAt(0,2,60)),false,'the other way')
})

test('a passage, a gap between houses and the air over a slope stay open',()=>{
  const soups=(...parts:T.BufferGeometry[])=>parts.flatMap(p=>[...soup(p)])
  const passage=blocksOf(soups(block(18,20,10,-11,10,-30),block(18,20,10,11,10,-30),block(4,14,10,0,13,-30)))
  assert.equal(around(passage)(boxAt(0,2,-60)),false,'through the passage')
  assert.equal(around(passage)(boxAt(-20,4,-60)),true,'behind the solid part')
  const gap=blocksOf(soups(block(20,20,10,-10.2,10,-30),block(20,20,10,10.2,10,-30)))
  assert.equal(around(gap)(boxAt(0,2,-60)),false)
  // A plain extrusion, which has no floor.
  const plain=soup(block(40,20,10,0,10,-30)).filter((_,i,a)=>[1,4,7].some(k=>a[i-i%9+k]>0))
  assert.equal(around(blocksOf(plain))(boxAt(0,6,-60)),true)
  // A roof that slopes up to a ridge.
  const wedge=block(40,20,16,0,10,-30),p=wedge.attributes.position
  for(let i=0;i<p.count;i++)if(p.getY(i)>19)p.setY(i,p.getX(i)<0?4:20)
  const gable=around(blocksOf(soup(wedge)))
  assert.equal(gable(boxAt(-30,16,-60)),false)
  assert.equal(gable(boxAt(24,8,-60)),true)
})

test('chimneys, fire walls and an upper floor that stands back leave the house below them solid, and a light well does not',()=>{
  // What stands on a roof has no floor of its own.
  const standing=(g:T.BufferGeometry)=>{const all=soup(g),low=Math.min(...all.filter((_,i)=>i%3===1));return all.filter((_,i)=>[1,4,7].some(k=>all[i-i%9+k]>low))}
  const house=soup(block(40,20,12,0,10,-30)),roofs=[-15,-9,-3,3,9,15].flatMap(x=>[...standing(block(.6,1,12,x,20.5,-30)),...standing(block(1.4,3,1.4,x+2,21.5,-30))])
  const hides=around(blocksOf([...house,...roofs]))
  for(let x=-16;x<=16;x+=2)assert.equal(hides(boxAt(x,4,-60)),true,'behind '+x)
  assert.equal(hides(boxAt(0,60,-60)),false,'over the roof')
  assert.equal(around(blocksOf([...house,...roofs]),0,30)(boxAt(-22,15.2,-60,.5)),false,'behind a chimney, from above the roofs')
  const back=around(blocksOf([...soup(block(40,10,12,0,5,-30)),...standing(block(30,10,6,0,15,-30))]))
  assert.equal(back(boxAt(17,2,-60)),true,'behind the lower floors')
  assert.equal(back(boxAt(35,24,-60)),false,'over the terrace')
  // A well from the roof to the ground, whose walls face inwards.
  const ring=[block(17,20,12,-11.5,10,-30),block(17,20,12,11.5,10,-30)].flatMap(b=>soup(b))
  assert.equal(around(blocksOf(ring))(boxAt(0,2,-60)),false,'through the well')
})

test('nothing hidden can be reached by a free line of sight',()=>{
  let seed=7
  const random=()=>(seed=seed*16807%2147483647)/2147483647
  let caught=0
  for(let round=0;round<12;round++){
    const parts=Array.from({length:14},()=>{
      const a=random()*7,d=14+random()*90
      return block(6+random()*30,6+random()*20,6+random()*20,0,3+random()*8,0).rotateY(random()*7).translate(Math.cos(a)*d,0,Math.sin(a)*d)
    })
    const shapes=parts.map(soup),triangles=Float32Array.from(shapes.flat(),v=>v/100),eye=new T.Vector3(0,1+random()*12,0)
    const hides=around(shapes.flatMap(shape=>blocksOf(shape)),0,eye.y),mesh=new T.Mesh(new T.BufferGeometry().setAttribute('position',new T.BufferAttribute(triangles,3)),new T.MeshBasicMaterial({side:T.DoubleSide}))
    const ray=new T.Raycaster()
    for(let i=0;i<300;i++){
      const a=random()*7,d=20+random()*150,box=boxAt(Math.cos(a)*d,random()*14,Math.sin(a)*d,.5+random()*3)
      if(!hides(box))continue
      caught++
      for(let k=0;k<12;k++){
        const to=new T.Vector3(box.x+(random()<.5?-box.rx:box.rx),box.y+(random()<.5?-box.ry:box.ry),box.z+(random()<.5?-box.rz:box.rz))
        const far=to.distanceTo(eye)
        ray.set(eye,to.sub(eye).normalize())
        const hit=ray.intersectObject(mesh)[0]
        assert.ok(hit&&hit.distance<far,`round ${round}, box ${i}`)
      }
    }
  }
  assert.ok(caught>200,String(caught))
})

test('hidden things come back for the shadows and as soon as they move into view',()=>{
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(60,1,.1,500),houses=new T.Group(),display={} as T.WebGLRenderer
  scene.add(houses)
  const screen=createScreen(scene,camera),geometry=block(40,20,10,0,10,-30),house=new T.Mesh(geometry)
  screen.behind(houses)
  screen.keep(house,[soup(geometry)],0,0)
  houses.add(house)
  const tram=new T.Mesh(new T.BoxGeometry(2,2,2))
  tram.position.set(0,2,-60)
  scene.add(tram)
  camera.position.y=2
  const listed=(eye:T.Camera=camera)=>{
    scene.updateMatrixWorld()
    camera.updateMatrixWorld()
    scene.onBeforeRender(display,scene,eye,null as never,null as never,null as never)
    const seen=tram.layers.mask!==0
    screen.restore()
    assert.notEqual(tram.layers.mask,0)
    return seen
  }
  for(let i=0;i<4;i++)listed()
  assert.equal(listed(),false)
  assert.equal(screen.covers(0,1,-60),true,'nobody sees who stands there')
  assert.equal(screen.covers(50,1,-60),false)
  assert.equal(listed(camera.clone()),true,'other mirrors look from elsewhere')
  tram.position.x=50
  assert.equal(listed(),true,'in the same frame')
  tram.position.x=0
  assert.equal(listed(),false)
  let ready=false
  screen.trust(()=>ready)
  assert.equal(listed(),true,'a house still waiting for its shader hides nothing')
  ready=true
  assert.equal(listed(),false)
  tram.geometry=new T.BoxGeometry(2,2,2)
  tram.position.z=-12
  assert.equal(listed(),true,'a new shape has no box yet, and its old place says nothing')
  assert.equal(listed(),true)
  tram.geometry.computeBoundingBox()
  tram.position.z=-60
  assert.equal(listed(),false)
  house.visible=false
  assert.equal(listed(),true,'a house that is not drawn hides nothing')
  house.visible=true
  houses.remove(house)
  assert.equal(listed(),true)
  houses.add(house)
  screen.state.on=false
  assert.equal(listed(),true)
})

test('a second picture for the same eye leaves out what the first did, without another look',()=>{
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(60,1,.1,500),houses=new T.Group(),display={same:false}
  scene.add(houses)
  const screen=createScreen(scene,camera),shape=block(40,20,10,0,10,-30),house=new T.Mesh(shape),[tram,far]=[0,1].map(()=>new T.Mesh(new T.BoxGeometry(2,2,2)))
  screen.behind(houses)
  screen.keep(house,[soup(shape)],0,0)
  const eye=camera.clone()
  screen.around.add(eye)
  houses.add(house)
  tram.position.set(0,2,-60)
  far.position.set(4,2,-60)
  scene.add(tram,far)
  camera.position.y=eye.position.y=2
  const listed=(same=false,from:T.Camera=camera)=>{
    for(const o of [scene,camera,eye])o.updateMatrixWorld()
    display.same=same
    scene.onBeforeRender(display as unknown as T.WebGLRenderer,scene,from,null as never,null as never,null as never)
    const seen=[tram,far].map(o=>o.layers.mask!==0)
    screen.restore()
    assert.ok(tram.layers.mask&&far.layers.mask,'everything is back')
    return seen
  }
  for(let i=0;i<4;i++)listed()
  assert.deepEqual(listed(),[false,false])
  assert.deepEqual(listed(true),[false,false])
  assert.equal(screen.covers(0,1,-60),true)
  // Somebody else took it out in between and will put it back.
  tram.layers.mask=0
  scene.onBeforeRender(display as unknown as T.WebGLRenderer,scene,camera,null as never,null as never,null as never)
  screen.restore()
  assert.equal(tram.layers.mask,0)
  tram.layers.mask=1
  tram.position.x=50
  assert.deepEqual(listed(),[true,false],'the next picture looks again')
  assert.deepEqual(listed(true),[true,false])
  tram.position.x=0
  listed(false,eye)
  assert.deepEqual(listed(true),[false,false],'after a view from elsewhere it looks for itself')
})

test('the views all around leave out what houses hide from where each of them stands',()=>{
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(60,1,.1,500),houses=new T.Group(),display={} as T.WebGLRenderer
  scene.add(houses)
  const screen=createScreen(scene,camera),shape=block(40,20,10,0,10,-30),house=new T.Mesh(shape),tram=new T.Mesh(new T.BoxGeometry(2,2,2)),eye=camera.clone()
  screen.behind(houses)
  screen.keep(house,[soup(shape)],0,0)
  screen.around.add(eye)
  houses.add(house)
  tram.position.set(0,2,-60)
  scene.add(tram)
  // The picture looks the other way. It still gets to know the street.
  camera.position.y=eye.position.y=2
  camera.rotation.y=Math.PI
  const listed=(from:T.Camera)=>{
    for(const o of [scene,camera,eye])o.updateMatrixWorld()
    scene.onBeforeRender(display,scene,from,null as never,null as never,null as never)
    const seen=tram.layers.mask!==0
    screen.restore()
    return seen
  }
  for(let i=0;i<4;i++)listed(camera)
  assert.equal(listed(eye),true,'drawn once, so that it is ready')
  assert.equal(listed(eye),false)
  assert.equal(screen.covers(0,1,-60),false,'it only answers for the picture')
  eye.position.x=60
  assert.equal(listed(eye),true,'from here the street behind the house is open')
})

test('shapes that their shader places are taken at the size their owner gives',()=>{
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(60,1,.1,500),houses=new T.Group(),display={} as T.WebGLRenderer
  const screen=createScreen(scene,camera),shape=block(40,20,10,0,10,-30),house=new T.Mesh(shape)
  screen.behind(houses)
  screen.keep(house,[soup(shape)],0,0)
  houses.add(house)
  const rock=(radius:number)=>{
    const mesh=new T.Mesh(new T.BoxGeometry(1,1,1))
    mesh.geometry.boundingSphere=new T.Sphere(new T.Vector3(),radius)
    mesh.position.set(0,3,-60)
    return mesh
  }
  const near=rock(.8),wide=rock(30)
  scene.add(houses,near,wide)
  camera.position.y=2
  let seen:boolean[]=[]
  for(let i=0;i<5;i++){
    scene.updateMatrixWorld()
    camera.updateMatrixWorld()
    scene.onBeforeRender(display,scene,camera,null as never,null as never,null as never)
    seen=[near,wide].map(o=>o.layers.mask!==0)
    screen.restore()
  }
  assert.deepEqual(seen,[false,true])
})
