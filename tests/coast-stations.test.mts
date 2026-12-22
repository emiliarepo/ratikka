import test from 'node:test'
import assert from 'node:assert/strict'
import {Group} from 'three'
import {Batch,xyz,type Point} from '../web/render/mesh.js'
import {coast,coastHouses,coastIslands} from '../web/stations/rail/coast.js'
import {coastPlan} from '../web/stations/rail/coast-plan.js'
import {stairwell,wellData,wellHole,wellPose} from '../web/stations/rail/stairwell.js'

// Both ends and the width of every platform in use, from a trial bake of the coast line.
const decks:[id:string,x:number,y:number,z:number,u:number,v:number,w:number,width:number][]=[
  ['w125828512',-3740.8,21.88,-5826.2,-4019.6,21.7,-5808.3,9.7],
  ['w125828479',-4558.4,20.85,-5904,-4894.5,21.3,-5996.8,7.7],
  ['w461400195',-5806.5,15.25,-5640.1,-5596.8,18.28,-5813.1,9.3],
  ['r21301390',-7126.5,8.87,-5520,-7415.6,9.57,-5559.6,6.5],
  ['r21301391',-7124.3,8.86,-5502.7,-7499.9,9.62,-5547.5,10.2],
  ['w225975280',-7526.8,9.63,-5531.1,-7124.9,8.83,-5480.7,7.8],
  ['w479462514',-8964.8,20.35,-5400.6,-9192.2,20.67,-5351.2,5.8],
  ['w5380921',-8965.7,20.37,-5385.4,-9192.9,20.68,-5335.7,4.8],
  ['w36842337',-10434.3,27.63,-5254.6,-10652.9,27.98,-5169.1,10.7],
  ['w27443519',-11902.6,27.41,-4723.9,-12169.6,26.79,-4673.6,5.1],
  ['w1310745967',-12128.1,26.95,-4668.1,-11900.2,27.5,-4711,3.8],
  ['w132925890',-13637,26.45,-4195.6,-13411.1,25.09,-4140.4,11.1],
  ['w34248970',-14800.6,17.19,-4111.7,-14572,18.61,-4060.9,10.9],
  ['w34007202',-15820.4,9.95,-4077,-16160.5,10.35,-3945.6,6.4],
  ['w34007203',-16140.4,10.4,-3933.4,-15866.6,10.06,-4038.7,9.3],
  ['w82662880',-19072.8,8.42,-2323,-19296.5,6.24,-2166.3,5.2],
  ['w461441829',-18951.2,8.54,-2389.2,-19172.8,7.89,-2234.3,7.5]
]
const mapped=decks.map(([id,x,y,z,u,v,w,width])=>{
  const {pose,length}=wellPose({points:[[x,y,z],[u,v,w]]}),r=width/2
  const points=([[-r,y,0],[r,y,0],[r,v,length],[-r,v,length],[-r,y,0]] as const).map(([a,h,s])=>xyz(pose,a,h,s))
  return {ids:[id],points}
})
Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>({getContext:()=>null})}})
const islands=coastIslands(mapped),built=coast(islands,new Batch(),new Group())
const wells=islands.flatMap(i=>('wells' in i&&Array.isArray(i.wells)?i.wells:[]).filter(wellData))
const flat=(a:readonly number[],b:readonly number[])=>Math.hypot(a[0]-b[0],a[a.length-1]-b[b.length-1])

test('platforms of a city without coast trains stay as they are',()=>{
  assert.deepEqual(coastHouses(mapped),[])
  const none=coast(mapped,new Batch(),new Group())
  assert.equal(none.links.length+none.lifts.length+none.cuts.length,0)
  // Half a station is no station.
  const [one]=mapped.filter(i=>i.ids[0]==='w34007202')
  assert.equal(coastIslands([one])[0],one)
})

test('all eleven stations have a way in, and nothing is listed twice',()=>{
  assert.equal(coastPlan.length,11)
  assert.deepEqual(coastPlan.flatMap(s=>s.decks).sort(),decks.map(d=>d[0]).sort())
  const parts=coastPlan.flatMap(s=>[...s.ways??[],...s.shafts??[]].map(p=>p.id))
  assert.equal(new Set(parts).size,parts.length)
  for(const s of coastPlan){
    assert.equal(s.tracks.length,s.decks.length)
    assert((s.ways?.length??0)+(s.walks?.length??0)>0,s.name)
  }
})

test('steps and ramps are as steep as real ones',()=>{
  assert.equal(wells.length,coastPlan.flatMap(s=>s.ways??[]).length)
  for(const {id,points,steps} of [...wells,...built.links]){
    const a=points[0],b=points[points.length-1],rise=Math.abs(b[1]-a[1])
    if(steps)assert(rise/steps>.125&&rise/steps<.18,`${id} ${rise/steps}`)
    else assert(rise<=.09*flat(a,b),`${id} ${rise}`)
  }
})

test('a player can walk down every way to the underpass',()=>{
  for(const well of wells){
    const {surface}=stairwell(well,new Batch(),new Batch(),false),{pose,length}=wellPose(well)
    let y=well.points[0][1]
    for(let s=.1;s<length;s+=.2){
      const [x,,z]=xyz(pose,0,0,s),hit=surface(x,z,y)
      assert(hit&&!hit.blocked,`${well.id} at ${s}`)
      y=hit.y
    }
    assert(Math.abs(y-well.points[1][1])<.3,well.id)
  }
})

test('lifts stand clear of the stairs beside them, with room for both doors',()=>{
  const holes=wells.map(w=>({id:w.id,...wellHole(w)}))
  for(const {id,levels:[upper,lower],center,direction} of built.lifts){
    assert(upper-lower>2.8,id)
    assert(Math.abs(Math.hypot(...direction)-1)<1e-9,id)
    for(const h of holes){
      const dx=center[0]-h.pose.x,dz=center[1]-h.pose.z
      const s=dx*h.pose.tx+dz*h.pose.tz,r=dz*h.pose.tx-dx*h.pose.tz
      assert(Math.abs(s-h.s)>h.l/2+.9||Math.abs(r)>h.w/2+.9,`${id} in ${h.id}`)
    }
  }
})

test('passages under the platforms begin at a stair, a lift or another passage',()=>{
  const dug=coastPlan.flatMap(s=>(s.walks??[]).filter(w=>w.dug&&!w.steps).map(w=>({s,w})))
  for(const {s,w} of dug){
    const others=[...(s.ways??[]).map(p=>p.foot),...(s.shafts??[]).map(p=>p.at),
      ...(s.walks??[]).filter(o=>o!==w).flatMap(o=>o.line)]
    assert(w.line.some(p=>others.some(o=>Math.hypot(o[0]-p[0],o[1]-p[1])<2)),`${s.name} ${w.id}`)
  }
})
