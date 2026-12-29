import test from 'node:test'
import assert from 'node:assert/strict'
import {BufferAttribute,BufferGeometry,Mesh,MeshBasicMaterial,PerspectiveCamera,type Object3D} from 'three'
import {createTrack,type TrackPaths} from '../web/town/track/index.js'
import {buildSupports,networkWires} from '../web/town/track/wires/index.js'
import {lowRoofs} from '../web/town/track/wires/low-roof.js'
import {initialLevel,levels,startGraphics} from '../web/render/levels.js'
import {Route,type Routes,type Point} from '../web/core/route.js'

test('all compiled directions can support a span, including new lines and chained joins',()=>{
  const geometry:BufferGeometry[]=[]
  const routes:Routes={}
  const shared:Record<string,[number,number,string,number,number][]>= {}
  for(const [key,y] of [['1T-0',2],['5T-0',3],['7-0',4],['8-0',5]] as const){
    routes[key]=new Route(key,{points:Array.from({length:26},(_,x):Point=>[x,y,0]),
      length:25,first:0,last:25,speed:Array<number>(26).fill(25),stops:[]})
    shared[key]=[]
  }
  shared['5T-0']=[[5,15,'1T-0',20,10]]
  shared['7-0']=[[5,20,'5T-0',5,20]]
  const material=new MeshBasicMaterial()
  const at=networkWires(routes,{shared},m=>{assert.ok(m);geometry.push(m.geometry)},null,material)
  assert.deepEqual(at('7-0',10),at('1T-0',15))
  assert.deepEqual(at('5T-0',7.5),at('1T-0',17.5))
  assert.equal(at('8-0',12)[1],10.5)
  assert.equal(geometry.length,4)
  geometry.forEach(g=>g.dispose())
  material.dispose()
})

test('a contact ribbon keeps its centre on the staggered wire over a rising track',()=>{
  const key='12-0',points=Array.from({length:61},(_,i):Point=>[5*i,i*.04,2])
  const routes={[key]:new Route(key,{points,length:300,first:0,last:300,speed:points.map(()=>25),stops:[]})}
  const before=levels.indexOf(initialLevel),batches:BufferGeometry[]=[]
  try{
    startGraphics(4)
    const at=networkWires(routes,{shared:{[key]:[]}},mesh=>{assert.ok(mesh);batches.push(mesh.geometry)},null,undefined,{height:()=>5.5,covered:()=>true})
    assert.equal(batches.length,1)
    const {position,wire}=batches[0].attributes
    assert.equal(position.count,48)
    assert.notEqual(at(key,150)[2],2)
    for(let i=0;i<position.count;i+=4){
      const start=at(key,i/4*25),end=at(key,(i/4+1)*25)
      for(const [j,point] of [start,end,end,start].entries()){
        const v=i+j
        for(let k=0;k<3;k++){
          assert.ok(Math.abs(position.getComponent(v,k)-point[k])<.00001)
          assert.ok(Math.abs(wire.getComponent(v,k)-(end[k]-start[k]))<.00001)
        }
        assert.ok(Math.abs(wire.getW(v)-(j<2?-.016:.016))<.00001)
      }
    }
  }finally{
    startGraphics(before)
    for(const g of batches)g.dispose()
  }
})

test('the two halves of a cross-span meet on the contact at full ribbon width',()=>{
  const key='12-0',points=Array.from({length:31},(_,i):Point=>[i,0,0])
  const routes={[key]:new Route(key,{points,length:30,first:0,last:30,speed:points.map(()=>25),stops:[]})}
  const before=levels.indexOf(initialLevel),batches:BufferGeometry[]=[]
  try{
    startGraphics(4)
    buildSupports(routes,[{s:15,bases:[],anchors:[[15,8,12],[15,8,-12]]}],mesh=>{
      if(!mesh)return
      batches.push(mesh.geometry)
      if(mesh.name!=='suspension wires')return
      const {position,wire}=mesh.geometry.attributes
      assert.equal(position.count,8)
      for(const i of [1,2,5,6]){
        assert.equal(position.getX(i),15)
        assert.equal(position.getZ(i),0)
        assert.ok(Math.abs(Math.abs(wire.getW(i))-.018)<1e-6)
      }
    },null)
    assert.equal(batches.filter(g=>g.hasAttribute('wire')).length,1)
  }finally{
    startGraphics(before)
    for(const g of batches)g.dispose()
  }
})

function platformFixture(side:-1|1){
  const key='12-0',points=Array.from({length:41},(_,i):[number,number,number,number,number]=>[i,0,0,1,0])
  const routes={[key]:new Route(key,{points:points.map(([x,y,z])=>[x,y,z]),length:40,first:0,last:40,
    speed:Array<number>(41).fill(25),stops:[{code:'a',s:20,side}]})}
  const bases:Point[]=[[20,0,4]]
  const paths:TrackPaths={contactNetwork:{shared:{[key]:[]},rows:[{contacts:[[key,20]],bases,median:true}]},
    platforms:[{track:key,s:20,start:0,end:40,side,width:3,points,code:'a',name:'Test'}]}
  const track=createTrack(routes,paths,{nextAt:()=>[]},{mobile:true})
  const meshes=()=>[...track.wireLayer.children,...track.stops.children]
  const camera=new PerspectiveCamera()
  const move=(z:number)=>{
    camera.position.set(20,0,z)
    track.update(camera,{night:0,weather:'clear',season:'summer',time:0})
  }
  return {track,bases,meshes,move}
}

for(const side of [-1,1] as const)test(`platform on side ${side} faces the lamps and has a pale stone warning strip`,()=>{
  const {track,move}=platformFixture(side)
  move(400)
  const island=track.stops.getObjectByName('island Test')
  assert.ok(island instanceof Mesh&&island.geometry instanceof BufferGeometry)
  const p=island.geometry.getAttribute('position'),n=island.geometry.getAttribute('normal')
  const c=island.geometry.getAttribute('color')
  let strip=0
  for(let i=0;i<p.count;i++)if(Math.abs(n.getY(i))>.9){
    assert.ok(n.getY(i)>0)
    const inset=Math.abs(p.getZ(i))-1.35
    if(inset>.23&&inset<.52&&p.getY(i)>.275){
      assert.ok(c.getZ(i)>.55&&Math.abs(c.getX(i)-c.getZ(i))<.1,'pale stone in daylight')
      strip++
    }
  }
  assert.ok(strip>0)
})

test('touch jumps retire and restore wire, mast, lamp and concrete geometry',()=>{
  const {track,bases,meshes,move}=platformFixture(1)
  function geometry(o:Object3D){
    assert.ok(o instanceof Mesh)
    const result:unknown=o.geometry
    assert.ok(result instanceof BufferGeometry)
    return result
  }
  assert.deepEqual(track.poleMap,bases)
  assert.equal(meshes().length,0)
  move(400)
  const first=meshes()
  assert.deepEqual(first.map(o=>o.name),['contact wire','traction poles','pole lights','island Test'])
  // Platforms stop drawing at 360 m, before the overhead line and masts.
  assert.deepEqual(first.map(o=>o.visible),[true,true,true,false])
  let released=0
  for(const mesh of first)geometry(mesh).addEventListener('dispose',()=>released++)
  move(581)
  assert.deepEqual(first.map(o=>o.visible),[false,true,false,false])
  assert.equal(released,0)
  move(2000)
  assert.equal(released,4)
  assert.equal(meshes().length,0)
  move(2000.5)
  move(400)
  assert.equal(meshes().length,4)
  // Less than a metre keeps the last look, and a full metre takes a new one.
  const flags=()=>meshes().map(o=>o.visible)
  const near=flags()
  move(359.2)
  assert.notDeepEqual(flags(),near)
  move(360.1)
  assert.equal(flags()[3],true)
  move(360.3)
  assert.deepEqual(flags(),near)
  move(400)
  for(const [i,mesh] of meshes().entries()){
    const old=geometry(first[i]),next=geometry(mesh)
    assert.notEqual(next,old)
    assert.ok(next.index&&old.index)
    assert.deepEqual(next.index.array,old.index.array)
    for(const k of ['position','normal','color']){
      const a:unknown=next.attributes[k],b:unknown=old.attributes[k]
      assert.ok(a instanceof BufferAttribute&&b instanceof BufferAttribute)
      assert.deepEqual(a.array,b.array)
    }
  }
})

test('the wire dips under a tunnel roof that carries a railway, and only there',()=>{
  const slab=[-3,20.8,-3, 3,20.8,-3, 3,20.8,3, -3,20.8,-3, 3,20.8,3, -3,20.8,3]
  const {covered,contactHeight}=lowRoofs({crossings:[{way:'w1/tracks',faces:[[13,'w1',slab]]},{way:'w2',faces:[]}]})
  assert.ok(Math.abs(contactHeight({x:0,y:17,z:0})-3.57)<1e-9)
  assert.equal(contactHeight({x:0,y:17,z:80}),5.5)
  for(let z=0,last=contactHeight({x:0,y:17,z:0});z<80;z++){
    const next=contactHeight({x:0,y:17,z})
    assert.ok(next>=last&&next-last<.05)
    last=next
  }
  assert.ok(covered({x:0,y:17,z:12}))
  assert.ok(!covered({x:0,y:17,z:30}))
  // A bridge above the railway keeps its own wire.
  assert.equal(contactHeight({x:0,y:27,z:0}),5.5)
  assert.ok(!covered({x:0,y:27,z:0}))
})

test('the wire dips under a low bridge and keeps its height under a high one',()=>{
  // The bridge runs east. Its west bank is lower. The tram passes below it on the x of the test.
  const bridge={way:'w1',wire:true,depth:.65,axis:[-20,0,1,0,40,21,22,0],outline:[[-20,-3],[20,-3],[20,3],[-20,3]],faces:[]}
  const {covered,contactHeight}=lowRoofs({crossings:[bridge,{...bridge,way:'w2',wire:undefined,axis:[-20,0,1,0,40,19,19,0]}]})
  assert.ok(Math.abs(contactHeight({x:0,y:16,z:0})-(21.5-.65-.08-16))<1e-9)
  assert.ok(contactHeight({x:10,y:16,z:0})>contactHeight({x:0,y:16,z:0}))
  for(let z=0,last=contactHeight({x:0,y:16,z:0});z<80;z++){
    const next=contactHeight({x:0,y:16,z})
    assert.ok(next>=last&&next-last<.05)
    last=next
  }
  assert.equal(contactHeight({x:0,y:16,z:60}),5.5)
  assert.ok(covered({x:0,y:16,z:12})&&!covered({x:0,y:16,z:14}))
  assert.equal(contactHeight({x:0,y:14,z:0}),5.5)
  assert.ok(!covered({x:0,y:13,z:0}))
  // A tram on the bridge is not below it.
  assert.equal(contactHeight({x:0,y:21.5,z:0}),5.5)
})

test('a pole and a facade carry one cross-span at the measured ends',()=>{
  const key='12-0'
  const routes={[key]:new Route(key,{points:Array.from({length:41},(_,x):Point=>[x,2,0]),
    length:40,first:0,last:40,speed:Array<number>(41).fill(25),stops:[]})}
  const geometry:BufferGeometry[]=[]
  const bases=buildSupports(routes,[{s:20,bases:[[20,2,9]],anchors:[[20,10.05,-13],[20,10.05,9]]}],
    mesh=>{if(mesh)geometry.push(mesh.geometry)},null)
  assert.deepEqual(bases,[[20,2,9]])
  const positions=geometry[0].getAttribute('position')
  const z=Array.from({length:positions.count},(_,i)=>positions.getZ(i))
  assert.equal(Math.min(...z),-13)
  assert.ok(Math.max(...z)<9.2)
  geometry.forEach(g=>g.dispose())
})

test('network supports can hang from walls or the underside of a bridge',()=>{
  const key='15-0'
  const routes={[key]:new Route(key,{points:Array.from({length:41},(_,x):Point=>[x,2,0]),
    length:40,first:0,last:40,speed:Array<number>(41).fill(25),stops:[]})}
  for(const support of [{roof:8.6},{anchors:[[20,10.05,-11],[20,10.05,15]]}]){
    const geometry:BufferGeometry[]=[]
    buildSupports(routes,[],mesh=>{if(mesh)geometry.push(mesh.geometry)},null,undefined,undefined,
      {shared:{[key]:[]},rows:[{contacts:[[key,20]],bases:[],...support}]})
    const positions=geometry.at(-1)!.getAttribute('position')
    const z=Array.from({length:positions.count},(_,i)=>positions.getZ(i))
    if(support.roof){
      assert.ok(Math.max(...z)<1&&Math.min(...z)>-1)
      assert.ok(Math.abs(Math.max(...Array.from({length:positions.count},(_,i)=>positions.getY(i)))-8.6)<.01)
    }else{
      assert.equal(Math.min(...z),-11)
      assert.equal(Math.max(...z),15)
    }
    geometry.forEach(g=>g.dispose())
  }
})

test('open spans carry a messenger regardless of direction and line number',()=>{
  const sizes:number[]=[]
  for(const key of ['12-0','12-1','9-0']){
    const points=Array.from({length:61},(_,i):Point=>[5*i,0,2])
    const route=new Route(key,{points,length:300,first:0,last:300,speed:points.map(()=>25),stops:[]})
    networkWires({[key]:route},{shared:{[key]:[]}},mesh=>{
      assert.ok(mesh)
      sizes.push(mesh.geometry.attributes.position.count)
      mesh.geometry.dispose()
    },null)
  }
  assert.equal(sizes.length,3)
  assert.equal(sizes[0],sizes[2])
  assert.equal(sizes[1],sizes[2])
})
