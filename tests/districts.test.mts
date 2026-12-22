import test from 'node:test'
import assert from 'node:assert/strict'
import {classifyDistrict,DISTRICT_PROFILES,resolveFacadeSpec,type DistrictId} from '../web/town/buildings/residential/districts.js'
import {fitsWallSpan,layout,type Residence} from '../web/town/buildings/residential/layout.js'
import {createResidential} from '../web/town/buildings/residential/index.js'
import type {Tile} from '../web/town/ground/spatial.js'
import * as T from 'three'

function boxBuilding(x:number,z:number,w:number,d:number,h:number,opts:Partial<Residence> & {id?:string;year?:number;landmark?:string}={}):Residence & {id:string;year:number;landmark?:string}{
  // Local coordinates relative to tile centre (cx=x, cz=z), in centimetres.
  const hw=Math.round(w*50),hd=Math.round(d*50),hh=Math.round(h*100)
  const quad=(a:[number,number,number],b:[number,number,number],c:[number,number,number],e:[number,number,number])=>[...a,...b,...c,...a,...c,...e]
  const tri=new Int16Array([
    ...quad([-hw,0,hd],[hw,0,hd],[hw,hh,hd],[-hw,hh,hd]),
    ...quad([hw,0,-hd],[-hw,0,-hd],[-hw,hh,-hd],[hw,hh,-hd]),
    ...quad([hw,0,hd],[hw,0,-hd],[hw,hh,-hd],[hw,hh,hd]),
    ...quad([-hw,0,-hd],[-hw,0,hd],[-hw,hh,hd],[-hw,hh,-hd]),
    ...quad([-hw,hh,hd],[hw,hh,hd],[hw,hh,-hd],[-hw,hh,-hd]),
  ])
  const rings:Residence['rings']=[[[[x-w/2,z-d/2],[x+w/2,z-d/2],[x+w/2,z+d/2],[x-w/2,z+d/2]]]]
  return {
    id:opts.id??'b_test',
    tri,
    rings,
    kind:opts.kind??'apartment',
    seed:opts.seed??42,
    base:opts.base??0,
    top:opts.top??h,
    floors:opts.floors??Math.max(1,Math.round(h/3.2)),
    year:opts.year??1985,
    mesh:opts.mesh??false,
    ...(opts.landmark?{landmark:opts.landmark}:{}),
  }
}

test('classifyDistrict maps representative Helsinki and Espoo coordinates to distinct profiles',()=>{
  const samples:readonly [string,{x:number;z:number;kind?:string;year?:number;floors?:number},DistrictId][]=[
    ['Kruununhaka / Central',{x:300,z:200,kind:'classic',year:1905,floors:5},'central'],
    ['Kallio / Sörnäinen',{x:400,z:-1200,kind:'jugend',year:1928,floors:6},'kallio'],
    ['Vallila / Käpylä',{x:700,z:-2800,kind:'timber',year:1925,floors:3},'vallila'],
    ['Pasila / Ilmala',{x:-600,z:-3000,kind:'office',year:1978,floors:8},'pasila'],
    ['Kalasatama / Nihti',{x:1650,z:-1100,kind:'modern',year:2022,floors:7},'harbour'],
    ['Jätkäsaari',{x:-1800,z:1200,kind:'waterfront',year:2019,floors:6},'harbour'],
    ['Otaniemi / Keilaniemi',{x:-6500,z:100,kind:'campus',year:1966,floors:4},'otaniemi'],
    ['Laajasalo',{x:5200,z:600,kind:'apartment',year:1974,floors:3},'laajasalo'],
  ]
  for(const [name,input,expected] of samples){
    assert.equal(classifyDistrict(input),expected,`expected ${name} to classify as ${expected}`)
    assert.ok(DISTRICT_PROFILES[expected].label.length>0)
  }
})

test('resolveFacadeSpec produces deterministic, distinct architectural treatments per district',()=>{
  const pasila=resolveFacadeSpec({x:-600,z:-3000,kind:'office',year:1978,floors:8,seed:17})
  const vallila=resolveFacadeSpec({x:700,z:-2800,kind:'timber',year:1925,floors:3,seed:17})
  const central=resolveFacadeSpec({x:300,z:200,kind:'jugend',year:1910,floors:5,seed:17})
  const harbour=resolveFacadeSpec({x:1650,z:-1100,kind:'modern',year:2022,floors:7,seed:17})

  assert.equal(pasila.windowStyle,'ribbon-slab')
  assert.equal(pasila.ribbonBands,true)
  assert.equal(vallila.windowStyle,'courtyard-timber')
  assert.equal(vallila.stringCourse,true)
  assert.equal(central.windowStyle,'arched-paired')
  assert.equal(central.cornerPilasters,true)
  assert.equal(harbour.windowStyle,'balcony-grid')
  assert.notEqual(pasila.windowStyle,vallila.windowStyle)
  assert.deepEqual(pasila,resolveFacadeSpec({x:-600,z:-3000,kind:'office',year:1978,floors:8,seed:17}))
})

test('fitsWallSpan rejects clipped spans at setbacks and sloped roofs',()=>{
  const b=boxBuilding(0,0,12,8,12,{kind:'office',floors:4})
  const {planes}=layout(b,3.45)
  const front=Array.from(planes.values()).find(p=>p.hi-p.lo>10)
  assert.ok(front)
  const mid=(front.lo+front.hi)/2
  // Completely inside wall bounds succeeds.
  assert.ok(fitsWallSpan(b,front,0,0,mid,5,1,11))
  // Exceeding roof top fails.
  assert.equal(fitsWallSpan(b,front,0,0,mid,5,1,12.5),null)
  // Extending beyond horizontal corner fails.
  assert.equal(fitsWallSpan(b,front,0,0,mid,6.5,1,11),null)
})

test('createResidential decorates ordinary district buildings without mutating footprints or touching landmarks',()=>{
  const kit=createResidential()
  const pasilaBlock=boxBuilding(-600,-3000,14,10,18,{id:'pasila_1',kind:'office',year:1980,floors:5})
  const landmarkBlock=boxBuilding(300,200,14,10,18,{id:'hero_1',kind:'classic',year:1905,floors:5,landmark:'cathedral'})
  const triBefore=Array.from(pasilaBlock.tri)
  const tile={
    key:'-4_-16',x:-696,z:-3096,i:-4,k:-16,factor:1,dim:194,version:1,
    h:new Int16Array(193*193),ground:new Uint8Array(194*194),blocked:new Uint8Array(Math.ceil(193*193/8)),
    edgePixels:{},props:[],plants:[],
    buildings:[pasilaBlock,landmarkBlock],
  } as unknown as Tile

  const group=kit.makeTile(tile,0)
  assert.ok(group)
  const meshes=group.children.filter((c):c is T.InstancedMesh=>c instanceof T.InstancedMesh)
  assert.ok(meshes.length>=1)
  assert.ok(meshes[0].count>0)
  // Compiled geometry must remain untouched.
  assert.deepEqual(Array.from(pasilaBlock.tri),triBefore)

  // Landmark-only tile produces no stock residential decoration.
  const landmarkOnly=kit.makeTile({...tile,buildings:[landmarkBlock]} as unknown as Tile,0)
  assert.equal(landmarkOnly,null)

  group.userData.dispose?.()
  kit.dispose()
})

test('resolveFacadeSpec honours Helsinki Building Register facade materials (brick, wood, glass, plaster)',()=>{
  const brick=resolveFacadeSpec({x:400,z:-1300,facade:'brick',year:1965,floors:5,seed:7})
  assert.equal(brick.windowStyle,'campus-brick')
  const wood=resolveFacadeSpec({x:400,z:-1300,facade:'wood',year:1925,floors:2,seed:7})
  assert.equal(wood.windowStyle,'courtyard-timber')
  assert.equal(wood.stringCourse,true)
  const glass=resolveFacadeSpec({x:400,z:-1300,facade:'glass',year:2018,floors:6,seed:7})
  assert.equal(glass.windowStyle,'ribbon-slab')
  assert.equal(glass.ribbonBands,true)
  const plaster=resolveFacadeSpec({x:400,z:-1300,facade:'plaster',year:1928,floors:5,seed:7})
  assert.equal(plaster.cornerPilasters,true)
  assert.equal(plaster.stringCourse,true)
})
