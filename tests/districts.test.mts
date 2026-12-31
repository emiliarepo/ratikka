import test from 'node:test'
import assert from 'node:assert/strict'
import {classifyDistrict,DISTRICT_PROFILES,resolveFacadeSpec,type DistrictId} from '../web/town/buildings/residential/districts.js'
import {fitsWallSpan,layout,type Residence} from '../web/town/buildings/residential/layout.js'
import {createResidential} from '../web/town/buildings/residential/index.js'
import {clearRuns,decorateWalls} from '../web/town/buildings/residential/trim.js'
import {paintedWalls} from '../web/town/buildings/index.js'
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

// Every box of the trim batch with its centre, its half width along the wall and its height.
function trimBoxes(buildings:unknown[],x=-576,z=-3072,fronts?:unknown){
  const kit=createResidential(fronts)
  const tile={
    key:'test',x,z,i:0,k:0,factor:1,dim:194,version:1,
    h:new Int16Array(193*193),ground:new Uint8Array(194*194),blocked:new Uint8Array(Math.ceil(193*193/8)),
    edgePixels:{},props:[],plants:[],buildings,
  } as unknown as Tile
  const group=kit.makeTile(tile,0),mesh=group?.children[0]
  assert.ok(mesh instanceof T.InstancedMesh)
  const matrix=new T.Matrix4(),boxes:{p:T.Vector3;s:T.Vector3;dx:number;dz:number}[]=[]
  for(let i=0;i<mesh.count;i++){
    mesh.getMatrixAt(i,matrix)
    const e=matrix.elements,w=Math.hypot(e[0],e[2])
    boxes.push({p:new T.Vector3(e[12],e[13],e[14]),s:new T.Vector3(w,e[5],Math.hypot(e[8],e[10])),dx:e[0]/w,dz:e[2]/w})
  }
  group?.userData.dispose?.();kit.dispose()
  return boxes
}

test('clearRuns leaves gaps around openings and drops slivers',()=>{
  const openings=[{left:2,right:3,bottom:0,top:2},{left:3.2,right:4,bottom:0,top:2},{left:6,right:7,bottom:3,top:4}]
  assert.deepEqual(clearRuns({openings},0,8,0,1),[[0,1.95],[4.05,8]])
  assert.deepEqual(clearRuns({openings},0,8,2.2,2.8),[[0,8]])
})

test('district trim never crosses a painted window or door',()=>{
  for(const [kind,year,x,z] of [['office',1980,-576,-3072],['jugend',1908,192,192],['functional',1936,192,-1152]] as const){
    const b={...boxBuilding(0,0,26,14,20,{kind,year,floors:5}),facade:'plaster'}
    b.rings=[[[[x+96-13,z+96-7],[x+96+13,z+96-7],[x+96+13,z+96+7],[x+96-13,z+96+7]]]]
    const painted=paintedWalls(b,x+96,z+96)
    assert.ok(painted&&painted.walls.some(w=>w.openings.length>10))
    const boxes=trimBoxes([b],x,z)
    let checked=0
    for(const {p,s,dx,dz} of boxes)for(const wall of painted.walls){
      const origin=wall.at(0,p.y),u=(p.x-origin.x)*wall.dx+(p.z-origin.z)*wall.dz
      const out=-(p.x-origin.x)*wall.dz+(p.z-origin.z)*wall.dx
      if(dx*wall.dx+dz*wall.dz<.99||Math.abs(out)>.15||p.y+s.y/2>b.top-.1)continue
      checked++
      for(const o of wall.openings)assert.ok(
        u+s.x/2<=o.left+.01||u-s.x/2>=o.right-.01||p.y+s.y/2<=o.bottom+.01||p.y-s.y/2>=o.top-.01,
        `${kind} trim at ${u.toFixed(2)}, ${p.y.toFixed(2)} crosses a window`)
    }
    assert.ok(checked>3,`${kind} keeps its trim`)
  }
})

test('no band of a wall runs across the window or the door of a shop',()=>{
  const [x,z]=[-576,-3072],b={...boxBuilding(0,0,26,14,20,{kind:'office',year:1980,floors:5}),facade:'concrete'}
  b.rings=[[[[x+96-13,z+96-7],[x+96+13,z+96-7],[x+96+13,z+96+7],[x+96-13,z+96+7]]]]
  const painted=paintedWalls(b,x+96,z+96)!,wall=painted.walls.find(w=>w.hi-w.lo>25)!,a=wall.at(wall.lo,0),c=wall.at(wall.hi,0)
  /** The bands on this wall at the first floor and at the second, with the shops standing `y` above the foot of the house. */
  const bands=(y:number)=>{
    const shop={y,width:7,kind:'cafe',name:'Kahvila'},fronts={[b.id]:[{wall:[a.x,a.z,c.x,c.z],shops:[{...shop,x:5,id:'n1'},{...shop,x:19,id:'n2'}],doors:[],street:null}]}
    const on=trimBoxes([b],x,z,fronts).flatMap(({p,s,dx,dz})=>{
      const u=(p.x-a.x)*wall.dx+(p.z-a.z)*wall.dz,out=-(p.x-a.x)*wall.dz+(p.z-a.z)*wall.dx
      return dx*wall.dx+dz*wall.dz>.99&&Math.abs(out)<.3&&s.x>1.5&&s.y<.5?[{from:u-s.x/2,to:u+s.x/2,y:p.y}]:[]
    })
    return [1,2].map(j=>on.filter(o=>Math.abs(o.y-j*painted.storey)<.05))
  }
  const [level,above]=bands(.5)
  assert.ok(level.length&&level.every(o=>[5,19].every(at=>o.to<=at-3.5+.01||o.from>=at+3.5-.01)),'on a nearly level street the shops cover the line between the floors')
  assert.ok(above.some(o=>o.to-o.from>20))
  // The street has climbed so far that the line would run across the glass.
  const [low,next]=bands(painted.storey-2)
  assert.deepEqual(low,[])
  assert.ok(next.some(o=>o.to-o.from>20),'the floors above keep theirs')
})

test('the moulded ledge of Ultra keeps off the glass of shops too, and no short piece hangs beside one',()=>{
  const [x,z]=[-576,-3072],b={...boxBuilding(0,0,26,14,20,{kind:'functional',year:1936,floors:6}),facade:'plaster'}
  b.rings=[[[[x+96-13,z+96-7],[x+96+13,z+96-7],[x+96+13,z+96+7],[x+96-13,z+96+7]]]]
  const painted=paintedWalls(b,x+96,z+96)!,wall=painted.walls.find(w=>w.hi-w.lo>25)!,a=wall.at(wall.lo,0),c=wall.at(wall.hi,0),tile={key:'test',x,z,i:0,k:0,factor:1,dim:194,h:new Int16Array(193*193),ground:new Uint8Array(194*194),blocked:new Uint8Array(4657),edgePixels:{},props:[],plants:[],buildings:[b]} as unknown as Tile
  const spec=resolveFacadeSpec({x,z,kind:b.kind,facade:b.facade,year:b.year,floors:b.floors,seed:b.seed})
  assert.ok(spec.stringCourse)
  /** The metres of ledge on this wall, with a shop from 2 to 9 m and one from `from` to 23 m, `y` above the foot of the house. */
  const ledge=(y:number,from:number)=>{
    let long=0
    const shop=(l:number,h:number,id:string)=>({x:(l+h)/2,y,width:h-l,kind:'cafe',name:'Kahvila',id})
    const fit=(part:string,[px,,pz,dx,dz]:readonly number[],[w]:readonly number[])=>{
      if(part==='course'&&dx*wall.dx+dz*wall.dz>.99&&Math.abs((pz-a.z)*wall.dx-(px-a.x)*wall.dz)<.3)long+=w
      return []
    }
    decorateWalls(b,b,tile,true,[],spec,[{wall:[a.x,a.z,c.x,c.z],shops:[shop(2,9,'n1'),shop(from,23,'n2')],doors:[],street:null}],{fit} as unknown as Parameters<typeof decorateWalls>[7])
    return long
  }
  const level=painted.storey-3.2
  assert.ok(Math.abs(ledge(level,16)-6.3)<.4,'a long piece between two shops stays')
  assert.equal(ledge(level,11),0,'a short one goes')
  assert.equal(ledge(painted.storey-2,16),0,'none runs across the glass')
})

test('a sloping foundation leaves the coping level and adds no windows or doors',()=>{
  for(const [kind,year,x,z] of [['office',1980,-576,-3072],['jugend',1908,192,192],['functional',1936,192,-1152]] as const){
    const plain={...boxBuilding(0,0,26,14,20,{kind,year,floors:5}),facade:'plaster'}
    plain.rings=[[[[x+96-13,z+96-7],[x+96+13,z+96-7],[x+96+13,z+96+7],[x+96-13,z+96+7]]]]
    // Two walls carry on 2.4 m below the floor, as compiler/feet.py leaves them on a slope.
    const quad=(...p:number[][])=>[0,1,2,0,2,3].flatMap(i=>p[i])
    const tri=new Int16Array([...plain.tri,
      ...quad([-1300,-240,700],[1300,-240,700],[1300,0,700],[-1300,0,700]),
      ...quad([1300,-240,700],[1300,-240,-700],[1300,0,-700],[1300,0,700])])
    const raised={...plain,tri}
    const read=(b:typeof plain)=>paintedWalls(b,x+96,z+96)?.walls.map(w=>({lo:w.lo,hi:w.hi,spans:w.spans,openings:w.openings}))
    const openings=read(raised)
    assert.ok(openings&&openings.some(w=>w.openings.length>10))
    assert.deepEqual(openings,read(plain))
    assert.ok(openings.every(w=>w.openings.every(o=>o.bottom>=0)))
    // The wall carries the stone courses below grade. Its projecting cap stays the same size.
    const trim=(b:typeof plain)=>trimBoxes([b],x,z).map(({p,s,dx,dz})=>({x:p.x,z:p.z,w:s.x,dx,dz,
      top:Math.round((p.y+s.y/2)*100),bottom:Math.round((p.y-s.y/2)*100)}))
    const before=trim(plain),after=trim(raised)
    assert.deepEqual(after,before)
  }
})

test('a lower roof against a taller wall draws no bar across it',()=>{
  // A 9.5 m wing stands against the long side of an 18 m block.
  const b=boxBuilding(0,0,24,12,18,{kind:'office',year:1980,floors:5})
  const cm=(v:number)=>Math.round(v*100)
  const quad=(...p:number[][])=>[0,1,2,0,2,3].flatMap(i=>p[i].map(cm))
  const y=9.5,wing=[
    ...quad([-6,y,14],[6,y,14],[6,y,6],[-6,y,6]),
    ...quad([-6,0,14],[6,0,14],[6,y,14],[-6,y,14]),
    ...quad([-6,y,6],[6,y,6],[6,18,6],[-6,18,6]),
  ]
  b.tri=new Int16Array([...b.tri,...wing])
  b.rings=[[[[-492,-2982],[-468,-2982],[-468,-2970],[-474,-2970],[-474,-2962],[-486,-2962],[-486,-2970],[-492,-2970]]]]
  const bars=trimBoxes([b]).filter(({p,s})=>Math.abs(p.y-y)<.3&&s.x>11)
  assert.ok(bars.some(({p})=>Math.abs(p.z+2962)<.1),'the free eave keeps its coping')
  assert.ok(!bars.some(({p})=>Math.abs(p.z+2970)<.1),'the wall above the wing stays clear')
})

test('prewar plaster houses keep plain fronts in the slab districts',()=>{
  assert.equal(resolveFacadeSpec({x:-900,z:-2300,kind:'functional',facade:'plaster',year:1936,floors:6,seed:7}).ribbonBands,false)
  assert.equal(resolveFacadeSpec({x:-900,z:-2300,kind:'office',facade:'concrete',year:1974,floors:6,seed:7}).ribbonBands,true)
})
