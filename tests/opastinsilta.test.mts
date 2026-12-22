import {test} from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Mesh,Raycaster,Vector3} from 'three'
import {otherBridges} from '../web/town/bridges/raised/index.js'
import {record,list} from '../web/core/rc.js'

const way='w358243282'
const fixture={
  way,axis:[0,0,1,0,40,33,33,0],outline:[[0,-7],[0,7],[40,7],[40,-7]],
  faces:[],rim:[[0,33,-7,1],[40,33,-7,0]],
  flanks:[[[10,33,-3],[35,33,-3],[35,33,3],[10,33,3],[10,33,-3]]]
}

test('only the paired Opastinsilta walks replace generic railings',()=>{
  const {root,update}=otherBridges({crossings:[fixture,{...fixture,way:'other'}]})
  update({x:0,z:0})
  assert.ok(root.getObjectByName('railings other'))
  assert.ok(!root.getObjectByName('railings '+way))
  const glass=root.getObjectByName('Opastinsilta glass')
  assert.ok(glass instanceof Mesh)
  const p=glass.geometry.getAttribute('position')
  const sides=new Set<number>()
  for(let i=0;i<p.count;i++){
    const z=p.getZ(i)
    assert.ok(Math.abs(z)>=2.99&&Math.abs(z)<=7)
    if(p.getY(i)>35)sides.add(Math.round(z))
  }
  assert.deepEqual(sides,new Set([-7,-3,3,7]))
})

const paths=new URL('../web/city/paths.rc',import.meta.url)
test('packed trusses clear the tower, walkway centres and tram envelope',{skip:!existsSync(paths)},()=>{
  const data:unknown=JSON.parse(gunzipSync(readFileSync(paths)).toString())
  assert.ok(record(data)&&list(data.crossings))
  const deck=data.crossings.find(d=>record(d)&&d.way===way)
  assert.ok(deck)
  const {root,update}=otherBridges({crossings:[deck]})
  update({x:-700,z:-3133})
  for(const name of ['steel','glass']){
    const mesh=root.getObjectByName('Opastinsilta '+name)
    assert.ok(mesh instanceof Mesh)
    const p=mesh.geometry.getAttribute('position')
    for(let i=0;i<p.count;i++){
      const x=p.getX(i)+700,z=p.getZ(i)+3133,h=p.getY(i)
      const u=x*Math.cos(.233)-z*Math.sin(.233),v=x*Math.sin(.233)+z*Math.cos(.233)
      assert.ok(u>77.3&&u<117.2&&v>-84.6&&v<-69.6)
      assert.ok(h>32.64&&h<36.77)
    }
    const direction=new Vector3(Math.cos(.233),0,-Math.sin(.233))
    for(const v of [-82,-72]){
      const origin=new Vector3(-700+v*Math.sin(.233),34.45,-3133+v*Math.cos(.233))
      const walk=new Raycaster(origin,direction,77,118)
      assert.equal(walk.intersectObject(mesh).length,0)
    }
  }
})
