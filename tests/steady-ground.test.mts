import test from 'node:test'
import assert from 'node:assert/strict'
import {DataTexture,FloatType,Mesh,PerspectiveCamera,PlaneGeometry,RGBAFormat,Scene} from 'three'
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
