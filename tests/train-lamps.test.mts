import test from 'node:test'
import assert from 'node:assert/strict'
import {DoubleSide,Mesh,Raycaster,Vector3} from 'three'
import {isTrain} from '../web/vehicles/train-type.js'
import {trainTypes} from '../web/vehicles/commuter/index.js'
import {runningTrain} from '../web/vehicles/commuter/service.js'
import {RED} from '../web/vehicles/commuter/finish.js'

const drawing:Record<PropertyKey,unknown>=new Proxy({},{get:(target:Record<PropertyKey,unknown>,key)=>target[key]??(()=>drawing)})
Object.defineProperty(globalThis,'document',{value:{createElement:()=>({getContext:()=>drawing,width:1,height:1})},configurable:true})

for(const stock of Object.keys(trainTypes).filter(isTrain))test(`nothing covers the red lamps at the ends of an ${trainTypes[stock].name}`,t=>{
  const train=runningTrain({line:'U',destination:'Kirkkonummi',number:7,detail:'high'},stock),{room}=trainTypes[stock]
  t.after(()=>train.dispose())
  train.sections.forEach(({group},i)=>{group.position.z=room.centres[i];train.group.add(group)})
  train.group.updateMatrixWorld(true)
  const seen:Mesh[]=[]
  train.group.traverseVisible(o=>{if(o instanceof Mesh){for(const m of [o.material].flat())m.side=DoubleSide;seen.push(o)}})
  const finish=(mesh:Mesh,vertex:number)=>Math.abs(mesh.geometry.getAttribute('finishId')?.getX(vertex)??0)
  // The red lamps are flat pieces, some of them bent, so look at the middle of every triangle.
  const lamps=new Map<string,boolean[]>()
  for(const mesh of seen){
    const {index}=mesh.geometry,place=mesh.geometry.getAttribute('position')
    assert.ok(index)
    for(let i=0;i<index.count;i+=3)if(finish(mesh,index.getX(i))===RED){
      const lamp=new Vector3()
      for(let k=0;k<3;k++)lamp.add(new Vector3().fromBufferAttribute(place,index.getX(i+k)))
      lamp.divideScalar(3).applyMatrix4(mesh.matrixWorld)
      const away=Math.sign(lamp.z),end=[Math.sign(lamp.x),away].join()
      const hit=new Raycaster(new Vector3(lamp.x,lamp.y,lamp.z+away*8),new Vector3(0,0,-away)).intersectObjects(seen,false)[0]
      lamps.set(end,[...lamps.get(end)??[],!!hit?.face&&hit.object instanceof Mesh&&finish(hit.object,hit.face.a)===RED])
    }
  }
  assert.equal(lamps.size,4)
  for(const [end,pieces] of lamps){
    const share=pieces.filter(Boolean).length/pieces.length
    t.diagnostic(`${end}: ${share.toFixed(2)} of ${pieces.length} pieces`)
    assert.ok(share>.3,'something stands before the lamp at '+end)
  }
})
