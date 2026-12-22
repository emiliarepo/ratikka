import test from 'node:test'
import assert from 'node:assert/strict'
import {ShapeUtils,Vector2} from 'three'
import {decorateBlock} from '../web/town/buildings/residential/block.js'
import {decorateShed} from '../web/town/buildings/residential/shed.js'
import {dress} from '../web/town/buildings/residential/dress.js'
import {onCap} from '../web/town/buildings/solid/plant.js'
import {readCap} from '../web/town/buildings/solid/pitched.js'
import type {Tile} from '../web/town/ground/spatial.js'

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
const slab:Ring=[[-3000,-600],[3000,-600],[3000,600],[-3000,600]]
const block=(seed:number,floors=7,shift=0)=>({id:'bw'+seed,kind:'apartment',seed,floors,base:0,top:floors*3.18,mesh:false,
  tri:prism(slab.map(([x,z])=>[x+shift,z]),0,Math.round(floors*318)),
  rings:[[slab.map(([x,z]):[number,number]=>[(x+shift)/100,z/100])]]})
const ground=(id=1)=>({x:-96,z:-96,factor:1,dim:194,key:'0_0',ground:new Uint8Array(194**2).fill(id),
  h:new Int16Array(193**2),blocked:new Uint8Array(Math.ceil(193**2/8))}) as unknown as Tile
function detail(seed:number,{near=true,tile=ground(),floors=7,shift=0}={}){
  const styled=dress(block(seed,floors,shift),0,0)
  assert.ok(styled)
  const solids:Parameters<typeof decorateBlock>[3]=[],panes:Parameters<typeof decorateBlock>[4]=[]
  decorateBlock(styled.finish,tile,near,solids,panes,!!styled.roof)
  return {styled,solids,panes,at:solids.map(([m])=>({x:m.elements[12],y:m.elements[13],z:m.elements[14],
    h:m.elements[5],depth:Math.abs(m.elements[10])}))}
}
const seeds=Array.from({length:60},(_,i)=>i*7919+3)

test('balconies face the sun and stairs take the other side',()=>{
  let stacks=0
  for(const seed of seeds){
    const {at}=detail(seed)
    const out=at.filter(b=>b.h>.9&&b.h<1&&b.z>6.5)
    if(out.length)stacks++
    assert.ok(at.filter(b=>b.h>.9&&b.h<1).every(b=>b.z>0),'a balcony front on the stair side')
    // A stair strip on the shaded side spans several storeys.
    assert.ok(at.some(b=>b.z<-6&&b.h>9))
    assert.ok(at.every(b=>b.y-b.h/2>=-.01||b.h>3),'detail below the ground')
  }
  assert.ok(stacks>30,`${stacks} of 60 with stacks`)
})

test('detail stays clear of roads and does not stop at a tile edge',()=>{
  for(const seed of seeds.slice(0,20)){
    const clear=detail(seed).at.filter(b=>b.z>6.6)
    assert.equal(detail(seed,{tile:ground(7)}).at.filter(b=>b.z>6.6).length,0)
    // The same block pushed across the border keeps all of its stacks.
    assert.equal(detail(seed,{shift:7500}).at.filter(b=>b.z>6.6).length,clear.length)
  }
})

test('the middle distance uses fewer pieces in the same places',()=>{
  for(const seed of seeds.slice(0,20)){
    const close=detail(seed),far=detail(seed,{near:false})
    assert.ok(far.solids.length<=close.solids.length)
    assert.equal(far.panes.length,0)
    const reach=(d:typeof far)=>Math.max(...d.at.map(b=>b.z+b.depth/2))
    assert.ok(Math.abs(reach(close)-reach(far))<.12)
  }
})

test('machine rooms stand on the roof with outward faces',()=>{
  // Blocks in Matinkylä are mostly flat, unlike those in the old centre.
  let rooms=0
  for(const seed of seeds){
    const b=block(seed),styled=dress(b,-11700,1000),cap=readCap(b.tri)
    assert.ok(styled&&cap)
    const plant=styled.plant
    assert.equal(!!plant?.length,!styled.roof)
    if(!plant?.length)continue
    rooms++
    for(let q=0;q<plant.length;q+=30*3){
      const box=plant.subarray(q,q+90)
      const centre=[0,1,2].map(axis=>box.filter((_,i)=>i%3===axis).reduce((a,v)=>a+v,0)/30)
      for(let t=0;t<90;t+=9){
        const v=(j:number)=>[box[t+j]-box[t],box[t+j+1]-box[t+1],box[t+j+2]-box[t+2]]
        const [a,c]=[v(3),v(6)],n=[a[1]*c[2]-a[2]*c[1],a[2]*c[0]-a[0]*c[2],a[0]*c[1]-a[1]*c[0]]
        const mid=[0,1,2].map(i=>(box[t+i]+box[t+3+i]+box[t+6+i])/3-centre[i])
        assert.ok(n[0]*mid[0]+n[1]*mid[1]+n[2]*mid[2]>0,'a face points inwards')
        assert.ok(onCap(b.tri,cap,box[t],box[t+2]))
      }
    }
  }
  assert.ok(rooms>25)
  assert.equal(dress(block(3,3),-11700,1000)?.plant?.length??0,0)
})

test('every shed has a way in, and none of it is buried',()=>{
  const plan:Ring=[[-300,-200],[300,-200],[300,200],[-300,200]]
  for(const seed of seeds)for(const near of [true,false]){
    const b={id:'s'+seed,kind:'small',seed,floors:null,base:0,top:3.8,mesh:false,tri:prism(plan,0,380),
      rings:[[plan.map(([x,z]):[number,number]=>[x/100,z/100])]]}
    const styled=dress(b,0,0),solids:Parameters<typeof decorateShed>[3]=[]
    assert.equal(styled?.finish.type,'outbuilding')
    decorateShed(styled.finish,ground(),near,solids,!!styled.roof)
    const at=solids.map(([m])=>({y:m.elements[13],h:m.elements[5]}))
    assert.ok(at.some(p=>p.h>1.8&&p.h<2.2),'no door')
    assert.ok(at.every(p=>p.y-p.h/2>=0&&p.y+p.h/2<4.1))
  }
})
