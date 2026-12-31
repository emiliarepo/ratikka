import {test} from 'node:test'
import assert from 'node:assert/strict'
import {BoxGeometry,Group,Matrix4,Mesh,MeshBasicMaterial,BufferGeometry,Float32BufferAttribute,Object3D,Vector3} from 'three'
import {complete} from '../web/core/works.js'
import {startGraphics} from '../web/render/levels.js'

startGraphics(5)
const {capSteps,createCaps}=await import('../web/life/winter/caps.js'),{createFalls}=await import('../web/life/winter/falls.js'),{laden}=await import('../web/render/winter-day.js')
const {drawSign}=await import('../web/town/streets/signals/posts.js'),{Batch}=await import('../web/render/mesh.js')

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
  assert.ok(top>.1&&top<=.1301,'thick on a wide top: '+top)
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
test('a sign has an edge on which snow lies',()=>{
  for(const kind of ['walk','stop','yield','standing','parking'] as const){
    const m=new Batch()
    drawSign({x:0,y:0,z:0,dx:0,dz:1,lean:0,kind} as Parameters<typeof drawSign>[0],m,0)
    const g=new BufferGeometry().setAttribute('position',new Float32BufferAttribute(m.p,3)).setIndex(m.i),cap=complete(capSteps([{geometry:g,matrix:new Matrix4()}]))
    assert.ok(cap,kind)
    const top=Math.max(...full(cap).map(p=>p.y)),plate=Array.from({length:m.p.length/3},(_,i)=>i*3).filter(i=>Math.abs(m.p[i])>.05),bare=Math.max(...plate.map(i=>m.p[i+1]))
    assert.ok(top>bare&&top<bare+.12,kind+' '+top+' '+bare)
  }
})
test('snow falls seldom, and never when none lies',()=>{
  let count=0
  const puffs={add(){count++}} as unknown as Parameters<typeof createFalls>[0]['puffs']
  const tile={buildings:[],plants:[[5,0,5,12,'linden',1]]},tiles=new Map([['0_0',tile]]) as unknown as Parameters<typeof createFalls>[0]['ground']['tiles']
  const falls=createFalls({puffs,powder:()=>{count++},eaves:new Object3D(),fronts:{},ground:{surface:()=>({y:0}),tiles}},()=>.3)
  const ride=(minutes:number)=>{count=0;let began=0;for(let t=0;t<minutes*60;t+=.1){const was=count;falls.update(t,.1,{x:0,y:2,z:0},[{tile}] as unknown as Parameters<typeof falls.update>[3],[]);if(count>was)began++}return began}
  laden.value=0
  assert.equal(ride(20),0)
  laden.value=1
  const often=ride(20)
  assert.ok(often<50,'at most every 24 seconds: '+often)
})
test('snow on things is busy until all have their caps, and a thing that hides keeps its own',()=>{
  const caps=createCaps(()=>({y:-5})),layer=new Group(),eye=new Vector3(),things=[2,4,6].map(x=>{
    const mesh=new Mesh(new BoxGeometry(.4,1,.4),new MeshBasicMaterial())
    mesh.position.x=x
    layer.add(mesh)
    return mesh
  })
  layer.updateMatrixWorld(true)
  const step=()=>caps.update(1/60,true,eye,[layer],()=>[])
  step()
  for(let i=0;i<900&&caps.busy;i++)step()
  assert.equal(caps.group.children.length,3,'a picture that waits for them shows them all')
  const before=[...caps.group.children]
  things[1].visible=false
  for(let i=0;i<60;i++)step()
  assert.deepEqual(caps.group.children.map(o=>o.visible),[true,false,true])
  things[1].visible=true
  for(let i=0;i<60;i++)step()
  assert.deepEqual(caps.group.children,before,'the same snow, not a new one')
  assert(before.every(o=>o.visible))
  caps.dispose()
})

test('one look around the street serves many caps, the nearest first',()=>{
  const caps=createCaps(()=>({y:-9})),street=new Group(),probe=new Object3D(),eye=new Vector3()
  let looks=0
  Object.defineProperty(probe,'visible',{get(){looks++;return true}})
  street.add(probe)
  for(let i=40;i>0;i--){
    const bench=new Mesh(new BoxGeometry(.4,1,.4),new MeshBasicMaterial())
    bench.name='bench '+i
    bench.position.x=i*2
    bench.updateMatrixWorld()
    street.add(bench)
  }
  let pictures=0
  do{caps.update(.001,true,eye,[street],()=>[]);pictures++}while(caps.busy&&pictures<4000)
  assert.equal(caps.group.children.length,40)
  assert.deepEqual(caps.group.children.slice(0,3).map(o=>o.name),['snow on bench 1','snow on bench 2','snow on bench 3'])
  assert.ok(looks<=1+Math.ceil(pictures*.001/.7),'looks: '+looks)
  // What has gone loses its snow at the next look.
  street.children.at(-1)!.removeFromParent()
  caps.update(1,true,eye,[street],()=>[])
  assert.equal(caps.group.children.length,39)
  caps.update(.01,false,eye,[street],()=>[])
  assert.equal(caps.group.children.length,0)
})
