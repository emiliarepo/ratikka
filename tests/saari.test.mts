import test from 'node:test'
import assert from 'node:assert/strict'
import {BufferGeometry,Group,Mesh,Vector3} from 'three'
import {coplanar} from '../qa/coplanar.mjs'
import {Ground} from '../web/town/ground/spatial.js'
import {createSouth} from '../web/town/landmarks/south.js'
import {replacements} from '../web/town/landmarks/replacements.js'

test('Saari stays on the west wall below its low roof and preserves the municipal shell',()=>{
  assert.equal(replacements.has('b794489'),false)
  const counts=[]
  for(const mobile of [false,true]){
    const root=new Group(),camera=new Group()
    const ground=new Ground({cells:[]},{bridges:[],platforms:[]})
    const sites=createSouth(root,ground,2,mobile)
    camera.position.set(5796.46,8,-1051.13)
    sites.update({clock:48600,night:0},camera)
    const model=root.getObjectByName('Kauppakeskus Saari')
    assert.ok(model?.visible)
    root.updateMatrixWorld(true)
    const p=new Vector3()
    let left=Infinity,right=-Infinity,vertices=0
    for(const mesh of model.children){
      assert.ok(mesh instanceof Mesh)
      const geometry:unknown=mesh.geometry
      assert.ok(geometry instanceof BufferGeometry)
      assert.deepEqual(coplanar(geometry),[])
      const pos=geometry.getAttribute('position')
      vertices+=pos.count
      for(let i=0;i<pos.count;i++){
        mesh.localToWorld(p.fromBufferAttribute(pos,i))
        const x=p.x-5827.54,z=p.z+1109.05,length=Math.hypot(9.81,98.69)
        const along=(x*9.81+z*98.69)/length,out=(z*9.81-x*98.69)/length
        assert.ok(along>0&&along<length)
        assert.ok(out>.03&&out<.2)
        assert.ok(p.y>5.89&&p.y<15.39)
        left=Math.min(left,along)
        right=Math.max(right,along)
      }
    }
    assert.ok(right-left>98)
    counts.push(vertices)
    camera.position.set(5100,8,-430)
    sites.update({clock:48600,night:0},camera)
    assert.equal(model.parent,null)
    sites.dispose()
  }
  assert.ok(counts[0]>counts[1])
})
