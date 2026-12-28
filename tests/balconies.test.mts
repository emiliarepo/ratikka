import {createResidential} from '../web/town/buildings/residential/index.js'
import {InstancedMesh,Matrix4,Raycaster,Vector3} from 'three'
import test from 'node:test'
import assert from 'node:assert/strict'
import {hangingBalconies} from '../web/town/buildings/residential/balconies.js'
import {paintedWalls} from '../web/town/buildings/index.js'
import type {Instance} from '../web/town/buildings/residential/place.js'
import type {Tile} from '../web/town/ground/spatial.js'

type P=[x:number,y:number,z:number]
const quad=(a:P,b:P,c:P,d:P)=>[...a,...b,...c,...a,...c,...d]
/** A house of 32 by 12 m, in centimetres, in the middle of a tile. */
const X=1600,Z=600,TOP=1700
const tri=new Int16Array([
  ...quad([-X,0,Z],[X,0,Z],[X,TOP,Z],[-X,TOP,Z]),...quad([X,0,-Z],[-X,0,-Z],[-X,TOP,-Z],[X,TOP,-Z]),
  ...quad([X,0,Z],[X,0,-Z],[X,TOP,-Z],[X,TOP,Z]),...quad([-X,0,-Z],[-X,0,Z],[-X,TOP,Z],[-X,TOP,-Z]),
  ...quad([-X,TOP,Z],[X,TOP,Z],[X,TOP,-Z],[-X,TOP,-Z])])
const house=(kind:string,extra:object={})=>({id:'balcony',kind,seed:7,floors:5,year:1935,base:0,top:17,mesh:true,facade:null,tri,
  rings:[[[[80,90],[112,90],[112,102],[80,102]]]],...extra})
const tile=(height:number):Tile=>({x:0,z:0,key:'0_0',factor:1,dim:194,ground:new Uint8Array(194**2),h:new Int16Array(193**2).fill(height),
  blocked:new Uint8Array(4657),buildings:[]}) as unknown as Tile
const doors=(b:ReturnType<typeof house>,height=0)=>paintedWalls(b,96,96,undefined,tile(height).h)!.walls.flatMap(w=>w.openings.filter(o=>o.balcony))
const build=(b:ReturnType<typeof house>,height=0)=>{const out:Instance[]=[];hangingBalconies(b as never,b,tile(height),undefined,out);return out}
/** Parts that reach further out than a railing at the door. */
const reach=(parts:readonly Instance[])=>parts.filter(([m])=>Math.abs(m.elements[14]-96)>6.3)

test('balconies hang from the third floor up and never under the eaves',()=>{
  for(const kind of ['jugend','functional']){
    const found=doors(house(kind))
    assert.ok(found.length>=2,kind)
    for(const o of found)assert.ok(o.bottom>4.2&&o.top<14.5,`${kind} ${o.bottom}`)
  }
})

test('halls, low houses and homes of later years have none',()=>{
  assert.equal(doors(house('functional',{floors:3})).length,0)
  assert.equal(doors(house('modern')).length,0)
  assert.equal(doors(house('functional',{landmark:'x'})).length,0)
})

test('a balcony hangs clear of the people below, and a door without one gets a railing',()=>{
  const free=reach(build(house('functional')))
  assert.ok(free.length)
  for(const [m] of free)assert.ok(m.elements[13]>4.2)
  const b=house('functional'),parts=build(b,600)
  const exposed=doors(b,600)
  assert.equal(exposed.length,doors(b).length)
  assert.ok(exposed.length)
  assert.equal(reach(parts).length,0,'the ground is too near')
  assert.equal(parts.length,exposed.length*3)
  assert.equal(doors(b,1400).length,0)
  assert.equal(build(b,1400).length,0,'a buried doorway needs no railing')
})

test('close phone windows have a thin folded sill and no bars over the plaster or arch',()=>{
  const kit=createResidential(undefined,{mobile:true})
  for(const b of [house('classic',{year:1925}),house('classic',{year:null}),house('office',{facade:'brick',year:1965}),house('functional',{facade:'concrete'})]){
    const ground={...tile(0),buildings:[b]} as unknown as Tile
    const frames=(level:number)=>kit.makeTile(ground,level)?.children.find(o=>o instanceof InstancedMesh&&o.geometry.type==='BufferGeometry')
    const mesh=frames(0)
    assert.ok(mesh instanceof InstancedMesh)
    assert.equal(frames(1),undefined)
    const matrix=new Matrix4()
    mesh.getMatrixAt(0,matrix)
    const hit=(x:number,y:number)=>{
      const start=new Vector3(x,y,3).applyMatrix4(matrix)
      const ray=new Raycaster(start,new Vector3(0,0,-1).transformDirection(matrix),0,1)
      return ray.intersectObject(mesh)[0]?.distance
    }
    assert.ok(Number.isFinite(hit(0,-.53)))
    assert.equal(hit(.52,-.53),undefined)
    assert.equal(hit(0,3),undefined)
    const size=new Vector3().setFromMatrixScale(matrix)
    assert.ok(size.y<.05&&size.z<.1)
  }
  kit.dispose()
})

test('a house from 1922 has an open balustrade even when classified as functional',()=>{
  const parts=reach(build(house('functional',{year:1922})))
  const sizes=parts.map(([m])=>new Vector3().setFromMatrixScale(m))
  assert.ok(sizes.some(p=>p.x>1.5&&p.z>.7&&p.y<=.12),'thin slab')
  assert.ok(sizes.some(p=>p.x<.03&&p.y>.85&&p.z<.03),'iron bars')
  assert.ok(!sizes.some(p=>p.x>1&&p.y>.4),'no solid panel')
})
