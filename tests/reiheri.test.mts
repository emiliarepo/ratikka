import test from 'node:test'
import assert from 'node:assert/strict'
import {Box3,Mesh,Raycaster,Vector3} from 'three'
import {createReiheri} from '../web/town/landmarks/reiheri/index.js'

const walls=[
  {x:4808.4,z:-247.6,u:4847.63,v:-287.9,top:32,doors:[[13.612,12.682],[46.072,12.692]]},
  {x:4863.15,z:-304.01,u:4896.89,v:-338.58,top:34.12,doors:[[32.289,13.007]]},
  {x:4896.89,z:-338.58,u:4885.83,v:-345.42,top:34.12,doors:[]}
]

for(const quality of [0,2])test(`Gunillankallio tier ${quality} keeps the surveyed edges and entrance decals clear`,()=>{
  const model=createReiheri(quality)
  model.group.updateMatrixWorld()
  for(const {x,z,u,v,top,doors} of walls){
    const wall=model.group.children.find(child=>child.position.distanceTo(new Vector3(x,0,z))<.01)
    assert.ok(wall)
    const along=new Vector3(u-x,0,v-z),length=along.length()
    along.normalize()
    const out=new Vector3(-along.z,0,along.x)
    const bounds=new Box3()
    for(const mesh of wall.children){
      assert.ok(mesh instanceof Mesh)
      mesh.geometry.computeBoundingBox()
      bounds.union(mesh.geometry.boundingBox)
    }
    assert.ok(bounds.min.x>=0&&bounds.max.x<=length)
    assert.ok(bounds.min.z>0&&bounds.max.z<=1.4)
    assert.ok(bounds.max.y<=top&&bounds.max.y>top-.2)
    const ray=new Raycaster()
    const depth=(at:number,y:number)=>{
      const p=new Vector3(x,y,z).addScaledVector(along,at).addScaledVector(out,2)
      ray.set(p,out.clone().negate())
      const hit=ray.intersectObject(wall)[0]
      return hit?2-hit.distance:0
    }
    for(const [door,y] of doors){
      for(const dx of [-.8,0,.8]){
        for(const h of [.1,1.3,2.52])assert.ok(depth(door+dx,y+h)<.1)
      }
      assert.ok(depth(door,y+2.86)>1)
    }
    assert.ok(Array.from({length:Math.floor(length)},(_,i)=>depth(i+.5,top-3.1)).some(d=>d>1))
  }
  model.dispose()
  assert.equal(model.group.children.length,0)
})
