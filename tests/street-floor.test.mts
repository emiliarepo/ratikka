import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {float,vec3} from 'three/tsl'
import {paintedWalls} from '../web/town/buildings/index.js'
import {carved} from '../web/town/buildings/residential/carving.js'
import {createResidential} from '../web/town/buildings/residential/index.js'
import {decorateWalls} from '../web/town/buildings/residential/trim.js'
import {resolveFacadeSpec} from '../web/town/buildings/residential/districts.js'
import {streetFloor} from '../web/town/buildings/residential/street-floor.js'
import {createFitter,type Crowd,type Unit} from '../web/town/buildings/residential/units.js'
import {localSurface,type Tile} from '../web/town/ground/spatial.js'

type P=[x:number,y:number,z:number]
const quad=(a:P,b:P,c:P,d:P)=>[...a,...b,...c,...a,...c,...d],X=1500,Z=600,TOP=1900
const tri=new Int16Array([...quad([-X,0,Z],[X,0,Z],[X,TOP,Z],[-X,TOP,Z]),...quad([X,0,-Z],[-X,0,-Z],[-X,TOP,-Z],[X,TOP,-Z]),
  ...quad([X,0,Z],[X,0,-Z],[X,TOP,-Z],[X,TOP,Z]),...quad([-X,0,-Z],[-X,0,Z],[-X,TOP,Z],[-X,TOP,-Z])])
/** The front of a house on a street that climbs by `climb` centimetres a metre, and what stands on it. */
function front(kind:string,seed:number,climb=0,facade='plaster',blind=false){
  const b={id:'f',kind,seed,floors:5,year:kind==='functional'?1936:1906,base:0,top:19,mesh:true,facade,tri},tile={key:'0_0',x:-96,z:-96,i:0,k:0,factor:1,dim:194,buildings:[b],ground:new Uint8Array(194**2),h:new Int16Array(193**2),blocked:new Uint8Array(4657)} as unknown as Tile
  for(let i=0;i<tile.h.length;i++)tile.h[i]=Math.max(0,climb*(i%193-81))
  const painted=paintedWalls(b,0,0)!,drawn=painted.walls.find(w=>w.at((w.lo+w.hi)/2,2).z>5.5)!,wall=blind?{...drawn,openings:[]}:drawn,fitter=createFitter()
  const shops=[{left:wall.lo+20,right:wall.lo+26,bottom:-1,top:3.7}]
  streetFloor(fitter,{ground:(x,z)=>localSurface(tile,x,z).y,b,walls:painted.walls,wall,storey:painted.storey,course:painted.storey-.1,foot:()=>.4,paint:0xc8b070,shops,bare:(l,r,_b,_t,least=1)=>r-l>least?[[l,r]]:[]})
  const units=fitter.crowds.flatMap(c=>c.make()),a=wall.at(wall.lo,0)
  const span=({matrix:{elements:e},size:[w]}:Unit)=>{
    const u=wall.lo+(e[12]-a.x)*wall.dx+(e[14]-a.z)*wall.dz
    return [u-w/2,u+w/2,e[13]] as const
  }
  return {fitter,units,wall,shops,span,storey:painted.storey}
}
const stone=(u:Unit)=>/^(block|hewn|ashlar)/.test(u.part)

test('nothing of the street floor is made before the camera is near',()=>{
  const {fitter}=front('classic',12)
  assert.equal(fitter.units.length,0)
  assert.equal(fitter.crowds.length,1)
  const [{middle,far,make}]=fitter.crowds
  assert.ok(middle.distanceTo(new Vector3(0,1.7,20))<far&&middle.distanceTo(new Vector3(0,1.7,90))>far)
  assert.equal(make(),make(),'it is made once')
})

test('blocks end at windows, doors and shops, and stay below the course on any street',()=>{
  for(const kind of ['classic','jugend','functional'])for(const seed of [3,12,77])for(const climb of [0,5]){
    const {units,wall,shops,span,storey}=front(kind,seed,climb),blocks=units.filter(stone)
    assert.ok(blocks.length>30,`${kind} ${seed}: ${blocks.length} blocks`)
    for(const u of blocks){
      const [l,r,y]=span(u),top=y+u.size[1]
      assert.ok(top<storey-.09,`a block reaches up to ${top}`)
      for(const o of [...wall.openings.filter(o=>!o.cellar),...shops])assert.ok(r<=o.left+.01||l>=o.right-.01||top<=o.bottom+.01||y>=o.top-.01,`${kind} ${seed}: a block from ${l} to ${r} at ${y} over an opening`)
    }
  }
})

test('the joints of the blocks are those that the wall paints',()=>{
  const {units,wall,span,storey}=front('classic',12,0,'plaster',true),rows=Math.max(5,Math.floor(storey/.44+.5)),each=wall.pitch/Math.max(2,Math.floor(wall.pitch/1.02+.5))
  const all=units.filter(stone).map(u=>[...span(u),u.size[1]] as const),joints=all.filter(([l,,y])=>all.some(([,r,v])=>Math.abs(r-l)<.01&&Math.abs(v-y)<.01))
  assert.ok(joints.length>100,`${joints.length} joints`)
  for(const [l,,y,high] of joints){
    const row=Math.ceil((y+high-.12)/storey*rows)-1,at=(l-wall.lo)/each+row%2/2
    assert.ok(Math.abs(at-Math.round(at))<.02,`a joint at ${l} in row ${row}`)
  }
})

test('the lowest stones know that they stand in the dirt of the street, and no other does',()=>{
  const {units,span}=front('functional',3)
  for(const u of units.filter(stone))assert.ok(Math.abs(u.bay[0]-span(u)[2])<.01)
})

test('no sliver of a stone stays beside the phone of a door or a box',()=>{
  for(let seed=1;seed<40;seed++){
    const {units,span,wall}=front(seed%2?'classic':'functional',seed),all=units.filter(stone).map(span),door=wall.openings.find(o=>o.door)
    if(door)for(const [l,r,y] of all)if(y<door.bottom+1.56&&y>door.bottom+.9&&l>door.right&&l<door.right+.7)assert.ok(r-l>.3,`${seed}: a stone of ${r-l} m`)
  }
})

test('the stone foot fills a pier from the frame of the window to that of the door, and lies behind neither',()=>{
  let piers=0
  for(const kind of ['functional','classic'])for(let seed=1;seed<14;seed++){
    // Fronts of many lengths, so that the stones fall differently beside the door. The street lies just under the windows, and the foot is as high as it gets.
    const half=X-37*seed,b={id:'f',kind,seed,floors:5,year:kind==='functional'?1936:1906,base:0,top:19,mesh:true,facade:'plaster',tri:tri.map((v,n)=>n%3?v:Math.sign(v)*half),rings:[[[[-half/100,-Z/100],[half/100,-Z/100],[half/100,Z/100],[-half/100,Z/100]]]]},tile={key:'0_0',x:-96,z:-96,i:0,k:0,factor:1,dim:194,buildings:[b],ground:new Uint8Array(194**2),h:new Int16Array(193**2).fill(15),blocked:new Uint8Array(4657)} as unknown as Tile
    const painted=paintedWalls(b,0,0)!,fitter=createFitter(),spec=resolveFacadeSpec({x:0,z:0,kind,facade:'plaster',year:b.year,floors:5,seed})
    decorateWalls(b as unknown as Parameters<typeof decorateWalls>[0],b,tile,true,[],spec,undefined,fitter)
    const all=fitter.crowds.flatMap(c=>c.make()).filter(u=>/^(rock|slab)/.test(u.part)),wall=painted.walls.find(w=>w.at((w.lo+w.hi)/2,2).z>5.5)!,at=wall.at(wall.lo,0)
    const on=all.filter(u=>Math.abs((u.matrix.elements[12]-at.x)*wall.dz-(u.matrix.elements[14]-at.z)*wall.dx)<.4).map(u=>{
      const m=wall.lo+(u.matrix.elements[12]-at.x)*wall.dx+(u.matrix.elements[14]-at.z)*wall.dz
      return [m-u.size[0]/2,m+u.size[0]/2,u.matrix.elements[13]+u.size[1]] as const
    })
    for(const door of wall.openings.filter(o=>o.door)){
      const next=wall.openings.filter(o=>!o.cellar&&o.left>door.right).sort((a,c)=>a.left-c.left)[0]
      if(!next||next.left-door.right<.8||wall.openings.some(o=>o.cellar))continue
      const own=on.filter(([l,,top])=>l>door.right-.01&&l<next.left&&top>next.bottom+.05)
      if(!own.length)continue
      piers++
      const from=Math.min(...own.map(o=>o[0]))-door.right,rest=next.left-Math.max(...own.map(o=>o[1]))
      assert.ok(from<.27,`${kind} ${seed}: the foot starts ${from} m from the door`)
      assert.ok(rest>.14,`${kind} ${seed}: the foot ends ${rest} m from the glass, behind the frame`)
    }
  }
  assert.ok(piers>3,`${piers} piers`)
})

test('a front on the next tile lies on the ground of that tile, and waits until it is there',()=>{
  const [x,z]=[0,0],b={id:'edge',kind:'functional',facade:'plaster',year:1930,seed:3,floors:5,base:0,top:19,mesh:true,tri:new Int16Array([...quad([-X,0,9800],[X,0,9800],[X,TOP,9800],[-X,TOP,9800]),
    ...quad([X,0,8800],[-X,0,8800],[-X,TOP,8800],[X,TOP,8800]),...quad([X,0,9800],[X,0,8800],[X,TOP,8800],[X,TOP,9800]),...quad([-X,0,8800],[-X,0,9800],[-X,TOP,9800],[-X,TOP,8800])]),
    rings:[[[[81,184],[111,184],[111,194],[81,194]]]]}
  const tile=(k:number,high:number,buildings:unknown[])=>({key:`0_${k}`,x,z:z+k*192,i:0,k,factor:1,dim:194,buildings,ground:new Uint8Array(194**2),h:new Int16Array(193**2).fill(high),blocked:new Uint8Array(4657),edgePixels:{},props:[],plants:[]}) as unknown as Tile
  const crowds:Crowd[]=[],units={offer:(_:string,_u:unknown,own:readonly Crowd[])=>{crowds.push(...own)},drop(){},ready:{fronts:float(1),windows:float(1),shops:float(1)},eye:vec3(0)} as unknown as Parameters<typeof createResidential>[3]
  const city=createResidential(undefined,{},undefined,units),own=()=>crowds.flatMap(c=>[...c.make()]).filter(u=>u.part.startsWith('soil')&&u.matrix.elements[14]>193)
  city.makeTile(tile(0,0,[b]),0)
  assert.equal(own().length,0)
  const next=tile(1,-30,[])
  city.makeTile(next,2)
  assert.ok(own().length>10)
  for(const u of own())assert.ok(Math.abs(u.matrix.elements[13]+.304)<.01,`dirt at ${u.matrix.elements[13]}`)
  assert.ok(next.h.length)
  city.dispose()
})

test('a house whose frame is of brick has blocks where it has plaster, as five in six have',()=>{
  for(const kind of ['classic','jugend','functional']){
    assert.ok(front(kind,13,0,'brick').units.filter(stone).length>30,kind)
    assert.equal(front(kind,18,0,'brick').units.filter(stone).length,0,`bare ${kind}`)
  }
})

test('brick has no blocks, and dirt lies along the foot except before doors and shops',()=>{
  const {units,wall,shops,span}=front('classic',12,4,'brick'),dirt=units.filter(u=>u.part.startsWith('soil'))
  assert.equal(units.filter(stone).length,0)
  assert.ok(dirt.length>10)
  for(const u of dirt){
    const [l,r]=span(u)
    for(const o of [...shops,...wall.openings.filter(o=>o.door)])assert.ok(r<=o.left+.01||l>=o.right-.01)
    assert.ok(Math.abs(u.matrix.elements[1]/Math.hypot(u.matrix.elements[0],u.matrix.elements[2]))<.06,'it climbs with the pavement')
  }
})

test('the shapes have whole faces and few of them far off',()=>{
  const steps=carved({materials:['plaster','granite'],parts:new Map()})
  let step=steps.next()
  while(!step.done)step=steps.next()
  const {materials,parts}=step.value
  assert.ok(['dirt','moss','steel'].every(m=>materials.includes(m)))
  for(const [name,levels] of parts)for(const {position,normal,index,open,wear,material} of levels){
    const n=position.length/3
    assert.ok([open,wear,material].every(l=>l.length===n)&&normal.length===3*n,name)
    assert.ok(position.every(Number.isFinite)&&index.every(i=>i<n)&&index.length%3===0,name)
    for(let i=0;i<n;i++)assert.ok(Math.abs(Math.hypot(normal[3*i],normal[3*i+1],normal[3*i+2])-1)<.001,name)
  }
  const [near,far]=parts.get('block-0')!
  assert.ok(near.index.length/3<400&&far.index.length/3<24)
})

test('houses have hatches, boxes, plates and the like, each on a free piece of wall',()=>{
  const seen=new Set<string>()
  for(let seed=1;seed<60;seed++){
    const {units,wall,shops,span}=front(seed%2?'classic':'functional',seed)
    for(const u of units)if(/^(hatch|cabinet|duct|anchor|scraper|plates)$/.test(u.part)){
      seen.add(u.part)
      const at=span(u),u0=(at[0]+at[1])/2
      assert.ok(![...wall.openings,...shops].some(o=>o.left<u0+.05&&o.right>u0-.05&&o.bottom<at[2]+.1&&o.top>at[2]),`${u.part} of ${seed} at ${u0}`)
    }
  }
  assert.ok(seen.size>=3,[...seen].join())
})
