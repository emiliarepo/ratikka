import test from 'node:test'
import assert from 'node:assert/strict'
import {readdirSync,readFileSync} from 'node:fs'
import {BoxGeometry,DataTexture,DirectionalLight,FloatType,Mesh,MeshLambertMaterial,PerspectiveCamera,PlaneGeometry,RGBAFormat,Scene} from 'three'
import {MeshBasicNodeMaterial} from 'three/webgpu'
import {texture} from 'three/tsl'
import {steady} from '../web/render/gpu/nodes.js'
import {bePage,createCard} from './fixtures/gpu-card.mjs'

// The street lamps lie in one picture that all of the city reads. By day nobody fills it, and Three binds a blank one in its place. The ground
// stands still and was not asked again, so after a ride by day its lamps stayed dark for every ride by night on the same page.
test('ground that was first drawn by day reads the lamps of the night that follows, as on a fresh page',async()=>{
  bePage()
  const {createDisplay}=await import('../web/render/gpu/display.js')
  const lampsOf=async(day:boolean)=>{
    const card=createCard()
    card.plug()
    const display=await createDisplay(card.canvas)
    display.setSize(320,180,false)
    const lamps=new DataTexture(new Float32Array(32*16*4),32,16,RGBAFormat,FloatType)
    const scene=new Scene(),eye=new PerspectiveCamera(55,16/9,.5,300),ground=steady(new MeshBasicNodeMaterial()),grass=new MeshBasicNodeMaterial()
    ground.colorNode=texture(lamps)
    grass.colorNode=texture(lamps).mul(.5)
    eye.position.set(0,0,20)
    // The grass is looked at in every picture, so it is what sends the lamps to the card.
    for(const [i,paint] of [ground,grass].entries()){
      const mesh=new Mesh(new PlaneGeometry(2+i,2),paint)
      mesh.position.x=i*4-2
      scene.add(mesh)
    }
    const draw=()=>{
      card.take()
      display.beginFrame();display.render(scene,eye)
      return card.take().filter(note=>note.includes('/32/16/')).length
    }
    if(day)for(let i=0;i<5;i++)draw()
    lamps.image.data!.fill(1)
    lamps.needsUpdate=true
    for(let i=0;i<4;i++)draw()
    return draw()
  }
  const fresh=await lampsOf(false)
  assert.ok(fresh>=2,'ground and grass read the lamps')
  assert.equal(await lampsOf(true),fresh)
})

// By night the sun has no shadow. Each shape had a copy of that number, and what stands still never looked at it again, so from the morning on
// it stood in full sun behind the houses.
test('a shape that was first drawn by night has the shade of the day that follows, as on a fresh page',async()=>{
  bePage()
  const {createDisplay}=await import('../web/render/gpu/display.js'),{createShadows}=await import('../web/render/shadows.js')
  const drawnBy=async(night:boolean)=>{
    const card=createCard()
    card.plug()
    const display=await createDisplay(card.canvas)
    display.setSize(320,180,false)
    display.shadowMap.enabled=true
    const scene=new Scene(),eye=new PerspectiveCamera(55,16/9,.5,300),sun=new DirectionalLight(0xffffff,2)
    eye.position.set(0,0,20)
    sun.position.set(5,10,5)
    sun.castShadow=true
    sun.shadow.mapSize.set(256,256)
    const {intensity}=sun.shadow
    createShadows(display,sun)
    const box=new Mesh(new BoxGeometry(),steady(new MeshLambertMaterial()))
    box.castShadow=box.receiveShadow=true
    scene.add(sun,box)
    const draw=()=>{
      card.take()
      display.beginFrame();display.render(scene,eye)
      return card.take()
    }
    if(night){
      sun.shadow.intensity=0
      for(let i=0;i<5;i++)draw()
      sun.shadow.intensity=intensity
    }
    for(let i=0;i<4;i++)draw()
    return draw()
  }
  const fresh=await drawnBy(false)
  assert.ok(fresh.length>1,'the shape and its shadow are drawn')
  assert.deepEqual(await drawnBy(true),fresh)
})

test('no shape keeps a copy of its own of a number that a light or the fog holds',()=>{
  const wrong=(readdirSync('src',{recursive:true}) as string[]).filter(name=>name.endsWith('.ts')).filter(name=>
    readFileSync('src/'+name,'utf8').split('\n').some(line=>/(^|[^.\w])reference\(/.test(line)&&!line.includes('.setGroup(renderGroup)')))
  assert.deepEqual(wrong,[],'use heldBy of src/render/gpu/nodes.ts')
})
