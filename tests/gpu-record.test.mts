import test from 'node:test'
import assert from 'node:assert/strict'
import {BoxGeometry,DataTexture,DirectionalLight,LinearFilter,Mesh,MeshBasicMaterial,MeshLambertMaterial,PerspectiveCamera,RedFormat,Scene} from 'three'
import {MeshBasicNodeMaterial} from 'three/webgpu'
import {color,texture} from 'three/tsl'
import {bePage,createCard} from './fixtures/gpu-card.mjs'
import {Recorder,type Drawn,type Host,type Item} from '../web/render/gpu/record.js'

bePage()
const {createDisplay}=await import('../web/render/gpu/display.js'),{ownRecords}=await import('../web/render/gpu/own-records.js'),{ownNumber,steady}=await import('../web/render/gpu/nodes.js'),{scenePicture}=await import('../web/render/gpu/passes.js')

/** A renderer that notes what reaches the graphics card, in order. */
function setup(){
  const scene=new Scene(),camera=new PerspectiveCamera(),context={},lights={},log:string[]=[]
  const kept=new WeakMap<object,Record<string,unknown>>(),drawn=new Map<object,Drawn>(),moved=new Set<object>(),unready=new Set<object>()
  /** The first of these to be drawn brings up to date what all share, such as the eye. */
  const shared=new Set<object>(),eyes:Drawn['camera'][]=[]
  const get=(of:object)=>{let own=kept.get(of);if(!own)kept.set(of,own={});return own}
  let into=log,prepared=0,counted=0,looking=camera
  const tapes=new WeakMap<object,string[]>()
  const renderObject=()=>{},renderObjectDirect=()=>{}
  const host={
    _currentRenderContext:context,_currentRenderBundle:null as object|null,
    _currentRenderObjectFunction:renderObject,renderObject,_handleObjectFunction:renderObjectDirect,_renderObjectDirect:renderObjectDirect,
    _nodes:{needsRefresh(d:Drawn){
      if(!moved.delete(d.object))return shared.delete(d.object)?1:0
      recorder.changed(d,scene)
      return 2
    },updateBefore(){},updateForRender(d:Drawn){prepared++;eyes.push(d.camera)},updateAfter(){}},
    _geometries:{updateForRender(){}},_bindings:{updateForRender(){},updateSharedForRender(){}},
    info:{update(){counted++}},
    backend:{get,
      beginBundle(){into=[]},
      finishBundle(_context:object,bundle:object){const tape={};tapes.set(tape,into);get(bundle).bundleGPU=tape;into=log}},
  } satisfies Host
  const recorder=new Recorder(host)
  get(context).currentPass={executeBundles(ready:object[]){
    // The card forgets its state here, so what Three believes is set no longer holds.
    get(context).currentSets='stale'
    for(const tape of ready)log.push('['+tapes.get(tape)!.join(' ')+']')
  }}
  function direct(items:readonly Item[]){
    assert.notEqual(get(context).currentSets,'stale')
    for(const {object,geometry,material} of items){
      let d=drawn.get(object)
      if(!d){
        const bindings=[{}]
        get(bindings[0]).group={}
        drawn.set(object,d={object,geometry,material,context,camera,version:material.version,clippingContext:null,clippingContextCacheKey:'',
          initialNodesCacheKey:1,getDynamicCacheKey:()=>1,needsGeometryUpdate:false,getBindings:()=>bindings,
          getDrawParameters:()=>({vertexCount:3,instanceCount:1})})
      }
      d.camera=looking
      host._nodes.needsRefresh(d)
      const bundle=host._currentRenderBundle&&get(host._currentRenderBundle)
      if(bundle)(bundle.renderObjects as Drawn[]).push(d)
      if(unready.has(object)){if(bundle)bundle.version=-1}
      else into.push(object.name)
    }
  }
  function item(name:string,x=0,renderOrder=0):Item{
    const object=new Mesh(new BoxGeometry(),new MeshBasicMaterial())
    object.name=name
    object.position.x=x
    object.updateMatrixWorld()
    return {object,geometry:object.geometry,material:object.material,group:null,groupOrder:0,renderOrder,z:0,clippingContext:null}
  }
  return {recorder,scene,camera,moved,shared,eyes,unready,item,drawn,get,get prepared(){return prepared},get counted(){return counted},
    /** Draw these once and tell what the card was asked for. */
    frame(items:readonly Item[],eye=camera,spare=false){
      log.length=0
      recorder.repeated=0
      looking=eye
      recorder.draw(items,eye,scene,lights,direct,spare)
      return log.join(' ')
    }}
}
const street=(s:ReturnType<typeof setup>)=>['ground','house','kerb','lamp'].map(name=>s.item(name))
function settle(s:ReturnType<typeof setup>,items:readonly Item[]){for(let i=0;i<20;i++)s.frame(items)}

test('what stands still is recorded and repeated, and what moves is drawn before it',()=>{
  const s=setup(),still=street(s),tram=s.item('tram'),decal=s.item('decal',0,1)
  const items=[still[0],tram,...still.slice(1),decal]
  assert.equal(s.frame(items),'ground tram house kerb lamp decal')
  for(let i=0;i<20;i++){s.moved.add(tram.object);s.frame(items)}
  s.moved.add(tram.object)
  assert.equal(s.frame(items),'tram [ground house kerb lamp] decal')
  assert.equal(s.recorder.repeated,4)
})

test('a square is recorded again when a shape comes or goes, and far squares are kept apart',()=>{
  const s=setup(),still=street(s),far=street(s).map(({object})=>s.item('far '+object.name,900))
  settle(s,[...still,...far])
  assert.equal(s.frame([...still,...far]),'[ground house kerb lamp] [far ground far house far kerb far lamp]')
  // The first look without the lamp draws the rest as usual. The other square goes on.
  const fewer=[...still.slice(0,3),s.item('sign'),...far]
  settle(s,fewer)
  assert.equal(s.frame(fewer),'[ground house kerb sign] [far ground far house far kerb far lamp]')
  assert.equal(s.frame([...still.slice(0,3),...far]),'ground house kerb [far ground far house far kerb far lamp]')
})

test('what may have holes is drawn after all that is solid, in a recording and outside of one',()=>{
  const s=setup(),still=street(s),far=street(s).map(({object})=>s.item('far '+object.name,900)),tram=s.item('tram')
  // Leaves are cut out by their picture, and a front by its shader.
  const leaves=(still[1].object as Mesh).material=still[1].material=Object.assign(new MeshBasicMaterial(),{alphaTest:.5})
  ;(far[0].object as Mesh).material=far[0].material=Object.assign(new MeshBasicNodeMaterial(),{maskNode:color(1)})
  const items=[still[0],still[1],tram,...still.slice(2),...far]
  assert.equal(s.frame(items),'ground tram kerb lamp far house far kerb far lamp house far ground')
  for(let i=0;i<20;i++){s.moved.add(tram.object);s.frame(items)}
  s.moved.add(tram.object)
  const drawn=s.frame(items).replace(/[[\]]/g,'')
  assert.equal(drawn,'tram ground kerb lamp far house far kerb far lamp house far ground')
  leaves.dispose()
})

test('sorting anew keeps a recording',()=>{
  const s=setup(),still=street(s)
  settle(s,still)
  assert.equal(s.frame([...still].reverse()),'[ground house kerb lamp]')
})

test('a change to a recorded shape reaches the card in the same picture',()=>{
  const s=setup(),still=street(s)
  settle(s,still)
  s.moved.add(still[1].object)
  assert.equal(s.frame(still),'ground house kerb lamp')
  assert.equal(s.prepared,1)
  // Too few are left without it.
  assert.equal(s.frame(still),'house ground kerb lamp')
  settle(s,still);settle(s,still)
  assert.equal(s.frame(still),'[ground house kerb lamp]')
})

test('a recording is dropped when its resources are gone or a shader is another',()=>{
  const s=setup(),still=street(s)
  settle(s,still)
  s.get(s.drawn.get(still[2].object)!.getBindings()[0]).group={}
  assert.equal(s.frame(still),'ground house kerb lamp')
  settle(s,still)
  assert.equal(s.frame(still),'[ground house kerb lamp]')
  still[0].material.needsUpdate=true
  assert.equal(s.frame(still),'ground house kerb lamp')
})

test('a shape whose shader is not ready is asked for again in every picture',()=>{
  const s=setup(),still=street(s)
  s.unready.add(still[3].object)
  settle(s,still)
  assert.equal(s.frame(still),'[ground house kerb]')
  s.unready.clear()
  assert.equal(s.frame(still),'[ground house kerb lamp]')
  assert.equal(s.frame(still),'[ground house kerb lamp]')
  assert.equal(s.recorder.repeated,4)
})

/** A square of the street in the scene, and a picture that lists only those shapes of it that are in view. */
function passing(){
  const s=setup(),row=['a','b','c','d','e','f','g','h'].map(name=>s.item(name))
  s.scene.add(...row.map(({object})=>object))
  const look=(names:string)=>s.frame(row.filter(({object})=>names.includes(object.name)),s.camera,true)
  return {s,row,look,settle(names:string){for(let i=0;i<20;i++)look(names)}}
}
test('a shape that leaves the view stays in the recording, and one that comes is drawn beside it',()=>{
  const {look,settle}=passing()
  settle('abcdefg')
  assert.equal(look('bcdefg'),'[a b c d e f g]')
  assert.equal(look('cdefgh'),'h [a b c d e f g]')
  assert.equal(look('abcdefg'),'[a b c d e f g]')
})

test('a square is recorded anew once that is cheaper',()=>{
  const {look,settle}=passing()
  settle('abcdef')
  let pictures=0
  while(look('cdefgh')!=='[c d e f g h]')assert.ok(++pictures<14)
  assert.ok(pictures>1)
  // What is out of view leaves the recording in the end. Two shapes are worth one of their own, a single one is not.
  for(let i=0;i<20;i++)look('cd')
  assert.equal(look('cd'),'[c d]')
  for(let i=0;i<20;i++)look('c')
  assert.equal(look('c'),'c')
})

test('a square in which something new is seen in every picture is recorded all the same',()=>{
  const s=setup(),row=Array.from({length:60},(_,i)=>s.item(String(i)))
  s.scene.add(...row.map(({object})=>object))
  for(let i=0;i<20;i++)s.frame(row,s.camera,true)
  let slow=0
  for(let i=0;i<30;i++)slow+=s.frame(row.slice(i,i+30),s.camera,true).replace(/\[.*?\]/,'').split(' ').filter(Boolean).length
  assert.ok(slow<90,slow+' of 900 draws were prepared')
})

test('a recording is not used once a shape in it is hidden, taken away, moved or another',()=>{
  const change:Record<string,(row:Item[],s:ReturnType<typeof setup>)=>void>={
    hidden:([a])=>{a.object.visible=false},
    'hidden with its tile':([a],{scene})=>{const tile=new Scene();scene.add(tile);tile.add(a.object);tile.visible=false},
    'taken away':([a])=>{a.object.removeFromParent()},
    moved:([a],s)=>{s.moved.add(a.object)},
    'in another number':([a])=>{a.object.count=3},
    'without its material':([a])=>{a.material.visible=false},
    'in another order':([a,...rest],s)=>{a.renderOrder=2;s.frame([...rest,a],s.camera,true)},
  }
  for(const [what,apply] of Object.entries(change)){
    const {s,row,look,settle}=passing()
    settle('abcdefg')
    apply(row,s)
    assert.equal(look('bcdefg'),'b c d e f g',what)
    look('bcdefg')
    assert.equal(look('bcdefg'),'[b c d e f g]',what)
  }
})

test('a shape that a house hides stays in the recording',()=>{
  const {row,look,settle}=passing()
  settle('abcdefg')
  row[0].object.layers.mask=0
  assert.equal(look('bcdefg'),'[a b c d e f g]')
  row[0].object.layers.set(3)
  assert.equal(look('bcdefg'),'b c d e f g','it is for other cameras now')
})

test('glass, hooks and shadow passes are left to Three',()=>{
  const s=setup(),still=street(s)
  still[3].object.onBeforeRender=()=>{}
  settle(s,still)
  assert.equal(s.frame(still),'lamp ground house kerb')
  const glass=street(s)
  for(const {material} of glass)material.transparent=true
  settle(s,glass)
  assert.equal(s.frame(glass),'ground house kerb lamp')
  const walls=street(s)
  settle(s,walls)
  s.scene.overrideMaterial=new MeshBasicMaterial()
  assert.equal(s.frame(walls),'ground house kerb lamp')
})

test('shapes with an order of their own are recorded too, each at its place',()=>{
  const s=setup(),still=street(s)
  // House shells stand hundreds of metres apart and come first, far ground comes last.
  const shells=[-1,1,2,3].map(i=>s.item('shell '+i,i<0?20:i*190,-1)),far=[1,2,3,4].map(i=>s.item('far '+i,i*100,10))
  const tram=s.item('tram'),flag=s.item('flag',0,-1),items=[...shells,flag,...still,tram,...far]
  for(let i=0;i<20;i++){s.moved.add(tram.object);s.moved.add(flag.object);s.frame(items)}
  s.moved.add(tram.object);s.moved.add(flag.object)
  assert.equal(s.frame(items),'flag [shell -1 shell 1 shell 2 shell 3] tram [ground house kerb lamp] [far 1 far 2 far 3 far 4]')
  assert.equal(s.recorder.repeated,12)
})

test('a shape that ignores depth keeps its place, and a new order moves a shape',()=>{
  const s=setup(),still=street(s),film=['a','b','c','d'].map(name=>s.item(name,0,3))
  for(const {material} of film)material.depthWrite=false
  settle(s,[...still,...film])
  assert.equal(s.frame([...still,...film]),'[ground house kerb lamp] a b c d')
  for(const item of still)item.renderOrder=4
  settle(s,[...film,...still])
  assert.equal(s.frame([...film,...still]),'a b c d [ground house kerb lamp]')
})

test('a mirror and too few shapes of one order do not disturb the recordings',()=>{
  const s=setup(),still=street(s),shells=[1,2,3].map(i=>s.item('shell '+i,i,-1)),mirror=new PerspectiveCamera()
  for(let i=0;i<20;i++){s.frame([...shells,...still]);s.frame(still.slice(0,3),mirror)}
  assert.equal(s.frame([...shells,...still]),'shell 1 shell 2 shell 3 [ground house kerb lamp]')
  assert.equal(s.frame(still.slice(0,3),mirror),'ground house kerb')
  assert.equal(s.frame([...shells,...still]),'shell 1 shell 2 shell 3 [ground house kerb lamp]')
})

test('a recording sees with the eye that asks for it, also after a mirror drew the same shapes',()=>{
  const s=setup(),still=street(s),mirror=new PerspectiveCamera()
  settle(s,still)
  s.frame(still,mirror)
  s.shared.add(still[0].object)
  assert.equal(s.frame(still),'[ground house kerb lamp]')
  assert.equal(s.eyes.length,1)
  assert.equal(s.eyes[0],s.camera)
})

test('a record that ends in one view is not repeated in another',()=>{
  const s=setup(),still=street(s),mirror=new PerspectiveCamera()
  settle(s,still)
  assert.equal(s.frame(still),'[ground house kerb lamp]')
  // Three made another record while the mirror drew. The buffers of the old one are gone, though it looks the same.
  const old=s.drawn.get(still[1].object)!
  old.camera=mirror
  s.recorder.forget(Object.assign(old,{scene:s.scene}))
  s.drawn.delete(still[1].object)
  assert.equal(s.frame(still),'ground house kerb lamp')
  settle(s,still)
  assert.equal(s.frame(still),'[ground house kerb lamp]')
})

/** Six shapes in one square, drawn by Three itself onto a card that notes what each draw reads. */
async function square(record:boolean){
  const card=createCard()
  card.plug()
  const display=await createDisplay(card.canvas),{recorder,moved}=display
  assert.ok(recorder&&moved)
  recorder.on=record
  // Drawing the short way sends the same numbers, but in another order.
  moved.on=false
  display.setSize(320,180,false)
  const scene=new Scene(),eyes=[48,46].map(z=>{
    const eye=new PerspectiveCamera(55,16/9,.5,300)
    eye.position.set(16,12,z)
    eye.lookAt(16,0,0)
    return eye
  })
  const plain=new MeshLambertMaterial(),own={level:{value:.4}},glowing=Object.assign(new MeshBasicNodeMaterial(),{own})
  glowing.colorNode=color(0xffffff).mul(ownNumber<typeof glowing>(m=>m.own.level.value))
  steady(glowing,own.level)
  const shapes=[0,1,2,3,4,5].map(i=>{
    const shape=new Mesh(new BoxGeometry(2,2,2),i<4?plain:glowing)
    shape.position.set(6+i*4,1,6)
    return shape
  })
  scene.add(new DirectionalLight(),...shapes)
  return {display,recorder,shapes,plain,level:own.level,
    draw(view=0){
      card.take()
      display.beginFrame()
      display.render(scene,eyes[view])
      // The last pass to the canvas names its numbers in another order each time.
      return card.take().filter(line=>!line.includes('draw 3,1,0,0'))
    }}
}
type Square=Awaited<ReturnType<typeof square>>
// The street and a reflection can share what the card holds for a shape.
const brief:Record<string,(s:Square,away:boolean)=>void>={
  'its place':({shapes},away)=>{shapes[2].position.y=away?5:1},
  'a value of its material':({level},away)=>{level.value=away?.9:.4},
  'its colour':({plain},away)=>{plain.color.set(away?0xff5522:0xffffff)},
}
for(const [what,change] of Object.entries(brief))test('what changes for one view only is as it was in the other: '+what,async()=>{
  const taped=await square(true),direct=await square(false)
  for(let i=0;i<24;i++)for(const s of [taped,direct])s.draw()
  assert.equal(taped.recorder.repeated,6)
  const [seen,right]=[taped,direct].map(s=>{
    const before=s.draw()
    change(s,true)
    assert.notDeepEqual(s.draw(1),before)
    change(s,false)
    return s.draw()
  })
  assert.ok(right.length>=6)
  assert.deepEqual(seen.toSorted(),right.toSorted())
})

test('a shape hidden behind houses does not keep the others from being recorded',async()=>{
  const {display,recorder,shapes,draw}=await square(true)
  const hides=(o:object)=>o===shapes[0]
  display.behind={hides,clear:list=>list.filter(({object})=>!hides(object)),admit(){},under:()=>false,begin(){},riding:false,above:0}
  for(let i=0;i<24;i++)draw()
  assert.equal(recorder.repeated,5)
})
test('an in-place texture update uploads once and keeps steady recordings intact',async()=>{
  const card=createCard()
  card.plug()
  const display=await createDisplay(card.canvas),{recorder,moved}=display
  assert.ok(recorder&&moved)
  moved.on=false
  display.setSize(320,180,false)
  const scene=new Scene(),eye=new PerspectiveCamera(55,16/9,.5,300)
  eye.position.set(16,12,48)
  eye.lookAt(16,0,0)
  const data=new Uint8Array(16),map=new DataTexture(data,4,4,RedFormat)
  map.magFilter=map.minFilter=LinearFilter
  map.needsUpdate=true
  const material=new MeshBasicNodeMaterial()
  material.colorNode=color(0xffffff).mul(texture(map).r)
  steady(material,map)
  const shapes=[0,1,2,3,4,5].map(i=>{
    const shape=new Mesh(new BoxGeometry(2,2,2),material)
    shape.position.set(6+i*4,1,6)
    return shape
  })
  scene.add(...shapes)
  for(let i=0;i<24;i++){display.beginFrame();display.render(scene,eye)}
  assert.equal(recorder.repeated,6)
  assert.equal(display.holds(map),true)
  data.fill(200)
  map.needsUpdate=true
  assert.equal(display.holds(map),false)
  display.beginFrame()
  display.render(scene,eye)
  assert.equal(display.holds(map),true)
  assert.equal(recorder.repeated,6)
})
test('two pictures of one kind both repeat what stands still',async()=>{
  const {display,recorder,draw}=await square(true),pictures=[scenePicture(320,180),scenePicture(320,180)]
  // As on every computer. The page of this test counts as a phone.
  display.apart??=ownRecords(display as unknown as Parameters<typeof ownRecords>[0])
  const both=()=>pictures.map((picture,view)=>{
    display.setRenderTarget(picture)
    return draw(view)
  })
  display.setRenderTarget(pictures[0])
  draw()
  const {programs}=display.info.memory
  assert.ok(display.built.length)
  display.setRenderTarget(pictures[1])
  draw()
  assert.deepEqual([display.info.memory.programs,display.built],[programs,[]],'the second picture builds no shader')
  let first=0
  for(let i=0;i<24;i++){
    both()
    first=recorder.repeated
  }
  assert.equal(first,6)
  // Neither eye is lost: each picture still sees with its own.
  const [street,mirror]=both()
  assert.notDeepEqual(street,mirror)
  display.setRenderTarget(null)
})

test('a picture that is thrown away lets go of its records, and one of a new size keeps them',async()=>{
  const {display,draw,shapes}=await square(true),pictures=[scenePicture(320,180),scenePicture(320,180)]
  display.apart??=ownRecords(display as unknown as Parameters<typeof ownRecords>[0])
  let ended=0
  const {recorder}=display,both=(count:number,...views:number[])=>{
    for(let i=0;i<count;i++)for(const view of views){
      display.setRenderTarget(pictures[view])
      draw(view)
    }
  }
  assert.ok(recorder)
  const forget=recorder.forget.bind(recorder)
  recorder.forget=drawn=>{ended++;forget(drawn)}
  const bytes=()=>display.info.memory.uniformBuffersSize
  both(1,0)
  const one=bytes()
  both(1,1)
  const two=bytes()
  assert.ok(two>one)
  pictures[1].setSize(640,360)
  both(200,0,1)
  assert.equal(ended,0,'a new size')
  pictures[1].dispose()
  both(100,0)
  assert.equal(ended,0,'it may come back')
  both(40,0)
  assert.equal(ended,shapes.length)
  assert.equal(bytes(),one,'its numbers are off the card')
  assert.equal(recorder.repeated,shapes.length,'the street is still repeated')
  both(1,1)
  assert.deepEqual(display.built,[],'the shaders are still there when it comes back')
  display.setRenderTarget(null)
})

test('repeated recordings cache draw counts and keep exact order for shuffled small and large squares',()=>{
  const s=setup()
  const small=Array.from({length:6},(_,i)=>s.item('s'+i))
  const large=Array.from({length:20},(_,i)=>s.item('l'+i,800))
  const all=[...small,...large]
  settle(s,all)
  const expected=s.frame(all)
  let paramCalls=0
  for(const d of s.drawn.values()){
    const orig=d.getDrawParameters
    d.getDrawParameters=()=>{paramCalls++;return orig()}
  }
  const beforeCounted=s.counted
  // Shuffling input order must reuse both recorded squares without re-querying getDrawParameters.
  assert.equal(s.frame([...small].reverse().concat([...large].reverse())),expected)
  assert.equal(paramCalls,0)
  assert.equal(s.counted,beforeCounted+all.length)
})

test('a nested draw inside direct (such as a mirror) does not clobber the outer recorded bundles',()=>{
  const s=setup(),still=street(s),mirror=new PerspectiveCamera(),water=s.item('water')
  water.object.onBeforeRender=()=>{}
  settle(s,[water,...still])
  let outerLog=''
  const origDraw=s.recorder.draw.bind(s.recorder)
  // Run a nested Recorder.draw for another camera during the outer direct(first) pass.
  let entered=false
  s.recorder.draw=(items,eye,scene,lights,direct,spare)=>origDraw(items,eye,scene,lights,batch=>{
    if(!entered&&eye===s.camera){
      entered=true
      origDraw(still,mirror,scene,lights,direct,spare)
    }
    direct(batch)
  },spare)
  outerLog=s.frame([water,...still])
  assert.equal(entered,true)
  assert.ok(outerLog.includes('[ground house kerb lamp]'),'outer recording must still execute: '+outerLog)
})
