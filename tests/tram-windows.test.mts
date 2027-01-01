import assert from 'node:assert/strict'
import test from 'node:test'
import {DataUtils,Group,HemisphereLight,Mesh,MeshBasicMaterial,PerspectiveCamera,Raycaster,Scene,Vector3,type BufferGeometry,type Material,type Object3D} from 'three'
import {float,vec2,vec3,vec4} from 'three/tsl'
import {valueOf} from './tsl-value.mjs'
import {sidePane} from '../web/vehicles/saloon/beams.js'
import {leaving,patch,sheet} from '../web/vehicles/saloon/sunlight.js'
import {createTram} from '../web/vehicles/artic/index.js'
import {createX34} from '../web/vehicles/x34/index.js'
import {createValmet} from '../web/vehicles/valmet/index.js'
import {createTram as createSparakoff} from '../web/vehicles/sparakoff/index.js'
import {createTrain,trainTypes} from '../web/vehicles/commuter/index.js'
import {saloon as trainSaloon} from '../web/vehicles/commuter/saloon.js'
import {SALOON} from '../web/vehicles/commuter/finish.js'
import {createMetroTrain} from '../web/vehicles/m300/index.js'
import {bePage,createCard} from './fixtures/gpu-card.mjs'
import {PANE,WINDSCREEN} from '../web/vehicles/saloon/glass.js'

const noop=()=>{}
Object.defineProperty(globalThis,'document',{configurable:true,writable:true,value:{
  createElement:()=>({getContext:()=>new Proxy({createLinearGradient:()=>({addColorStop:noop}),createRadialGradient:()=>({addColorStop:noop})},{
    get:(target,key)=>Reflect.get(target,key)??noop,
  })}),
}})

const meshes=(root:Object3D)=>{
  const out:Mesh<BufferGeometry,Material>[]=[]
  root.traverse(o=>{if(o instanceof Mesh)out.push(o)})
  return out
}
const codes=(root:Object3D)=>meshes(root).flatMap(m=>Array.from(m.geometry.attributes.surfaceId?.array??[]))
/** The shaders that the game builds to draw this at night. */
async function shadersOf(root:Object3D){
  const page=globalThis.document
  bePage()
  const card=createCard(),sent:string[]=[]
  card.plug()
  const {WebGPURenderer}=await import('three/webgpu'),display=new WebGPURenderer({canvas:card.canvas})
  await display.init()
  const {device}=display.backend as unknown as {device:{createShaderModule(from:{code:string}):object}},make=device.createShaderModule
  device.createShaderModule=from=>{sent.push(from.code);return make.call(device,from)}
  const scene=new Scene(),eye=new PerspectiveCamera(60,1,.1,500)
  eye.position.set(20,2,0)
  eye.lookAt(0,2,0)
  scene.add(root,new HemisphereLight())
  display.render(scene,eye)
  display.dispose()
  globalThis.document=page
  return sent.filter(code=>code.includes('@fragment'))
}
// The dark tone of the seats below their headrests is in no other shader of a tram.
const hasSaloon=(code:string)=>/vec3<f32>\( 0\.1, 0\.12, 0\.14 \)/.test(code)
const trams={
  x54:(detail:'low'|'high')=>createTram({detail}),
  x34:(detail:'low'|'high')=>createX34({detail,number:410}),
  valmet:(detail:'low'|'high')=>createValmet({detail,number:80}),
}

for(const [name,make] of Object.entries(trams))test(`${name} lights the leading lenses at night in both directions`,()=>{
  const tram=make('high')
  try{
    const lens=(name:string)=>{
      const m=meshes(tram.group).find(o=>o.name===name)?.material
      assert.ok(m instanceof MeshBasicMaterial)
      return m.color
    }
    const front=lens('head'),back=lens('tail')
    tram.update({night:0})
    const day=front.g
    tram.update({night:1})
    assert.ok(front.g>day&&back.r>back.g)
    const bright=front.clone()
    tram.update({night:1,reverse:true})
    assert.ok(back.equals(bright)&&front.r>front.g)
  }finally{tram.dispose()}
})

for(const [name,make] of Object.entries(trams))test(`the light ${name} shows a lit saloon in its windows, at no extra draw`,async()=>{
  const near=make('high'),light=make('low')
  try{
    const ids=codes(light.group)
    assert.ok(ids.includes(WINDSCREEN),'the cab has its own glazing without a row of seats')
    assert.ok(ids.includes(PANE),'the saloon has seats')
    const panes=ids.filter(c=>c===PANE||c===WINDSCREEN).length
    assert.ok(panes>=100,`${panes} corners of glass`)
    assert.equal(codes(near.group).filter(c=>c===PANE||c===WINDSCREEN).length,0,'real glass is see-through')
    // The panes stay in the paint, so the light model has no mesh of glass.
    assert.equal(meshes(light.group).filter(m=>m.name==='glass').length,0)
    const paintOf=(root:Object3D)=>meshes(root).find(m=>m.name==='paint')!.material
    // The lamps come on with the night, by the same value as those of the near model.
    light.update({night:1})
    near.update({night:1})
    const [ours,theirs]=[light,near].map(car=>Reflect.get(paintOf(car.group),'coat') as {daylight:{value:number}})
    assert.ok(ours.daylight.value<.1)
    assert.equal(ours.daylight.value,theirs.daylight.value)
    assert.equal((await shadersOf(light.group)).filter(hasSaloon).length,1,'one shader draws all panes')
    // One program serves both models, so none is compiled when a tram comes near.
    assert.equal(paintOf(light.group).customProgramCacheKey(),paintOf(near.group).customProgramCacheKey())
  }finally{
    near.dispose()
    light.dispose()
  }
})

test('the light pub tram shows its lamps too',async()=>{
  const car=createSparakoff({detail:'low'})
  const glass=meshes(car.group).find(m=>m.name==='glass')?.material
  assert.ok(glass)
  car.update({night:1})
  assert.equal((await shadersOf(car.group)).filter(hasSaloon).length,1)
  car.dispose()
})

for(const stock of ['sm2','sm4','sm5','sm7'] as const)for(const detail of [0,1])test(`the door windows of the ${stock} are lit like those beside them, detail ${detail}`,()=>{
  const train=createTrain({stock,detail})
  const glazed=meshes(train.group).filter(m=>Array.from(m.geometry.attributes.finishId?.array??[]).includes(SALOON))
  // The body has the windows of the saloon, and the leaves of the doors those of the doors.
  assert.ok(glazed.length>1,`${glazed.length} parts with lit windows`)
  train.dispose()
})

test('sun crosses the opening between the sill, lintel and window posts of each tram',()=>{
  const artic=vec3(1.62,1.17,2.37),valmet=vec3(2.06,1.82,2.94)
  const admits=(height:number,z:number,room=artic)=>valueOf(sidePane(vec2(height,z),room))[0]
  assert.equal(admits(1.45,0),1)
  assert.equal(admits(1.45,0,valmet),0)
  assert.equal(admits(2.7,0),0)
  assert.equal(admits(2.7,0,valmet),1)
  assert.equal(admits(2,.77),0)
  assert.equal(admits(2,-.77),0)
})

const sheltered:Record<string,(detail:'low'|'high')=>{group:Object3D;dispose():void}>={...trams,sparakoff:()=>createSparakoff({detail:'high'}),...Object.fromEntries((['sm2','sm4','sm5','sm7'] as const).map(stock=>[stock,()=>{
  const {room,trim,leaf}=trainTypes[stock],group=new Group(),sections=room.lengths.map(()=>({group:new Group()}))
  group.add(...sections.map(s=>s.group))
  return {group,dispose:trainSaloon(sections,room,trim,leaf).dispose}
}])),...Object.fromEntries((['M100','M200','M300'] as const).map(stock=>[stock,()=>createMetroTrain({stock})]))}
for(const [name,make] of Object.entries(sheltered))test(`the sun reaches the floor of the ${name} through its windows and nothing above them`,()=>{
  const car=make('high'),numbers=sheet.image.data as Uint16Array,wide=sheet.image.width
  const plans=new Set<number>()
  car.group.traverse(body=>{
    const plan:unknown=body.userData.sunPlan
    if(!(plan instanceof Vector3)||plans.has(plan.x))return
    const {x:line,y:half}=plan,windows=new Map<string,number[]>()
    plans.add(line)
    const windowAt=(side:number,z:number)=>{
      const i=Math.min(wide-1,Math.max(0,Math.floor(z*10)+wide/2)),at=((line+Number(side>0))*wide+i)*4,middle=(i+.5-wide/2)/10
      const [a,b,base,top]=[...numbers.slice(at,at+4)].map(DataUtils.fromHalfFloat)
      return [a+middle,b+middle,base,top] as const
    }
    const share=(x:number,y:number,z:number,way:Vector3)=>{
      const at=leaving(vec3(x,y,z),vec3(...way.toArray()),float(half)),[along]=valueOf(at)
      return valueOf(patch(at,vec4(...windowAt(Math.sign(way.x),along)),float(0)))[0]
    }
    for(const side of [-1,1])for(let z=-13;z<13;z+=.31){
      const w=windowAt(side,z)
      if(w[1]>w[0])windows.set([side,...w.map(v=>v.toFixed(1))].join(),[side,...w])
    }
    assert.ok(windows.size>2,`${windows.size} windows`)
    const roof=Math.max(...[...windows.values()].map(w=>w[4]))
    for(const [n,[side,left,right,base,top]] of [...windows.values()].entries()){
      const way=new Vector3(side,[.12,.42,.9][n%3],[-.6,0,.4][n%3]).normalize(),z=(left+right)/2
      // A place inside the car in line with the middle of the window and the sun.
      const under=new Vector3(side*half,(base+top)/2,z).addScaledVector(way,-1.1)
      assert.ok(share(under.x,under.y,under.z,way)>.99,`the window at ${z.toFixed(2)} m lets no sun in`)
      for(const [x,up] of [[-1,.03],[0,.2],[.9,.5]])assert.equal(share(x*side,roof+up,z,way),0,`sun ${up} m above the windows`)
      assert.equal(share(side*(half-.05),base-.15,z,way),0,'sun on the wall below a window')
    }
  })
  assert.ok(plans.size)
  car.dispose()
})

for(const name of [...Object.keys(trams),'M100','M200','M300'])test(`the sun comes in where the glass of the ${name} is`,()=>{
  const car=sheltered[name]('high'),numbers=sheet.image.data as Uint16Array,wide=sheet.image.width,seen=new Set<string>()
  car.group.updateMatrixWorld(true)
  car.group.traverse(body=>{
    const plan:unknown=body.userData.sunPlan
    if(!(plan instanceof Vector3))return
    const panes=meshes(body).filter(m=>m.name==='glass')
    for(const side of [0,1])for(let i=0;i<wide;i++){
      const middle=(i+.5-wide/2)/10,at=((plan.x+side)*wide+i)*4,[a,b,base,top]=[...numbers.slice(at,at+4)].map(DataUtils.fromHalfFloat)
      const key=[plan.x,side,(a+middle).toFixed(1),(b+middle).toFixed(1)].join()
      if(b<=a||seen.has(key))continue
      seen.add(key)
      for(const z of [a+.04,b-.04]){
        const from=body.localToWorld(new Vector3(0,(base+top)/2+.02,middle+z)),to=new Vector3(side?1:-1,0,0).transformDirection(body.matrixWorld)
        assert.ok(new Raycaster(from,to,.8,1.7).intersectObjects(panes,false).length,`no glass at ${(middle+z).toFixed(2)} m on side ${side}`)
      }
    }
  })
  assert.ok(seen.size>10,`${seen.size} windows`)
  car.dispose()
})

test('passenger profiles use the real rows and leave the X54 doorways empty',async()=>{
  // The actual scene entry must supply the painter even if models already exist.
  await import('../web/scene/stage.js')
  const {profiles,ROW,WIDTH,CELL}=await import('../web/vehicles/saloon/portraits.js')
  const {sectionLayout,lengths}=await import('../web/vehicles/saloon/layout.js')
  const tram=trams.x54('low')
  const lines:number[]=[]
  tram.group.traverse(o=>{if(typeof o.userData.seating==='number')lines.push(o.userData.seating)})
  assert.equal(lines.length,lengths.length)
  const data=profiles.image.data!
  for(const [section,line] of lines.entries())for(const side of [-1,1]){
    const {rows,openings}=sectionLayout(section,lengths.length-1,-lengths[section]/2,side,false)
    const at=(z:number)=>((line+Number(side>0))*WIDTH+Math.round(z*40)+WIDTH/2)*4
    for(const [z,facing] of rows){
      assert(data[at(z)+3]>0)
      assert.equal(data[at(z)+1],facing>0?255:0)
    }
    for(const {z} of openings)assert.equal(data[at(z)+3],0)
  }
  for(let col=0;col<WIDTH/CELL;col++){
    const top=(row:number)=>{
      for(let y=ROW-1;y>=0;y--)for(let x=0;x<CELL;x++){
        if(data[((row*ROW+y)*WIDTH+col*CELL+x)*4+3])return y
      }
      return 0
    }
    assert(top(0)>20&&top(1)>top(0)+20,'scene did not paint both poses for passenger '+col)
    // An edge that fills part of a point holds only that part, or heads have the outline of a staircase.
    const part=Array.from({length:CELL*ROW},(_,i)=>data[(Math.floor(i/CELL)*WIDTH+col*CELL+i%CELL)*4+3]).filter(a=>a>0&&a<255)
    assert(part.length>40,'passenger '+col+' has hard edges')
  }
  tram.dispose()
})

test('the yellow cap at the window and both eyes facing the cab have detail on Ultra',async()=>{
  const {startGraphics,initialLevel,levels}=await import('../web/render/levels.js')
  const {paintPassengers}=await import('../web/life/people/portraits.js')
  const {WIDTH,HEIGHT,CELL,ROW}=await import('../web/vehicles/saloon/portraits.js')
  const pixels=new Uint8Array(WIDTH*HEIGHT*4)
  const previous=levels.indexOf(initialLevel)
  try{
    if(!startGraphics(5).deep)return
    paintPassengers(pixels)
    // Compare the eyes with the cheek below them in the finished texture.
    const red=(column:number,row:number,x:number,y:number)=>pixels[((row*ROW+y)*WIDTH+column*CELL+x)*4]
    const eye=(column:number,row:number,x:number,y:number)=>{
      const iris=Math.min(red(column,row,x,y),red(column,row,x+1,y))
      const cheek=red(column,row,x,y-3)
      assert.ok(iris<.73*cheek&&cheek>40,`passenger ${column}, eye ${iris}, cheek ${cheek}`)
    }
    eye(1,0,19,46)
    eye(3,1,32,69)
    eye(3,1,37,69)
    eye(4,1,32,79)
    eye(4,1,37,79)
  }finally{startGraphics(previous)}
})

test('the two nearest passing Artics share one saloon per type on Ultra and close their windows again',async()=>{
  const {startGraphics,initialLevel,levels}=await import('../web/render/levels.js')
  const {PassingRooms}=await import('../web/scene/passing.js')
  const previous=levels.indexOf(initialLevel),root=new Group(),eye=new Vector3()
  const nearby=new PassingRooms(root)
  const cars=(['x54','x54','x34'] as const).map((stock,i)=>{
    const train={...trams[stock]('low'),stock}
    for(const {group} of train.sections)group.position.set(3+i*2,0,0)
    return {train,dist:(3+i*2)**2}
  })
  const original=meshes(cars[0].train.group).map(mesh=>({mesh,geometry:mesh.geometry}))
  try{
    startGraphics(4)
    nearby.update(cars,eye,0)
    assert.equal(root.children.length,0)
    if(!startGraphics(5).deep)return
    nearby.update(cars,eye,0)
    const room=root.getObjectByName('Passing saloon x54')
    assert.ok(room&&'count' in room&&room.count===2)
    assert.equal(root.children.length,1)
    const glass=cars[0].train.group.getObjectByName('Passing tram windows')
    assert.ok(glass instanceof Mesh&&glass.visible)
    assert.ok(glass.material.transparent&&!glass.material.depthWrite)
    assert.ok(original.some(({mesh,geometry})=>mesh.geometry!==geometry))
    assert.ok((await shadersOf(root)).length)
    nearby.update(cars.slice(0,1),eye.set(17,1.6,0),0)
    assert.equal(glass.material.through,.5)
    nearby.update(cars.slice(1),eye.set(0,1.6,0),1)
    assert.equal(room.count,1)
    assert.ok(root.getObjectByName('Passing saloon x34')?.visible)
    assert.equal(glass.visible,false)
    for(const {mesh,geometry} of original)assert.equal(mesh.geometry,geometry)
    nearby.update(cars,eye.set(5,1,50),0)
    assert.ok(root.children.every(o=>!o.visible))
  }finally{
    for(const {train} of cars)train.dispose()
    startGraphics(previous)
  }
})

test('the Valmet mirror shows the seated people in the first section and clears a vacated seat',async()=>{
  const {startGraphics,initialLevel,levels}=await import('../web/render/levels.js')
  const {seatedFace}=await import('../web/life/people/portraits.js')
  const {firstPassenger}=await import('../web/vehicles/saloon/layout.js')
  const {CELL,ROW}=await import('../web/vehicles/saloon/portraits.js')
  const previous=levels.indexOf(initialLevel)
  try{
    if(!startGraphics(5).deep)return
    const tram=createValmet({detail:'high',number:109}),first=firstPassenger(109)
    const mirror=tram.reflected
    assert.ok(mirror)
    const {data,width}=mirror.map.image
    assert.ok(data)
    const filled=()=>tram.seats.flatMap(({section},i)=>{
      if(section!==0)return []
      for(let y=0;y<ROW;y++){
        const at=((Math.floor(i/3)*ROW+y)*width+i%3*CELL)*4
        if(data.subarray(at,at+CELL*4).some(Boolean))return [i]
      }
      return []
    })
    mirror.show([{id:first-1},{id:first+18}],seatedFace)
    assert.deepEqual(filled(),[])
    const riders=[{id:first+4},{id:first+17}]
    mirror.show(riders,seatedFace)
    assert.deepEqual(filled(),[4,17])
    const version=mirror.map.version
    mirror.show(riders,seatedFace)
    assert.equal(mirror.map.version,version)
    mirror.show(riders.slice(1),seatedFace)
    assert.deepEqual(filled(),[17])
    mirror.show([],seatedFace)
    assert.deepEqual(filled(),[])
    tram.dispose()
  }finally{startGraphics(previous)}
})
