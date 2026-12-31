import test from 'node:test'
import assert from 'node:assert/strict'
import {Mesh,InstancedBufferGeometry,type Object3D} from 'three'
import {besideQuays,bedrock,fitBedrock,type RockTile} from '../web/town/ground/rock/field.js'
import {tidyQuays} from '../web/town/ground/courts.js'
import {sweep} from '../web/town/buildings/walls.js'
import {waterline} from '../web/town/ground/bank.js'
import {terrainKit} from '../web/town/ground/terrain.js'
import {noLand} from './far-land.mjs'
import {calm} from './calm-sky.mjs'

const GRASS=1,WOOD=2,ROCK=4,ROAD=7
// A bank rising 1.5 m per metre between x 90 and 100, clear of the sea.
function tile(paint:(x:number,z:number)=>number,walls?:RockTile['walls']){
  const h=new Int16Array(193*193),ground=new Uint8Array(194*194)
  for(let z=0;z<193;z++)for(let x=0;x<193;x++)h[z*193+x]=300+150*Math.min(10,Math.max(0,x-90))
  for(let z=0;z<194;z++)for(let x=0;x<194;x++)ground[z*194+x]=paint(x-1,z-1)
  return {key:'0_0',x:0,z:0,h,ground,dim:194,factor:1,blocked:new Uint8Array(Math.ceil(193*193/8)),...(walls?{walls}:{})}
}
const weight=(map:Uint8Array,x:number,z:number,channel=0)=>map[2*(z*193+x)+channel]

test('a steep grass bank with no rock on the map stays grass',()=>{
  assert.equal(bedrock(tile(()=>GRASS)),null)
  assert.equal(bedrock(tile(()=>ROAD)),null)
})

test('mapped rock climbs the face beside it and stops on level grass',()=>{
  const rock=bedrock(tile(x=>x>=86&&x<93?ROCK:GRASS))
  assert.ok(rock)
  assert.ok(weight(rock.map,90,100)>240)
  assert.ok(weight(rock.map,97,100)>150,'the unmapped upper face')
  assert.equal(weight(rock.map,110,100),0,'level grass above')
  assert.equal(weight(rock.map,60,100),0)
})

test('trees let ledges through on a steep face only',()=>{
  const rock=bedrock(tile(()=>WOOD))
  assert.ok(rock)
  const face=weight(rock.map,95,100)
  assert.ok(face>60&&face<128,'patches, not a solid cliff')
  assert.equal(weight(rock.map,40,100),0)
  assert.equal(rock.boulders.length,0)
})

test('a face beside a road is cut and one far from works is natural',()=>{
  const near=bedrock(tile(x=>x<82?ROAD:x<101?ROCK:GRASS)),far=bedrock(tile(x=>x>85&&x<101?ROCK:GRASS))
  assert.ok(near&&far)
  assert.ok(weight(near.map,95,100,1)>200)
  assert.equal(weight(far.map,95,100,1),0)
})

test('every boulder blocks its own metre and keeps clear of paving',()=>{
  const paint=(x:number)=>x<70?ROAD:x>88&&x<101?ROCK:GRASS
  const open=tile(paint),rock=fitBedrock(open)
  assert.ok(rock&&rock.boulders.length>4)
  for(const [x,y,z,r] of rock.boulders){
    const p=z*193+x
    assert.ok(open.blocked[p>>3]&1<<(p&7))
    assert.equal(y,open.h[p]*.01)
    assert.ok(x-r>72&&r<1.1)
  }
  const walled=tile(paint,[]),same=fitBedrock(walled)
  assert.deepEqual(same?.boulders,rock.boulders)
  assert.equal(walled.walls?.length,rock.boulders.length)
  // It stops whoever walks into it, but nobody in a station deep below or on a bridge high above.
  for(const [x,y,z] of rock.boulders){
    const pass=(height:number)=>Array.from({length:20},(_,i)=>sweep(walled,x-2+i/10,z,.1,0,false,height)).every(Boolean)
    assert.deepEqual([y-20,y,y+20].map(pass),[true,false,true])
  }
})

test('near rock adds one instanced mesh and releases it with the ground',()=>{
  const kit=terrainKit({bounds:[0,0,192,192]},noLand([0,0,192,192]),calm())
  const source=tile(x=>x>88&&x<101?ROCK:GRASS),bed=fitBedrock(source)
  const facet=(field:Object3D)=>field.children.find((o):o is Mesh=>o instanceof Mesh&&o.geometry instanceof InstancedBufferGeometry)
  const near=kit.create({...source,bedrock:bed},0),mesh=facet(near)
  assert.ok(mesh)
  let released=0
  mesh.geometry.addEventListener('dispose',()=>released++)
  assert.equal(facet(kit.create({...source,bedrock:bed},2)),undefined)
  assert.equal(facet(kit.create({...source,bedrock:null},0)),undefined)
  near.userData.dispose()
  assert.equal(released,1)
})

test('rocks keep their material at every level of a tile, or their shader would be built again',()=>{
  const kit=terrainKit({bounds:[0,0,192,192]},noLand([0,0,192,192]),calm())
  const source=tile(x=>x<70?ROAD:x>88&&x<101?ROCK:GRASS),here={...source,bedrock:fitBedrock(source)}
  const rocks=(field:Object3D)=>field.children.find((o):o is Mesh=>o instanceof Mesh)
  let field=kit.create(here,1),gone=0
  const {material}=rocks(field)??{}
  assert.ok(material&&!Array.isArray(material))
  material.addEventListener('dispose',()=>gone++)
  for(const level of [0,2,1] as const){
    const next=kit.create(here,level,field.material)
    field.userData.dispose(true)
    field=next
    if(level<2)assert.equal(rocks(field)?.material,material,'level '+level)
  }
  assert.equal(gone,0)
  field.userData.dispose()
  assert.equal(gone,1)
})

test('waterline detail follows low natural land, respects paving and leaves a bathing beach open',()=>{
  const {u}=calm()
  function coast(id:number,blocked=false){
    const t=tile(()=>id)
    for(let i=0;i<t.h.length;i++)t.h[i]=i%193<95?-60:44
    if(blocked)t.blocked.fill(255)
    return waterline(t,u.snow,u.snow)
  }
  assert.equal(coast(ROAD),null)
  assert.equal(coast(5),null)
  assert.equal(coast(ROCK,true),null)
  assert.equal(waterline(tile(()=>GRASS),u.snow,u.snow),null)
  const rocks=coast(ROCK)
  assert.ok(rocks?.stones.length)
  assert.deepEqual(rocks.stones,coast(ROCK)?.stones)
  assert.ok(rocks.stones.every(([x])=>Math.abs(x-95)<6))
  const a=coast(GRASS)?.reeds,b=coast(GRASS)?.reeds
  assert.ok(a&&b)
  const p=a.geometry.attributes.position
  assert.deepEqual(p.array,b.geometry.attributes.position.array)
  for(let i=0;i<p.count;i++)assert.ok(Math.abs(p.getX(i)-95)<6)
  for(const part of [a,b]){part.geometry.dispose();part.material.dispose()}
})

test('granite comes to light along a natural shore, and only there and on request',()=>{
  // The sea lies east of x = 120, a promenade between x 60 and 70.
  const land=tile(x=>x>=60&&x<70?ROAD:GRASS)
  for(let z=0;z<193;z++)for(let x=0;x<193;x++)land.h[z*193+x]=x>=120?-160:Math.min(200,30*(120-x))
  assert.equal(bedrock(land),null)
  const rock=bedrock(land,true)
  assert.ok(rock)
  let bare=0
  for(let z=4;z<189;z++){
    if(weight(rock.map,118,z)>200)bare++
    assert.equal(weight(rock.map,94,z),0,'the lawn behind the shore')
  }
  // Lawn and reeds reach the water in between.
  assert.ok(bare>60&&bare<180,String(bare))
})

test('long granite backs slope into the sea on a steep shore, not beside a quay and hardly on a flat one',()=>{
  function shore(rise:number,quay=false){
    const land=tile(()=>GRASS)
    for(let z=0;z<193;z++)for(let x=0;x<193;x++)land.h[z*193+x]=x>=120?-160:Math.min(260,30+rise*(120-x))
    const {h}=land,backs=bedrock({...land,...quay?{quays:[['q',1,[120,1.6,0,1,0,0],[120,1.6,192,1,0,192],0,[]]]}:{}},true)?.backs
    let over=0,rim=0
    if(backs)for(let p=0;p<h.length;p++)if(backs[p]>Math.max(h[p],20)){
      over++
      const x=p%193,z=(p-x)/193
      if(!x||!z||x===192||z===192)rim++
      assert.ok(x>85&&x<142&&backs[p]<460,`${x} ${z} ${backs[p]}`)
    }
    assert.equal(rim,0,'none is cut by the edge of the tile')
    return over
  }
  const steep=shore(30)
  assert.ok(steep>400,String(steep))
  assert.ok(shore(2)<steep/2)
  assert.equal(shore(30,true),0)
})

test('a scrap of rock beside a quay becomes the path around it, a real cliff stays rock',()=>{
  const quays=[['q',1,[120,1.6,0,1,0,0],[120,1.6,192,1,0,192],0,[]]],GRAVEL=9
  const count=(ground:Uint8Array)=>ground.reduce((n,id)=>n+Number(id===ROCK),0)
  const scrap=(from:number,to:number,deep:number)=>{
    const land=tile((x,z)=>x>=from&&x<to&&z>=50&&z<50+deep?ROCK:GRAVEL)
    tidyQuays(land,besideQuays({x:0,z:0,quays}))
    return count(land.ground)
  }
  assert.equal(scrap(112,119,8),0)
  assert.equal(scrap(40,47,8),56,'far from the quay')
  assert.equal(scrap(80,119,40),39*40,'a large rock')
})

test('where paving runs to the water the bank is laid with stone, but not below a quay',()=>{
  const land=tile(()=>ROAD)
  for(let z=0;z<193;z++)for(let x=0;x<193;x++)land.h[z*193+x]=x>=120?-160:130
  const rock=bedrock(land,true)
  assert.ok(rock)
  for(let z=4;z<189;z++)assert.ok(weight(rock.map,120,z)>200)
  assert.equal(weight(rock.map,110,100),0)
  const quays=[['q',1,[120,1.6,0,1,0,0],[120,1.6,192,1,0,192],0,[]]]
  assert.equal(bedrock({...land,quays},true),null)
})
