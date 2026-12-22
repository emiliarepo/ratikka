import test from 'node:test'
import assert from 'node:assert/strict'
import {Box3, Raycaster, Vector3} from 'three'
import {createArabiaCentre,createArabiaFactory} from '../web/town/landmarks/arabianranta/index.js'

for(const quality of [0,2])test(`Arabia tier ${quality} keeps the surveyed stack and clear entrances`,()=>{
  const works=createArabiaFactory(quality),shops=createArabiaCentre(quality)
  const ray=new Raycaster()
  for(const model of [works,shops]){
    model.group.updateMatrixWorld()
    const bounds=new Box3().setFromObject(model.group,true)
    assert.ok(bounds.min.y>=8.67)
    assert.ok(bounds.max.y<=(model===works?41.97:16.85))
    const [x,z,dx,dz,y]=model===works?[1634.49,-4307.02,14.7,6.41,31]:[1218.43,-3711.65,-45.713,43.575,14]
    const normal=new Vector3(-dz,0,dx).normalize()
    for(const h of [6.5,y]){
      const p=new Vector3(x+dx/2,h,z+dz/2).addScaledVector(normal,2)
      ray.set(p,normal.clone().negate())
      const hits=ray.intersectObject(model.group).filter(hit=>hit.distance<=2)
      if(h===6.5)assert.equal(hits.length,0)
      else assert.ok(hits.length&&hits.every(hit=>hit.distance>1.1))
    }
    model.update(1)
    model.dispose()
    assert.equal(model.group.children.length,0)
  }
})

test('the chimney tapers to an open dark throat at the mapped centre',()=>{
  const model=createArabiaFactory(2)
  model.group.updateMatrixWorld()
  const top=(dx:number)=>{
    const ray=new Raycaster(new Vector3(1637.4+dx,50,-4307.02),new Vector3(0,-1,0))
    return ray.intersectObject(model.group)[0]?.point.y
  }
  assert.ok(Math.abs(top(.55)-41.96)<.02)
  assert.ok(top(0)<41.5)
  assert.equal(top(.85),undefined)
  model.dispose()
})
