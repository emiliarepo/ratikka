import assert from 'node:assert/strict'
import {test,type TestContext} from 'node:test'
import {BoxGeometry,BufferAttribute,Color,DoubleSide,Group,InstancedMesh,Matrix4,Mesh,MeshLambertMaterial,Raycaster,Vector3} from 'three'
import {createRays,createRoom,type Rays} from '../web/render/optics/rays.js'
import {lightRooms} from '../web/render/optics/rooms.js'
import {growLump,type Grown,type Lump} from '../web/render/optics/lumps.js'
import {BRANCH,SHAPE,leafOf} from '../web/render/optics/tree.js'

/** The walk of the shader, step by step. */
function strike(rows:Float32Array,shapes:Float32Array,from:Vector3,way:Vector3){
  const o=from.toArray(),d=way.toArray().map(v=>Math.abs(v)<1e-7?1e-7:v),stack:number[]=[0]
  let best=1e6,steps=0,ink=0
  const u=new Vector3(),v=new Vector3(),a=new Vector3()
  while(stack.length){
    const at=stack.pop()!
    steps++
    if(at<0){
      const {first,many}=leafOf(at)
      for(let i=first;i<first+many;i++){
        const s=i*SHAPE*4
        a.fromArray(shapes,s);u.fromArray(shapes,s+4);v.fromArray(shapes,s+8)
        const h=way.clone().cross(v),det=u.dot(h),to=from.clone().sub(a),q=to.clone().cross(u),b=to.dot(h)/det,c=way.dot(q)/det,t=v.dot(q)/det
        if(det>1e-9&&b>=0&&c>=0&&b+c<=1&&t>.001&&t<best){best=t;ink=shapes[s+3]}
      }
      continue
    }
    const box=(r:number)=>{
      let near=0,far=best
      for(let k=0;k<3;k++){
        const p=(rows[r+k]-o[k])/d[k],q=(rows[r+4+k]-o[k])/d[k]
        near=Math.max(near,Math.min(p,q))
        far=Math.min(far,Math.max(p,q))
      }
      return near<=far?near:1e9
    }
    const r=at*BRANCH*4,one=box(r),two=box(r+8),name=[rows[r+3],rows[r+7]]
    for(const [t,n] of one<=two?[[two,name[1]],[one,name[0]]]:[[one,name[0]],[two,name[1]]])if(t<1e8)stack.push(n)
  }
  return {best,steps,ink}
}
class Helper{
  onmessage?:(event:{data:Grown})=>void
  postMessage(lump:Lump){queueMicrotask(()=>this.onmessage?.({data:growLump(structuredClone(lump))}))}
  terminate(){}
}

function helped(t:TestContext){
  const plain=globalThis.Worker
  Object.assign(globalThis,{Worker:Helper})
  t.after(()=>Object.assign(globalThis,{Worker:plain}))
}
const bring=async(rays:Rays,eye:Vector3)=>{for(let i=0;i<400&&!rays.follow(eye);i++)await Promise.resolve()}

test('rays meet the same walls as Three finds, also after houses came and went',async t=>{
  helped(t)
  let seed=7
  const chance=()=>(seed=(seed*16807)%2147483647)/2147483647
  const buildings=new Group(),stone=new MeshLambertMaterial({color:new Color(.5,.4,.3)})
  for(let i=0;i<40;i++){
    const house=new Mesh(new BoxGeometry(12,20,12),stone)
    house.position.set(i%8*30-105,10,Math.floor(i/8)*30-60)
    const sills=new InstancedMesh(new BoxGeometry(1,.2,.3),stone,30)
    for(let k=0;k<30;k++)sills.setMatrixAt(k,new Matrix4().makeTranslation(chance()*12-6,chance()*20-10,6.1))
    house.add(sills)
    buildings.add(house)
  }
  buildings.updateMatrixWorld(true)
  const rays=createRays({layers:{buildings,landmarks:{visible:false}},active:new Map(),palette:[]})
  t.after(()=>rays.dispose())
  for(const eye of [new Vector3(0,2,15),new Vector3(200,2,15),new Vector3(-80,2,-15)]){
    await bring(rays,eye)
    assert.ok(rays.state.houses>5)
    const caster=new Raycaster()
    let met=0,steps=0
    for(let i=0;i<300;i++){
      const way=new Vector3(chance()*220-110,chance()*24-1,chance()*130-65).sub(eye).normalize(),from=eye.clone()
      caster.set(from,way)
      const [first]=caster.intersectObject(buildings,true),mine=strike(rays.rows,rays.shapes,from,way)
      steps+=mine.steps
      if(first&&first.distance<100){
        met++
        assert.ok(Math.abs(first.distance-mine.best)<.01,`${first.distance} is not ${mine.best}`)
      }else if(!first)assert.equal(mine.best,1e6)
    }
    assert.ok(met>20)
    assert.ok(steps/300<60,'A ray takes '+steps/300+' steps')
  }
})
test('a ride across the city meets every bridge on its way, also those that were built or shown after it began',async t=>{
  helped(t)
  const bridges=new Group(),crossings=new Group(),stone=new MeshLambertMaterial()
  const deck=(x:number)=>{
    const mesh=new Mesh(new BoxGeometry(20,1,20),stone)
    mesh.position.set(x,6,0)
    crossings.add(mesh)
    bridges.updateMatrixWorld(true)
    return mesh
  }
  bridges.add(crossings)
  deck(0)
  const lid=deck(1500)
  lid.visible=false
  const rays=createRays({layers:{bridges,landmarks:{visible:false}},active:new Map(),palette:[]}),up=new Vector3(0,1,0)
  t.after(()=>rays.dispose())
  const above=async(x:number)=>{
    const eye=new Vector3(x,2,0)
    for(let i=0;i<20;i++)await bring(rays,eye)
    return strike(rays.rows,rays.shapes,eye,up).best
  }
  assert.equal(await above(0),3.5)
  assert.equal(await above(1500),1e6,'nothing hangs there yet')
  lid.visible=true
  deck(1540)
  assert.deepEqual([await above(1500),await above(1540),await above(0)],[3.5,3.5,3.5])
  lid.visible=false
  assert.equal(await above(1500),1e6,'and what goes is gone')
})
test('the plain shell of a house leaves the light when the real house takes its place',async t=>{
  helped(t)
  const buildings=new Group(),horizon=new Group(),plain=new MeshLambertMaterial({side:DoubleSide})
  const house=(to:Group,x:number,width:number,material:MeshLambertMaterial)=>{
    const mesh=new Mesh(new BoxGeometry(width,20,width),material)
    mesh.position.set(x,10,0)
    to.add(mesh)
    buildings.updateMatrixWorld(true)
    return mesh
  }
  buildings.add(horizon)
  const shells=Array.from({length:21},(_,i)=>house(horizon,i*60,12.4,plain))
  const rays=createRays({layers:{buildings,landmarks:{visible:false}},active:new Map(),palette:[]}),eye=new Vector3(30,2,0),back=new Vector3(-1,0,0)
  t.after(()=>rays.dispose())
  const wall=async()=>{
    for(let i=0;i<20;i++)await bring(rays,eye)
    return Math.round(strike(rays.rows,rays.shapes,eye,back).best*100)/100
  }
  assert.equal(await wall(),23.8)
  house(buildings,0,12,new MeshLambertMaterial())
  shells[0].visible=false
  assert.equal(await wall(),24)
})
test('a house whose walls are hidden at first, and one whose worker failed, still get into the tree',async t=>{
  let fails=1
  class Frail extends Helper{
    onerror?:(event:{preventDefault():void})=>void
    override postMessage(lump:Lump){
      if(fails-->0)queueMicrotask(()=>this.onerror?.({preventDefault(){}}))
      else super.postMessage(lump)
    }
  }
  const plain=globalThis.Worker
  Object.assign(globalThis,{Worker:Frail})
  t.after(()=>Object.assign(globalThis,{Worker:plain}))
  const buildings=new Group(),stone=new MeshLambertMaterial(),eye=new Vector3(0,2,0)
  const house=(x:number)=>{
    const group=new Group(),mesh=new Mesh(new BoxGeometry(10,20,10),stone)
    mesh.position.set(x,10,0)
    group.add(mesh)
    buildings.add(group)
    return mesh
  }
  house(25)
  const late=house(-25)
  late.visible=false
  buildings.updateMatrixWorld(true)
  const rays=createRays({layers:{buildings,landmarks:{visible:false}},active:new Map(),palette:[]})
  t.after(()=>rays.dispose())
  const walls=async()=>{
    for(let i=0;i<20;i++)await bring(rays,eye)
    return [1,-1].map(x=>strike(rays.rows,rays.shapes,eye,new Vector3(x,0,0)).best)
  }
  assert.deepEqual(await walls(),[20,1e6])
  late.visible=true
  assert.deepEqual(await walls(),[20,20])
})
test('the tree says how far around the eye it is whole',async t=>{
  helped(t)
  const buildings=new Group(),stone=new MeshLambertMaterial()
  for(const x of [20,90]){
    const house=new Mesh(new BoxGeometry(10,20,10),stone)
    house.position.set(x,10,0)
    buildings.add(house)
  }
  buildings.updateMatrixWorld(true)
  const rays=createRays({layers:{buildings,landmarks:{visible:false}},active:new Map(),palette:[]}),eye=new Vector3(0,2,0)
  t.after(()=>rays.dispose())
  rays.follow(eye)
  assert.deepEqual([rays.state.bare,Math.round(rays.state.whole)],[true,8])
  await bring(rays,eye)
  assert.deepEqual([rays.state.bare,rays.state.whole],[false,Infinity])
  const far=new Mesh(new BoxGeometry(10,20,10),stone)
  far.position.set(-90,10,0)
  buildings.add(far)
  buildings.updateMatrixWorld(true)
  // At rest the houses are looked through only now and then.
  for(let i=0;i<10;i++)rays.follow(eye)
  assert.deepEqual([rays.state.bare,Math.round(rays.state.whole)],[false,78])
})
test('room that comes back is joined to its neighbours',()=>{
  const room=createRoom(10,100),a=room.take(40),b=room.take(40)
  assert.deepEqual([a,b,room.take(40)],[10,50,undefined])
  room.give(10,40)
  room.give(50,40)
  assert.equal(room.take(100),10)
})
test('a landmark with too many triangles keeps its largest ones',()=>{
  const box=(size:number)=>[...new BoxGeometry(size,size,size).toNonIndexed().getAttribute('position').array]
  const array=new Float32Array([...box(.2),...box(9),...box(.3)]),end=array.length/3
  const lump:Lump={name:'dome',pieces:[{at:{array,stride:3,offset:0,scale:1},first:0,end,both:false,places:new Float32Array(new Matrix4().toArray()),tints:new Float32Array([1,1,1])}]}
  assert.equal(growLump(lump).count,36)
  const {count,rows,shapes}=growLump(lump,12)
  assert.equal(count,12)
  assert.ok(Math.abs(strike(rows,shapes,new Vector3(20,1,1),new Vector3(-1,0,0)).best-15.5)<1e-4)
})

test('the crowd at a station does not hide the sky',async t=>{
  helped(t)
  const landmarks=new Group(),station=new Group(),stone=new MeshLambertMaterial(),house=new Mesh(new BoxGeometry(12,20,12),stone),crowd=new Mesh(new BoxGeometry(200,1,200),stone)
  house.position.set(30,10,0)
  crowd.position.set(0,19,0)
  // As in life/people/skin.ts: bones and their weights, and the shape comes on the card.
  crowd.geometry.setAttribute('skin',new BufferAttribute(new Uint16Array(crowd.geometry.attributes.position.count*4),4))
  station.add(house,crowd)
  landmarks.add(station)
  landmarks.updateMatrixWorld(true)
  const rays=createRays({layers:{landmarks},active:new Map(),palette:[]}),eye=new Vector3(0,2,0)
  t.after(()=>rays.dispose())
  await bring(rays,eye)
  assert.ok(strike(rays.rows,rays.shapes,eye,new Vector3(1,0,0)).best<25)
  assert.equal(strike(rays.rows,rays.shapes,eye,new Vector3(0,1,0)).best,1e6)
})

test('the hall around the eye gets its walls on a full card, and no light goes in before',async t=>{
  // A hall is a third of what the card holds, so the trees here only say how large they are.
  const sizes=new Map<string,number>()
  class Large extends Helper{
    override postMessage(lump:Lump){
      const grown=growLump(structuredClone(lump)),count=sizes.get(lump.name)??grown.count,shapes=new Float32Array(count*SHAPE*4)
      shapes.set(grown.shapes)
      queueMicrotask(()=>this.onmessage?.({data:{...grown,count,shapes}}))
    }
  }
  const plain=globalThis.Worker
  Object.assign(globalThis,{Worker:Large})
  t.after(()=>Object.assign(globalThis,{Worker:plain}))
  const buildings=new Group(),landmarks=new Group(),stone=new MeshLambertMaterial()
  const add=(to:Group,x:number,size:number)=>{
    const group=new Group(),mesh=new Mesh(new BoxGeometry(20,10,20),stone)
    group.add(mesh)
    group.position.set(x,4,0)
    to.add(group)
    sizes.set(group.uuid,size)
    return group
  }
  const hall=add(landmarks,0,500_000),tunnel=add(landmarks,-60,350_000)
  // The far one comes too late for a place and waits. It is still within reach from the tunnel.
  add(buildings,-90,400_000);add(buildings,115,400_000)
  for(const room of [hall,tunnel])t.after(lightRooms([],room))
  buildings.updateMatrixWorld(true);landmarks.updateMatrixWorld(true)
  tunnel.visible=false
  const rays=createRays({layers:{buildings,landmarks},active:new Map(),palette:[]})
  t.after(()=>rays.dispose())
  const go=async(x:number)=>{for(let i=0;i<120;i++){rays.follow(new Vector3(x,2,0));await Promise.resolve()}}
  await go(0)
  assert.ok(rays.state.walled)
  tunnel.visible=true
  rays.follow(new Vector3(-60,2,0))
  assert.ok(!rays.state.walled,'light went into a hall without walls')
  await go(-60)
  assert.ok(rays.state.walled,'the hall around the eye still waits')
})

test('a hall without walls is known in the very picture that first shows it',async t=>{
  helped(t)
  const landmarks=new Group(),rays=createRays({layers:{landmarks},active:new Map(),palette:[]}),eye=new Vector3(0,2,0)
  t.after(()=>rays.dispose())
  for(let i=0;i<10;i++){
    const hall=new Group()
    hall.add(new Mesh(new BoxGeometry(20,10,20),new MeshLambertMaterial()))
    landmarks.add(hall)
    landmarks.updateMatrixWorld(true)
    t.after(lightRooms([],hall))
    rays.follow(eye)
    assert.ok(!rays.state.walled,`hall ${i} was taken for whole`)
    // At rest the houses are looked through only now and then, so each hall comes at another time.
    await bring(rays,eye)
    for(let n=0;n<=i;n++)rays.follow(eye)
    assert.ok(rays.state.walled)
  }
})
