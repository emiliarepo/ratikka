import test from 'node:test'
import assert from 'node:assert/strict'
import {CylinderGeometry,InstancedMesh,ShapeUtils,Vector2} from 'three'
import {drained,rainPipes,type Tubes} from '../web/town/buildings/residential/pipes.js'
import {createResidential} from '../web/town/buildings/residential/index.js'
import {dress} from '../web/town/buildings/residential/dress.js'
import {paintedWalls} from '../web/town/buildings/index.js'
import type {Building,Tile} from '../web/town/ground/spatial.js'

type Ring=[number,number][]
function prism(ring:Ring,low:number,top:number){
  const out:number[]=[]
  for(const face of ShapeUtils.triangulateShape(ring.map(p=>new Vector2(...p)),[]))
    for(const v of face)out.push(ring[v][0],top,ring[v][1])
  ring.forEach(([x,z],i)=>{
    const [a,c]=ring[(i+1)%ring.length]
    out.push(x,low,z,x,top,z,a,top,c,x,low,z,a,top,c,a,low,c)
  })
  return new Int16Array(out)
}
const plan:Ring=[[-1500,-600],[1500,-600],[1500,600],[-1500,600]]
const house=(seed:number,extra:object={})=>({id:'bw'+seed,kind:'functional',seed,floors:5,year:1932,base:0,top:16,mesh:true,facade:null,
  tri:prism(plan,0,1600),rings:[[plan.map(([x,z]):[number,number]=>[x/100,z/100])]],...extra})
const ground=(buildings:unknown[]=[],h=0)=>({x:-96,z:-96,factor:1,dim:194,key:'0_0',buildings,ground:new Uint8Array(194**2).fill(6),
  h:new Int16Array(193**2).fill(h),blocked:new Uint8Array(Math.ceil(193**2/8))}) as unknown as Tile
function pipes(b:ReturnType<typeof house>,tile=ground([b]),fronts?:unknown,solids:Parameters<typeof rainPipes>[5]=[],placed:[number,number][]=[]){
  const tubes:Tubes=[]
  rainPipes(b as unknown as Parameters<typeof rainPipes>[0],b,tile,undefined,fronts,solids,0,tubes,placed)
  return {tubes:tubes.map(([m])=>({x:m.elements[12],y:m.elements[13],z:m.elements[14],tall:Math.abs(m.elements[5])})),placed}
}
const seeds=Array.from({length:30},(_,i)=>i*7919+3)

test('a pipe reaches from the eaves to the pavement and misses every window',()=>{
  for(const seed of seeds){
    const b=house(seed),{tubes,placed}=pipes(b),painted=paintedWalls(b,0,0)
    assert.ok(painted&&placed.length>=2,`${placed.length} pipes`)
    assert.ok(tubes.some(t=>t.y+t.tall/2>15.5)&&tubes.some(t=>t.y-t.tall/2<.3))
    assert.ok(tubes.every(t=>t.y-t.tall/2>0&&t.y+t.tall/2<16.01))
    for(const [x,z] of placed)for(const wall of painted.walls)for(const o of wall.openings){
      const a=wall.at(o.left,o.bottom),c=wall.at(o.right,o.bottom),w=Math.hypot(c.x-a.x,c.z-a.z)
      const u=((x-a.x)*(c.x-a.x)+(z-a.z)*(c.z-a.z))/w,off=Math.abs((x-a.x)*(c.z-a.z)-(z-a.z)*(c.x-a.x))/w
      assert.ok(off>.1||u<-.1||u>w+.1,'a pipe across a window')
    }
  }
})

test('pipes start at the pavement on a raised street',()=>{
  const b=house(3),{tubes,placed}=pipes(b,ground([b],80))
  assert.ok(placed.length>=2)
  assert.ok(tubes.every(t=>t.y-t.tall/2>.8))
})

test('shops, balconies and other pipes keep their place',()=>{
  const b=house(3),{placed}=pipes(b),[x,z]=placed[0]
  assert.ok(pipes(b,undefined,undefined,[],[[x,z]]).placed.slice(1).every(([a,c])=>Math.hypot(a-x,c-z)>=2.6))
  const wall=[-15,z,15,z],row={wall,shops:[{x:15,y:0,width:30,kind:'cafe',name:'Kahvila',id:'s'}],doors:[],street:null}
  assert.ok(pipes(b,undefined,[row]).placed.every(([,c])=>Math.abs(c-z)>1),'a pipe across a shop')
})

test('a curved front of many short walls carries few pipes',()=>{
  const arc=(r:number,n:number):Ring=>Array.from({length:n+1},(_,i)=>{const a=(i/n-.5)*1.6;return[Math.round(Math.sin(a)*r),Math.round(Math.cos(a)*r)]})
  const ring:Ring=[...arc(3000,9),...arc(4200,9).reverse()]
  let hung=0
  for(const seed of seeds){
    const {placed}=pipes(house(seed,{tri:prism(ring,0,1600),rings:[[ring.map(([x,z]):[number,number]=>[x/100,z/100])]]}))
    // Wide windows in narrow bays can leave a house no strip of plain wall.
    if(placed.length>1)hung++
    placed.forEach(([x,z],i)=>assert.ok(placed.slice(0,i).every(([a,c])=>Math.hypot(a-x,c-z)>=12),'two pipes close together'))
  }
  assert.ok(hung>seeds.length/2,`${hung} houses with pipes`)
})

test('flat blocks after the 1950s and landmarks have none',()=>{
  const as=(extra:object)=>drained(house(3,extra) as unknown as Building)
  assert.ok(as({}))
  assert.ok(as({kind:'apartment',year:1948}))
  assert.ok(!as({kind:'apartment',year:1966}))
  assert.ok(!as({landmark:'kirkko'}))
  assert.ok(!as({top:3}))
})

test('gutters hang under the level eaves of a pitched roof only',()=>{
  let roofs=0
  for(const seed of seeds){
    const b={...house(seed),kind:'apartment',floors:2,top:6.4,mesh:false,tri:prism(plan,0,640)},styled=dress(b,0,0)
    if(!styled?.roof)continue
    roofs++
    const tubes:Tubes=[],from=styled.finish
    rainPipes(from as unknown as Parameters<typeof rainPipes>[0],from,ground([b]),{shape:styled.roof,overhang:styled.overhang??0},undefined,[],0,tubes,[])
    const long=tubes.filter(([m])=>Math.hypot(m.elements[4],m.elements[6])>4)
    assert.ok(long.length>=2)
    // Level, and outside the walls by the depth of the eaves.
    assert.ok(long.every(([m])=>Math.abs(m.elements[5])<.05&&(Math.abs(m.elements[14])>6.2||Math.abs(m.elements[12])>15.2)))
  }
  assert.ok(roofs>5,`${roofs} roofs`)
})

test('compact tiles retain the downpipes and shoes without the collars',()=>{
  const city={mobile:false},kit=createResidential(undefined,city),tile=ground([house(3)])
  const hung=()=>kit.makeTile(tile,0)?.children.reduce((n,o)=>n+(o instanceof InstancedMesh&&o.geometry instanceof CylinderGeometry?o.count:0),0)??0
  const full=hung()
  city.mobile=true
  const compact=hung()
  assert.ok(compact>0&&compact<full)
  assert.equal(compact%2,0)
  kit.dispose()
})

test('a compact street keeps zinc sills and omits the deep window surrounds',()=>{
  const tile=ground([house(4)])
  function count(mobile:boolean,passes:number){
    const kit=createResidential(undefined,{mobile,level:{passes}})
    const group=kit.makeTile(tile,0)
    assert.ok(group)
    let windows=0
    for(const mesh of group.children)if(mesh instanceof InstancedMesh&&mesh.geometry.hasAttribute('color'))windows+=mesh.count
    group.userData.dispose()
    kit.dispose()
    return windows
  }
  assert.equal(count(true,2),0)
  assert.equal(count(false,0),0)
  assert.ok(count(false,2)>0)
})
