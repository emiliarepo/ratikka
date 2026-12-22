import test from 'node:test'
import assert from 'node:assert/strict'
import {Group,Mesh} from 'three'
import {geometry,geometryDir} from './fixtures/metro-geometry.mjs'
import {fitTile} from '../web/stations/metro/tapiola/street.js'
import {squareFront,squareShells} from '../web/stations/metro/tapiola/merituulentori.js'

test('Merituulentori keeps every fitted opening and releases its material on eviction',{skip:!geometryDir},async()=>{
  const key='-42_-3'
  const {ground}=geometry([key])
  const tile=await fitTile(ground.tiles.get(key)!)
  const group=new Group()
  const dispose=squareFront(tile,group)
  assert.ok(dispose)
  const [mesh]=group.children
  assert.ok(mesh instanceof Mesh)
  const blocks=tile.buildings.filter(b=>squareShells.has(b.id))
  assert.equal(blocks.length,2)
  const positions=blocks.flatMap(b=>{
    assert.ok(b.renderTri)
    return Array.from(b.renderTri,(v,i)=>Math.fround(v*.01+[tile.x+96,0,tile.z+96][i%3]))
  })
  assert.deepEqual(Array.from(mesh.geometry.attributes.position.array),positions)
  const uv=Array.from<number>(mesh.geometry.attributes.uv.array)
  assert.ok(uv.every(v=>v>=0&&v<=1))
  // The north and south elevations are slightly skewed relative to each other.
  // Both need the grille finish even where the entrance splits the wall.
  const sides=new Set<number>()
  const normals=mesh.geometry.attributes.normal
  for(let i=0;i<normals.count;i++){
    if(uv[i*2+1]>.9)sides.add(Math.sign(normals.getZ(i)))
  }
  assert.deepEqual(sides,new Set([-1,1]))
  let released=false
  mesh.material.map.addEventListener('dispose',()=>{released=true})
  dispose()
  assert.ok(released)
  assert.equal(group.children.length,0)
  assert.equal(squareFront({...tile,buildings:tile.buildings.filter(b=>!squareShells.has(b.id))},group),undefined)
  assert.equal(group.children.length,0)
})
