import test from 'node:test'
import assert from 'node:assert/strict'
import {BufferGeometry,Float32BufferAttribute} from 'three'
import {coplanar} from '../qa/coplanar.mjs'

type Point=readonly [number,number,number?]

function pair(other:readonly Point[],index?:number[]):BufferGeometry{
  const g=new BufferGeometry()
  // Tilt both triangles off all three principal planes.
  const vertices:readonly Point[]=[[0,0],[4,0],[0,4],...other]
  const points=vertices.flatMap(([x,y,d=0])=>[x,y,3+x*.5-y*.25+d])
  g.setAttribute('position',new Float32BufferAttribute(points,3))
  if(index)g.setIndex(index)
  return g
}

test('coplanar detects partial overlap and containment, independent of vertex reuse',()=>{
  assert.deepEqual(coplanar(pair([[3.98,-1],[5,1],[3.98,2]])),[[0,1]])
  assert.deepEqual(coplanar(pair([[1,1],[1.5,1],[1,1.5]],[0,1,2,3,4,5])),[[0,1]])
  assert.deepEqual(coplanar(pair([],[0,1,2,1,2,0])),[[0,1]])
})

test('coplanar allows common edges, disjoint triangles with overlapping bounds and separate planes',()=>{
  assert.deepEqual(coplanar(pair([[4,0],[4,4],[0,4]])),[])
  assert.deepEqual(coplanar(pair([[4,1],[4,4],[1,4]])),[])
  assert.deepEqual(coplanar(pair([[0,0,.01],[4,0,.01],[0,4,.01]])),[])
  assert.deepEqual(coplanar(pair([[0,0],[4,0],[0,4,.15]])),[])
  const sandwich=pair([],[0,1,2,0,2,1])
  assert.deepEqual(coplanar(sandwich),[])
  assert.deepEqual(coplanar(sandwich,{backfaces:true}),[[0,1]])
})

test('coplanar includes only selected original vertex IDs',()=>{
  const geometry=pair([[1,1],[1.5,1],[1,1.5]],[0,1,2,3,4,5,0,1,2])
  assert.deepEqual(coplanar(geometry,{include:(_normal,ids)=>ids[0]===0}),[[0,2]])
})
