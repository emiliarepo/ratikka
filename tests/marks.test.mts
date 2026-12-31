import test from 'node:test'
import assert from 'node:assert/strict'
import {Group,Mesh,MeshBasicMaterial} from 'three'
import {drawMarks,markedShape,marksOn} from '../web/vehicles/marks.js'
import {batch} from '../web/vehicles/artic/geometry.js'

const places=[{z:[-.03,.03],y:[.7,1.6],count:40,long:.5,half:.02,strong:.9,up:true}] satisfies Parameters<typeof marksOn>[0]

test('scratches stay on their sheet with all of their width, and are the same on each run',()=>{
  const {position,wear,index}=markedShape(marksOn(places,3),()=>1.2,0)
  assert.ok(index.length>300)
  for(let i=0;i<position.length;i+=3){
    assert.ok(Math.abs(position[i+2])<=.0301,'beyond the side: '+position[i+2])
    // A line that leans a little is a trifle longer at its corners.
    assert.ok(position[i+1]>.695&&position[i+1]<1.605)
  }
  assert.ok(Math.max(...wear)>100)
  assert.deepEqual(position,markedShape(marksOn(places,3),()=>1.2,0).position)
  assert.notDeepEqual(position,markedShape(marksOn(places,4),()=>1.2,0).position)
})

test('the outline of a scratch has the colour of the sheet under it, also low on the car',()=>{
  const group=new Group(),b=batch(group,{paint:new MeshBasicMaterial()}),foot=.3,top=1.1
  b.box(0x007245,1,(foot+top)/2,0,.02,top-foot,1)
  drawMarks(b,marksOn([{z:[-.4,.4],y:[foot,top],count:20,long:.2,half:.004,strong:1}],5),1.011,0x007245,2.4,[foot,top])
  b.finish()
  const mesh=group.children[0]
  assert.ok(mesh instanceof Mesh)
  const {position,color}=mesh.geometry.attributes,sheet=new Map<number,number>()
  for(let i=0;i<position.count;i++)if(position.getX(i)<1.0105)sheet.set(position.getY(i)>.7?top:foot,color.getY(i))
  const low=sheet.get(foot)!,high=sheet.get(top)!
  let edges=0,brighter=0
  for(let i=0;i<position.count;i++){
    if(position.getX(i)<1.0105)continue
    const t=(position.getY(i)-foot)/(top-foot),under=low+(high-low)*t
    if(Math.abs(color.getY(i)/under-1)<.002)edges++
    else if(color.getY(i)>under)brighter++
  }
  assert.ok(edges>0&&brighter>0)
  assert.equal(edges,brighter*5)
})
