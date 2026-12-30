import test from 'node:test'
import assert from 'node:assert/strict'
import {BufferGeometry,Mesh,PerspectiveCamera} from 'three'
import {createLife} from '../web/life/people/index.js'

test('a camera draws the people whom it can see and no more',()=>{
  const street=createLife(),eye=new PerspectiveCamera(50,16/9,.5,200)
  // Ten people in front of the eye and thirty behind it.
  const people=Array.from({length:40},(_,i)=>({id:i+1,x:i%5-2,y:0,z:i<10?-20-i:20+i,yaw:0,speed:0,pose:'stand' as const}))
  for(let n=0;n<60;n++)street.update({time:n/10,people})
  street.group.updateMatrixWorld(true)
  const crowd:Mesh<BufferGeometry>[]=[]
  street.group.traverse(o=>{if(o instanceof Mesh&&o.visible&&o.geometry.hasAttribute('skin'))crowd.push(o)})
  assert.ok(crowd.length)
  // What each camera draws, as the renderer asks for it.
  const drawn=()=>crowd.map(mesh=>{
    const hook=mesh.onBeforeRender as unknown as (renderer:unknown,scene:unknown,camera:PerspectiveCamera)=>void
    hook.call(mesh,undefined,undefined,eye)
    const {start,count}=mesh.geometry.drawRange,rows=new Set<number>(),{skin}=mesh.geometry.attributes,index=mesh.geometry.index!
    for(let i=start;i<start+count;i++)rows.add(skin.getW(index.getX(i)))
    ;(mesh.onAfterRender as ()=>void)()
    return {count,rows}
  })
  const who=()=>new Set(drawn().flatMap(({rows})=>[...rows])).size,total=()=>drawn().reduce((sum,{count})=>sum+count,0)
  const whole=crowd.reduce((sum,{geometry})=>sum+geometry.drawRange.count,0)
  const look=(yaw:number)=>{eye.rotation.y=yaw;eye.position.set(0,1.6,0);eye.updateMatrixWorld()}
  look(0)
  assert.ok(who()>=10&&total()<whole)
  look(Math.PI)
  assert.ok(who()>=30)
  eye.position.y=60
  eye.updateMatrixWorld()
  assert.equal(total(),0,'nobody is drawn from a place that sees nobody')
  assert.equal(crowd.reduce((sum,{geometry})=>sum+geometry.drawRange.count,0),whole,'the next camera starts with everybody')
  street.dispose()
})
