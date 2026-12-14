import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {alppilaAnchor,createAlppila,replacedIds} from '../web/landmarks/alppila/index.js'

test('Alppila bell grille keeps the packed shell and stays on its street face',()=>{
  assert.deepEqual(replacedIds,[])
  const u=new Vector3(19.26,0,16.14).normalize()
  const n=new Vector3(-u.z,0,u.x)
  const origin=new Vector3(alppilaAnchor.x,0,alppilaAnchor.z)
  const counts=[]
  for(const quality of [0,1]){
    const model=createAlppila(quality)
    model.group.updateMatrixWorld(true)
    let triangles=0,disposed=0
    model.group.traverse(o=>{
      if(!o.isMesh)return
      const g=o.geometry,positions=g.getAttribute('position')
      g.addEventListener('dispose',()=>disposed++)
      triangles+=(g.index?.count??positions.count)/3
      for(let i=0;i<positions.count;i++){
        const p=new Vector3().fromBufferAttribute(positions,i).applyMatrix4(o.matrixWorld).sub(origin)
        const d=p.dot(u),offset=p.dot(n)
        assert.ok(d>=14.9&&d<=21.2)
        assert.ok(offset>.025&&offset<.25)
        assert.ok(p.y>=23.17&&p.y<=27.26)
        assert.ok(p.y<25.06+(29.15-25.06)*d/25.13)
      }
    })
    assert.ok(triangles>0&&triangles<110)
    counts.push(triangles)
    model.dispose()
    assert.ok(disposed>0)
  }
  assert.ok(counts[0]<counts[1])
})
