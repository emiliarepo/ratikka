import {calm} from './calm-sky.mjs'
import {colour,number,pair,editionOf} from '../web/render/gpu/nodes.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {crest,wallCoverage,type Triangle} from '../web/town/buildings/solid/openings.js'
import {buildingKit,inspectEntries,makeHorizon,plasterPaint} from '../web/town/buildings/index.js'
import {openingData} from '../web/town/buildings/solid/openings.js'
import {Color,Group,Mesh} from 'three'
import {existsSync,readFileSync,readdirSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {hydrate,renderTriangles} from '../web/town/ground/spatial.js'

function rect(x:number,y:number,u:number,v:number):Triangle[]{
  return [[[x,y],[u,y],[u,v]],[[x,y],[u,v],[x,v]]]
}

test('a rectangular wall fits across either diagonal but not beyond any edge',()=>{
  const other:Triangle[]=[[[4,2],[0,2],[0,6]],[[4,6],[0,6],[4,2]]]
  for(const faces of [rect(0,2,4,6),other]){
    const fits=wallCoverage(faces)
    assert.ok(fits(0,4,2,6))
    assert.ok(!fits(-.1,4,2,6))
    assert.ok(!fits(0,4.1,2,6))
    assert.ok(!fits(0,4,1.9,6))
    assert.ok(!fits(0,4,2,6.1))
  }
})

test('jamb and lintel clearance crosses internal diagonals but stops at a rake',()=>{
  const tri:Triangle[]=[[[0,0],[6,0],[6,3]],[[0,0],[6,3],[0,6]]]
  for(const faces of [tri,tri.slice().reverse(),[...tri,...tri],[
    [[0,0],[6,0],[0,6]],[[6,0],[6,3],[0,6]]] satisfies Triangle[]]){
    const fits=wallCoverage(faces)
    assert.ok(fits(.2,4,1,4))
    assert.ok(!fits(.2,4.01,1,4))
    assert.ok(!fits(-.1,2,1,2))
  }
})

test('interior holes and notches survive overlaps, T junctions and duplicated coverage',()=>{
  const left=rect(-4,0,1.1,6)
  const fits=wallCoverage([...left,...left,...rect(1,0,2,2),...rect(1,2.1,2,5),...rect(1.2,0,5,6)])
  assert.ok(fits(-3,4,1,1.9))
  assert.ok(fits(-3,4,2.1,5))
  assert.ok(!fits(-3,4,1,4))
  assert.ok(!fits(-3,4,4,5.1))
  assert.ok(!wallCoverage([])(0,1,0,1))
})

test('crossing sloped edges leave no crack at their intersection',()=>{
  const fits=wallCoverage([[[0,0],[4,0],[0,4]],[[0,0],[4,0],[4,4]]])
  assert.ok(fits(.5,3.5,.1,2))
  assert.ok(!fits(.5,3.5,.1,2.01))
})


const block={id:'stepped',base:0,top:12,floors:3,kind:'office',seed:25,mesh:true}
function shell(parts:Triangle[],depth=0){
  return parts.flatMap(tri=>tri.flatMap(([x,y])=>[x*100,y*100,depth]))
}
// The size of a bay in the first wall, 4 bytes, and then its cells. A line for the drawn ground follows them when there is terrain.
function cellsOf(mesh:ReturnType<ReturnType<typeof buildingKit>['build']>){
  assert.ok(mesh)
  const data=openingData(mesh.geometry),{fieldInfo:f,houseInfo:h}=mesh.geometry.attributes
  assert.ok(data)
  const start=Math.floor(Math.abs(h.getW(0))/4)*4
  return data.slice(start-4,start+4*f.getW(0)*f.getZ(0))
}
test('near and distant walls share the program but refresh their shadows independently',()=>{
  const kit=buildingKit(calm())
  const tile={x:-96,z:-96,buildings:[{...block,tri:new Int16Array(shell(rect(0,0,11.3,12.4)))}]}
  const near=kit.build(tile,new Set())!,far=kit.build({...tile,x:96},new Set())!
  try{
    const first=editionOf(near.material)
    assert.ok(near.material.receivedShadowNode)
    assert.equal(far.material.receivedShadowNode,near.material.receivedShadowNode)
    far.material.shadowWeight.value=0
    assert.notEqual(editionOf(far.material),first)
    assert.equal(editionOf(near.material),first)
    assert.equal(far.material.customProgramCacheKey(),near.material.customProgramCacheKey())
    far.material.shadowWeight.value=1
    assert.equal(editionOf(far.material),first)
  }finally{
    near.geometry.dispose()
    far.geometry.dispose()
    kit.plaster.dispose()
  }
})

function build(parts:number[],x=-96,kind=block.kind,postwar=false,id=block.id){
  const kit=buildingKit({})
  const tri=new Int16Array(parts)
  const mesh=kit.build({x,z:-96,buildings:[{...block,id,kind,tri,postwar}]},new Set())
  assert.ok(mesh)
  const data=openingData(mesh.geometry)
  assert.ok(data)
  const {houseInfo:h,fieldInfo:f}=mesh.geometry.attributes
  const cells=(vertex:number)=>{
    const start=Math.floor(Math.abs(h.getW(vertex))/4)*4
    return Array.from(data.subarray(start,start+4*f.getW(vertex)*f.getZ(vertex)))
  }
  mesh.geometry.dispose()
  kit.plaster.dispose()
  return {cells,f,h}
}

test('street finishes keep a measured wall across detail levels and vary unsurveyed plaster by house',()=>{
  const kit=buildingKit({})
  const tri=new Int16Array(shell(rect(0,0,15,12)))
  function paint(seed:number,deep:boolean,colour?:[string,number,string,number]){
    const house={...block,kind:'functional',tri,seed,colour}
    const mesh=kit.build({x:-96,z:-96,buildings:[house]},new Set(),deep)
    assert.ok(mesh)
    const rgb=mesh.geometry.attributes.color
    const tone=new Color(rgb.getX(0),rgb.getY(0),rgb.getZ(0)).getHex()
    mesh.geometry.dispose()
    return tone
  }
  const survey:[string,number,string,number]=['#907361',.91,'#b5b4b1',1]
  // Kaisaniemenkatu 8 has a cream sample with limited support.
  const weak:[string,number,string,number]=['#e3e1ce',.43,'#babfaa',.72]
  for(const deep of [false,true]){
    assert.equal(paint(25,deep,survey),0x907361)
    assert.equal(paint(25,deep,weak),0xe3e1ce)
  }
  const houses=Array.from({length:32},(_,i)=>paint(i,true))
  assert.ok(new Set(houses).size>=6)
  assert.equal(paint(25,true),houses[25])
  assert.deepEqual(houses,houses.map((_,seed)=>paint(seed,false)))
  // On the five adjoining older fronts at Tehtaankatu and Neitsytpolku,
  // keep saturated ochre, rose and iron red as accents.
  const row=[213982255,844581274,471887203,722957772,1285693863].map(seed=>paint(seed,false))
  const strong=(hex:number)=>(hex>>16)-(hex&255)>(hex>>16)*.34
  assert.ok(row.filter(strong).length<=1)
  assert.ok(houses.filter(strong).length<=Math.ceil(houses.length/5))
  kit.plaster.dispose()
})

test('party walls separate plaster families across split edges regardless of tile order',()=>{
  const front=(id:string,x:number,z=0)=>({id,seed:0,kind:'jugend',
    ring:[[x,z],[x+10,z],[x+10,z+10],[x,z+10],[x,z+4]] as const})
  const a=front('a',0),b=front('b',10.1),c=front('c',20.1)
  const row=plasterPaint([a,b,c])
  assert.deepEqual(plasterPaint([c,b,a]),row)
  assert.notEqual(row.get('a'),row.get('b'))
  assert.equal(row.get('a'),row.get('c'))
  const corner=plasterPaint([a,front('b',10,10)])
  assert.equal(corner.get('a'),corner.get('b'))
  const fixed=plasterPaint([a,{...b,colour:[row.get('a')!,1,null,0]}])
  assert.ok(!fixed.has('b'))
  assert.notEqual(fixed.get('a'),row.get('a'))
})

test('compact stone bases and piers follow old plaster, leaving modern and stone walls alone',()=>{
  const kit=buildingKit({},new Set(),true)
  const tri=new Int16Array(shell(rect(0,0,15,12)))
  function plaster(year:number|null,facade:string|null=null,postwar=false){
    const house={...block,kind:'classic',tri,year,facade,postwar}
    const mesh=kit.build({x:-96,z:-96,buildings:[house]},new Set())
    assert.ok(mesh)
    const flag=mesh.geometry.attributes.houseInfo.getY(0)&1024
    mesh.geometry.dispose()
    return !!flag
  }
  assert.ok(plaster(1959))
  assert.ok(plaster(1904,'other'))
  assert.ok(plaster(null))
  assert.ok(!plaster(null,null,true))
  assert.ok(!plaster(1960))
  assert.ok(!plaster(1910,'stone'))
  assert.ok(!plaster(1910,'metal'))
  kit.plaster.dispose()
})

test('garage cladding keeps storey bands without residential windows or doors',()=>{
  const wall=shell(rect(0,0,15,12))
  const garage=build(wall,-96,'garage')
  assert.equal(garage.f.getZ(0),3)
  assert.ok(garage.h.getZ(0)<0)
  assert.ok(garage.cells(0).every(value=>value===0))
  assert.ok(build(wall,-96,'apartment').cells(0).some(value=>value>0))
})

test('Metro halls lose their packed home windows and a mall keeps only its podium glass',()=>{
  const wall=shell(rect(0,0,15,12))
  const station=build(wall,-96,'apartment',false,'bw897304227')
  assert.ok(station.cells(0).every(value=>value===0))
  const mall=build(wall,-96,'office',false,'bw972283013')
  assert.equal(mall.f.getZ(0),3)
  const top=(_:number,i:number)=>Math.floor(i/4)%3===2
  assert.ok(mall.cells(0).some(value=>value>0))
  assert.ok(mall.cells(0).filter(top).every(value=>value===0))
})

test('garage skyline omits apartment windows on surveyed and extruded walls',()=>{
  const raw=Buffer.from(new Int16Array(shell(rect(0,0,15,12))).buffer).toString('base64')
  for(const tri of [raw,null]){
    const h=makeHorizon({skyline:{'0_0':[[-1.8,12,'garage',[0,0,15,0,15,10,0,10],block.id,block.seed,null,3,tri]]}},
      {u:{skyMid:colour(),horizon:colour(),unaided:number(),night:number(),snow:number(),awake:pair(1,1),shutter:number(1)}},{makeTile:()=>new Group()})
    h.update(96,96,new Set(),1000)
    const mesh=h.root.children[0]
    assert.ok(mesh instanceof Mesh)
    const field=mesh.geometry.attributes.openingField
    assert.ok(field.count>=6)
    for(let i=0;i<field.count;i++)assert.equal(field.getZ(i)+65536*field.getW(i),0)
    mesh.geometry.dispose()
  }
})

test('a lower eave keeps a complete upper pane without glazing a courtyard gap or moving the threshold',()=>{
  const datum=shell(rect(0,0,15,12),100)
  const wall=[...rect(0,0,11,8),...rect(0,8,2.75,11),...rect(5.5,8,11,11)]
  const actual=build([...shell(wall),...datum]).cells(0)
  const normal=build([...shell(rect(0,0,11,12)),...datum]).cells(0)
  assert.deepEqual(actual.slice(0,8),normal.slice(0,8))
  assert.ok(actual[8]>0&&actual[10]/255<.75)
  assert.equal(actual[20],0)
  assert.deepEqual(actual.slice(24,28),normal.slice(24,28))
  const shifted=shell(wall).concat(datum).map((v,i)=>i%3===0?v-19200:v)
  assert.deepEqual(build(shifted,96).cells(0),actual)
})

test('a narrow return admits a compact pane only when its whole surround clears an interior slot',()=>{
  const edge=(gap:number)=>build(shell([
    ...rect(0,0,11,4),...rect(0,8,11,12),
    ...rect(.61,4,2.14,5.5),...rect(.61,5.6,2.14,8),
    ...rect(.61,5.5,.9,5.6),...rect(.9+gap,5.5,2.14,5.6),
  ])).cells(0)
  assert.ok(edge(0)[4])
  assert.equal(edge(.02)[4],0)
  assert.equal(edge(0)[16],0)
})

test('a rake clips a balcony recess before it clips the glass',()=>{
  const datum=shell(rect(0,0,15,12),100)
  const facade=(height:number)=>build([...shell([
    [[0,0],[11,0],[11,12]],[[0,0],[11,12],[0,height]]]),...datum],-96,'apartment').cells(0)
  const plain=facade(12),rake=facade(10.9)
  // Seed 25 puts the first balcony in column two.
  assert.ok(plain[32])
  assert.deepEqual(rake.slice(32,35),plain.slice(32,35))
  assert.notEqual(rake[35],plain[35])
  assert.deepEqual(rake.slice(28,32),plain.slice(28,32))
})

test('a party-wall cut blanks one opening without renumbering later bays',()=>{
  const wall=rect(0,0,11,12)
  const cut=[...rect(0,0,11,4),...rect(0,4,2.75,8),...rect(5.5,4,11,8),...rect(0,8,11,12)]
  const full=build(shell(wall)),actual=build(shell(cut))
  assert.equal(actual.f.getW(0),4)
  assert.equal(actual.f.getZ(0),3)
  const expected=full.cells(0)
  assert.ok(expected[16])
  expected.fill(0,16,20)
  assert.deepEqual(actual.cells(0),expected)
  const moved=cut.slice().reverse().map(t=>[t[1],t[2],t[0]] satisfies Triangle)
  const shifted=shell(moved).map((v,i)=>i%3===0?v-19200:v)
  assert.deepEqual(build(shifted,96).cells(0),expected)
  const behind=build([...shell(cut),...shell(wall,1)])
  assert.deepEqual(behind.cells(0),expected)
  assert.deepEqual(behind.cells(cut.length*3),full.cells(0))
})

test('every wall gives the exact size of a bay and a storey before its cells',()=>{
  const kit=buildingKit({}),tri=new Int16Array(shell(rect(0,0,11.3,12.4)))
  const read=(deep:boolean)=>{
    const mesh=kit.build({x:0,z:0,buildings:[{...block,tri}]},new Set(),deep)
    assert.ok(mesh)
    const {houseInfo:h,fieldInfo:f}=mesh.geometry.attributes,data=openingData(mesh.geometry)
    assert.ok(data)
    const start=Math.floor(Math.abs(h.getW(0))/4)*4,size=[0,2].map(i=>(data[start-4+i]*256+data[start-3+i])*16/65535)
    const cells=Array.from(data.slice(start,start+4*f.getW(0)*f.getZ(0)))
    mesh.geometry.dispose()
    return {size,cells,bays:f.getW(0),rise:Math.max(f.getY(1),f.getY(2))-f.getY(0)}
  }
  const deep=read(true),plain=read(false)
  for(const {size,bays,rise} of [deep,plain]){
    assert.ok(Math.abs(size[0]-11.3/bays)<.001)
    assert.ok(Math.abs(size[1]*rise-12.4)<.005)
  }
  assert.deepEqual(deep.cells,plain.cells)
  kit.plaster.dispose()
})

test('postwar flats keep the entrance and put tall stair lights above it between wide windows',()=>{
  const wall=shell(rect(0,0,17,12))
  const plain=build(wall,-96,'apartment'),flats=build(wall,-96,'apartment',true)
  const cells=flats.cells(0)
  assert.equal(flats.f.count,plain.f.count)
  assert.equal(cells.length,5*3*4)
  for(let i=0;i<5;i++){
    const start=i*12
    assert.deepEqual(cells.slice(start,start+4),plain.cells(0).slice(start,start+4))
    for(const level of [1,2]){
      const [width,sill,head]=cells.slice(start+4*level)
      if(i===2){
        assert.ok(width>0&&width<.2*255&&head-sill>.68*255)
      }else assert.ok(width>.34*255)
    }
  }
})

test('streamed and resident skyline meshes use the same measured openings as the near pass',()=>{
  const parts=shell([...rect(0,0,11,8),...rect(0,8,5.5,12)])
  const raw=Buffer.from(new Int16Array(parts).buffer).toString('base64')
  for(const kind of ['office','postwar'])for(const stream of [false,true]){
    const near=kind==='postwar'?build(parts,-96,'apartment',true):build(parts)
    const h=makeHorizon({skyline:{'0_0':[[-1.8,12,kind,[],block.id,block.seed,null,3,raw]]}},
      {u:{skyMid:colour(),horizon:colour(),unaided:number(),night:number(),snow:number(),awake:pair(1,1),shutter:number(1)}},{makeTile:()=>new Group()},stream)
    h.update(96,96,new Set(),1000)
    const mesh=h.root.children[0]
    assert.ok(mesh instanceof Mesh)
    const field=mesh.geometry.attributes.openingField,data=openingData(mesh.geometry)
    assert.ok(data)
    const start=Math.floor((field.getZ(0)+65536*field.getW(0))/64)*4
    assert.deepEqual(Array.from(data.slice(start,start+near.cells(0).length)),near.cells(0))
    assert.equal(near.cells(0).at(-4),0)
    // Far houses share corners that are the same.
    const corners=Array.from(mesh.geometry.index?.array??Array(field.count).keys())
    assert.equal(corners.length,near.f.count)
    for(const [i,k] of corners.entries()){
      assert.ok(Math.abs(field.getX(k)/128-32-near.f.getX(i))<.004)
      assert.ok(Math.abs(field.getY(k)/128-32-near.f.getY(i))<.004)
    }
    mesh.geometry.dispose()
  }
})

test('a fractional party-wall cut keeps the survey grid and hides only the crossed column in both meshes',()=>{
  const kit=buildingKit({})
  const tri=new Int16Array(shell(rect(0,0,11,12)))
  const raw=Buffer.from(tri.buffer).toString('base64')
  const cuts=[
    [0,...shell([[[1.375,0],[11,0],[11,12]],[[1.375,0],[11,12],[1.375,1.5]]])],
    [1,...shell([[[1.375,1.5],[11,12],[1.375,12]]])]
  ]
  const visible=renderTriangles(tri,cuts,96,96)
  assert.deepEqual([...visible.renderSource],[0,0,1])
  const mesh=kit.build({x:0,z:0,buildings:[{...block,tri,...visible}]},new Set())
  assert.ok(mesh)
  const expected=build([...tri]).cells(0)
  assert.ok(expected[0]&&expected[4]&&expected[8]&&expected[12])
  expected.fill(0,0,12)
  const {position,fieldInfo:f,houseInfo:h,normal}=mesh.geometry.attributes
  assert.equal(position.count,9)
  assert.equal(position.getX(0),97.375)
  assert.equal(f.getW(0),4)
  assert.equal(f.getZ(0),3)
  assert.equal(f.getX(0),.5)
  assert.equal(normal.getZ(8),1)
  const start=Math.floor(Math.abs(h.getW(0))/4)*4
  assert.deepEqual(Array.from(openingData(mesh.geometry)!.slice(start,start+expected.length)),expected)
  for(const stream of [false,true]){
    const far=makeHorizon({skyline:{'0_0':[[-1.8,12,'office',[],block.id,block.seed,null,3,raw,null,false,cuts]]}},
      {u:{skyMid:colour(),horizon:colour(),unaided:number(),night:number(),snow:number(),awake:pair(1,1),shutter:number(1)}},{makeTile:()=>new Group()},stream)
    far.update(96,96,new Set(),1000)
    const proxy=far.root.children[0]
    assert.ok(proxy instanceof Mesh)
    const {openingField:field}=proxy.geometry.attributes
    const corners=Array.from(proxy.geometry.index?.array??Array(field.count).keys())
    assert.equal(corners.length,position.count)
    for(const [i,k] of corners.entries()){
      assert.ok(Math.abs(field.getX(k)/128-32-f.getX(i))<.004)
      assert.ok(Math.abs(field.getY(k)/128-32-f.getY(i))<.004)
    }
    const address=Math.floor((field.getZ(0)+65536*field.getW(0))/64)*4
    const data=openingData(proxy.geometry)
    assert.ok(data)
    assert.deepEqual(Array.from(data.slice(address,address+expected.length)),expected)
    proxy.geometry.dispose()
  }
  mesh.geometry.dispose()
  kit.plaster.dispose()
})

test('cut rows reject out-of-order, incomplete, duplicate and foreign face numbers',()=>{
  const tri=new Int16Array(shell(rect(0,0,11,12)))
  for(const invalid of [[[1],[0]],[[1,4,0,0]],[[0],[0]],[[-1]],[[2]],[[.5]],[[NaN]],[],false]){
    assert.throws(()=>renderTriangles(tri,invalid,0,0),/Bad RC/)
  }
})

test('single-bay returns keep their own rooms across tile boundaries',()=>{
  const keys=(tileX:number)=>{
    const kit=buildingKit({})
    const at=-96-tileX
    const tri=new Int16Array([...shell(rect(at,0,at+3,12)),...shell(rect(at+3,0,at+6,12),90)])
    const mesh=kit.build({x:tileX,z:-96,buildings:[{...block,tri}]},new Set(),true)
    assert.ok(mesh)
    const {houseInfo:h,fieldInfo:f}=mesh.geometry.attributes
    const values=Array.from({length:h.count},(_,i)=>h.getZ(i))
    assert.ok(values.every((v,i)=>f.getW(i)===1&&Math.floor(v)===0))
    assert.equal(new Set(values.slice(0,6)).size,1)
    assert.equal(new Set(values.slice(6)).size,1)
    assert.notEqual(values[0],values[6])
    mesh.geometry.dispose()
    kit.plaster.dispose()
    return values
  }
  assert.deepEqual(keys(-96),keys(96))
})

test('fitted shop and entrance masks keep their ordinals on a split wall',()=>{
  const kit=buildingKit({})
  kit.fronts={stepped:[{wall:[0,0,11,0],shops:[{x:1.375,width:1.7}],doors:[{x:9.625}]}]}
  const tri=new Int16Array(shell([...rect(0,0,5.5,12),...rect(5.5,0,11,12)]))
  const tile={x:-96,z:-96,buildings:[{...block,tri}]}
  const mesh=kit.build(tile,new Set())
  assert.ok(mesh)
  const {houseInfo:h}=mesh.geometry.attributes
  for(let i=0;i<h.count;i++)assert.equal(h.getZ(i)>>1,9)
  assert.equal(kit.build(tile,new Set([block.id])),null)
  mesh.geometry.dispose()
  kit.plaster.dispose()
})

test('a diagonal crest between jambs counts, missing terrain never clamps or wraps',()=>{
  const h=new Int16Array(193**2)
  h[1]=h[193]=120
  assert.equal(crest(h,0,0,1,1),1.2)
  assert.equal(crest(h,1,1,0,0),1.2)
  assert.equal(crest(h,192,192,191,192),0)
  assert.ok(Number.isNaN(crest(h,-.01,0,1,1)))
  assert.ok(Number.isNaN(crest(h,192,0,192.01,1)))
  assert.ok(Number.isNaN(crest(h.subarray(1),0,0,1,1)))
})

test('generated openings follow the pavement while fitted frames and walls outside the tile stay fixed',()=>{
  const kit=buildingKit({})
  const tri=new Int16Array(shell(rect(0,0,11,12)))
  const h=new Int16Array(193**2).fill(110)
  function atlas(grid?:Int16Array,extra:Record<string,unknown>={},depth=0){
    const buildings=[{...block,tri:depth?new Int16Array(shell(rect(0,0,11,12),depth)):tri,...extra}]
    const mesh=kit.build({x:-384,z:-192,buildings,h:grid},new Set())
    assert.ok(mesh)
    const data=cellsOf(mesh)
    mesh.geometry.dispose()
    return data
  }
  const old=atlas(),next=atlas(h)
  assert.ok(next[5]>old[5])
  assert.equal(next[5],Math.ceil((1.15/4+.03)*255))
  assert.equal(next[29],Math.round(1.13/4*255))
  assert.equal(next[31],12) // a door at the new level
  for(let i=0;i<old.length;i++)if(i%12!==5&&i!==31)assert.equal(next[i],old[i])
  assert.deepEqual(atlas(h),next)
  assert.deepEqual(atlas(h,{},9600),atlas(undefined,{},9600))
  assert.deepEqual(atlas(h,{landmark:'custom'}),old)
  const fitted={ratu:285,year:1900}
  assert.deepEqual(atlas(h,fitted),atlas(undefined,fitted))
  const drop=h.slice()
  drop.fill(0,97*193,98*193)
  // The door follows the pavement 30 cm outside, even where the crest
  // under the rest of the frame is higher.
  const entrance=(grid:Int16Array,expected:Uint8Array,height:number)=>{
    const data=atlas(grid),row=expected.slice()
    row[29]=Math.round((height+.03)/4*255)
    row[31]=12
    assert.deepEqual(data,row)
  }
  entrance(drop,next,.77)
  drop.fill(-100,97*193,98*193)
  const exposed=old.slice()
  for(const i of [5,17,41])exposed[i]=Math.ceil((.52/4+.03)*255)
  entrance(drop,exposed,.47)
  kit.fronts={stepped:[{wall:[-288,-96,-277,-96],shops:[],doors:[{x:1}]}]}
  assert.deepEqual(atlas(h),old)
  kit.plaster.dispose()
})

test('a rising street meets each bay separately even above the courtyard floor',()=>{
  const kit=buildingKit({}),tri=new Int16Array(shell(rect(0,0,11,12)))
  function wall(h?:Int16Array){
    const mesh=kit.build({x:-96,z:-96,buildings:[{...block,tri}],h},new Set())
    assert.ok(mesh)
    const cells=cellsOf(mesh)
    mesh.geometry.dispose()
    return cells
  }
  const h=new Int16Array(193**2),flat=wall(h)
  assert.deepEqual(flat,wall())
  for(let z=0;z<193;z++)for(let x=100;x<193;x++)h[z*193+x]=x<102?520:730
  const raised=wall(h)
  assert.equal(raised[7],12) // entrance on the low side
  assert.ok(raised[5]*4/255<.1)
  assert.ok(raised[21]*4/255+4>5.2)
  assert.ok((raised[22]-raised[21])*4/255>=.6)
  assert.deepEqual([...raised.slice(28,36)],Array(8).fill(0))
  for(let i=12;i<raised.length;i+=12)assert.deepEqual(raised.slice(i,i+4),flat.slice(i,i+4))
  kit.plaster.dispose()
})

test('a single door fits a hillside landing too steep for a pair of doors',()=>{
  const kit=buildingKit({}),tri=new Int16Array(shell(rect(0,0,11,12)))
  const h=new Int16Array(193**2)
  for(let i=0;i<h.length;i++)h[i]=115+25*(i%193-103)
  const mesh=kit.build({x:-96,z:-96,buildings:[{...block,tri}],h},new Set())
  assert.ok(mesh)
  const cells=cellsOf(mesh)
  const door=cells.findIndex((v,i)=>i%4===3&&v===12)-3
  assert.ok(door>=4)
  assert.ok(Math.abs(2*cells[door]/255*11/4-.96)<.02)
  assert.ok((cells[door+2]-cells[door+1])*4/255>=1.9)
  mesh.geometry.dispose()
  kit.plaster.dispose()
})

test('a shop front the street has climbed past becomes a cellar window, then plain wall',()=>{
  const kit=buildingKit({})
  const tri=new Int16Array(shell(rect(0,0,11,12)))
  function bays(height?:number){
    const h=height===undefined?undefined:new Int16Array(193**2).fill(height)
    const mesh=kit.build({x:-96,z:-96,buildings:[{...block,tri}],h},new Set())
    assert.ok(mesh)
    const data=cellsOf(mesh)
    const all=Array.from(data)
    mesh.geometry.dispose()
    return {street:[4,16,40].map(i=>all.slice(i,i+4)),upper:all.filter((_,i)=>i%12>=8)}
  }
  const open=bays(),low=bays(110),cellar=bays(180),buried=bays(280)
  for(const bay of low.street)assert.ok(bay[0]>100) // still a shop front
  for(const bay of cellar.street){
    assert.equal(bay[3],85)
    assert.ok(bay[0]>0&&bay[0]<60)
    assert.ok(bay[1]/255*4>1.8) // its sill clears the pavement
  }
  for(const bay of buried.street)assert.deepEqual(bay,[0,0,0,0])
  for(const next of [low,cellar,buried])assert.deepEqual(next.upper,open.upper)
  // The slight lean of a surveyed wall makes no difference.
  const upright=tri.slice()
  for(let i=0;i<tri.length;i+=3)if(tri[i+1]===1200)tri[i+2]+=2
  for(const bay of bays(280).street)assert.deepEqual(bay,[0,0,0,0])
  tri.set(upright)
  // A mapped shop on another wall does not spare this one.
  kit.fronts={[block.id]:[{wall:[0,0,11,0],shops:[],doors:[{x:9.625}]}]}
  for(const bay of bays(280).street)assert.deepEqual(bay,[0,0,0,0])
  kit.plaster.dispose()
})

test('a raised wall base admits plain street panes only on corroborated terrain, never a partial door',()=>{
  const kit=buildingKit({})
  function row(height:number,h?:Int16Array,top=12){
    const tri=new Int16Array(shell(rect(0,height,11,top)))
    const mesh=kit.build({x:-96,z:-96,buildings:[{...block,tri}],h},new Set())
    assert.ok(mesh)
    const data=cellsOf(mesh)
    const bays=[4,16,28,40].map(start=>Array.from(data.slice(start,start+4)))
    mesh.geometry.dispose()
    return bays
  }
  const flat=new Int16Array(193**2)
  const blank=[0,0,0,0],pane=[57,71,163,85]
  const empty=[blank,blank,blank,blank]
  assert.deepEqual(row(.8,flat),[pane,pane,blank,pane])
  assert.deepEqual(row(0,flat),row(0))
  assert.ok(row(0,flat)[2][0])
  assert.deepEqual(row(.8),empty)
  assert.deepEqual(row(1.05,flat),empty)
  assert.deepEqual(row(.8,flat,3.2),empty)
  assert.deepEqual(row(.8,flat.slice().fill(100)),empty)
  assert.deepEqual(row(.8,flat.slice().fill(-200)),empty)
  assert.deepEqual(row(.8,flat.slice().fill(150,97*193,98*193)),empty)
  kit.fronts={stepped:[{wall:[0,0,11,0],shops:[{x:1.375,width:1.7}],doors:[{x:9.625}]}]}
  assert.deepEqual(row(.8,flat),empty)
  kit.plaster.dispose()
})

test('a shallow landing lifts only an existing threshold backed by a measured floor',()=>{
  const kit=buildingKit({})
  const flat=new Int16Array(193**2).fill(16)
  const slab=[0,0,-200,1100,0,-200,1100,0,0,0,0,-200,1100,0,0,0,0,0]
  function atlas(grid?:Int16Array,floor=slab,extra:Record<string,unknown>={},depth=0){
    const tri=new Int16Array([...shell(rect(0,0,11,12),depth),...floor.map((n,i)=>i%3===2?n+depth:n)])
    const tile={x:-384,z:-192,buildings:[{...block,tri,...extra}],h:grid}
    const mesh=kit.build(tile,new Set())
    assert.ok(mesh)
    const data=cellsOf(mesh)
    if(grid)inspectEntries(tile,kit.fronts,(_,e)=>{
      assert.equal(e.before,3*4/255)
      assert.equal(e.after,data[29]*4/255)
    })
    mesh.geometry.dispose()
    return data
  }
  const old=atlas(),expected=old.slice()
  assert.equal(old[29],3)
  expected[29]=Math.ceil(.18*255/4)
  assert.deepEqual(atlas(flat),expected)
  const ramp=flat.slice()
  ramp[97*193+103]=26
  for(const grid of [ramp,flat.subarray(1),flat.slice().fill(9),flat.slice().fill(23)]){
    assert.equal(atlas(grid)[29],3)
  }
  assert.equal(atlas(flat,slab,{},9600)[29],3)
  assert.equal(atlas(flat,[])[29],3)
  assert.equal(atlas(flat,[...slab,0,300,0,100,300,0,100,300,100])[29],3)
  assert.equal(atlas(flat,slab,{mesh:false})[29],3)
  assert.equal(atlas(flat,slab,{landmark:'custom'})[29],3)
  assert.equal(atlas(flat,slab,{ratu:285,year:1900})[29],3)
  kit.fronts={stepped:[{wall:[-288,-96,-277,-96],shops:[],doors:[{x:1}]}]}
  assert.equal(atlas(flat)[29],3)
  kit.plaster.dispose()
})

const pack=process.env.UPHILL_CITY
if(pack)test('compare stock opening atlases across the packed city',()=>{
  const kit=buildingKit({})
  kit.fronts=JSON.parse(readFileSync(pack+'/fronts.json','utf8'))
  let tiles=0,buildings=0,openings=0,affected=0,raised=0,upper=0,shops=0,entries=0,dressed=0,clear=0,sunk=0,doors=0,moved=0
  for(const key of readdirSync(pack+'/tiles').filter(k=>k.endsWith('.rc'))){
    const tile=hydrate(JSON.parse(gunzipSync(readFileSync(pack+'/tiles/'+key)).toString()))
    tiles++
    const highest=tile.h.reduce((a,b)=>Math.max(a,b),-Infinity)/100
    for(const b of tile.buildings){
      const make=(h?:Int16Array)=>kit.build({x:tile.x,z:tile.z,buildings:[b],h},new Set())
      const original=make(),current=make(tile.h)
      if(!original||!current)continue
      buildings++
      const a=openingData(original.geometry),c=openingData(current.geometry)
      assert.ok(a&&c)
      const {houseInfo:q,fieldInfo:f}=original.geometry.attributes
      // Dressed buildings choose bays from the soil line stored after their
      // cells, so only that line can say where an opening may start. Other walls keep a
      // ground line in another format, only for drawing.
      const walls=new Set<number>(),{houseInfo:g,fieldInfo:n}=current.geometry.attributes
      for(let j=0;j<g.count;j+=3){
        const start=Math.floor(Math.abs(g.getW(j))/4)*4,levels=n.getZ(j),bays=n.getW(j)
        if(g.getY(j)%512<256||!bays||walls.has(start))continue
        walls.add(start)
        for(let i=0;i<bays;i++){
          const at=start+4*(levels*bays+i),soil=(c[at+1]+c[at+2])/2/255*2.5-1.25
          for(let level=0;level<levels;level++){
            const cell=start+4*(i*levels+level)
            if(!c[cell])continue
            clear++
            assert.ok(c[cell+2]>c[cell+1]&&level+c[cell+1]/255>soil-.02,key+' '+b.id+' opening below the soil')
          }
        }
      }
      if(walls.size){
        dressed++
        original.geometry.dispose()
        current.geometry.dispose()
        continue
      }
      // The ground lines move the cells of later walls along, so line both tables up wall by wall.
      const aligned=new Uint8Array(a.length)
      let passages=false
      for(let j=0;j<Math.min(q.count,g.count);j+=3){
        const from=Math.floor(Math.abs(g.getW(j))/4)*4,to=Math.floor(Math.abs(q.getW(j))/4)*4,size=4*f.getZ(j)*f.getW(j)
        // The walls of a passage have no windows, and only houses close by know their passages.
        if(!to)continue
        if(f.getW(j)!==n.getW(j)){
          assert.ok(g.getX(j)<-3.5,key+' '+b.id+' loses bays outside a passage')
          aligned.set(a.subarray(to,to+size),to)
          passages=true
          continue
        }
        const cells=c.subarray(from,from+size)
        // A front without a usable door gets one where the pavement meets a floor. Nothing else on it changes.
        const street=cells.findIndex((v,k)=>k%4===3&&v===12)-3
        if(street>=0&&!aligned[to+street+2]){
          doors++
          assert.ok(!cells.some((v,k)=>k%4===3&&v===12&&k!==street+3),key+' '+b.id+' has two street doors on a wall')
          assert.ok(cells[street+2]>cells[street+1]+80,key+' '+b.id+' has a low door')
        }
        aligned.set(cells,to)
      }
      let count=0
      for(let i=4;i<a.length;i+=4){
        if(!a[i])continue
        openings++
        if(a[i+1]===aligned[i+1]||aligned[i+3]===12)continue
        // From afar the wall of a passage can hold the one door of a stepped front. Close by the walls next to it share the doors anew.
        if(passages&&(a[i+3]===5||aligned[i+3]===5)){
          moved++
          continue
        }
        // The street may rise above several floors on the courtyard side.
        const below=!aligned[i]||aligned[i+3]===85&&a[i+3]!==85
        if(!below)assert.ok(aligned[i+1]>a[i+1]&&aligned[i+1]<aligned[i+2])
        count++
        for(let j=0;j<q.count;j+=3){
          const start=Math.floor(Math.abs(q.getW(j))/4)*4
          if(!start||i<start||i>=start+4*f.getZ(j)*f.getW(j))continue
          const row=((i-start)/4)%f.getZ(j)
          if(below){
            if(row){
              const step=(a[start-2]*256+a[start-1])*16/65535
              assert.ok(typeof b.base==='number'&&highest>=b.base+(row+a[i+1]/255)*step-.02,key+' '+b.id+' loses a window above the highest ground')
            }
            if(!aligned[i])assert.deepEqual([...aligned.slice(i,i+4)],[0,0,0,0])
            assert.ok(!aligned[i]||aligned[i+1]<aligned[i+2])
            sunk++
            break
          }
          if(a[i+1]===3){
            assert.equal(row,0)
            assert.equal(a[i],aligned[i])
            assert.equal(a[i+2],aligned[i+2])
            entries++
          }
          if(row)upper++
          else if(a[i+1]===26||a[i+1]===41)shops++
          if(process.env.UPHILL_DETAIL)console.log(key,b.id,row,i/4,a[i+1],aligned[i+1])
          break
        }
      }
      if(count)affected++
      raised+=count
      original.geometry.dispose()
      current.geometry.dispose()
    }
  }
  kit.plaster.dispose()
  assert.ok(dressed&&clear&&entries&&doors)
  console.log({tiles,buildings,openings,affected,raised,upper,shops,entries,dressed,clear,sunk,doors,moved})
})

test('a foundation can bring an existing door into the vertical threshold survey',()=>{
  // Yliskyläntie 2, b750450. The upper corner is slightly off the vertical
  // plane through the base edge. The panel has an exactly vertical normal.
  const wall=[
    2009,1915,236,1929,656,-122,2052,656,429,
    2009,1915,236,1929,1915,-122,1929,656,-122,
  ]
  const panel=[
    2052,656,429,1929,656,-122,1929,603,-122,
    2052,656,429,1929,603,-122,2052,603,429,
  ]
  const kit=buildingKit({})
  function front(parts:number[]){
    const building={...block,id:'b750450',kind:'apartment',base:6.56,top:22,floors:4,
      seed:643483046,tri:new Int16Array(parts)}
    const tile={x:5760,z:-1344,h:new Int16Array(193**2).fill(656),buildings:[building]}
    let reports=0
    inspectEntries(tile,undefined,()=>reports++)
    const mesh=kit.build(tile,new Set())
    assert.ok(mesh)
    const {position,fieldInfo,houseInfo}=mesh.geometry.attributes
    const atlas=openingData(mesh.geometry)
    assert.ok(atlas)
    const start=Math.floor(Math.abs(houseInfo.getW(0))/4)*4
    const levels=fieldInfo.getZ(0),bays=fieldInfo.getW(0)
    assert.equal(bays,2)
    const cells=atlas.slice(start,start+4*levels*bays)
    assert.ok(cells[4*levels]>0)
    assert.equal(cells[4*levels+1],3)
    const survey={cells,positions:position.array.slice(0,wall.length),fields:fieldInfo.array.slice(0,24)}
    mesh.geometry.dispose()
    return {reports,survey}
  }
  const before=front(wall),after=front([...wall,...panel])
  assert.equal(before.reports,0)
  assert.equal(after.reports,1)
  assert.deepEqual(after.survey,before.survey)
  kit.plaster.dispose()
})

test('wall period and rectangular panel flags preserve the pre-1940 cornice and ground line',()=>{
  const heights=new Int16Array(193**2).fill(110)
  const flags=(year:number|null,deep=true)=>{
    const mesh=buildingKit({}).build({x:-96,z:-96,h:heights,buildings:[{...block,tri:new Int16Array(shell(rect(0,0,12,12))),year}]},new Set(),deep)
    assert.ok(mesh)
    const {houseInfo:h}=mesh.geometry.attributes,found=new Set<number>()
    for(let i=0;i<h.count;i++)if(h.getX(i)>=0)found.add(h.getY(i))
    mesh.geometry.dispose()
    return [...found]
  }
  const rectangular=8192,early=2048
  assert.deepEqual(flags(1939),[rectangular+early+1024+512+block.seed])
  for(const year of [0,null])assert.deepEqual(flags(year),[rectangular+512+block.seed])
  for(const [year,period] of [[1940,1],[1959,1],[1960,2],[1989,2],[1990,3]]){
    assert.deepEqual(flags(year),[rectangular+period*2048+512+block.seed])
    assert.deepEqual(flags(year,false),[rectangular+period*2048+block.seed])
  }
  // Only Ultra draws them, and nobody else carries the lines and marks that they need.
  assert.deepEqual(flags(1939,false),[rectangular+early+block.seed])
})

test('phones and High record the same wall plane for glass without drawing Ultra marks',()=>{
  const h=new Int16Array(193**2).fill(110)
  const walls=(plain:boolean)=>{
    const mesh=buildingKit({},new Set(),plain).build({x:-96,z:-96,h,buildings:[{...block,tri:new Int16Array(shell(rect(0,0,12,12)))}]},new Set())
    assert.ok(mesh)
    const {houseInfo:info}=mesh.geometry.attributes,drawn=Array.from({length:info.count},(_,i)=>info.getY(i)).some(v=>v%1024>=512)
    mesh.geometry.dispose()
    assert.equal(drawn,false)
    const {planes,walls}=mesh.userData
    assert.ok(planes instanceof Uint8Array&&walls instanceof Uint8Array)
    const cells=[]
    for(let i=0;i<planes.length;i+=4)if(planes[i+3]){
      assert.equal(walls[i+3],255)
      assert.equal(planes[i],128)
      const normal:number=(planes[i+1]-128)/127
      assert.equal(Math.abs(normal),1)
      // The centre of each four-metre square lies two metres off the wall.
      assert.equal((planes[i+2]-128)/40,-2*normal)
      assert.equal(planes[i+3],32+2*12)
      cells.push(i)
    }
    assert.equal(cells.length,3)
    return {planes,walls}
  }
  assert.deepEqual(walls(true),walls(false))
})

test('surveyed returns carry a drain only in a column free of openings above the pavement',{
  skip:!existsSync(new URL('../web/city/tiles/0_-2.rc',import.meta.url))
},t=>{
  const tile=hydrate(JSON.parse(gunzipSync(readFileSync(new URL('../web/city/tiles/0_-2.rc',import.meta.url))).toString()))
  const b=tile.buildings.find(o=>o.id==='b743098')
  if(!b)return t.skip('No matching survey')
  for(const compact of [false,true]){
    const kit=buildingKit({},new Set(),compact),m=kit.build({...tile,buildings:[b]},new Set())
    assert.ok(m)
    const {houseInfo:h,fieldInfo:f}=m.geometry.attributes,data=openingData(m.geometry)
    assert.ok(data)
    let drains=0
    for(let i=0;i<h.count;i+=3){
      const column=Math.floor(h.getY(i)/16384)-1
      if(column<0)continue
      const levels=f.getZ(i),columns=f.getW(i),first=Math.floor(Math.abs(h.getW(i))/4)
      assert.ok(column<columns)
      assert.equal(h.getZ(i)>>1,0)
      for(let j=0;j<levels;j++)assert.equal(data[4*(first+column*levels+j)],0)
      const foot=(first+columns*levels+column)*4
      if((data[foot]*256+data[foot+1])/65535>.58)drains++
    }
    assert.ok(drains>0,'the street rises above the basement')
    m.geometry.dispose()
    kit.plaster.dispose()
  }
})
