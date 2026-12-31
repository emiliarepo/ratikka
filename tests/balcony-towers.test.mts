import test from 'node:test'
import assert from 'node:assert/strict'
import {balconyTowers,towersOf} from '../web/town/buildings/residential/towers.js'
import {paintedWalls} from '../web/town/buildings/index.js'
import {fence,sweep,type WallTile} from '../web/town/buildings/walls.js'
import {blindEnd,secondTone} from '../web/town/buildings/residential/typology.js'
import type {Barrier} from '../web/town/buildings/residential/towers.js'
import {furnish,type Balcony} from '../web/town/buildings/residential/balconies.js'
import type {Instance} from '../web/town/buildings/residential/place.js'
import type {Tile} from '../web/town/ground/spatial.js'

type P=[x:number,y:number,z:number]
const quad=(a:P,b:P,c:P,d:P)=>[...a,...b,...c,...a,...c,...d]
/** A surveyed house of 40 by 12 m and seven floors, in the middle of a tile. */
const X=2000,Z=600,TOP=2574
const tri=new Int16Array([
  ...quad([-X,0,Z],[X,0,Z],[X,TOP,Z],[-X,TOP,Z]),...quad([X,0,-Z],[-X,0,-Z],[-X,TOP,-Z],[X,TOP,-Z]),
  ...quad([X,0,Z],[X,0,-Z],[X,TOP,-Z],[X,TOP,Z]),...quad([-X,0,-Z],[-X,0,Z],[-X,TOP,Z],[-X,TOP,-Z]),
  ...quad([-X,TOP,Z],[X,TOP,Z],[X,TOP,-Z],[-X,TOP,-Z])])
const house=(extra:object={})=>({id:'slab',kind:'apartment' as const,seed:7,floors:7,year:1974,base:0,top:25.74,mesh:true,facade:'concrete',tri,
  rings:[[[[76,90],[116,90],[116,102],[76,102]]]],...extra})
const tile=(ground=1):Tile=>({x:0,z:0,key:'0_0',factor:1,dim:194,ground:new Uint8Array(194**2).fill(ground),h:new Int16Array(193**2),
  blocked:new Uint8Array(4657),buildings:[]}) as unknown as Tile
const plan=(b:ReturnType<typeof house>,at=tile())=>{const p=paintedWalls(b,96,96,undefined,at.h)!;return {p,towers:towersOf(b as never,p,at)}}
const build=(b:ReturnType<typeof house>)=>{const out:Instance[]=[];balconyTowers(b as never,b,tile(),undefined,true,out,[]);return out}
const seeds=Array.from({length:60},(_,i)=>i*7919+3)

test('a surveyed slab house has its stacks in the balcony bays, clear of every other window',()=>{
  let having=0
  for(const seed of seeds){
    const {p,towers}=plan(house({seed}))
    if(towers.length)having++
    for(const t of towers){
      const wall=p.walls.find(w=>w.dx===t.dx&&w.dz===t.dz&&Math.abs((t.x-w.at(w.lo,1).x)*w.dz-(t.z-w.at(w.lo,1).z)*w.dx)<.1)!
      const from=wall.at(wall.lo,1),u=wall.lo+(t.x-from.x)*wall.dx+(t.z-from.z)*wall.dz,bay=Math.floor((u-wall.lo)/wall.pitch)
      assert.equal((bay+seed%251)%3,0)
      for(const o of wall.openings)for(const side of [-1,1])assert.ok(o.right<=u+side*t.w/2+.001||o.left>=u+side*t.w/2-.001,'a side wall crosses a window')
    }
  }
  assert.ok(having>50,`${having} of 60 with stacks`)
})

test('houses of other years have none',()=>{
  for(const b of [house({year:1910,facade:'brick'}),house({year:1935}),house({year:1995}),house({year:null}),house({landmark:'x'})])assert.equal(build(b).length,0)
  assert.ok(build(house()).length>0)
})

test('a stack stands on a lawn and ends above a carriageway',()=>{
  const {towers}=plan(house())
  assert.ok(towers.length)
  const road=plan(house(),tile(7)).towers
  assert.ok(road.length)
  for(const t of road)assert.ok(!t.grounded&&t.foot>4)
})

test('neighbours differ and one house is the same each time',()=>{
  const shape=(seed:number)=>JSON.stringify(build(house({seed})).map(([m,c])=>[...m.elements,c]))
  assert.equal(shape(3),shape(3))
  assert.ok(new Set(seeds.slice(0,20).map(shape)).size>15)
})

test('the side walls that reach the ground stop a walker, and making the tile again adds no more',()=>{
  const b=house({seed:3}),barriers:Barrier[]=[]
  balconyTowers(b as never,b,tile(),undefined,true,[],[],undefined,barriers)
  const [t]=plan(b).towers
  assert.ok(t.grounded&&barriers.length)
  const ground:WallTile & {i:number;k:number}={i:Math.floor(t.x/192),k:Math.floor(t.z/192),walls:[['slab',b.rings[0] as [number,number][][]]]}
  // Along the front of the house, a metre out, straight at the first side wall.
  const x=t.x-t.dz-t.dx*(t.w/2+1),z=t.z+t.dx-t.dz*(t.w/2+1),walk=()=>{const to=sweep(ground,x,z,t.dx*1.5,t.dz*1.5);return !!to}
  assert.ok(walk())
  fence(ground,barriers)
  assert.ok(!walk())
  const count=ground.walls!.length
  fence(ground,barriers)
  assert.equal(ground.walls!.length,count)
  fence(ground)
  assert.equal(ground.walls!.length,1)
})

test('a side wall on the seam of two tiles stands in both, whichever comes first',()=>{
  const seam=192,wall=(x:number):Barrier=>['slab',[[[x,20],[x+.17,20],[x+.17,22],[x,22]]],5]
  const make=(i:number)=>({i,k:0,walls:[] as NonNullable<WallTile['walls']>} as WallTile & {i:number;k:number;walls:NonNullable<WallTile['walls']>}),[a,b]=[make(0),make(1)]
  const at=(i:number,k:number)=>k?undefined:[a,b][i]
  fence(a,[wall(seam+.5),wall(50)],at)
  assert.equal(b.walls.length,1)
  assert.equal(sweep(b,seam+2,21,-2,0),null)
  // Also on a deck at that height, but not on a platform far below.
  assert.equal(sweep(b.fences!,seam+2,21,-2,0,false,5.4),null)
  assert.ok(sweep(b.fences!,seam+2,21,-2,0,false,-12))
  // The house is made again, for another distance.
  fence(a,[wall(seam+.5),wall(50)],at)
  assert.deepEqual([a.walls.length,b.walls.length],[2,1])
  // The neighbour is read again.
  b.walls=[]
  fence(b,[],at)
  assert.equal(b.walls.length,1)
  fence(a,[],at)
  assert.deepEqual([a.walls.length,b.walls.length],[0,0])
})

test('only the short end of a slab house loses its windows',()=>{
  const ends=seeds.filter(seed=>blindEnd(house({seed}),12,40)).length
  assert.ok(ends>30&&ends<56,`${ends} of 60`)
  assert.ok(seeds.every(seed=>!blindEnd(house({seed}),40,40)&&!blindEnd(house({seed,year:1910}),12,40)))
})

test('the second tone is a sister of the first, never far darker or more colourful than brick',()=>{
  const light=([r,g,b]:readonly number[])=>.2126*r+.7152*g+.0722*b,tones=new Set<string>()
  for(const seed of seeds)for(const wall of [{r:.6,g:.57,b:.5},{r:.3,g:.28,b:.25}]){
    const tone=secondTone(seed,wall),share=light(tone)/light([wall.r,wall.g,wall.b])
    assert.ok(share>.54&&share<1.16,`${share}`)
    assert.ok(tone[0]/tone[2]<1.9)
    assert.ok(light(secondTone(seed,wall,true))<light([wall.r,wall.g,wall.b])*.75,'a gable is darker than its wall')
    if(wall.r===.6)tones.add(tone.map(v=>v.toFixed(3)).join())
  }
  assert.equal(tones.size,8)
})

test('all glass columns of a side get a stack, with a pier between a window and a door behind it, and few hang out cloth',()=>{
  for(const seed of seeds.slice(0,30)){
    const b=house({seed}),{p,towers}=plan(b),flats:Balcony[]=[],solids:Instance[]=[]
    balconyTowers(b as never,b,tile(),undefined,true,solids,[],flats)
    assert.ok(flats.filter(f=>f.cloth).length<=2)
    const [t]=towers,side=towers.filter(o=>o.dx===t.dx&&o.dz===t.dz),wall=p.walls.find(w=>w.dx===t.dx&&w.dz===t.dz&&w.spans>2)!
    const bays=Array.from({length:wall.spans},(_,i)=>i).filter(i=>(i+seed%251)%3===0)
    // A bay at the end of the wall may lack the room.
    assert.ok(side.length>=bays.filter(i=>i>0&&i<wall.spans-1).length-1,`${side.length} of ${bays.length}`)
    // At breast height some of the glass is behind wall and some is not.
    const y=t.floors[1]+1.5,cover=solids.map(([m])=>m.elements).filter(e=>Math.abs(e[13]-y)<e[5]/2&&Math.abs((e[12]-t.x)*-t.dz+(e[14]-t.z)*t.dx)<.06)
      .map(e=>{const u=(e[12]-t.x)*t.dx+(e[14]-t.z)*t.dz,h=Math.hypot(e[0],e[2])/2;return [u-h,u+h]}).filter(([l,r])=>r>-t.glass&&l<t.glass)
    let open=0
    for(let i=0;i<200;i++){const u=t.glass*(i/100-1);if(!cover.some(([l,r])=>l<=u&&r>=u))open+=t.glass/100}
    assert.ok(open>1.3&&open<t.glass*2-.4,`${open} of ${t.glass*2} m open`)
  }
})

test('snow lies on every parapet in winter, few balconies have a light, and none has one by day',()=>{
  const flats:Balcony[]=[]
  for(const seed of seeds.slice(0,20))balconyTowers(house({seed}) as never,house({seed}),tile(),undefined,true,[],[],flats)
  const calm=flats.map(f=>({...f,cloth:false})),glow=(items:Instance[])=>items.filter(([,c])=>typeof c!=='number'&&c.r>1.05).length
  assert.ok(furnish(calm,true).length>=calm.length)
  assert.equal(glow(furnish(calm,false)),0)
  assert.equal(glow(furnish(calm,true)),0)
  const lit=calm.filter(f=>glow(furnish([f],false,true))).length/calm.length
  assert.ok(lit>.08&&lit<.25,`${lit} lit`)
})
