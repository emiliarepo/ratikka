import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {railings} from '../web/town/bridges/raised/railings.js'
import {createHold} from '../web/render/hold.js'
import {chill,isPacked} from '../web/render/cold.js'
import {drawnPicture} from '../web/render/drawn.js'
import {MIRRORS} from '../web/render/depth.js'
import {Idle} from '../web/render/gpu/idle.js'

/** A renderer that draws every visible mesh and compiles only when told to. */
function setup(never:(o:T.Object3D)=>boolean=()=>false,waits:(o:T.Object3D,easy:boolean)=>boolean=()=>false,standIn?:(o:T.Object3D)=>T.Material|undefined){
  const scene=new T.Scene(),camera=new T.PerspectiveCamera()
  const drawn:string[]=[],uploaded:T.Texture[]=[],orders:{done:boolean;shapes:readonly T.Object3D[]}[]=[]
  const versions=new Map<T.Texture,number>()
  let clock=0
  const display={
    api:'WebGPU',missed:0,preparing:false,patient:false as boolean|'all',makeshifts:0,getRenderTarget:()=>null,
    makeshift(){this.makeshifts++},
    holds:(map:T.Texture)=>versions.get(map)===map.version,
    ahead(_scene:T.Scene,_view:T.Camera,shapes:readonly T.Object3D[]){
      let done=false,finish:()=>void
      const ready=new Promise<void>(resolve=>{finish=resolve})
      const order={ready,shapes,dropped:()=>false,get done(){return done},set done(value:boolean){done=value;if(value)finish()}}
      orders.push(order)
      return order
    },
    initTexture(map:T.Texture){uploaded.push(map);versions.set(map,map.version)},
    renderObject(o:T.Object3D,_root:T.Scene,_view:T.Camera,_shape:T.BufferGeometry,material:T.Material){drawn.push(o.name+(material.name&&' in '+material.name))},
    render(root:T.Scene,view:T.Camera){
      root.traverseVisible(o=>{if(o instanceof T.Mesh)display.renderObject(o,root,view,o.geometry as T.BufferGeometry,o.material as T.Material)})
    },
  }
  const hold=createHold(display as unknown as Parameters<typeof createHold>[0],scene,camera,never,waits,()=>clock,standIn&&{standIn,first:o=>o.name.startsWith('ground')})
  function mesh(name:string,material:T.Material=new T.MeshBasicMaterial()){
    const o=new T.Mesh(new T.BoxGeometry(),material)
    o.name=name
    scene.add(o)
    return o
  }
  function frame(view:T.Camera=camera){
    drawn.length=0
    clock+=16
    display.render(scene,view)
    return [...drawn]
  }
  return {scene,camera,display,hold,mesh,frame,orders,uploaded,versions,now:()=>clock,wait(ms:number){clock+=ms}}
}

test('a new material is left out until its shader is ready, and the rest is drawn',()=>{
  const s=setup()
  s.mesh('street')
  s.hold.begin(1)
  assert.deepEqual(s.frame(),['street'],'whole pictures come first')
  const tower=s.mesh('tower')
  assert.deepEqual(s.frame(),['street'])
  assert.equal(s.hold.busy,true)
  assert.deepEqual(s.frame(),['street'],'still compiling')
  assert.equal(s.orders.length,1,'asked for once')
  s.orders[0].done=true
  s.frame()
  assert.deepEqual(s.frame(),['street','tower'])
  assert.equal(s.hold.busy,false)
  // Another mesh of the same kind needs nothing new.
  s.mesh('twin',tower.material)
  assert.deepEqual(s.frame(),['street','tower','twin'])
})

test('a shader that never reports back does not hide a shape for good',()=>{
  const s=setup()
  s.hold.begin(0)
  s.mesh('tower');s.frame()
  s.wait(3000)
  assert.equal(s.orders[0].done,false)
  s.frame()
  assert.deepEqual(s.frame(),['tower'])
})

test('large pictures are uploaded one a frame before the shape appears',()=>{
  const s=setup(),maps=[0,1].map(()=>{
    const map=new T.DataTexture(new Uint8Array(4),1,1)
    map.needsUpdate=true
    return map
  })
  const slow=s.display.initTexture
  s.display.initTexture=map=>{s.wait(40);slow(map)}
  s.hold.begin(0)
  s.mesh('sign',new T.MeshLambertMaterial({map:maps[0],emissiveMap:maps[1]}))
  assert.deepEqual([s.frame(),s.uploaded.length],[[],1])
  assert.equal(s.orders.length,0,'the order would paint and upload all that is missing at once')
  assert.deepEqual([s.frame(),s.uploaded.length],[[],2])
  s.orders[0].done=true
  s.frame()
  assert.deepEqual(s.frame(),['sign'])
})

test('vehicles, shadows and a covered picture are never held',()=>{
  const s=setup(o=>o.name==='tram')
  s.hold.begin(0)
  s.mesh('tram')
  assert.deepEqual(s.frame(),['tram'])
  const other=new T.Scene(),box=new T.Mesh(new T.BoxGeometry(),new T.MeshBasicMaterial())
  box.name='baked';other.add(box)
  s.display.render(other,s.camera)
  assert.equal(s.orders.length,0)
  s.hold.end()
  s.mesh('tower')
  assert.deepEqual(s.frame(),['tram','tower'])
})

test('what a station prepared out of sight is shown at once',()=>{
  const s=setup(o=>o.name==='speck')
  s.hold.begin(0)
  const speck=s.mesh('speck')
  s.frame()
  speck.removeFromParent()
  s.mesh('room',speck.material)
  assert.deepEqual(s.frame(),['room'])
})

test('a shape that left before its turn is not compiled',()=>{
  const s=setup()
  s.hold.begin(0)
  for(const name of ['a','b','c','d'])s.mesh(name)
  const gone=s.mesh('gone')
  gone.position.x=300
  s.scene.updateMatrixWorld()
  s.frame()
  assert.equal(s.orders.length,4,'the nearest go first')
  gone.removeFromParent()
  for(const order of s.orders)order.done=true
  s.frame();s.frame()
  assert.equal(s.orders.length,4)
  s.scene.add(gone)
  s.frame()
  assert.equal(s.orders.length,5,'it can ask again')
})

test('a new part of the city appears once all of it is ready',()=>{
  const s=setup()
  s.hold.begin(0)
  const tile=s.mesh('tile'),roof=s.mesh('roof')
  assert.equal(s.hold.ready([tile,roof]),false)
  assert.deepEqual(s.orders.map(o=>o.shapes.length),[2],'one order for all')
  assert.equal(s.hold.ready([tile,roof]),false)
  assert.equal(s.orders.length,1,'asked for once')
  s.orders[0].done=true
  s.frame()
  assert.equal(s.hold.ready([tile,roof]),true)
  assert.deepEqual(s.frame(),['tile','roof'])
})

test('a car that is not in the city yet gets its pictures for as long as somebody asks for it',()=>{
  const s=setup(),signed=(name:string)=>{
    const [map,emissiveMap]=[0,1].map(()=>{
      const picture=new T.DataTexture(new Uint8Array(4),1,1)
      picture.needsUpdate=true
      return picture
    })
    return new T.Mesh(new T.BoxGeometry(),new T.MeshLambertMaterial({name,map,emissiveMap}))
  }
  // Each picture takes longer than a frame has time for.
  const slow=s.display.initTexture
  s.display.initTexture=map=>{s.wait(40);slow(map)}
  s.hold.begin(0)
  const car=signed('car'),other=signed('other')
  let pictures=0
  for(;!s.hold.ready([car])&&pictures<10;pictures++){
    s.frame()
    for(const order of s.orders)order.done=true
  }
  assert.ok(pictures<5,`ready after ${pictures} pictures`)
  assert.equal(s.uploaded.length,2)
  s.hold.ready([other])
  s.frame()
  assert.equal(s.uploaded.length,3)
  // Nobody comes to sit in it after all.
  for(let i=0;i<3;i++)s.frame()
  assert.deepEqual([s.uploaded.length,s.orders.length],[3,1],'what nobody asks for any more gets nothing')
})

test('the map of the sun and shaders built ahead pass through',()=>{
  const s=setup()
  s.hold.begin(0)
  s.mesh('tower')
  s.scene.overrideMaterial=new T.MeshBasicMaterial()
  assert.deepEqual(s.frame(),['tower'])
  s.scene.overrideMaterial=null
  s.display.preparing=true
  assert.deepEqual(s.frame(),['tower'])
})

test('shaders around the eye are prepared before they are seen, and a computer also sends the pictures of what is near',()=>{
  const s=setup(),[near,away]=[0,1].map(()=>{
    const map=new T.DataTexture(new Uint8Array(4),1,1)
    map.needsUpdate=true
    return map
  })
  s.hold.begin(0)
  const behind=s.mesh('behind'),sign=s.mesh('sign',new T.MeshBasicMaterial({map:near})),poster=s.mesh('poster',new T.MeshBasicMaterial({map:away})),far=s.mesh('far')
  poster.position.x=300
  far.position.x=5000
  // Outside the view a renderer never offers a mesh to be drawn.
  const outside=new T.Group()
  outside.add(behind,sign,poster,far)
  outside.traverseVisible=()=>{}
  s.scene.add(outside)
  s.scene.updateMatrixWorld()
  s.frame()
  assert.equal(s.orders.length,0,'looked around in a quiet frame')
  for(let i=0;i<9;i++){
    s.frame()
    for(const order of s.orders)order.done=true
  }
  assert.deepEqual(new Set(s.orders.flatMap(o=>o.shapes)),new Set([behind,sign]))
  assert.deepEqual([s.uploaded,s.hold.busy],[[near],false])
})

test('what waits for its shader is never left out, and is compiled ahead when out of view',()=>{
  const s=setup(()=>false,o=>o.name!=='ground')
  s.hold.begin(0)
  s.mesh('street');s.mesh('ground')
  assert.deepEqual(s.frame(),['street'])
  s.orders[0].done=true
  s.frame()
  assert.deepEqual(s.frame(),['street','ground'])
  const outside=new T.Group()
  const corner=s.mesh('corner',new T.MeshLambertMaterial())
  // Another tile in the same paint needs nothing new.
  outside.add(corner,s.mesh('twin'))
  outside.traverseVisible=()=>{}
  s.scene.add(outside)
  s.camera.position.x=50
  s.camera.updateMatrixWorld()
  for(let i=0;i<3;i++)assert.deepEqual(s.frame(),['street','ground'])
  assert.deepEqual(s.orders.slice(1).map(o=>o.shapes),[[corner]])
})

test('a computer draws a new material at once when another one had the same shader',()=>{
  const easy:boolean[]=[],s=setup(()=>false,(_,now)=>{easy.push(now);return now})
  s.hold.begin(1)
  s.mesh('street')
  s.frame()
  s.mesh('next street');s.mesh('tower',new T.MeshLambertMaterial())
  assert.deepEqual(s.frame(),['street','next street'])
  assert.deepEqual(easy,[true,false])
})

test('a mirrored shape, one with other numbers and one that changes its form wait for shaders of their own',()=>{
  const s=setup(),paint=new T.MeshBasicMaterial()
  s.hold.begin(1)
  s.mesh('car',paint)
  assert.deepEqual(s.frame(),['car'])
  const mirrored=s.mesh('mirrored',paint),small=s.mesh('small',paint),door=s.mesh('door',paint)
  mirrored.scale.x=-1
  mirrored.updateMatrixWorld()
  small.geometry.setAttribute('normal',new T.BufferAttribute(new Int8Array(small.geometry.attributes.position.count*4),4,true))
  door.geometry.morphAttributes.position=[door.geometry.attributes.position.clone()]
  assert.deepEqual(s.frame(),['car'])
  s.frame()
  assert.equal(s.orders.length,3)
  for(const order of s.orders)order.done=true
  s.frame()
  assert.deepEqual(s.frame(),['car','mirrored','small','door'])
})

test('numbers that are packed away stay so until the shader is built, and are not asked for twice',()=>{
  const s=setup()
  s.hold.begin(0)
  const list=new T.BufferAttribute(new Float32Array(9000),3)
  s.mesh('wall').geometry.setAttribute('position',list)
  chill(list)
  assert.ok(isPacked(list))
  assert.deepEqual(s.frame(),[])
  assert.ok(isPacked(list))
  s.frame()
  // The shader is built from the real numbers.
  assert.equal(list.getX(0),0)
  assert.ok(!isPacked(list))
  s.orders[0].done=true
  s.frame()
  assert.deepEqual(s.frame(),['wall'])
  assert.equal(s.orders.length,1)
})

test('a far tram appears on a phone when all of it can be drawn, and not its hoops first',()=>{
  const s=setup(o=>o.name==='near'),tram=new T.Group(),paint=new T.MeshBasicMaterial(),rubber=new T.MeshBasicMaterial()
  const hold=createHold(s.display as unknown as Parameters<typeof createHold>[0],s.scene,s.camera,o=>o.name==='near',()=>false,s.now,
    {standIn:()=>undefined,unit:o=>o.parent===tram?tram:undefined})
  const street=s.mesh('street',new T.MeshBasicMaterial())
  hold.begin(1)
  assert.deepEqual(s.frame(),['street'])
  s.scene.add(tram)
  // Another tram has shown the shader of the hoops already.
  const other=s.mesh('other hoops',rubber)
  s.frame();s.orders.forEach(order=>{order.done=true});s.frame();s.frame()
  assert.deepEqual(s.frame(),['street','other hoops'])
  tram.add(s.mesh('hoops',rubber),s.mesh('body',paint))
  assert.deepEqual(s.frame(),['street','other hoops'],'hoops alone would hang in the air')
  assert.ok(hold.busy)
  for(let i=0;i<4;i++){s.orders.forEach(order=>{order.done=true});s.frame()}
  assert.deepEqual(s.frame(),['street','hoops','body','other hoops'])
  // What stands close never waits.
  tram.add(s.mesh('near',new T.MeshBasicMaterial()))
  assert.ok(s.frame().includes('near'))
  assert.ok(street)
})

test('what a phone took off its card comes back a few at a time, the first at once',()=>{
  const s=setup(o=>o.name==='tram'),{display}=s,card=new Set<T.BufferGeometry>()
  const idle=new Idle({_geometries:{has:shape=>card.has(shape)}},shape=>card.delete(shape))
  Object.assign(display,{idle,missed:0})
  // Each one takes 3 ms to bring back.
  display.renderObject=(draw=>function(this:unknown,...args:Parameters<typeof draw>){
    if(!card.has(args[3])){card.add(args[3]);s.wait(3)}
    draw.apply(this,args)
  })(display.renderObject)
  const paint=new T.MeshBasicMaterial(),meshes=['a','b','c','d','e'].map(name=>s.mesh(name,paint)),tram=s.mesh('tram',paint)
  const hold=createHold(display as unknown as Parameters<typeof createHold>[0],s.scene,s.camera,o=>o===tram,()=>false,s.now)
  const frame=()=>{
    Object.assign(display,{missed:0})
    idle.step(s.now())
    idle.drawn([...meshes,tram])
    const names=s.frame().join('')
    return [names,(display as unknown as {missed:number}).missed]
  }
  hold.begin(1)
  assert.deepEqual(frame(),['abcdetram',0])
  idle.release()
  assert.equal(card.size,0)
  assert.deepEqual(frame(),['abtram',3],'the tram never waits')
  assert.deepEqual(frame(),['abcdtram',1])
  assert.deepEqual(frame(),['abcdetram',0])
  // Another view shows everything at once.
  idle.release()
  s.camera.rotation.y=2
  s.camera.updateMatrixWorld()
  assert.deepEqual(frame(),['abcdetram',0])
})

test('what stands near an arriving player is ready behind the cover, and what is far away is not',async()=>{
  const s=setup(),map=new T.DataTexture(new Uint8Array(4),1,1)
  map.needsUpdate=true
  const shelter=s.mesh('shelter',new T.MeshBasicMaterial({map})),tower=s.mesh('tower')
  shelter.position.z=30
  tower.position.z=80
  s.scene.updateMatrixWorld()
  const gathered=s.hold.gather(50)
  assert.deepEqual(s.orders.map(order=>order.shapes),[[shelter]])
  assert.deepEqual(s.uploaded,[map])
  s.orders[0].done=true
  await gathered
  s.hold.begin(0)
  assert.deepEqual(s.frame(),['shelter'])
})

test('a bridge railing is prepared at the crossing even far from the city centre',async()=>{
  const rail=railings([[[3800,0,-1,1],[3800,0,-121,1]]],new T.MeshBasicMaterial(),'crossing')
  assert.ok(rail)
  const near=setup(undefined,undefined,()=>undefined)
  near.scene.add(rail)
  near.camera.position.x=3800
  near.camera.updateMatrixWorld()
  const gathered=near.hold.gather(30)
  assert.equal(near.orders.length,1)
  assert.equal(near.orders[0].shapes[0],rail)
  near.orders[0].done=true
  await gathered

  const away=setup()
  away.scene.add(rail)
  await away.hold.gather(30)
  assert.equal(away.orders.length,0)
})

test('the next four shapes start as soon as the previous batch finishes behind the cover',async()=>{
  const s=setup()
  for(let i=0;i<8;i++)s.mesh('shop '+i)
  const gathered=s.hold.gather(50)
  assert.equal(s.orders.length,1)
  s.orders[0].done=true
  await new Promise<void>(resolve=>setImmediate(resolve))
  assert.deepEqual(s.orders.map(order=>order.shapes.length),[4,4])
  s.orders[1].done=true
  await gathered
  s.hold.begin(0)
  assert.equal(s.frame().length,8)
})

test('only nearby WebGPU shapes on a phone use larger loading batches',async()=>{
  for(const [api,metres,size] of [['WebGPU',50,64],['WebGL 2',50,4],['WebGPU',0,4]] as const){
    const s=setup(undefined,undefined,()=>undefined)
    s.display.api=api
    for(let i=0;i<65;i++)s.mesh('shop '+i)
    const gathered=s.hold.gather(metres,()=>true)
    for(let i=0;i<Math.ceil(65/size);i++){
      assert.equal(s.orders.length,i+1)
      assert.equal(s.orders[i].shapes.length,Math.min(size,65-i*size))
      s.orders[i].done=true
      await new Promise<void>(resolve=>setImmediate(resolve))
    }
    await gathered
    s.hold.begin(0)
    assert.equal(s.frame().length,65)
  }
})

test('a shader that never comes does not keep the loading cover up',async()=>{
  const s=setup()
  s.mesh('shelter')
  const gathered=s.hold.gather(50,undefined,10)
  s.wait(5000)
  await gathered
  s.hold.begin(0)
  assert.deepEqual(s.frame(),[],'left out until its shader is ready')
})

test('on a phone, a fast tram after a long picture has not jumped, and nothing is sent all at once',()=>{
  const s=setup(),travelled:number[]=[]
  Object.assign(s.display,{sending:{speed:60,shape:()=>true,bytes:()=>1,picture:()=>false,paint:()=>false,travelled(metres:number){travelled.push(metres)}}})
  const hold=createHold(s.display as unknown as Parameters<typeof createHold>[0],s.scene,s.camera,()=>false,()=>false,s.now,{standIn:()=>undefined})
  s.mesh('tower').position.z=-5000
  const go=(ms:number,metres:number,degrees:number)=>{
    s.wait(ms-16)
    s.camera.position.x+=metres
    s.camera.rotation.y+=degrees*Math.PI/180
    s.camera.updateMatrixWorld()
    return s.frame()
  }
  s.scene.updateMatrixWorld(true)
  s.camera.updateMatrixWorld()
  s.frame()
  hold.begin(0)
  assert.deepEqual(go(16,1,1),[],'it waits for its turn')
  assert.deepEqual(go(400,26,40),[],'400 ms at 65 m a second, while a finger turns the view')
  assert.deepEqual([...new Set(travelled)],[1,26])
  assert.deepEqual(go(16,60,0),['tower'],'a jump shows all')
  assert.deepEqual(go(16,0,60),['tower'],'and so does a cut to another view')
})

test('on a phone, ground without its shader is drawn in one colour and never makes a frame wait',()=>{
  const plain=Object.assign(new T.MeshBasicMaterial(),{name:'plain'})
  const s=setup(()=>false,()=>false,o=>o.name==='ground'?plain:undefined),patient:unknown[]=[],draw=s.display.renderObject
  s.display.renderObject=(...args)=>{patient.push(s.display.patient);draw(...args)}
  s.hold.begin(0)
  s.mesh('ground');s.mesh('tower')
  assert.deepEqual(s.frame(),['ground in plain'])
  assert.equal(s.display.makeshifts,1,'no recording keeps it')
  s.wait(5000)
  assert.deepEqual(s.frame(),['ground in plain'],'also when the shader takes long')
  s.orders[0].done=true
  for(let i=0;i<3;i++){s.frame();for(const order of s.orders)order.done=true}
  assert.deepEqual(s.frame(),['ground','tower'])
  assert.equal(s.display.patient,false,'only while the city is drawn')
})

test('on a computer shaders wait, except when the picture cuts to another place',()=>{
  const s=setup(()=>false,()=>true),patient:unknown[]=[],draw=s.display.renderObject
  s.display.renderObject=(...args)=>{patient.push(s.display.patient);draw(...args)}
  s.hold.begin(0)
  s.mesh('tower')
  s.frame()
  s.frame()
  s.camera.position.x+=50
  s.camera.updateMatrixWorld()
  s.frame()
  s.frame()
  assert.deepEqual(patient,[false,true,false,true])
  assert.equal(s.display.patient,false)
})

test('all of the ground is ready behind the cover, first of all, and so is its one colour',async()=>{
  const plain=Object.assign(new T.MeshBasicMaterial(),{name:'plain'}),ground=(o:T.Object3D)=>o.name==='ground'
  const s=setup(()=>false,()=>false,o=>ground(o)?plain:undefined)
  s.mesh('shelter');s.mesh('ground').position.z=900
  s.scene.updateMatrixWorld()
  const gathered=s.hold.gather(50,ground)
  assert.deepEqual(s.orders[0].shapes.map(o=>[o.name,((o as T.Mesh).material as T.Material).name]),[['','plain'],['ground',''],['shelter','']])
  s.orders[0].done=true
  await gathered
  s.hold.begin(0)
  assert.deepEqual(s.frame(),['shelter','ground'])
})

test('a crowd counts as near, wherever its shape lies',async()=>{
  const s=setup(),crowd=s.mesh('crowd')
  crowd.position.z=900
  crowd.frustumCulled=false
  s.scene.updateMatrixWorld()
  const gathered=s.hold.gather(50)
  assert.deepEqual(s.orders.map(order=>order.shapes),[[crowd]])
  s.orders[0].done=true
  await gathered
})

test('a phone sends the pictures of a few shapes first and then nothing until their shaders are there',()=>{
  const s=setup(()=>false,()=>false,()=>undefined)
  s.hold.begin(0)
  for(let i=0;i<6;i++){
    const map=new T.DataTexture(new Uint8Array(4),1,1)
    map.needsUpdate=true
    s.mesh('tower '+i,new T.MeshBasicMaterial({map}))
  }
  s.frame()
  assert.equal(s.uploaded.length,4)
  assert.deepEqual(s.orders.map(order=>order.shapes.length),[4],'one order for all four')
  s.frame();s.frame()
  assert.equal(s.uploaded.length,4,'nothing goes out while shaders are being built')
  s.orders[0].done=true
  s.frame();s.frame()
  assert.deepEqual([s.uploaded.length,s.orders.length],[6,2])
  s.orders[1].done=true
  s.frame()
  assert.equal(s.frame().length,6)
})

test('the ground gets its shader before what is nearer',()=>{
  const s=setup(()=>false,()=>false,()=>undefined)
  for(let i=0;i<5;i++)s.mesh('clock '+i)
  s.mesh('ground').position.z=50
  s.scene.updateMatrixWorld()
  s.hold.begin(0)
  s.frame()
  assert.equal(s.orders[0].shapes[0].name,'ground')
})

/** Ground with two pictures that take a frame each to send. */
function groundThatLeaves(s:ReturnType<typeof setup>){
  const send=s.display.initTexture
  s.display.initTexture=map=>{
    s.wait(40)
    send(map)
  }
  const map=()=>{
    const one=new T.DataTexture(new Uint8Array(4),1,1)
    one.needsUpdate=true
    return one
  }
  function ground(name:string){
    const pictures=[map(),map()]
    return {pictures,o:s.mesh(name,new T.MeshLambertMaterial({map:pictures[0],emissiveMap:pictures[1]}))}
  }
  function leave({o,pictures}:ReturnType<typeof ground>){
    o.removeFromParent()
    for(const one of pictures)s.versions.delete(one)
  }
  return {ground,leave}
}

test('a shape that leaves while it is made ready is not sent any more',()=>{
  const s=setup(),{ground,leave}=groundThatLeaves(s)
  s.hold.begin(0)
  const field=ground('field')
  s.frame()
  assert.equal(s.uploaded.length,1,'halfway')
  leave(field)
  s.frame();s.frame()
  assert.equal(s.uploaded.length,1)
  assert.equal(s.hold.busy,false,'nothing waits for it')
})

test('a shape that leaves behind the loading cover is not sent any more',async()=>{
  const s=setup(),{ground,leave}=groundThatLeaves(s),fields=Array.from({length:6},(_,i)=>ground('field '+i))
  const ready=s.hold.gather(100)
  const [last]=fields.filter(field=>!s.uploaded.includes(field.pictures[0]))
  // The picture went to the card with another shape, and the ground left before its own turn.
  s.display.initTexture(last.pictures[0])
  const sent=s.uploaded.length
  leave(last)
  for(const order of s.orders)order.done=true
  await new Promise(resolve=>setTimeout(resolve,20))
  for(const order of s.orders)order.done=true
  await ready
  assert.ok(s.uploaded.length>sent,'the others go on')
  assert.ok(!s.uploaded.slice(sent).some(map=>last.pictures.some(one=>one===map)))
})

test('shadersOnly gather compiles each shader once without uploading every tile picture',async()=>{
  const s=setup()
  const sharedNode={}
  const maps=Array.from({length:5},(_,i)=>{
    const map=new T.DataTexture(new Uint8Array(4),1,1)
    map.needsUpdate=true
    const mat=Object.assign(new T.MeshLambertMaterial({map}),{colorNode:sharedNode})
    const o=s.mesh('tile '+i,mat)
    o.position.x=10*(i+1)
    o.updateMatrixWorld()
    return map
  })
  const ready=s.hold.gather(0,()=>true,4000,'shaders')
  await new Promise(resolve=>setTimeout(resolve,10))
  for(const order of s.orders)order.done=true
  await ready
  assert.equal(s.orders.length,1,'only one representative compiled for the shared shader')
  assert.deepEqual(s.uploaded,[maps[0]],'only the nearest tile picture was uploaded')
})

test('a whole first picture can show while the last off-camera batch finishes',async()=>{
  const s=setup(undefined,undefined,()=>undefined)
  const street=s.mesh('street'),house=s.mesh('house')
  house.visible=false
  assert.deepEqual(s.frame(),['street'])
  house.visible=true
  await s.hold.gather(50,o=>o===street,4000,'follow')
  assert.deepEqual(s.orders.map(order=>order.shapes),[[house]])
  s.hold.begin(0)
  assert.deepEqual(s.frame(),['street'])
  assert.equal(s.display.missed,1)
  s.orders[0].done=true
  s.frame()
  assert.deepEqual(s.frame(),['street','house'])
  assert.equal(s.orders.length,1)
})

test('a sign that waits to be painted does not keep back what stands behind it, and is not overtaken by other signs',()=>{
  const {document,matchMedia}=globalThis
  // Only a page has painted pictures with a size.
  Object.assign(globalThis,{document:{createElement:()=>({width:0,height:0,getContext:()=>({})})},matchMedia:()=>({matches:false})})
  try{
    const s=setup(()=>false,()=>false,()=>undefined)
    let room=false
    const signs=new Set<T.Texture>(),sign=(name:string,z:number)=>{
      const map=drawnPicture(1024,512,()=>{})
      signs.add(map)
      s.mesh(name,new T.MeshBasicMaterial({map})).position.z=z
      return map
    }
    const first=sign('large sign',-5)
    sign('next sign',-9)
    // Only the first one has to wait for room. The next one would fit, and take it again and again.
    Object.assign(s.display,{sending:{speed:0,bytes:()=>0,shape:()=>false,picture:()=>false,travelled(){},paint:(map:T.Texture)=>map===first&&!room}})
    for(let i=0;i<6;i++)s.mesh('house '+i).position.z=-200
    s.scene.updateMatrixWorld()
    s.hold.begin(0)
    const step=()=>{s.frame();for(const order of s.orders)order.done=true}
    for(let i=0;i<8;i++)step()
    assert.deepEqual(s.frame().sort(),Array.from({length:6},(_,i)=>'house '+i))
    assert.equal(s.uploaded.length,0)
    room=true
    for(let i=0;i<8;i++)step()
    assert.equal(s.uploaded[0],first)
    assert.equal(s.frame().length,8)
  }finally{Object.assign(globalThis,{document,matchMedia})}
})

test('a computer paints a large picture ahead instead of within a reflection or a far view',()=>{
  const {document,matchMedia}=globalThis
  Object.assign(globalThis,{document:{createElement:()=>({width:0,height:0,getContext:()=>({})})},matchMedia:()=>({matches:false})})
  try{
    let near=false
    const s=setup(()=>false,(_,easy)=>easy||near),sea=new T.PerspectiveCamera(),painted:string[]=[]
    MIRRORS.add(sea)
    const paint=(name:string)=>drawnPicture(1024,512,function*(){for(let i=0;i<3;i++){yield;s.wait(6);painted.push(name)}})
    const known=paint('known')
    s.mesh('platform',new T.MeshBasicMaterial({map:known}))
    s.versions.set(known,known.version)
    s.hold.begin(1)
    assert.deepEqual(s.frame(),['platform'])
    assert.deepEqual(s.frame(sea),['platform'],'a new eye sees all of its first picture')
    // Even what must not be missing beside the eye may be missing from a reflection.
    near=true
    s.mesh('floor',new T.MeshBasicMaterial({map:paint('floor')}))
    // The mirror of the water was away for a while, and the player drove on meanwhile.
    sea.position.x=500
    sea.updateMatrixWorld()
    assert.deepEqual([s.frame(sea),painted.length],[['platform'],1],'one part a frame')
    near=false
    assert.deepEqual(s.frame(),['platform'],'a far view waits as well, though the shader is known')
    for(let i=0;i<8;i++)s.frame()
    assert.deepEqual([s.frame(sea),s.uploaded.length,painted.length],[['platform','floor'],1,3])
  }finally{Object.assign(globalThis,{document,matchMedia})}
})

test('a sign that waited to be painted goes before nearer ones that came later',()=>{
  const {document,matchMedia}=globalThis
  Object.assign(globalThis,{document:{createElement:()=>({width:0,height:0,getContext:()=>({})})},matchMedia:()=>({matches:false})})
  try{
    const s=setup(()=>false,()=>false,()=>undefined)
    let room=false
    const sign=(name:string,z:number)=>{
      const map=drawnPicture(1024,512,()=>{})
      s.mesh(name,new T.MeshBasicMaterial({map})).position.z=z
      s.scene.updateMatrixWorld()
      return map
    }
    Object.assign(s.display,{sending:{speed:0,bytes:()=>0,shape:()=>false,picture:()=>false,travelled(){},paint:()=>!room}})
    const stop=sign('stop',-90)
    s.hold.begin(0)
    const step=()=>{s.frame();for(const order of s.orders)order.done=true}
    for(let i=0;i<3;i++)step()
    for(let i=0;i<6;i++){sign('nearer '+i,-80+i);step()}
    room=true
    for(let i=0;i<8;i++)step()
    assert.equal(s.uploaded[0],stop)
  }finally{Object.assign(globalThis,{document,matchMedia})}
})

test('a ride begins without what is hidden or tiny, and gets it afterwards, one shader at a time',async()=>{
  const s=setup(undefined,undefined,()=>undefined),kinds=[T.MeshBasicMaterial,T.MeshLambertMaterial,T.MeshPhongMaterial,T.MeshStandardMaterial]
  const [street,station,train,speck]=['street','station','train','speck'].map((name,i)=>s.mesh(name,new kinds[i]()))
  const twin=s.mesh('twin',new T.MeshBasicMaterial())
  for(const [o,z] of [[street,-5],[station,-90],[train,-60],[speck,-300],[twin,-80]] as const){o.position.z=z;o.updateMatrixWorld()}
  const keep=s.hold.sift(new Map([[street,9000],[station,0],[train,0],[speck,20],[twin,0]]))
  assert.deepEqual([street,station,train,speck,twin].map(keep),[true,false,false,false,true],'what shares a shader costs nothing')
  assert.deepEqual(s.frame(),['street','twin'],'also before the ride')
  s.hold.begin(0)
  const came:string[]=[]
  for(let i=0;i<200;i++){
    s.frame()
    const open=s.orders.filter(order=>!order.done)
    assert.ok(open.length<=1&&open.every(order=>order.shapes.length===1),'one at a time')
    for(const order of open){came.push(order.shapes[0].name);order.done=true}
  }
  assert.deepEqual([...new Set(came)].slice(0,3),['speck','train','station'],'first what shows, then the nearest')
  assert.deepEqual(s.frame().sort(),['speck','station','street','train','twin'])
})

test('after a turn of the head, what fills most of the picture gets its shader first',async()=>{
  const s=setup(),points=new Map<T.Object3D,number>()
  let measured=0,gone=0
  const eyes={measure:()=>{measured++;return Promise.resolve(points)},dispose(){gone++}}
  const hold=createHold(s.display as unknown as Parameters<typeof createHold>[0],s.scene,s.camera,()=>false,()=>false,s.now,{standIn:()=>undefined,eyes})
  const street=s.mesh('street'),sign=s.mesh('sign',new T.MeshLambertMaterial()),pavilion=s.mesh('pavilion',new T.MeshPhongMaterial())
  hold.sift(new Map([[street,9000],[sign,0],[pavilion,0]]))
  s.frame()
  points.set(street,0).set(sign,50).set(pavilion,4000)
  hold.begin(0)
  s.camera.rotation.y=Math.PI
  s.camera.updateMatrixWorld()
  hold.touched()
  for(let i=0;i<20;i++)s.frame()
  assert.equal(measured,0,'not while the player turns')
  for(let i=0;i<20;i++){s.frame();await Promise.resolve()}
  assert.equal(measured,1)
  assert.deepEqual(s.orders.map(order=>order.shapes[0].name),['pavilion'])
  for(let i=0;i<9;i++){for(const order of s.orders)order.done=true;s.frame()}
  assert.deepEqual(s.orders.map(order=>order.shapes[0].name),['pavilion','sign'])
  assert.ok(gone>0,'nothing is kept for later')
})

test('after a turn of the head, what comes into view goes first',()=>{
  const s=setup(undefined,undefined,()=>undefined)
  const near=s.mesh('near',new T.MeshLambertMaterial()),far=s.mesh('far',new T.MeshPhongMaterial()),seen=s.mesh('street')
  near.position.z=-20;far.position.z=-200
  s.scene.updateMatrixWorld()
  s.hold.sift(new Map([[seen,9000],[near,0],[far,0]]))
  near.visible=false
  s.hold.begin(0)
  s.frame()
  s.camera.rotation.y=Math.PI
  s.camera.updateMatrixWorld()
  s.frame()
  assert.equal(s.hold.busy,true,'what was hidden may show now')
})

test('while a ride opens, nothing is built in the half second after a touch, but nobody turns for long before a gap',()=>{
  const s=setup(undefined,undefined,()=>undefined),street=s.mesh('street'),late=s.mesh('late',new T.MeshPhongMaterial())
  s.hold.sift(new Map([[street,9000],[late,20]]))
  s.frame()
  s.hold.begin(0)
  s.hold.touched()
  for(let i=0;i<20;i++)s.frame()
  assert.equal(s.orders.length,0)
  for(let i=0;i<20;i++)s.frame()
  assert.equal(s.orders.length,1)
  s.orders[0].done=true
  s.frame();s.frame()
  const other=setup(undefined,undefined,()=>undefined),place=other.mesh('street'),gap=other.mesh('late',new T.MeshPhongMaterial())
  other.hold.sift(new Map([[place,9000],[gap,20]]))
  other.frame()
  other.hold.begin(0)
  let pictures=0
  for(;!other.orders.length&&pictures<500;pictures++){other.hold.touched();other.frame()}
  assert.ok(pictures>80&&pictures<110,String(pictures))
})

test('a driving tram builds what shows of what the first picture left out, and the rest where it stops',async()=>{
  const s=setup(),points=new Map<T.Object3D,number>(),sending={speed:9,bytes:()=>0,shape:()=>false,picture:()=>false,paint:()=>false,travelled(){}}
  Object.assign(s.display,{sending})
  const eyes={measure:()=>Promise.resolve(points),dispose(){}}
  const hold=createHold(s.display as unknown as Parameters<typeof createHold>[0],s.scene,s.camera,()=>false,()=>false,s.now,{standIn:()=>undefined,eyes})
  const street=s.mesh('street'),yard=s.mesh('yard',new T.MeshLambertMaterial()),church=s.mesh('church',new T.MeshPhongMaterial()),tower=s.mesh('tower',new T.MeshStandardMaterial())
  for(const o of [yard,church,tower])o.position.z=-300
  s.scene.updateMatrixWorld()
  hold.sift(new Map([[street,9000],[yard,0],[church,0],[tower,0]]))
  s.frame()
  hold.begin(0)
  points.set(street,9000).set(yard,0).set(church,0).set(tower,0)
  // What was built unseen is ordered once more when it is drawn, and is there at once.
  const names=()=>[...new Set(s.orders.map(order=>order.shapes[0].name))]
  const drive=async(frames:number,speed:number)=>{
    for(let i=0;i<frames;i++){
      for(const order of s.orders)order.done=true
      s.camera.position.z-=speed/60
      s.camera.updateMatrixWorld()
      s.frame()
      await Promise.resolve();await Promise.resolve();await Promise.resolve()
    }
  }
  await drive(400,9)
  assert.deepEqual(names(),[],'all of it is still behind houses')
  points.set(church,2500)
  await drive(200,9)
  assert.deepEqual(names(),['church'])
  sending.speed=0
  await drive(40,0)
  assert.equal(names().length,2,'not one after another')
  await drive(150,0)
  assert.deepEqual(names().sort(),['church','tower','yard'])
})

test('what another tram hides at the start is there before it leaves, and a standing tram looks again',async()=>{
  const s=setup(),points=new Map<T.Object3D,number>(),looks:(boolean|undefined)[]=[]
  const eyes={measure:(through?:boolean)=>{looks.push(through);return Promise.resolve(points)},dispose(){}}
  const hold=createHold(s.display as unknown as Parameters<typeof createHold>[0],s.scene,s.camera,()=>false,()=>false,s.now,{standIn:()=>undefined,eyes})
  const tram=s.mesh('tram'),signs=s.mesh('signs',new T.MeshLambertMaterial()),paving=s.mesh('paving',new T.MeshPhongMaterial())
  const yards=Array.from({length:4},(_,i)=>s.mesh('yard '+i,Object.assign(new T.MeshStandardMaterial(),{customProgramCacheKey:()=>'yard '+i})))
  for(const yard of yards)yard.position.z=-300
  s.scene.updateMatrixWorld()
  hold.sift(new Map([tram,signs,paving,...yards].map(o=>[o,o===tram?9000:0])))
  s.frame()
  hold.begin(0)
  points.set(tram,9000).set(signs,300).set(paving,3000)
  for(const yard of yards)points.set(yard,0)
  const names=()=>[...new Set(s.orders.map(order=>order.shapes[0].name))]
  const stand=async(frames:number)=>{
    for(let i=0;i<frames;i++){
      for(const order of s.orders)order.done=true
      s.frame()
      await Promise.resolve();await Promise.resolve();await Promise.resolve()
    }
  }
  await stand(20)
  assert.deepEqual(looks,[true])
  assert.deepEqual(names().slice(0,2),['paving','signs'],'at once, and not one in a second')
  // A lorry drives off.
  points.set(yards[3],5000)
  await stand(125)
  assert.equal(looks.length,2)
  assert.ok(names().includes('yard 3'))
})

test('at a stop, what is hidden close by is built before the tram sets off, and what is hidden far away takes its time',async()=>{
  const s=setup(),points=new Map<T.Object3D,number>()
  const eyes={measure:()=>Promise.resolve(points),dispose(){}}
  const hold=createHold(s.display as unknown as Parameters<typeof createHold>[0],s.scene,s.camera,()=>false,()=>false,s.now,{standIn:()=>undefined,eyes})
  const kind=(name:string)=>Object.assign(new T.MeshStandardMaterial(),{customProgramCacheKey:()=>name})
  const street=s.mesh('street'),paint=kind('paint'),far=s.mesh('crossing far away',paint),beside=s.mesh('crossing beside the stop',paint),bench=s.mesh('bench',kind('bench'))
  const halls=[1,2,3].map(i=>s.mesh('hall '+i,kind('hall '+i)))
  for(const o of [far,...halls])o.position.z=-200
  beside.position.z=bench.position.z=12
  s.scene.updateMatrixWorld()
  for(const o of [far,beside,bench,...halls])points.set(o,0)
  points.set(street,9000)
  hold.sift(points)
  s.frame()
  hold.begin(0)
  const kinds=()=>new Set(s.orders.map(order=>((order.shapes[0] as T.Mesh).material as T.Material).customProgramCacheKey()))
  for(let i=0;i<40;i++){
    for(const order of s.orders)order.done=true
    s.frame()
    await Promise.resolve();await Promise.resolve();await Promise.resolve()
  }
  assert.ok(kinds().has('paint')&&kinds().has('bench'),[...kinds()].join())
  assert.ok(kinds().size<=3)
})

test('a mirror never makes a picture wait, not even where its eye has jumped',()=>{
  const s=setup(()=>false,()=>true),patient:unknown[]=[],draw=s.display.renderObject
  s.display.renderObject=(...args)=>{patient.push(s.display.patient);draw(...args)}
  s.hold.begin(0)
  s.mesh('ground')
  s.frame()
  s.display.patient='all'
  s.camera.position.x+=50
  s.camera.updateMatrixWorld()
  s.frame()
  s.frame()
  assert.deepEqual(patient,[false,'all','all'])
  assert.equal(s.display.patient,'all','it belongs to whoever draws the mirror')
})
