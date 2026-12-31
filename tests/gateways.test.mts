import test from 'node:test'
import assert from 'node:assert/strict'
import {gateways} from '../web/town/buildings/solid/gateways.js'
import {entrances} from '../web/town/buildings/residential/entrances.js'
import {paintedWalls} from '../web/town/buildings/index.js'
import type {Instance} from '../web/town/buildings/residential/place.js'
import {frontsOf,generatedRows,type StreetRow} from '../web/town/buildings/shopfronts/model.js'
import type {Building,Tile} from '../web/town/ground/spatial.js'

type P=[x:number,y:number,z:number]
const quad=(a:P,b:P,c:P,d:P)=>[...a,...b,...c,...a,...c,...d]
/** A house 24 m wide and 12 m deep in centimetres, with a passage 3.6 m wide and 3 m high from front to back. */
const W=1200,D=600,TOP=1600,H=300,L=-180,R=180
function house({ends=2,sides=true}={}){
  const front=(z:number,open:boolean)=>open?[
    ...quad([-W,0,z],[L,0,z],[L,TOP,z],[-W,TOP,z]),...quad([R,0,z],[W,0,z],[W,TOP,z],[R,TOP,z]),...quad([L,H,z],[R,H,z],[R,TOP,z],[L,TOP,z])
  ]:quad([-W,0,z],[W,0,z],[W,TOP,z],[-W,TOP,z])
  // The far wall looks the other way.
  const back=(tri:number[])=>{for(let q=0;q<tri.length;q+=9)for(let k=0;k<3;k++)[tri[q+3+k],tri[q+6+k]]=[tri[q+6+k],tri[q+3+k]];return tri}
  return new Int16Array([
    ...front(D,ends>0),...back(front(-D,ends>1)),
    ...quad([W,0,D],[W,0,-D],[W,TOP,-D],[W,TOP,D]),...quad([-W,0,-D],[-W,0,D],[-W,TOP,D],[-W,TOP,-D]),
    ...quad([-W,TOP,D],[W,TOP,D],[W,TOP,-D],[-W,TOP,-D]),
    ...quad([L,H,-D],[R,H,-D],[R,H,D],[L,H,D]),
    ...sides?[...quad([L,0,D],[L,0,-D],[L,H,-D],[L,H,D]),...quad([R,0,-D],[R,0,D],[R,H,D],[R,H,-D])]:[]
  ])
}
const built=(tri:Int16Array,extra:object={})=>({id:'gate',kind:'jugend',seed:6,floors:5,year:1910,base:0,top:16,mesh:true,facade:null,tri,
  rings:[[[[-12,-6],[12,-6],[12,6],[-12,6]]]],...extra})
const street=(h=0)=>({x:-96,z:-96,factor:1,dim:194,key:'0_0',buildings:[],ground:new Uint8Array(194**2).fill(23),
  h:new Int16Array(193**2).fill(h),blocked:new Uint8Array(Math.ceil(193**2/8))}) as unknown as Tile

test('a passage has a ceiling and an opening at each end that looks out of the house',()=>{
  const [gate,...more]=gateways(house(),0)
  assert.equal(more.length,0)
  assert.equal(gate.ceiling,3)
  assert.equal(gate.length,12)
  assert.equal(gate.mouths.length,2)
  for(const {x,z,dx,width} of gate.mouths){
    assert.ok(Math.abs(x)<.01&&Math.abs(Math.abs(z)-6)<.01&&Math.abs(width-3.6)<.01)
    assert.equal(Math.sign(dx),Math.sign(z),'outwards')
  }
  assert.deepEqual([gate.mouths[0].z,0,gate.mouths[1].z].map(z=>gate.along(0,z)),[0,6,12])
  assert.equal(gateways(house({ends:1}),0)[0].mouths.length,1)
})

test('the lamps of a passage hang in its middle, inside the house, and as many as it is long',()=>{
  const [both]=gateways(house(),0),[one]=gateways(house({ends:1}),0)
  assert.equal(both.lamps.length,2)
  assert.equal(one.lamps.length,1)
  for(const gate of [both,one])for(const [x,z] of gate.lamps){
    assert.ok(Math.abs(x)<.01&&Math.abs(z)<4)
    assert.ok(Math.abs(gate.across(x,z))<.01)
  }
  assert.equal(Math.abs(both.across(1.8,2)),1.8)
})

test('a closed recess, a canopy and a high ceiling are no passages',()=>{
  assert.deepEqual(gateways(house({ends:0}),0),[])
  assert.deepEqual(gateways(house({sides:false}),0),[])
  assert.deepEqual(gateways(house(),-7),[])
})

test('no window opens into a passage, and the fronts keep theirs',()=>{
  const walls=(tri:Int16Array)=>paintedWalls(built(tri),0,0,undefined,new Int16Array(193**2))?.walls??[]
  const open=walls(house())
  assert.ok(open.length>=4)
  assert.ok(open.every(w=>Math.abs(w.at((w.lo+w.hi)/2,2).x)>2||Math.abs(w.dz)<.5),'a wall of the passage has bays')
  assert.ok(open.some(w=>w.openings.length>10))
})

test('the frame of a gateway leaves the whole opening free',()=>{
  for(const h of [0,-60,40]){
    const solids:Instance[]=[],b=built(house()),tile=street(h)
    entrances(b as unknown as Parameters<typeof entrances>[0],paintedWalls(b,tile.x+96,tile.z+96,undefined,tile.h),tile,false,solids,0xffffff)
    assert.ok(solids.length>20)
    for(const [{elements:m}] of solids){
      const half=[Math.abs(m[0])+Math.abs(m[8]),Math.abs(m[5]),Math.abs(m[2])+Math.abs(m[10])].map(v=>v/2)
      const low=m[13]-half[1]
      if(Math.abs(m[14])>6.6||low>h/100+2.3)continue
      assert.ok(Math.abs(m[12])-half[0]>1.65,'something stands in the way')
    }
  }
})

test('a curved front in many short pieces has a door every 14 m at most, and windows between them',()=>{
  const n=24,at=(i:number,y:number):P=>[Math.round(Math.sin(i/n*2*Math.PI)*1400),y,Math.round(Math.cos(i/n*2*Math.PI)*1400)]
  const tri=new Int16Array(Array.from({length:n},(_,i)=>[
    ...quad(at(i,0),at(i+1,0),at(i+1,TOP),at(i,TOP)),0,TOP,0,...at(i,TOP),...at(i+1,TOP)]).flat())
  for(const h of [undefined,new Int16Array(193**2)]){
    const walls=paintedWalls(built(tri),0,0,undefined,h)?.walls??[]
    assert.equal(walls.length,n)
    const doors=walls.flatMap(w=>w.openings.filter(o=>o.door).map(o=>w.at((o.left+o.right)/2,0)))
    assert.ok(doors.length>=4&&doors.length<=6,`${doors.length} doors`)
    assert.ok(doors.every((a,i)=>doors.slice(i+1).every(b=>Math.hypot(a.x-b.x,a.z-b.z)>13.9)))
    assert.ok(walls.every(w=>w.openings.some(o=>o.bottom<2)),'a wall lost its window beside the street')
  }
})

test('a shop beside a gateway leaves the way into the yard free',()=>{
  const tile=street(),b=built(house(),{address:'Hämeentie 1'}) as unknown as Building
  const span=({x,width}:{x:number;width:number})=>[+(x-width/2).toFixed(2),+(x+width/2).toFixed(2)]
  // The wall in front runs from -12 to 12 m, and the passage takes the middle 3.6 m with .4 m of stone on each side.
  const sides=(rows:readonly StreetRow[])=>rows.filter(({wall:[,z,,v]})=>z===6&&v===6).flatMap(r=>r.shops.map(span))
  const own=sides(generatedRows(tile,b))
  assert.ok(own.length)
  for(const [l,r] of own)assert.ok(r<=9.81||l>=14.19,`a shop from ${l} to ${r} m`)
  const shop=(x:number,width:number,id:string)=>({x,y:0,width,kind:'cafe',name:'Kahvila',id})
  const listed=(...shops:StreetRow['shops'])=>sides(frontsOf({gate:[{wall:[-12,6,12,6],doors:[],shops}]},tile,b))
  assert.deepEqual(listed(shop(9,8,'n1')),[[5,9.8]],'the wider part stays')
  assert.deepEqual(listed(shop(5,8,'n1')),[[1,9]],'a shop elsewhere stays whole')
  assert.deepEqual(listed(shop(12,4,'n1')),[],'nothing stands in the passage')
  assert.deepEqual(sides(frontsOf({gate:[{wall:[-12,6,12,6],doors:[],shops:[shop(12,8,'n1')]}]},tile,built(house({ends:0})) as unknown as Building)),[[8,16]],'a closed wall keeps its shop')
})
