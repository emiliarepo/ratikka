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

test('a measured tower leaves no panels floating above its lower roof',()=>{
  const kit=createJokeriNeighbours(true,2)
  const {id,cell,top,base,edges}=sites.tower
  const [,x,z]=edges[0]
  const house={id,top:Number(top),base}
  const tiles=new Map([[cell,{buildings:[house]}]])
  kit.update({night:0},{x,z},tiles)
  const node=kit.group.getObjectByName(id)
  assert.ok(node?.visible)
  house.top+=17
  kit.update({night:0},{x,z},tiles)
  assert.equal(node.visible,false)
  kit.dispose()
})
