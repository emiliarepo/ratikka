import test from 'node:test'
import assert from 'node:assert/strict'
import {Box3,BufferGeometry,DoubleSide,Float32BufferAttribute,Group,InstancedMesh,Matrix4,Mesh,MeshBasicMaterial,PlaneGeometry,Vector3} from 'three'
import {coplanar,sceneOverlaps} from '../qa/coplanar.mjs'
import {createEscalator} from '../web/stations/parts/escalator/index.js'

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

test('assembled surfaces compare transformed instances and respect material and draw boundaries',()=>{
  const root=new Group(),child=new Group()
  child.position.set(1234,10,-80)
  child.rotation.y=.63
  root.add(child)
  const wall=new Mesh(new PlaneGeometry(4,4),new MeshBasicMaterial())
  const sign=new InstancedMesh(new PlaneGeometry(1,1),new MeshBasicMaterial(),3)
  sign.setMatrixAt(0,new Matrix4().makeTranslation(0,0,.01))
  sign.setMatrixAt(1,new Matrix4().makeTranslation(2.5,0,0))
  sign.setMatrixAt(2,new Matrix4().makeTranslation(.5,0,0))
  child.add(wall,sign)
  const scan=()=>sceneOverlaps(root)
  assert.ok(scan().length)
  assert.ok(scan().every(([a,b])=>[a,b].some(f=>f.mesh===sign&&f.instance===2)))
  assert.equal(sceneOverlaps(root,new Box3(new Vector3(),new Vector3(1,1,1))).length,0)
  sign.visible=false
  assert.equal(scan().length,0)
  sign.visible=true
  sign.material.polygonOffset=true
  sign.material.polygonOffsetUnits=1
  assert.equal(scan().length,0)
  sign.material.polygonOffset=false
  sign.rotation.y=Math.PI
  assert.equal(scan().length,0)
  sign.material.side=DoubleSide
  assert.ok(scan().length)
  sign.geometry.setDrawRange(0,0)
  assert.equal(scan().length,0)
})

test('escalator dividers and illuminated arrows have one face per painted area',()=>{
  for(const skirt of ['glass','metal','backlit','steel'] as const)for(const lanes of [1,2,3,4]){
    const escalator=createEscalator({run:12,rise:6,width:1.8*lanes,lanes,skirt,quality:'high'})
    try{
      const hits=sceneOverlaps(escalator.group,undefined,1e-4,m=>m.name!=='Escalator treads')
      assert.equal(hits.length,0,skirt+' '+lanes+' lanes')
    }finally{escalator.dispose()}
  }
})
