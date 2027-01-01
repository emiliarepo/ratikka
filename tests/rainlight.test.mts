import {test} from 'node:test'
import assert from 'node:assert/strict'
import {DirectionalLight,Group,Mesh,MeshBasicMaterial,PerspectiveCamera,Scene,Texture,Vector3,type RenderTarget,type Vector2} from 'three'
import {float} from 'three/tsl'
import {levels,type Level} from '../web/render/levels.js'
import {createRainlight} from '../web/render/rainlight/index.js'
import {aroundEye,eyes,sheet,showing} from '../web/render/rainlight/around.js'
import {STRIPS,createSurroundings} from '../web/render/rainlight/views.js'
import {floorBelow,reflectFloor,spread,type PolishedHall} from '../web/render/rainlight/reflection.js'
import {window} from '../web/render/optics/lamps.js'
import {outshines} from '../web/render/rainlight/streaks.js'
import {hall,mirrorNormal,pane,shopPlane,street} from '../web/render/rainlight/shaders.js'
import {createSky,type SkyRenderer} from '../web/render/weather.js'
import {valueOf} from './tsl-value.mjs'

type Weather='rain'|'clear'
/** One tram at the origin, pointing along z, and a display that only notes what it draws into. */
function stand(){
  const seen=new Set<string>()
  const drawn:(RenderTarget|null)[]=[],scene=new Scene(),camera=new PerspectiveCamera(60,1.6,.1,4000)
  let target:RenderTarget|null=null,rebound=0
  const display={shadowMap:{enabled:true,autoUpdate:true,needsUpdate:false},toneMappingExposure:1,
    getRenderTarget:()=>target,getActiveCubeFace:()=>0,getActiveMipmapLevel:()=>0,setRenderTarget(to:RenderTarget|null){target=to},
    adopt(){},rebind(){rebound++},getRenderObjectFunction:()=>null,setRenderObjectFunction(){},render(pass:Scene){drawn.push(target);for(const object of pass.children)seen.add(object.name)}}
  const sky=createSky(scene,display as unknown as SkyRenderer)
  const car=new Group(),glass=new Mesh(undefined,new MeshBasicMaterial({transparent:true}))
  glass.name='glass'
  car.add(glass)
  const empty=new Group(),model={group:new Group()},layers={terrain:empty,buildings:empty,trees:empty,objects:empty,landmarks:empty,bridges:empty}
  const named=(name:string)=>Object.assign(new Group(),{name})
  const row=(x:number,name:string)=>({tile:{x,z:-96},field:empty,house:named(name),trees:[named('tree')]})
  const props=named('decorations')
  const rata:{polishedHall:PolishedHall|null}={polishedHall:null}
  const terminus={group:named('station'),travellers:named('travellers')}
  const city={rata,terminus,active:new Map([['near',{...row(-96,'near'),props}],['far',{...row(96,'far'),props:empty}]]),layers,square:[],university:model,ring:model,ground:{surface:()=>({y:0})}}
  const tram={group:car,sections:[{group:new Group(),length:20}]}
  const rainlight=createRainlight(display as unknown as Parameters<typeof createRainlight>[0],scene,camera,city,sky,{player:tram,visible:[]})
  const frame=(x:number,weather:Weather='clear',quality:Level['rainlight']=2)=>{
    camera.position.set(x,4,0)
    camera.updateMatrixWorld()
    drawn.length=0
    seen.clear()
    rainlight.update({weather,season:'autumn',hour:12},quality,false,[named('pedestrians')])
    return drawn
  }
  return {frame,seen,props,car,rata,terminus,again:rainlight.again,rebound:()=>rebound}
}

test('a station mirror borrows just the room and visible people while the eye is inside on High',()=>{
  const {frame,rata,terminus,seen}=stand()
  rata.polishedHall={floor:2,objects:[Object.assign(new Group(),{name:'room'})]}
  assert.ok(!frame(4,'rain',1).includes(hall.target))
  assert.equal(hall.live.value,0)
  assert.deepEqual(frame(4,'rain',2),[hall.target])
  assert.equal(hall.live.value,1)
  assert.equal(street.live.value,0)
  assert.equal(pane.live.value,0)
  assert.ok(seen.has('room')&&seen.has('travellers')&&seen.has('pedestrians'))
  assert.ok(!seen.has('station')&&!seen.has('near'))
  terminus.travellers.visible=false
  frame(4)
  assert.ok(!seen.has('travellers'))
  rata.polishedHall=null
  assert.ok(frame(4,'rain',2).includes(street.target))
  assert.equal(hall.live.value,0)
  assert.ok(!seen.has('room'))
})

test('the mirror in the panes keeps its side while the eye crosses the middle of the tram',()=>{
  const {frame}=stand()
  frame(3)
  assert.equal(mirrorNormal.value.x,1)
  for(const x of [.3,-.1,-.3])frame(x)
  assert.equal(mirrorNormal.value.x,1,'it flips on the middle line')
  for(let i=0;i<4;i++)frame(-3)
  assert.equal(mirrorNormal.value.x,-1)
})

test('only rain draws the street in the ground, and new sizes reach steady materials',()=>{
  const {frame,rebound}=stand()
  assert.ok(!frame(3,'clear',1).includes(street.target))
  assert.equal(street.live.value,0)
  const before=rebound()
  assert.ok(frame(3.5,'rain',1).includes(street.target))
  assert.equal(street.live.value,1)
  assert.equal(rebound(),before+1)
  frame(4,'rain',1)
  assert.equal(rebound(),before+1)
  assert.ok(pane.live.value>0)
})

test('a new photo can take both reflections on its first frame, even in rain',()=>{
  const {frame,again}=stand()
  frame(4,'rain')
  assert.deepEqual(frame(4,'rain'),[])
  again()
  const first=frame(4,'rain')
  assert.ok(first.includes(street.target))
  assert.ok(first.includes(pane.target))
  assert.deepEqual(frame(4,'rain'),[])
})

test('moving beside a tram keeps both wet paving and windows up to date',()=>{
  const {frame,car}=stand()
  frame(3,'rain')
  const draws=(weather:Weather)=>Array.from({length:12},(_,i)=>{
    const targets=frame(3.1+i*.1,weather)
    assert.ok(targets.length<=1)
    return targets.map(target=>target===pane.target?'glass':'street')
  }).flat()
  const wet=draws('rain')
  assert.ok(wet.includes('glass')&&wet.includes('street'),wet.join(' '))
  assert.ok(draws('clear').every(pass=>pass==='glass'))
  car.visible=false
  assert.ok(draws('rain').every(pass=>pass==='street'))
})

test('Ultra traces the street and draws no picture of it for the ground or a tram',()=>{
  const {frame}=stand()
  assert.deepEqual(frame(3,'rain',3),[])
  assert.equal(street.live.value,1,'the ground no longer knows that it is wet')
  assert.equal(pane.live.value,0)
  assert.deepEqual(frame(3.5,'clear',3),[])
  assert.equal(street.live.value,0)
})

test('the wet street mirrors at the deck below the eye, not at a bridge overhead or the ground far below',()=>{
  // Like the ground, it knows a deck only by a height close to it.
  const ground=(...decks:number[])=>({surface:(_x:number,_z:number,y:number)=>({y:decks.find(d=>Math.abs(d-y)<=1.65)??0})})
  assert.equal(floorBelow(ground(),{x:0,y:1.7,z:0}),0)
  assert.equal(floorBelow(ground(6),{x:0,y:1.7,z:0}),0)
  assert.equal(floorBelow(ground(6),{x:0,y:7.7,z:0}),6)
  for(const y of [9,12,16,25])assert.equal(floorBelow(ground(6),{x:0,y,z:0}),6)
  assert.equal(floorBelow(ground(),{x:0,y:30,z:0}),0)
})

test('on level ground every point along the mirrored ray shows the same place of the picture',()=>{
  const camera=new PerspectiveCamera(60,1.6,.1,4000),eye=new PerspectiveCamera(60,1.6,.1,4000)
  camera.position.set(2,6.7,3)
  camera.lookAt(30,5.4,9)
  camera.updateMatrixWorld()
  reflectFloor(camera,eye,5)
  eye.updateMatrixWorld()
  const at=(p:Vector3)=>p.applyMatrix4(eye.matrixWorldInverse).applyMatrix4(eye.projectionMatrix)
  const foot=new Vector3(16,5,7),ray=foot.clone().sub(camera.position).normalize()
  ray.y*=-1
  const here=at(foot.clone()),there=at(foot.clone().addScaledVector(ray,14))
  assert.ok(Math.hypot(here.x-there.x,here.y-there.y)<1e-6)
})

test('compact reflections show the street in rain and in nearby tram panes only',()=>{
  const {frame}=stand(),small=levels[1].rainlight
  assert.deepEqual(frame(4,'rain',levels[0].rainlight),[])
  const wet=frame(4,'rain',small)
  assert.ok(wet.includes(street.target)&&wet.includes(pane.target))
  assert.equal(street.target.width,192)
  assert.equal(pane.target.width,192)
  assert.deepEqual(frame(50,'clear',small),[])
  assert.equal(pane.live.value,0)
  assert.equal(street.live.value,0)
})

test('compact mirrors skip trees and distant blocks while keeping the nearest houses',()=>{
  const {frame,seen}=stand()
  frame(4,'rain',levels[1].rainlight)
  assert.ok(seen.has('near'))
  assert.ok(!seen.has('tree')&&!seen.has('far'))
  frame(4,'rain',2)
  assert.ok(seen.has('tree')&&seen.has('far'))
})

test('a shop borrows the compact mirror only when its glass faces the viewer and the tram is away',()=>{
  const {frame,props,car}=stand()
  car.visible=false
  const shop=(z:number,n:number)=>{props.userData.shops=[[window(0,2,z,0,n,4,0),.55]]}
  shop(-6,-1)
  assert.deepEqual(frame(0,'clear',0),[])
  shop(6,1)
  assert.deepEqual(frame(0,'clear',0),[])
  shop(-6,1)
  assert.deepEqual(frame(0,'clear',3),[],'Ultra traces the whole street')
  assert.deepEqual(frame(0,'clear',0),[pane.target])
  assert.deepEqual(shopPlane.value.toArray(),[0,1,6.05,1])
  assert.deepEqual(frame(0,'clear',0),[])
  car.visible=true
  assert.deepEqual(frame(3,'clear',0),[pane.target])
  assert.equal(shopPlane.value.w,0)
  assert.equal(mirrorNormal.value.x,1)
})

test('tram mirror includes the street furniture but never the shop glass reading it',()=>{
  const {frame,props,seen}=stand()
  const glass=new Group(),posts=new Group()
  glass.name='shop'
  posts.name='posts'
  props.userData.shops=glass.userData.shops=[[window(0,2,-6,0,1,4,0),.55]]
  props.add(glass,posts)
  frame(3,'rain',2)
  assert.ok(seen.has('posts'))
  assert.ok(!seen.has('shop')&&!seen.has('decorations'))
})

test('a reflection takes on many new shapes over several pictures',()=>{
  type Shown=Parameters<typeof spread>[0]
  const shapes=[...'abcd'].map(name=>Object.assign(new Mesh(undefined,new MeshBasicMaterial()),{name})),seen=new WeakMap()
  let clock=0,paint:((...drawing:unknown[])=>void)|null=null,drawn=''
  const display={missed:0,getRenderObjectFunction:()=>paint,setRenderObjectFunction(next:typeof paint){paint=next},
    // The first drawing of each writes its shader.
    renderObject(o:Mesh){drawn+=o.name;if(!seen.has(o))clock+=5}}
  const picture=()=>{
    drawn='';display.missed=0
    spread(display as unknown as Shown,new PerspectiveCamera(),seen,()=>{for(const o of shapes)paint!(o,null,null,o.geometry,o.material)},()=>clock)
    return [drawn,display.missed,paint]
  }
  assert.deepEqual(picture(),['ab',2,null])
  assert.deepEqual(picture(),['abcd',0,null])
})

test('on a phone a reflection leaves out what has no room on the card yet, and asks for sheets of the size that it shows',()=>{
  type Shown=Parameters<typeof spread>[0]
  const eye=new PerspectiveCamera(),sign=new Mesh(undefined,new MeshBasicMaterial({map:new Texture()})),wall=new Mesh(undefined,new MeshBasicMaterial()),seen=new WeakMap()
  sign.material.map!.needsUpdate=true
  let paint:((...drawing:unknown[])=>void)|null=null,room=false,held=false,left=false
  const drawn:unknown[]=[],met:unknown[]=[]
  const display={missed:0,getRenderObjectFunction:()=>paint,setRenderObjectFunction(next:typeof paint){paint=next},renderObject(o:Mesh){drawn.push(o)},
    holds:()=>held,idlePictures:{gone:()=>left},sheets:{meet(o:unknown,view:unknown){met.push(o,view)}},
    sending:{shape:()=>false,picture:()=>false,paint:()=>!room}}
  const picture=()=>{
    drawn.length=display.missed=0
    spread(display as unknown as Shown,eye,seen,()=>{for(const o of [wall,sign])paint!(o,null,null,o.geometry,o.material)},()=>0)
    return [drawn.slice(),display.missed]
  }
  assert.deepEqual(picture(),[[wall],1])
  assert.deepEqual(met,[sign,eye])
  room=true
  assert.deepEqual(picture(),[[wall,sign],0])
  held=true;room=false
  assert.deepEqual(picture(),[[wall,sign],0],'what is on the card stays in the mirror')
  // Its picture left the card, so it is new again.
  held=false;left=true
  assert.deepEqual(picture(),[[wall],1])
})

test('Ultra redraws a strip or two of one side of the street a frame, most often of the one behind the eye, and all of them after a jump',()=>{
  const drawn:{way:Vector3;from:Vector3;strip:number}[]=[],scene=new Scene(),camera=new PerspectiveCamera(60,1.6,.1,4000),live:number[]=[]
  let written=0,shrunk=0,late=0
  let target:RenderTarget|null=null
  const display={api:'WebGPU',reversedDepthBuffer:false,autoClear:true,shadowMap:{autoUpdate:true,needsUpdate:false},rebind(){},initRenderTarget(){},getDrawingBufferSize:(out:Vector2)=>out.set(1280,720),
    getRenderTarget:()=>target,setRenderTarget(to:RenderTarget|null){target=to},backend:{generateMipmaps(){shrunk++}},withLeast:(_:number,draw:()=>void)=>draw(),
    render(what:unknown,eye:PerspectiveCamera){
      // The streaks are drawn from the smaller copies.
      if(target===sheet&&!shrunk)written++
      if(what!==scene)return
      if(shrunk)late++
      drawn.push({way:eye.getWorldDirection(new Vector3()),from:eye.position.clone(),strip:eye.view!.offsetX})
      live.push(showing.value)
    }}
  const {update}=createSurroundings(display as unknown as Parameters<typeof createSurroundings>[0],scene,{showMirror:{value:1},sunBright:{value:0}},new DirectionalLight())
  const step=(x:number,seconds=1/30)=>{
    drawn.length=written=shrunk=late=0
    camera.position.set(x,2,0)
    camera.updateMatrixWorld()
    update(camera,true,0,[],seconds)
    assert.ok(shrunk===1&&!late&&!sheet.texture.mipmapsAutoUpdate,'the smaller copies are made once a frame, after the new side')
    return drawn.slice()
  }
  assert.equal(step(0).length,6*STRIPS)
  assert.equal(written,12)
  const seen:Vector3[]=[]
  for(let i=1;i<=40;i++){
    const before=eyes.map(({value})=>value.clone()),strips=Array.from({length:STRIPS},(_,n)=>{
      const [one,...more]=step((i+n/STRIPS)*.2)
      assert.ok(!more.length&&one.strip===n&&written===(n===STRIPS-1?2:0))
      if(n<STRIPS-1)assert.ok(eyes.every(({value},i)=>value.equals(before[i])),'a side with only a part of it new')
      return one
    }),[first]=strips
    assert.ok(strips.every(({way,from})=>way.equals(first.way)&&from.equals(first.from))&&eyes.some(({value})=>value.equals(first.from)),'strips of one side seen from two places')
    seen.push(first.way)
    assert.ok(eyes.every(({value})=>value.distanceTo(aroundEye.value)<4),'a side stays behind while the eye moves on')
  }
  // Two a frame when frames come quickly.
  assert.deepEqual([0,1].map(n=>step(8.2+n*.1,1/60).map(({strip})=>strip)),[[0,1],[2,3]])
  // The camera looks along -z.
  const share=(x:number,y:number,z:number)=>seen.filter(way=>way.dot(new Vector3(x,y,z))>.9).length
  assert.ok(share(0,0,1)>share(1,0,0)&&share(1,0,0)>share(0,1,0)&&share(0,1,0)>0&&share(0,0,-1)>0)
  assert.equal(step(60).length,6*STRIPS)
  assert.ok(live.every(value=>value===0),'a pane in the mirror looks into the mirror')
  update(camera,false,0,[],1/60)
  assert.equal(showing.value,0)
})

test('a lit shop lies on wet stone like a lamp at night, and on a rainy day only a lamp does',()=>{
  // `skyIn` in autumn rain at 13:00 and at 23:00.
  const day=.71,night=.16,shop=1.2,lamp=6,over=(light:number,sky:number,sun=0)=>[valueOf(outshines(float(light),float(sky),float(sun)))].flat()[0]
  assert.equal(over(shop,day),0)
  assert.ok(over(shop,night)>.8&&over(lamp,day)>4)
  // White stone in a sun twelve degrees up, and the sky of that hour.
  assert.ok(over(.81,.4)>0)
  assert.equal(over(.81,.4,1),0,'a road mirrors a church in the low sun as the wall that it is')
})
