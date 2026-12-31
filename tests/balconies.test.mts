import {createResidential} from '../web/town/buildings/residential/index.js'
import {InstancedMesh,Matrix4,Raycaster,Vector3} from 'three'
import test from 'node:test'
import assert from 'node:assert/strict'
import {hangingBalconies,furnish} from '../web/town/buildings/residential/balconies.js'
import {withStationCanvas} from './fixtures/metro-geometry.mjs'
import {decorate,type DecorationCity} from '../web/town/buildings/decoration.js'
import {buildingKit,paintedWalls} from '../web/town/buildings/index.js'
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
const tile=(height:number):Tile=>({x:0,z:0,plants:[],props:[],key:'0_0',factor:1,dim:194,ground:new Uint8Array(194**2),h:new Int16Array(193**2).fill(height),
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

test('seasonal furnishings keep the same flats and leave about half uncluttered',()=>{
  let summer=0,lights=0
  for(let i=0;i<200;i++){
    const flat={x:i*3,z:17,dx:1,dz:0,w:2.4,floor:6+i%4*3,depth:1.2,rail:1,glazed:false}
    const bright=furnish([flat],false),cold=furnish([flat],true)
    if(bright.length)summer++
    if(cold.some(([,tint])=>typeof tint!=='number'&&tint.r>1))lights++
    assert.deepEqual(furnish([flat],false),bright)
    assert.equal(cold[0][1],0xf5f9ff)
    assert.equal(cold.length>1,bright.length>0)
    assert.ok(bright.every(([,tint])=>typeof tint==='number'))
    for(const [m] of [...bright,...cold]){
      assert.ok(m.determinant()>0)
      assert.ok(Math.abs(m.elements[12]-flat.x)<flat.w/2)
      assert.ok(m.elements[13]>=flat.floor&&m.elements[13]<flat.floor+2)
    }
  }
  assert.ok(summer>=85&&summer<=115)
  assert.equal(lights,summer)
})

test('lit balconies break up a stack and some have only indirect light',()=>{
  let consecutive=0,lit=0,quiet=0
  for(let i=0;i<200;i++){
    const flat={x:83,z:17,dx:1,dz:0,w:2.4,floor:7.45+i*3.48,storey:i,depth:1.2,rail:1,glazed:true,ceiling:2.8}
    const winter=furnish([flat],true)
    if(winter.length===1){consecutive=0;continue}
    assert.ok(++consecutive<=2)
    lit++
    if(winter.length===3)quiet++
  }
  assert.equal(lit,100)
  assert.ok(quiet>=20&&quiet<=45)
})

test('balconies use the season at the end of a tile build',()=>{
  const kit=createResidential(undefined,{mobile:true})
  const ground={...tile(0),buildings:[house('functional')]} as unknown as Tile
  const boxes=(group:NonNullable<ReturnType<typeof kit.makeTile>>)=>{
    const mesh=group.children.find(o=>o instanceof InstancedMesh&&o.geometry.type==='BoxGeometry')
    assert.ok(mesh instanceof InstancedMesh)
    return mesh.instanceMatrix.array.slice(0,mesh.count*16)
  }
  kit.update({season:'winter'})
  const winter=kit.makeTile(ground,0)!
  const expected=boxes(winter)
  winter.userData.dispose()
  for(let pause=0;;pause++){
    kit.update({season:'summer'})
    const job=kit.steps(ground,0)
    let step=job.next(),i=0
    while(!step.done){
      if(i++===pause)kit.update({season:'winter'})
      step=job.next()
    }
    assert.ok(step.value)
    const actual=boxes(step.value)
    step.value.userData.dispose()
    if(i<=pause){assert.notDeepEqual(actual,expected);break}
    assert.deepEqual(actual,expected,'season changed at pause '+pause)
  }
  kit.dispose()
})

test('snow, lamps and summer screens share one box batch across a season change',()=>{
  const kit=createResidential(undefined,{mobile:true})
  const ground={...tile(0),buildings:[house('functional')]} as unknown as Tile
  const group=kit.makeTile(ground,0)!
  const boxes=group.children.filter(o=>o instanceof InstancedMesh&&o.geometry.type==='BoxGeometry')
  assert.equal(boxes.length,1)
  const mesh=boxes[0] as InstancedMesh,initial=mesh.count
  const summer=mesh.instanceMatrix.array.slice(0,initial*16)
  kit.update({season:'winter'})
  assert.notDeepEqual(mesh.instanceMatrix.array.slice(0,mesh.count*16),summer)
  assert.ok(mesh.count<=mesh.instanceMatrix.count)
  kit.update({season:'summer'})
  assert.equal(mesh.count,initial)
  assert.deepEqual(mesh.instanceMatrix.array.slice(0,initial*16),summer)
  group.userData.dispose()
  kit.update({season:'winter'})
  assert.deepEqual(mesh.instanceMatrix.array.slice(0,initial*16),summer)
  kit.dispose()
})

test('cancelled streets stop updating their balconies when the season changes',t=>withStationCanvas(()=>{
  const city:DecorationCity={buildings:buildingKit({}),mobile:true}
  const details=decorate(city,{})
  const ground={...tile(0),i:0,k:0,rails:[],props:[],plants:[],buildings:[house('functional')]} as unknown as Tile
  const writes=t.mock.method(InstancedMesh.prototype,'setMatrixAt')
  // Leave the street at each possible pause, then keep one complete street.
  for(let pause=0;;pause++){
    const job=city.customTile!(ground,0)
    let step=job.next()
    for(let i=0;i<pause&&!step.done;i++)step=job.next()
    if(!step.done){job.return(null);continue}
    assert.ok(step.value)
    writes.mock.resetCalls()
    details.update({season:'winter'})
    assert.ok(writes.mock.callCount()>0)
    step.value.userData.dispose()
    break
  }
  writes.mock.resetCalls()
  details.update({season:'summer'})
  assert.equal(writes.mock.callCount(),0)
  details.dispose()
  city.buildings.plaster.dispose()
}))
