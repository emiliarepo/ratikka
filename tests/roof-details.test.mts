import test from 'node:test'
import {Box3} from 'three'
import assert from 'node:assert/strict'
import {DORMER,roofPlan} from '../web/town/buildings/roofs/plan.js'
import {createRoofs} from '../web/town/buildings/roofs/index.js'
import {createSteam} from '../web/town/buildings/roofs/steam.js'
import type {Tile} from '../web/town/ground/spatial.js'

type Point=[x:number,y:number,z:number]
/** A house 30 m long along x with a roof that is the same from end to end. `edge` is its outline, z and height in metres. */
function hall(edge:readonly [z:number,y:number][],turn=0,long=30){
  const tri:number[]=[],c=Math.cos(turn),s=Math.sin(turn)
  const put=(...points:Point[])=>{for(const [x,y,z] of points)tri.push(...[x*c-z*s,y,x*s+z*c].map(v=>Math.round(v*100)))}
  for(let i=1;i<edge.length;i++){
    const [z,y]=edge[i-1],[w,v]=edge[i],a=-long/2,b=long/2
    put([a,y,z],[b,v,w],[b,y,z]);put([a,y,z],[a,v,w],[b,v,w])
  }
  return new Int32Array(tri)
}
const gable=[[-6,18],[0,22],[6,18]] as const,flat=[[-6,18],[6,18]] as const
// 63 degrees up to the first floor of the attic, then a low top.
const mansard=[[-6,18],[-4.5,21],[0,22.5],[4.5,21],[6,18]] as const
const plan=(edge:readonly (readonly [number,number])[],turn=0,seed=5)=>roofPlan({tri:hall(edge as [number,number][],turn),base:0,seed})

test('chimneys stand on the ridge and snow rails run above both eaves',()=>{
  for(const turn of [0,.4,1.3,2.9]){
    const {chimneys,rails,dormers}=plan(gable,turn)
    assert.ok(chimneys.length>=1&&chimneys.length<=3,`${chimneys.length} chimneys`)
    for(const {x,y,z} of chimneys)
      assert.ok(Math.abs(-x*Math.sin(turn)+z*Math.cos(turn))<.7&&Math.abs(y-22)<.4)
    assert.equal(rails.length,2)
    for(const r of rails)assert.ok(r.y>18&&r.y<18.6&&r.width>29)
    assert.equal(dormers.length,0)
  }
})

test('only the steep part of a mansard roof has dormers, and they stay on it',()=>{
  for(const turn of [0,.7,2]){
    const {dormers}=plan(mansard,turn)
    assert.ok(dormers.length>=12,`${dormers.length} dormers`)
    for(const {x,y,z,dx,dz} of dormers){
      const u=x*Math.cos(turn)+z*Math.sin(turn),v=-x*Math.sin(turn)+z*Math.cos(turn)
      assert.ok(Math.abs(u)+DORMER.width/2<15&&y>18&&y+DORMER.height<21)
      // The front looks away from the house.
      assert.ok((-dz*-Math.sin(turn)+dx*Math.cos(turn))*v>0)
    }
    for(const [i,a] of dormers.entries())for(const b of dormers.slice(i+1))
      assert.ok(Math.hypot(a.x-b.x,a.z-b.z)>DORMER.width+.5,'two dormers in one place')
  }
})

test('flat roofs keep clear, and so do sheds, landmarks and far tiles',()=>{
  assert.deepEqual(plan(flat),{chimneys:[],rails:[],dormers:[]})
  const kit=createRoofs(),house={id:'b1',mesh:true,kind:'jugend',base:0,top:22,seed:5,tri:hall(gable as unknown as [number,number][]),rings:[]}
  const tile=(extra:object)=>({x:0,z:0,key:'0_0',buildings:[{...house,...extra}]}) as unknown as Tile
  const near=kit.makeTile(tile({}),0),middle=kit.makeTile(tile({}),1)
  assert.ok(near&&middle)
  // From a distance the coping stands in for the chimney pots.
  const peak=new Box3().setFromObject(near).max.y
  assert.ok(peak>23&&Math.abs(peak-new Box3().setFromObject(middle).max.y)<.06)
  near.userData.dispose()
  middle.userData.dispose()
  assert.equal(kit.makeTile(tile({}),2),null)
  for(const extra of [{mesh:false},{kind:'small'},{landmark:'kirkko'},{top:5}])assert.equal(kit.makeTile(tile(extra),0),null)
  kit.dispose()
})

test('a city that turns out to be on a phone gets none',()=>{
  const city={mobile:false},kit=createRoofs(city)
  const tile={x:0,z:0,key:'0_0',buildings:[{id:'b1',mesh:true,kind:'jugend',base:0,top:22,seed:5,tri:hall(gable as unknown as [number,number][]),rings:[]}]} as unknown as Tile
  assert.ok(kit.makeTile(tile,0))
  city.mobile=true
  assert.equal(kit.makeTile(tile,0),null)
  kit.dispose()
})

test('a roof ladder follows its pitch and stops at the ridge',()=>{
  for(const turn of [0,.45,1.27]){
    for(const {run,slope,y} of plan(gable,turn).rails){
      assert.ok(run>5&&run<5.7)
      assert.ok(Math.abs(slope-2/3)<.002)
      assert.ok(y+run*slope<=22.1)
    }
    for(const {run} of plan(mansard,turn).rails)assert.equal(run,0)
  }
})

test('the same few chimneys steam every time',()=>{
  const steam=createSteam(),flues=Array.from({length:400},(_,i)=>[i*7,20,0,i*.618034%1]).flat()
  const warm=()=>[...steam.over(flues)!.geometry.getAttribute('flue').array]
  const first=warm()
  assert.ok(Math.abs(first.length/flues.length-.24)<.01,String(first.length/flues.length))
  assert.deepEqual(warm(),first)
})

// Three frees every row that is still on a shape when it goes, also those that other shapes draw with.
test('chimneys that are left behind keep their hands off the quad of the others',()=>{
  const steam=createSteam(),[left,kept]=[0,40].map(x=>{
    const mesh=steam.over([x,20,0,.1,x+5,20,0,.2])
    assert.ok(mesh)
    return mesh
  })
  const g=left.geometry,quad=kept.geometry
  assert.equal(g.index,quad.index)
  let gone=0
  g.addEventListener('dispose',()=>{
    gone++
    assert.equal(g.index,null)
    assert.ok(!Object.values(g.attributes).some(row=>Object.values(quad.attributes).includes(row)))
  })
  left.userData.dispose()
  assert.equal(gone,1)
  assert.ok(quad.index&&quad.attributes.position)
  // The shader has multiplied the colour by its share already. Once more, and the steam stands dark before a dawn.
  assert.ok(!Array.isArray(kept.material)&&!kept.material.premultipliedAlpha)
})
