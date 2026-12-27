import assert from 'node:assert/strict'
import {CanvasTexture,Group} from 'three'
import {test} from 'node:test'
import {Batch,type Point,type Station} from '../web/stations/parts/platforms/frame.js'
import {uploads,withStationCanvas} from './fixtures/metro-geometry.mjs'
import {batchArtwork,paint,paintNow,polished,signPanels,signs} from '../web/stations/parts/platforms/finishes.js'
import {hallMaterials} from '../web/stations/metro/kamppi/materials.js'
import {printSigns} from '../web/stations/metro/tapiola/boards.js'
import {arrivalBoards} from '../web/stations/parts/platforms/wayfinding.js'

test('opposite island approaches have legible, correctly sided service boards',()=>{
  const diagram=9
  for(const forward of [1,-1] as const){
    const z=forward===1?-7.37:-6.12
    const seen:number[]=[]
    arrivalBoards(new Batch(p=>p),(a:Point,b:Point,h,row)=>{
      assert.ok((b[2]-a[2])*forward>3,'reversed lettering')
      assert.ok(a[1]>2.4&&h>.5,'clearance or legibility')
      // +z serves eastbound, irrespective of the incoming walking bearing.
      const offset=(a[2]+b[2])/2-z
      assert.equal(row,offset>0?diagram-2:diagram-1)
      seen.push(row)
    },diagram,20,z,forward)
    assert.deepEqual(seen.sort(),[diagram-2,diagram-1])
  }
})

for(const coarse of [true,false])test(`static artwork paints once at full size on first draw (coarse ${coarse})`,t=>{
  const before=Object.getOwnPropertyDescriptor(globalThis,'matchMedia')
  Object.defineProperty(globalThis,'matchMedia',{configurable:true,value:()=>({matches:coarse})})
  t.after(()=>{
    if(before)Object.defineProperty(globalThis,'matchMedia',before)
    else Reflect.deleteProperty(globalThis,'matchMedia')
  })
  withStationCanvas(()=>{
    const group=new Group(),draws:string[]=[],upload=uploads()
    const map=batchArtwork(1024,3072,()=>{draws.push('shared')})
    const version=map.version
    const release=[0,1].map(x=>{
      const batch=new Batch(p=>p,map)
      batch.box(x,0,0,1,1,1,0xffffff)
      return batch.finish(group)
    })
    const late=paint(64,64,()=>draws.push('late')),composite=paintNow(64,64,()=>draws.push('composite'))
    assert.deepEqual(draws,['composite'])
    for(const mesh of group.children.slice().reverse()){
      upload(mesh)
      assert.deepEqual(draws,['composite','shared'])
      assert.equal(map.version,version,'nothing asks for a second upload')
      assert.equal(map.image.width,1024)
      assert.equal(map.image.height,3072)
    }
    for(const free of release)free()
    map.dispose()
    composite.dispose()
    late.dispose()
  })
})

test('Kamppi ceiling samples finished terrazzo even when the floor is out of view',t=>{
  const before=Object.getOwnPropertyDescriptor(globalThis,'matchMedia')
  Object.defineProperty(globalThis,'matchMedia',{configurable:true,value:()=>({matches:true})})
  t.after(()=>{
    if(before)Object.defineProperty(globalThis,'matchMedia',before)
    else Reflect.deleteProperty(globalThis,'matchMedia')
  })
  let stones=0,samples=0
  withStationCanvas(()=>{
    const group=new Group(),hall=hallMaterials(p=>p,'terminal'),upload=uploads()
    hall.floor.box(0,0,0,1,1,1,0xffffff)
    hall.ceiling.box(0,4,0,1,1,1,0xffffff)
    const dispose=hall.finish(group)
    const [floor,ceiling]=group.children
    assert.equal(stones,0)
    upload(ceiling)
    assert.ok(samples>0)
    upload(floor)
    assert.equal(stones,1)
    dispose()
  },{putImageData(){stones++},drawImage(){assert.equal(stones,1);samples++}})
})

test('Tapiola glass can draw before the signs without uploading a blank reflection',t=>{
  const before=Object.getOwnPropertyDescriptor(globalThis,'matchMedia')
  Object.defineProperty(globalThis,'matchMedia',{configurable:true,value:()=>({matches:true})})
  t.after(()=>{
    if(before)Object.defineProperty(globalThis,'matchMedia',before)
    else Reflect.deleteProperty(globalThis,'matchMedia')
  })
  let words=0
  withStationCanvas(()=>{
    const group=new Group(),upload=uploads(),labels=printSigns(),version=labels.version
    const face=new Batch(p=>p,labels)
    face.box(0,0,0,1,1,1,0xffffff)
    const releaseFace=face.finish(group)
    const glass=batchArtwork(64,64,()=>{}),pane=new Batch(p=>p,glass)
    pane.box(0,0,0,1,1,1,0xffffff)
    const releaseGlass=polished(pane,group,[1,0],({plain})=>plain)
    assert.equal(words,0)
    const [sign,mirror]=group.children
    upload(mirror)
    assert.equal(words,0)
    upload(sign)
    assert.ok(words>0)
    assert.equal(glass.image.width,64)
    assert.ok(labels instanceof CanvasTexture)
    assert.equal(labels.image.width,1024)
    assert.equal(labels.image.height,5440)
    const printed=words
    upload(sign)
    assert.equal(words,printed)
    assert.equal(labels.version,version)
    releaseFace()
    releaseGlass()
    labels.dispose()
    glass.dispose()
  },{fillText(){words++}})
})

test('touch startup paints each sign atlas once, on its first visible frame',t=>{
  const before=Object.getOwnPropertyDescriptor(globalThis,'matchMedia')
  Object.defineProperty(globalThis,'matchMedia',{configurable:true,value:()=>({matches:true})})
  t.after(()=>{
    if(before)Object.defineProperty(globalThis,'matchMedia',before)
    else Reflect.deleteProperty(globalThis,'matchMedia')
  })
  withStationCanvas(()=>{
    const group=new Group(),sizes:number[]=[],upload=uploads()
    const boards=signPanels<string>((_,__,h)=>sizes.push(h))
    boards.face([0,0,0],[4,0,0],.5,'lift')
    const dispose=boards.finish(group)
    assert.deepEqual(sizes,[])
    const mesh=group.children[0]
    upload(mesh)
    assert.deepEqual(sizes,[128])
    upload(mesh)
    assert.deepEqual(sizes,[128])
    dispose()
  })
})

test('the same sign keeps its proportions on narrow, wide and curved panels',()=>{
  const sizes:number[]=[]
  const panels=signPanels<string>((_,__,h)=>sizes.push(h))
  panels.face([0,0,0],[1,0,0],.5,'lift')
  panels.face([0,0,4],[4,0,4],.5,'lift')
  panels.strip([[0,0,0],[1,0,0],[1,0,1]],.5,'lift')
  withStationCanvas(()=>panels.finish(new Group(),([x,y,z])=>[x*2,y,z]))()
  assert.deepEqual(sizes,[256,64,171])
})

function platformLabels(station:Station,side:number,at:number,exit:number){
  const printed:{name:string;x:number;y:number}[]=[]
  const arrows:{x:number;y:number;dx:number}[]=[]
  let x=0,y=0,start=0
  const escalators:number[]=[]
  withStationCanvas(()=>{
    const boards=signs(station,[station])
    boards.face([0,0,0],[6,0,0],.6,boards.ribbon(side,at,exit))
    return boards.finish(new Group())
  },{
    fillText:(name,x,y)=>printed.push({name,x,y}),
    measureText:name=>({width:17*name.length} as TextMetrics),
    translate(u,v){x=u;y=v},
    moveTo(u){start=u},
    arc(u,v,r){if(u===38&&v===20&&r===7)escalators.push(x)},
    lineTo(u){if(Math.abs(u-start)>50)arrows.push({x,y,dx:u-start})},
  })()
  return {printed,arrows,escalators}
}

test('Niittykumpu directs A and C passengers to the southwest escalators and northeast lifts',()=>{
  const station:Station={id:'2000105',fi:'Niittykumpu',sv:'Ängskulla',entrances:[],platform:[]}
  for(const side of [-1,1]){
    const {printed,escalators}=platformLabels(station,side,42,0)
    assert.deepEqual(printed.filter(w=>w.name.startsWith('Ulos')).map(w=>w.name),['Ulos A, C','Ulos A, C'])
    assert.equal(escalators.length,1)
    assert.ok(side*(escalators[0]-512)>0)
  }
})

test('Aalto exit boards point at the same two streets from opposite walls',()=>{
  const station:Station={id:'2000102',fi:'Aalto-yliopisto',sv:'Aalto-universitetet',entrances:[],platform:[]}
  for(const side of [-1,1]){
    const {printed:board,arrows:pointers}=platformLabels(station,side,42,4)
    const position=(text:string)=>board.find(w=>w.name===text)!.x
    assert.ok(position('Aalto-yliopisto')<position('Aalto-universitetet'))
    assert.ok(position('Aalto-universitetet')<position('Aalto University'))
    for(const text of ['Tietotie','Datavägen','Ulos B'])assert.ok(side*(position(text)-512)>0)
    for(const text of ['Otaniementie','Otnäsvägen','Ulos A'])assert.ok(side*(position(text)-512)<0)
    assert.ok(pointers.some(a=>a.x<50&&a.dx<0))
    assert.ok(pointers.some(a=>a.x>970&&a.dx>0))
  }
})

test('Hakaniemi A and B have different street names but share the north landing',()=>{
  const station:Station={id:'1000105',fi:'Hakaniemi',sv:'Hagnäs',entrances:[],platform:[]}
  for(const side of [1,-1])for(const x of [22,90]){
    const {printed,arrows}=platformLabels(station,side,x,83)
    for(const name of ['Toinen linja','Andra linjen','Ulos A','Porthaninkatu','Porthansgatan','Ulos B'])
      assert.ok(printed.some(w=>w.name===name),name)
    const direction=x<83?-side:side
    for(const half of [0,1])assert.ok(arrows.some(a=>Math.floor(a.x/512)===half&&a.dx*direction>0))
  }
})

test('signs on a platform and on the street above it have sheets of their own',t=>{
  const before=Object.getOwnPropertyDescriptor(globalThis,'matchMedia')
  Object.defineProperty(globalThis,'matchMedia',{configurable:true,value:()=>({matches:true})})
  t.after(()=>{
    if(before)Object.defineProperty(globalThis,'matchMedia',before)
    else Reflect.deleteProperty(globalThis,'matchMedia')
  })
  withStationCanvas(()=>{
    const drawn:string[]=[],upload=uploads(),group=new Group()
    const signs=signPanels<string>((_,plate)=>{drawn.push(plate)})
    for(const [plate,y] of [['street',12],['platform',0],['both',12],['both',.5]] as const)signs.face([0,y,0],[4,y,0],.5,plate)
    const free=signs.finish(group)
    assert.equal(group.children.length,2)
    upload(group.children[0])
    assert.deepEqual(drawn.sort(),['both','platform'])
    drawn.length=0
    upload(group.children[1])
    assert.deepEqual(drawn.sort(),['both','street'])
    free()
  })
})
