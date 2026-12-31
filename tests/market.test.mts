import test from 'node:test'
import assert from 'node:assert/strict'
import {Frustum,InstancedMesh,MeshLambertMaterial,Plane,Vector3} from 'three'
import {complete} from '../web/core/works.js'
import {markets} from '../web/scene/market.js'
import {browsers,counterOf,goods,LANE,layMarket,sellerOf,TENT,trading,type Name,type Plaza,type Stall} from '../web/town/streets/market/index.js'
import {shapeOf,tent,wares} from '../web/town/streets/market/shapes.js'

/** Setts between a street in the north and a quay in the south. */
const harbour=(water=true):Plaza=>({
  surface:(x,z)=>({y:0,kind:z<-20?'asphalt':z>22?water?'water':'meadow':Math.abs(x)>50?'pavement':'setts',blocked:x>60}),
  clear:(x,_,z)=>Math.hypot(x-10,z-3)>1.2,
  ways:()=>[[-60,8,60,-6]]
})
const name:Name=['Rantatori',0,0,.05,100]
const market=(at=name,plaza=harbour())=>complete(layMarket(at,plaza))!
/** The corners of the tent, in metres. */
const corners=({x,z,fx,fz}:Stall)=>[[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>[x-fz*a*TENT.half+fx*b*TENT.deep,z+fx*a*TENT.half+fz*b*TENT.deep])

test('a square by the water has a market, one further inland a few stalls, and a street none',()=>{
  assert.ok(market().length>15)
  assert.deepEqual(market(),market())
  const inland=market(name,harbour(false))
  assert.ok(inland.length>0&&inland.length<=5)
  assert.deepEqual(market(['Rantakatu',0,0,0,100]),[])
  assert.equal(market(name,{...harbour(),surface:()=>({y:0,missing:true})}),null,'the ground has to be there first')
})

test('stalls leave the road, a post and the way across the square free',()=>{
  for(const stall of market())for(const [x,z] of corners(stall)){
    assert.ok(z>-20+1&&z<22-1&&x<59,`${x.toFixed(1)}, ${z.toFixed(1)}`)
    assert.ok(Math.hypot(x-10,z-3)>1)
    const off=Math.abs((x+60)*-14-(z-8)*120)/Math.hypot(120,14)
    assert.ok(off>.8,'people walk past, not through')
  }
})

test('two rows share a lane that people get through while others look at the goods',()=>{
  const stalls=market()
  for(const a of stalls)for(const b of stalls){
    const d=Math.hypot(a.x-b.x,a.z-b.z)
    if(a!==b)assert.ok(d>2*TENT.deep,'no tent stands in another')
    // The one across the lane.
    if(a.fx*b.fx+a.fz*b.fz<-.9&&(b.x-a.x)*a.fx+(b.z-a.z)*a.fz>0&&d<2*TENT.deep+LANE+1&&Math.abs((b.x-a.x)*a.fz-(b.z-a.z)*a.fx)<1){
      const [p]=browsers(a),[q]=browsers(b),across=Math.abs((p.x-q.x)*a.fx+(p.z-q.z)*a.fz)
      assert.ok(across>2.8,`only ${across.toFixed(1)} m between the customers`)
    }
  }
})

test('the seller stands behind the counter and the customers in front of it',()=>{
  for(const stall of market()){
    const [counter]=counterOf(stall),out=({x,z}:{x:number;z:number})=>(x-stall.x)*stall.fx+(z-stall.z)*stall.fz
    assert.ok(out(sellerOf(stall))+.3<out(counter)-counter.r+.05)
    for(const p of browsers(stall))assert.ok(out(p)-.25>out(counter)+counter.r)
  }
})

test('the market opens in the morning, packs up in the afternoon and is small in winter',()=>{
  const stalls=market(),open=(season:string,hour:number)=>stalls.filter(s=>trading(s,season,hour,false))
  assert.equal(open('summer',12).length,stalls.length)
  assert.equal(open('summer',4).length+open('summer',19).length+open('winter',17).length,0)
  assert.ok(open('winter',12).length<open('autumn',12).length)
  assert.ok(!open('winter',12).some(s=>s.goods==='berries'))
})

test('goods lie on the counter and under the roof',()=>{
  const material=new MeshLambertMaterial(),box=(draw:typeof tent)=>{
    const {geometry}=shapeOf(draw).mesh(material,'')!
    geometry.computeBoundingBox()
    return geometry.boundingBox!
  }
  const roof=box(tent)
  for(const kind of goods){
    const {min,max}=box(wares[kind])
    assert.ok(min.x>roof.min.x&&max.x<roof.max.x&&max.z<roof.max.z&&max.y<2.1,kind)
  }
})

/** A pool with one square at 500, 500, and one update of it with the eye at a place. */
function pooled(){
  const tiles=new Map<string,unknown>()
  for(let i=0;i<6;i++)for(let k=0;k<6;k++)tiles.set(`${i}_${k}`,{props:[],plants:[]})
  const surface=(x:number,z:number)=>Math.hypot(x-500,z-500)<60?{y:2,kind:'setts'}:{y:0,kind:'water'}
  const city={changed:0,banks:{clearOfTracks:()=>true},ground:{surface,tiles}} as unknown as Parameters<typeof markets>[0]
  const pool=markets(city,[],()=>undefined),clip=new Frustum(...Array.from({length:6},()=>new Plane(new Vector3(0,1,0),1e4)))
  return {pool,draw:(x=500,z=500)=>pool.update({x,y:3.6,z},clip,'summer',12,false,[],false)}
}
const names=(async(url:URL|string)=>String(url).includes('map-0-0')?
  new Response(JSON.stringify({names:[['Koetori',500,500,0,120]]})):new Response('',{status:404})) as typeof fetch

test('the pool draws each open stall once, from the first picture on',async()=>{
  const {fetch}=globalThis
  globalThis.fetch=names
  try{
    const {pool,draw}=pooled()
    for(let i=0;i<400&&(draw()||pool.busy);i++)await new Promise(done=>setTimeout(done,1))
    const count=(name:string)=>{const m=pool.group.getObjectByName(name);return m instanceof InstancedMesh&&m.visible?m.count:0}
    const tents=count('tent')
    assert.ok(tents>12&&tents<=44,`${tents} tents`)
    assert.equal(goods.reduce((sum,kind)=>sum+count(kind),0),tents)
    draw()
    assert.equal(count('tent'),tents)
  }finally{globalThis.fetch=fetch}
})

test('a square left half laid out keeps nobody waiting elsewhere',async context=>{
  const {fetch}=globalThis
  globalThis.fetch=names
  try{
    const {pool,draw}=pooled()
    // On a slow computer the time of a picture is over after one step.
    let time=0
    context.mock.method(performance,'now',()=>time+=30)
    for(let i=0;i<400&&!(draw()&&i>2);i++)await new Promise(done=>setTimeout(done,1))
    assert.equal(draw(),true)
    assert.equal(pool.busy,true,'the square here is still being laid out')
    for(let i=0;i<400&&draw(5000,5000);i++)await new Promise(done=>setTimeout(done,1))
    assert.equal(pool.busy,false)
    for(let i=0;i<3000&&draw();i++);
    assert.equal(pool.busy,false)
    const tent=pool.group.getObjectByName('tent')
    assert.ok(tent instanceof InstancedMesh&&tent.count>12,'back at the square it is finished')
  }finally{globalThis.fetch=fetch}
})
