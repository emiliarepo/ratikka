import assert from 'node:assert/strict'
import {test} from 'node:test'
import {createHash} from 'node:crypto'
import {Ray,Vector3} from 'three'
import {geometry,geometryDir} from './fixtures/metro-geometry.mjs'
import {cutExactItisShell} from '../web/stations/metro/admission/masks.js'
import {dStudyCut,fitItisMallPlatform} from '../web/stations/metro/itakeskus/d-study-cut.js'
import {itisWorld} from '../web/stations/metro/itakeskus/layout.js'
import type {Point} from '../web/stations/parts/platforms/frame.js'


test('the mall shell clears the eastbound train and D platform but retains the street wall around the door',{skip:!geometryDir},()=>{
  const {ground,sha}=geometry([dStudyCut.tile])
  assert.equal(sha('tiles/38_-25.rc'),'809b30c59a950eb7e2f9bf1fab19b2d0f3172ce8d7722c5716c35d8d1ce0703f')
  const tile=ground.tiles.get(dStudyCut.tile)!
  const source=tile.buildings.find(o=>o.id===dStudyCut.owner)!
  assert.equal(createHash('sha256').update(source.tri).digest('hex'),dStudyCut.originalTriangleSha)
  assert.throws(()=>fitItisMallPlatform(tile))
  const cut=fitItisMallPlatform(cutExactItisShell(tile))
  assert.throws(()=>fitItisMallPlatform(cut))
  const mall=cut.buildings.find(o=>o.id===dStudyCut.owner)!
  assert.equal(mall.tri,source.tri)
  const mesh=mall.renderTri!
  const point=(i:number)=>new Vector3(tile.x+96+mesh[i]*.01,mesh[i+1]*.01,tile.z+96+mesh[i+2]*.01)
  function wall(a:Point,b:Point){
    const from=new Vector3(...itisWorld(a)),to=new Vector3(...itisWorld(b))
    const ray=new Ray(from,to.clone().sub(from).normalize()),hit=new Vector3()
    for(let i=0;i<mesh.length;i+=9)
      if(ray.intersectTriangle(point(i),point(i+3),point(i+6),false,hit)&&hit.distanceTo(from)<from.distanceTo(to))return true
    return false
  }
  for(const h of [6.61,7.96,8.48]){
    for(const z of [16.95,18.82,20.24])assert.ok(!wall([50,h,z],[53,h,z]))
    for(const x of [52,65,88,89.3,112.55,130])assert.ok(!wall([x,h,14.4],[x,h,16.3]))
  }
  assert.ok(wall([50,7.96,21],[53,7.96,21]))
  assert.ok(wall([52,10,14],[52,10,16]))
  assert.ok(wall([133,7.96,14],[133,7.96,16]))
  for(const x of [110.9,112.55,114.3])assert.equal(wall([x,12,14],[x,12,16]),x!==112.55)
})
