import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {BufferAttribute,BufferGeometry,InstancedMesh,Mesh,MeshBasicMaterial} from 'three'
import {createRata} from '../web/stations/rail/index.js'
import {shortCut} from '../web/stations/rail/airport.js'
import {initialLevel,levels,startGraphics} from '../web/render/levels.js'

assert.equal(createRata({}),null)
const data:unknown=process.argv.includes('--live')?JSON.parse(readFileSync(0,'utf8')):{
  lines:[{id:'w1',points:[[-420,6,-1300],[-425,6.12,-1350]]}],
  footbridge:[[-457,14.86,-1320],[-385,15.57,-1318]],
  points:[],islands:[],spans:[],portals:[]
}
const context={fillRect(){},fillText(){}}
Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>({getContext:()=>context})}})
const m=createRata({rata:data})
assert.ok(m)
assert.equal(m.surface(-422,-1319,6),null)
assert.equal(m.surface(-422,-1319,15)?.kind,'bridge')
assert.equal(m.surface(-422,-1300,15),null)
const ties=m.group.children.filter(o=>o instanceof InstancedMesh)
assert.ok(ties.length)
// Station halls add their own groups. Lights and empty holders carry no shape.
const shapes:Mesh[]=[]
m.group.traverse(o=>{if(o instanceof Mesh)shapes.push(o)})
assert.ok(shapes.length>=m.group.children.length-1)
for(const obj of shapes){
  const geometry:unknown=obj.geometry
  assert.ok(geometry instanceof BufferGeometry)
  const position:unknown=geometry.attributes.position
  assert.ok(position instanceof BufferAttribute&&position.array.every(Number.isFinite))
  geometry.computeBoundingSphere()
  assert.ok(geometry.boundingSphere&&geometry.boundingSphere.radius<400)
  if(obj instanceof InstancedMesh)assert.ok(obj.instanceMatrix.array.every(Number.isFinite))
}
for(const hz of [15,60])for(const direction of [-1,1]){
  for(let i=0;i<hz;i++){
    m.update({}, {x:-422,z:-1319+direction*i*12/hz})
    assert.ok(ties.some(o=>o.visible))
  }
}
m.update({}, {x:4000,z:100})
assert.ok(ties.every(o=>!o.visible))
let disposed=0
for(const mesh of ties)mesh.addEventListener('dispose',()=>disposed++)
m.dispose()
assert.equal(disposed,ties.length)
assert.equal(m.group.children.length,0)

// The memory-constrained path should reuse the same geometry after leaving
// Pasila, crossing the bay and returning from the opposite direction.
const model=createRata({rata:data},true)
assert.ok(model)
const compact=model
function trainView(){
  compact.update({}, {x:-422,z:-1319})
  const instances=compact.group.children.filter(o=>o instanceof InstancedMesh)
  assert.ok(instances.some(o=>o.visible))
  const matrices=instances.map(mesh=>mesh.instanceMatrix.array)
  let releases=0
  for(const mesh of instances)mesh.addEventListener('dispose',()=>releases++)
  compact.update({},{x:4400,z:100})
  assert.equal(releases,instances.length)
  assert.ok(!compact.group.children.some(o=>o instanceof InstancedMesh))
  return matrices
}
assert.deepEqual(trainView(),trainView())
compact.dispose()
assert.equal(compact.group.children.length,0)

// Far from the railway the switches are planned a little in each frame. A journey that begins beside it
// waits for all of them, and a frame never draws half a railway.
const early=createRata({rata:data},true),late=createRata({rata:data},true)
assert.ok(early&&late)
const laid=(m:typeof early)=>m.group.children.filter(o=>o.name==='Sepeli').length
let rests=0
await early.prepareTracks({x:90000,z:0},async()=>{rests++})
assert.equal(rests,0)
await early.prepareTracks({x:-422,z:-1319},async()=>{assert.equal(laid(early),0)})
early.update({},{x:-422,z:-1319})
assert.ok(laid(early)>0)
const below=createRata({rata:data},true)
assert.ok(below)
below.update({},{x:-422,z:-1319},true,true)
assert.equal(laid(below),0)
below.update({},{x:-422,z:-1319})
assert.equal(laid(below),laid(early))
below.dispose()
for(let i=0;i<2000;i++)late.update({},{x:90000,z:0})
assert.equal(laid(late),0)
late.update({},{x:-422,z:-1319})
assert.equal(laid(late),laid(early))
early.dispose()
late.dispose()

// The tracks are looked through once for each metre. What is drawn then is what a look in every frame shows.
{
  const lines=Array.from({length:12},(_,i)=>({id:'w'+i,points:[[-420+i*3,6,-1300-90*i],[-425+i*3,6.1,-1390-90*i]]}))
  const make=()=>createRata({rata:{...data as object,lines}},true)
  const rested=make(),busy=make()
  assert.ok(rested&&busy)
  const drawn=(m:typeof rested)=>{
    const rows:string[]=[]
    m.group.traverse(o=>{
      if(!(o instanceof Mesh)||!o.visible)return
      const geometry=o.geometry as BufferGeometry
      if(!geometry.boundingSphere)geometry.computeBoundingSphere()
      const {center,radius}=geometry.boundingSphere!
      rows.push([o.name,center.x,center.y,center.z,radius].join(' '))
    })
    return rows.sort()
  }
  const at={x:-422,z:-300},looks=new Set<number>()
  // The last look may be up to a metre old. On a busy computer it comes sooner, so its place is not known here.
  let recent:string[][]=[]
  function step(metres:number){
    at.z-=metres
    rested!.update({},{...at})
    // A step aside and back makes the other one look through everything here.
    busy!.update({},{...at,x:at.x+2})
    busy!.update({},{...at})
    recent=Math.abs(metres)<1?[drawn(busy!),...recent.slice(0,2)]:[drawn(busy!)]
    const shown=drawn(rested!)
    looks.add(shown.length)
    if(!recent.some(one=>one.join()===shown.join()))assert.deepEqual(shown,recent[0],'at '+at.z)
  }
  for(let i=0;i<3000;i++)step(.4)
  assert.ok(looks.size>3)
  step(-900)
  step(5000)
  step(-5000)
  rested.dispose()
  busy.dispose()
}

// An east-west rail crossing needs abutments at the east and west banks.
// A world-Z test puts full-height walls across both street approaches.
const oblique=createRata({rata:{
  lines:[],points:[],portals:[],islands:[],footbridge:[[100,15,0],[120,15,0]],
  spans:[{direction:[1,0],road:17,thickness:1,
    points:[[-20,24,-6],[20,24,-6],[20,24,6],[-20,24,6],[-20,24,-6]]}]
}})
assert.ok(oblique)
const banks=new Set<number>()
for(const child of oblique.group.children){
  if(!(child instanceof Mesh))continue
  const mesh:BufferGeometry=child.geometry
  const vertices=mesh.attributes.position
  const index=mesh.index
  if(!index)continue
  for(let i=0;i<index.count;i+=3){
    const triangle:number[]=[index.getX(i),index.getX(i+1),index.getX(i+2)]
    if(triangle.every(j=>vertices.getX(j)>80||vertices.getY(j)>17))continue
    const x:number[]=triangle.map(j=>vertices.getX(j))
    assert.equal(Math.max(...x),Math.min(...x))
    banks.add(x[0])
  }
}
assert.deepEqual(banks,new Set([-20,20]))
oblique.dispose()

// A short tunnel opens the ground at both ends, and only there.
const bore=createRata({rata:{
  lines:[],points:[],portals:[],islands:[],spans:[],footbridge:[[900,15,0],[920,15,0]],
  tunnels:[{width:6,points:Array.from({length:101},(_,i):[number,number,number]=>[0,10,-8*i])}]
}},true)
assert.ok(bore?.terrainCut)
assert.match(bore.terrainCut(-96,-96,192),/discard/)
assert.match(bore.terrainCut(-96,-864,192),/discard/)
assert.equal(bore.terrainCut(-96,-480,192),'')
const lining=()=>bore.group.children.filter(o=>o instanceof Mesh&&o.name==='Sillat ja laiturit'&&o.visible).length
bore.update({},{x:0,y:12,z:30},false)
assert.ok(lining()>1)
// Going up from the same spot changes what may be seen without a step to the side.
bore.update({},{x:0,y:12,z:-400},true)
const within=lining()
bore.update({},{x:0,y:40,z:-400},false)
assert.ok(lining()<within)
// On the hill above the middle only the concrete faces may stay in view.
bore.update({},{x:0,y:40,z:-400},false)
assert.ok(lining()<=2)
bore.dispose()
// The cut is a straight box. In a curved bore it stops before it can leave through the side.
const bend=(radius:number)=>Array.from({length:21},(_,i):[number,number,number]=>
  [radius*(1-Math.cos(4*i/radius)),10,-radius*Math.sin(4*i/radius)])
assert.equal(shortCut(bend(1e6),6).s[1],30)
const end=shortCut(bend(150),6).s[1]
assert.ok(end>=8&&end<=20)

const streamed=createRata({rata:{
  lines:[],points:[],portals:[],islands:[],footbridge:[[100,15,0],[120,15,0]],
  spans:[{direction:[1,0],road:17,thickness:1,
    points:[[-20,24,-6],[20,24,-6],[20,24,6],[-20,24,6],[-20,24,-6]]}]
}},true)
assert.ok(streamed)
const initial=streamed.group.children.length
for(let visit=0;visit<2;visit++){
  streamed.update({},{x:0,z:0})
  assert.equal(streamed.group.children.length,initial+1)
  const deck=streamed.group.children.at(-1)
  assert.ok(deck instanceof Mesh)
  assert.ok(deck.userData.roof,'no rain falls under a rail bridge')
  let freed=false
  deck.geometry.addEventListener('dispose',()=>{freed=true})
  streamed.update({},{x:2000,z:0})
  assert.ok(freed)
  assert.equal(streamed.group.children.length,initial)
}
streamed.dispose()

// A restored walker can reach a platform before the camera. The distant
// canopy must stay off scene and a return trip must rebuild its sign.
const island=(x:number)=>({
  ids:['platform-'+x],points:[[x-4,6,0],[x+4,6,0],[x+4,6,50],[x-4,6,50],[x-4,6,0]],
  canopy:{id:'roof-'+x,name:'Stop '+x,width:5,axis:[[x,6,5],[x,6,45]]}
})
const stations=createRata({rata:{
  lines:[],points:[],portals:[],spans:[],footbridge:[[100,15,0],[120,15,0]],
  islands:[island(0),island(5000),island(10000)]
}},true)
assert.ok(stations)
assert.ok(stations.shells.has('broof-5000')&&stations.roofs.has('broof-5000'))
const empty=stations.group.children.length
try{
  for(const x of [0,5000,10000,0]){
    assert.equal(stations.surface(x,8,6)?.blocked,true)
    assert.equal(stations.surface(x+2,8,6)?.blocked,false)
    assert.equal(stations.group.children.length,empty)
    stations.update({},{x,z:10})
    assert.equal(stations.group.children.length,empty+1)
    // Rain stops at the roof of the station that somebody stands in.
    const [here,...others]=stations.near({x,z:10},60)
    assert.ok(here.getObjectByName('Stop '+x))
    assert.equal(others.length,0)
    assert.equal(stations.near({x:x+300,z:10},60).length,0)
    const stop=stations.group.getObjectByName('Stop '+x)
    assert.ok(stop)
    const sign=stop.children.find(o=>o instanceof Mesh&&o.material instanceof MeshBasicMaterial)
    assert.ok(sign instanceof Mesh&&sign.material instanceof MeshBasicMaterial&&sign.material.map)
    let releases=0
    sign.geometry.addEventListener('dispose',()=>releases++)
    sign.material.map.addEventListener('dispose',()=>releases++)
    stations.update({},{x:x+920,z:10})
    assert.equal(releases,0)
    stations.update({},{x:x+1500,z:10})
    assert.equal(releases,2)
    assert.equal(stations.group.children.length,empty)
  }
}finally{
  stations.dispose()
  Reflect.deleteProperty(globalThis,'document')
}

// The traced light of Ultra finds the shade below a deck by itself. High has it in the paint.
{
  const before=levels.indexOf(initialLevel),green=(level:number)=>{
    startGraphics(level)
    try{
      const built=createRata({rata:{lines:[],points:[],portals:[],islands:[],footbridge:[[900,15,0],[920,15,0]],
        spans:[{direction:[1,0],road:4,thickness:1,points:[[0,10,0],[30,10,0],[30,10,20],[0,10,20],[0,10,0]]}]}})
      assert.ok(built)
      let least=Infinity
      built.group.traverse(o=>{
        if(!(o instanceof Mesh)||!(o.geometry instanceof BufferGeometry))return
        const {position:p,color:c}=o.geometry.attributes,{index}=o.geometry
        if(!p||!c||!index)return
        for(let i=0;i<index.count;i+=3){
          const flat=[0,1,2].map(k=>index.getX(i+k))
          if(flat.every(v=>p.getX(v)<31&&Math.abs(p.getY(v)-9)<.001))least=Math.min(least,c.getY(flat[0]))
        }
      })
      return least
    }finally{startGraphics(before)}
  }
  assert.ok(green(5)>.28,'plain concrete: '+green(5))
  assert.ok(green(4)<.15,'painted shade: '+green(4))
}
