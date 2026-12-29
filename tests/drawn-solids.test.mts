import {shelter} from '../web/stations/rail/canopy.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {Group} from 'three'
import {Batch,type Point} from '../web/render/mesh.js'
import {coastPlan} from '../web/stations/rail/coast-plan.js'
import {glassBox} from '../web/stations/rail/glass-box.js'
import {platformRoof,vantaankoski} from '../web/stations/rail/platform-roofs.js'
import {trackFrame} from '../web/stations/rail/coast-parts.js'
import {trackFence} from '../web/stations/rail/platform-edge.js'
import {platformRamps,ramps} from '../web/stations/rail/ramps.js'
import {StationBatch} from '../web/stations/rail/station-batch.js'
import {stairwell} from '../web/stations/rail/stairwell.js'
import {woodRoofs} from '../web/stations/rail/wood-roof.js'
import {DrawnSolids} from '../web/town/ground/drawn-solids.js'

const pen:unknown=new Proxy({},{get:()=>()=>undefined,set:()=>true})
Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>({getContext:()=>pen})}})
const pose={x:0,y:10,z:0,tx:1,tz:0}

test('what is drawn as solid looks the same and stops people at its height',()=>{
  const plain=new Batch(),batch=new Batch(),solid=new DrawnSolids(batch)
  for(const m of [plain,solid]){
    m.axis(pose,0,.5,0,1,1,4,0xffffff)
    m.beam([10,11,0],[20,16,0],.1,.1,0xffffff)
    m.beam([30,10,0],[30,14,0],.1,.1,0xffffff)
    m.post([40,10,0],.2,3,0xffffff)
  }
  assert.deepEqual([batch.p,batch.c,batch.i],[plain.p,plain.c,plain.i])
  assert(solid.meets(1.9,.6,10)&&!solid.meets(1.9,.8,10)&&!solid.meets(2.3,0,10))
  // Above it on a bridge, and below it in an underpass.
  assert(!solid.meets(0,0,11)&&!solid.meets(0,0,7))
  // A sloping handrail stops people at its low end. They walk under its high end.
  assert(solid.meets(11,0,10)&&!solid.meets(18,0,10))
  assert(solid.meets(30.2,0,10)&&solid.meets(40.3,0,10)&&!solid.meets(40.5,0,10))
  // In only stops: whoever stands in it can leave.
  assert(solid.stops([0,10,.8],0,.6)&&!solid.stops([0,10,.6],0,.4)&&!solid.stops([0,10,.6],0,.8))
})

test('only the projecting part of a sloping wall stops people past its end',()=>{
  const solid=new DrawnSolids(new Batch())
  solid.beam([0,2,0],[10,7,0],.1,4,0xffffff)
  // The top projects at the low end and the bottom at the high end.
  assert(solid.meets(-.8,0,2)&&!solid.meets(-.8,0,0))
  assert(solid.meets(10.8,0,4)&&!solid.meets(10.8,0,7))
  assert(!solid.meets(-1.2,0,2)&&!solid.meets(11.2,0,4))
})

test('a slab that is wider than long stops people where it is drawn',()=>{
  const solid=new DrawnSolids(new Batch())
  solid.beam([0,11,0],[.3,11,0],6,2,0xffffff)
  assert(solid.meets(0,2.9,10)&&!solid.meets(1,0,10)&&!solid.meets(-1,0,10))
})

test('a step and a roof stop nobody',()=>{
  const solid=new DrawnSolids(new Batch())
  solid.axis(pose,0,.1,0,1,.2,1,0xffffff)
  solid.axis(pose,0,2.6,0,1,.2,1,0xffffff)
  assert(!solid.meets(0,0,10))
})

test('parts drawn as one thing stop people as one block, and are drawn as before',()=>{
  const plain=new Batch(),batch=new Batch(),solid=new DrawnSolids(batch),side={x:0,y:10,z:0,tx:0,tz:1}
  const draw=(m:Batch|DrawnSolids)=>{
    for(const s of [-.9,.9])m.axis(pose,0,.2,s,.4,.4,.1,0xffffff)
    m.axis(side,.3,.6,0,.1,.4,.4,0xffffff)
  }
  draw(plain)
  solid.whole(()=>draw(solid))
  assert.deepEqual([batch.p,batch.c,batch.i],[plain.p,plain.c,plain.i])
  // Between the legs, too. The turned part reaches from x -.35 to -.25, and from z -.2 to .2.
  for(const x of [-1.1,-.5,0,.5,1.1])for(const z of [-.35,0,.35])assert(solid.meets(x,z,10),`${x} ${z}`)
  assert(!solid.meets(1.2,0,10)&&!solid.meets(0,.45,10))
  const [round]=solid.rounded()
  assert.equal(solid.rounded().length,1)
  assert(round.r>=.2&&Math.abs(Math.hypot(round.dx!,round.dz!)+.2-.95)<1e-9)
})

test('nobody walks through a fence, a frame, a bench or a stair house that is drawn',()=>{
  const across=(m:StationBatch,[a,b]:readonly [Point,Point],what:string)=>{
    const l=Math.hypot(b[0]-a[0],b[2]-a[2]),u=(b[2]-a[2])/l,v=(a[0]-b[0])/l
    for(let k=.02;k<1;k+=.02)for(const side of [-1,1]){
      const y=a[1]+(b[1]-a[1])*k,x=a[0]+(b[0]-a[0])*k,z=a[2]+(b[2]-a[2])*k
      let stopped=false
      // Slower than 15 steps a second at a run.
      for(let d=1;d>-1&&!stopped;d-=.35)stopped=m.solid.stops([x+u*side*d,y,z+v*side*d],x+u*side*(d-.35),z+v*side*(d-.35))
      assert(stopped,`${what} at ${k.toFixed(2)}`)
    }
  }
  let fences=0
  for(const {name,fences:lines=[]} of coastPlan)for(const [from,to] of lines){
    const m=new StationBatch(),line:[Point,Point]=[[from[0],from[2]??10,from[1]],[to[0],to[2]??10,to[1]]]
    trackFence(line,m,new Batch())
    across(m,line,name)
    fences++
  }
  assert(fences>0)
  const frame=new StationBatch()
  trackFrame([0,10,0],[8,10,0],frame)
  assert(frame.solid.meets(.3,0,10)&&!frame.solid.meets(4,0,10))
  const roof=new StationBatch()
  woodRoofs([{roof:{id:'r',name:'',width:6,axis:[[0,10,0],[40,10,0]],wood:{post:'round'}}}],roof,new Batch(),new Group())
  assert.equal(roof.seats.length,2)
  for(const [x,y,z] of roof.seats)across(roof,[[x-1.5,y,z],[x+1.5,y,z]],'bench')
  const house=new StationBatch()
  stairwell({id:'w',house:'h',points:[[0,10,0],[20,4,0]],width:3,steps:33,open:14},house,new Batch(),true)
  for(const z of [-1.6,1.6])across(house,[[0,10,z],[14,10,z]],'stair house')
  assert(!house.solid.meets(.5,0,9.9)&&house.solid.meets(14.1,0,10))
})

test('the rail beside a ramp blocks the edge but leaves the stair and foot open',()=>{
  for(const id of ['w1418445316','w462166782']){
    const ramp=ramps.find(r=>r.id===id)!
    const slope=platformRamps([{ids:[ramp.deck],points:[]}],new StationBatch())
    const {line:[a,b],top,foot,width}=ramp
    const dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz)
    const at=(t:number,side:number)=>{
      const r=side*width*.48
      const hit=slope(a[0]+t*dx-r*dz/l,a[1]+t*dz+r*dx/l,top+t*(foot-top))
      assert.equal(hit?.id,id)
      return hit?.blocked
    }
    if(ramp.stair)assert.equal(at(0,-1),false,id)
    assert.equal(at(.1,-1),true,id)
    assert.equal(at(.1,1),!ramp.stair,id)
    for(const side of [-1,1])assert.equal(at(.96,side),false,id)
    for(let i=0;i<=100;i++)assert.equal(at(i/100,0),false,id)
  }
})

test('the glass shelter stops a walker along its frame only on its own floor',()=>{
  const m=new StationBatch()
  glassBox(pose,0,4,m,new Batch(),{glass:0,frame:0,wood:0})
  for(const s of [2.5,4,5.5]){
    assert.ok(m.solid.meets(s,.74,10))
    assert.ok(!m.solid.meets(s,1,10))
    assert.ok(!m.solid.meets(s,0,7))
  }
})

test('the twin rows of steel posts leave room to walk beside each flange',()=>{
  const m=new StationBatch()
  platformRoof({id:'roof',name:'Vantaankoski',width:8,axis:[[0,10,0],[40,10,0]]},vantaankoski,m,new Group(),(_,__,y)=>y,false)
  for(const side of [-1,1]){
    assert.ok(m.solid.meets(3,side*3.35,10))
    assert.ok(!m.solid.meets(3,side*2.9,10))
  }
})

test('a platform shelter stops people at the paired posts and the windscreen, only at platform height',()=>{
  const m=new StationBatch()
  const posts=shelter({name:'Pasila',id:'test',width:6,axis:[[0,10,0],[40,10,0]]},new Group(),m,()=>10,false)
  const seat=(posts[1]+posts[2])/2
  for(const s of posts){
    assert(m.solid.meets(s,0,10))
    assert(!m.solid.meets(s,.6,10))
  }
  for(const side of [-1,1]){
    assert(m.solid.meets(seat,side*.6,10))
    assert(!m.solid.meets(seat,side*.8,10))
    assert(!m.solid.meets(seat,side*.6,7))
  }
  assert(m.solid.meets(seat+1.6,0,10))
  assert(!m.solid.meets(seat+1.9,0,10))
})
