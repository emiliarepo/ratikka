import {test} from 'node:test'
import assert from 'node:assert/strict'
import {BoxGeometry,Matrix4,Object3D,Vector3,type BufferGeometry} from 'three'
import {complete} from '../web/core/works.js'
import {capSteps} from '../web/life/winter/caps.js'
import {createFalls} from '../web/life/winter/falls.js'
import {laden} from '../web/render/winter-day.js'

const box=(w:number,h:number,l:number,x=0,y=0,z=0)=>({geometry:new BoxGeometry(w,h,l),matrix:new Matrix4().makeTranslation(x,y,z)})
/** Where the points of a cap are when all of its snow lies. */
function full(g:BufferGeometry){
  const {position,cap}=g.attributes
  return Array.from({length:position.count},(_,i)=>new Vector3(position.getX(i)+cap.getX(i),position.getY(i)+cap.getZ(i),position.getZ(i)+cap.getY(i)))
}

test('a cap closes over its ledge, bulges out a little and has a round edge',()=>{
  const g=complete(capSteps([box(.4,1,.4)])),index=g!.index!,at=full(g!),{normal}=g!.attributes
  assert.ok(g)
  const top=Math.max(...at.map(p=>p.y))-.5
  assert.ok(top>.08&&top<=.1001,'thick on a wide top: '+top)
  assert.ok(Math.max(...at.map(p=>p.x))-.2<.03,'it does not hang far out')
  // Every face looks the way its points say, and only the foot is open.
  const edges=new Map<string,number>()
  for(let i=0;i<index.count;i+=3){
    const ids=[0,1,2].map(k=>index.getX(i+k)),[a,b,c]=ids.map(k=>at[k]),face=b.clone().sub(a).cross(c.clone().sub(a))
    const mean=ids.reduce((sum,k)=>sum.add(new Vector3(normal.getX(k),normal.getY(k),normal.getZ(k))),new Vector3())
    if(face.length()>1e-9)assert.ok(face.dot(mean)>0,'a face looks inwards')
    for(let k=0;k<3;k++){const [p,q]=[ids[k],ids[(k+1)%3]].sort((x,y)=>x-y);edges.set(p+' '+q,(edges.get(p+' '+q)??0)+1)}
  }
  for(const [edge,count] of edges)if(count===1)for(const k of edge.split(' '))assert.ok(at[Number(k)].y<.5,'a hole above the foot')
})
test('a narrow rail holds less than a wide lid, and a thread nothing',()=>{
  const high=(w:number)=>{const g=complete(capSteps([box(w,.1,3)]));return g?Math.max(...full(g).map(p=>p.y))-.05:0}
  assert.ok(high(.04)>.02&&high(.04)<high(.12)&&high(.12)<high(.6))
  assert.equal(high(.01),0)
})
test('nothing lies below a roof or on the ground',()=>{
  const covered=complete(capSteps([box(3,.1,2,0,2.5),box(.4,.1,1,0,.5)]))!,ys=full(covered).map(p=>p.y)
  assert.ok(Math.min(...ys)>2.4)
  assert.equal(complete(capSteps([box(.7,.04,.7,0,.02)],{ground:()=>0})),undefined)
  assert.ok(complete(capSteps([box(.7,.04,.7,0,1)],{ground:()=>0})))
})
test('snow falls seldom, and never when none lies',()=>{
  let count=0
  const puffs={add(){count++}} as unknown as Parameters<typeof createFalls>[0]['puffs']
  const tile={buildings:[],plants:[[5,0,5,12,'linden',1]]},tiles=new Map([['0_0',tile]]) as unknown as Parameters<typeof createFalls>[0]['ground']['tiles']
  const falls=createFalls({puffs,eaves:new Object3D(),fronts:{},ground:{surface:()=>({y:0}),tiles}},()=>.3)
  const ride=(minutes:number)=>{count=0;let began=0;for(let t=0;t<minutes*60;t+=.1){const was=count;falls.update(t,.1,{x:0,y:2,z:0},[{tile}] as unknown as Parameters<typeof falls.update>[3],[]);if(count>was)began++}return began}
  laden.value=0
  assert.equal(ride(20),0)
  laden.value=1
  const often=ride(20)
  assert.ok(often<50,'at most every 24 seconds: '+often)
})
