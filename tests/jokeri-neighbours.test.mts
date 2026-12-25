import assert from 'node:assert/strict'
import test from 'node:test'
import {Mesh,MeshLambertMaterial} from 'three'
import {createJokeriNeighbours} from '../web/town/landmarks/jokeri-neighbours/index.js'
import {sites} from '../web/town/landmarks/jokeri-neighbours/sites.js'

test('smaller networks never build line 15 neighbours',()=>{
  const kit=createJokeriNeighbours(false,2)
  kit.update({night:1},{x:974,z:-6558})
  assert.equal(kit.group.children.length,0)
  kit.dispose()
})

test('the wall at Itäkeskus leaves room for the eastbound Metro',()=>{
  const kit=createJokeriNeighbours(true,2),{id,edges:[[,x,z]]}=sites.metro
  kit.update({night:0},{x,z})
  // The track where it passes under the station building.
  const [a,b,c,d]=[7236.86,-4436.16,7257.81,-4447.7],length=Math.hypot(c-a,d-b)
  let nearest=Infinity
  for(const mesh of kit.group.getObjectByName(id)!.children){
    assert.ok(mesh instanceof Mesh)
    const p=mesh.geometry.getAttribute('position')
    for(let i=0;i<p.count;i++){
      const u=p.getX(i)-a,v=p.getZ(i)-b,along=(u*(c-a)+v*(d-b))/length
      if(along>0&&along<length)nearest=Math.min(nearest,Math.abs(u*(d-b)-v*(c-a))/length)
    }
  }
  assert.ok(nearest>1.9,`${nearest} m`)
  kit.dispose()
})

for(const quality of [0,2])test(`neighbour façades stay on measured walls at quality ${quality}`,()=>{
  const kit=createJokeriNeighbours(true,quality)
  const disposed=new Set<string>()
  for(const {id,edges,top} of Object.values(sites)){
    const [,x,z]=edges[0]
    kit.update({night:1},{x,z})
    const node=kit.group.getObjectByName(id)
    assert.ok(node?.visible)
    assert.equal(node.children.length,2)
    for(const mesh of node.children){
      assert.ok(mesh instanceof Mesh)
      assert.ok(mesh.material instanceof MeshLambertMaterial)
      assert.equal(mesh.material.emissive.getHex()!==0,mesh.name.endsWith(' windows'))
      const vertices=mesh.geometry.getAttribute('position')
      assert.ok(vertices.count>0)
      for(let j=0;j<vertices.count;j++){
        const px=vertices.getX(j),pz=vertices.getZ(j)
        assert.ok(Number.isFinite(vertices.getY(j))&&vertices.getY(j)<=top+.001)
        assert.ok(edges.some(([,a,b,c,d])=>{
          const dx=c-a,dz=d-b
          const t=Math.max(0,Math.min(1,((px-a)*dx+(pz-b)*dz)/(dx*dx+dz*dz)))
          return Math.hypot(px-a-t*dx,pz-b-t*dz)<.64
        }),id)
      }
      mesh.geometry.addEventListener('dispose',()=>disposed.add(mesh.uuid))
    }
  }
  kit.update({night:0},{x:0,z:0})
  assert.ok(kit.group.children.every(node=>!node.visible))
  kit.dispose()
  assert.equal(disposed.size,Object.keys(sites).length*2)
  assert.equal(kit.group.children.length,0)
})
