import {test} from 'node:test'
import assert from 'node:assert/strict'
import {BufferAttribute,BufferGeometry,InstancedMesh,Mesh,Vector3,type Object3D} from 'three'
import {frozen} from './fixtures/frozen.mjs'
import {initialLevel,levels,startGraphics} from '../web/render/levels.js'
import {createRata} from '../web/stations/rail/index.js'
import {belowGlass,yardOf} from '../web/stations/rail/central-yard.js'
import {createYard} from '../web/town/landmarks/yard/index.js'
import type {YardData} from '../web/town/landmarks/yard/data.js'

const c=Math.cos(.052),s=Math.sin(.052),world=(u:number,v:number)=>[-200+u*c+v*s,-100-u*s+v*c] as const
const yard:YardData={
  tracks:[{track:1,side:1,points:[[-37,-73],[-37,-500]],stop:[-37,-100],end:-500},{track:2,side:-1,points:[[-42,-73],[-42,-500]],stop:[-42,-100],end:-500}],
  spans:[['bed',6,-73,-500,-44,-44,-35.2,-35.2],['deck',7,-73,-500,-52,-52,-44,-44]],branches:[],supports:[]
}
const [x,z]=world(-42,-500),[q,r]=world(-42,-700)
const paths={yard,rata:{lines:[{points:[[x,3.55,z],[(x+q)/2,3.55,(z+r)/2],[q,3.55,r]]}],footbridge:[[-900,20,-400],[-860,20,-400]],points:[],islands:[],spans:[],portals:[]}}
const at=(root:Object3D,name:string)=>{
  const found:Mesh<BufferGeometry>[]=[]
  root.traverse(o=>{if(o instanceof Mesh&&o.name===name&&o.geometry instanceof BufferGeometry)found.push(o as Mesh<BufferGeometry>)})
  return found
}
function on<T>(level:number,run:()=>T){
  const before=levels.indexOf(initialLevel)
  try{startGraphics(level);return run()}finally{startGraphics(before)}
}

test('on Ultra the railway draws the tracks of Helsinki Central, and elsewhere the yard does',()=>{
  for(const level of [5,4,0])on(level,()=>{
    const laid=!!yardOf(paths),rail=createRata(paths,true),own=createYard(yard,false,laid),[ex,ez]=world(-44.4,-150)
    assert.equal(laid,level===5)
    assert.ok(rail)
    rail.update({},new Vector3(ex,5.75,ez))
    let ties=0
    for(const o of at(rail.group,'Ratapölkyt'))if(o instanceof InstancedMesh)ties+=o.count
    assert.equal(ties>800,laid,`${ties} sleepers`)
    assert.equal(at(own.group,'sleepers').length>0,!laid,'nobody lays them twice')
    assert.equal(at(rail.group,'Ratapihan sepeli').length,laid?1:0)
    own.dispose();rail.dispose()
    assert.equal(rail.group.children.length,0)
  })
})

test('the bed stays below the heads of the rails, and is dry below the glass only',()=>on(5,()=>{
  const rail=createRata(paths,true),[ex,ez]=world(-44.4,-215)
  assert.ok(rail)
  const stuck=frozen(rail.group)
  rail.update({},new Vector3(ex,5.75,ez))
  rail.update({},new Vector3(ex+1,5.75,ez))
  assert.deepEqual(stuck(),[])
  const all=rail.group.children.length
  for(let i=1;i<9;i++)rail.update({},new Vector3(ex+1+i*2,5.75,ez))
  assert.equal(rail.group.children.length,all,'a stretch without wires and weeds is laid once')
  const [clips]=at(rail.group,'Kiskonkiinnitykset')
  assert.ok(clips instanceof InstancedMesh&&clips.visible&&clips.count>50)
  let dry=0,open=0
  for(const mesh of [...at(rail.group,'Sepeli'),...at(rail.group,'Ratapihan sepeli'),...at(rail.group,'Kiskoteräs')]){
    const {position:p,deep}=mesh.geometry.attributes
    assert.ok(p instanceof BufferAttribute&&deep instanceof BufferAttribute)
    for(let i=0;i<p.count;i++){
      const v=(p.getX(i)+200)*s+(p.getZ(i)+100)*c
      if(v< -499)continue
      assert.ok(p.getY(i)>3.08&&p.getY(i)<3.56,'not above the heads of the rails')
      if(v> -217){dry++;assert.ok(deep.getX(i)>0)}
      else if(v< -220){open++;assert.ok(deep.getX(i)<0)}
    }
  }
  assert.ok(dry>200&&open>200)
  rail.dispose()
}))

test('the glass covers tracks 4 to 11',()=>{
  assert.ok(belowGlass(...world(-42,-150))>60-1e-6)
  assert.ok(Math.abs(belowGlass(...world(-42,-228.3))+10)<1e-6)
  assert.ok(belowGlass(...world(6,-150))<0)
})
