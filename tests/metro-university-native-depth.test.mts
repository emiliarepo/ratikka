import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {test} from 'node:test'
import {gunzipSync} from 'node:zlib'
import {InstancedMesh,Matrix4,PerspectiveCamera,Ray,Raycaster,Vector2,Vector3} from 'three'
import {hydrate} from '../web/town/ground/spatial.js'
import {fitFenniaThresholds,fenniaPublic} from '../web/stations/metro/university/fennia.js'
import type {Building} from '../web/town/ground/spatial.js'
import {createUniversityPublicGeometry,universityCWalk,universityFWalk,universityGWalk,universityNativeWaterSections} from '../web/stations/metro/university/public-geometry.js'
import {universityWaterContains,universityWaterShader,universityStageWaterY} from '../web/stations/metro/university/native-water.js'
import {geometryDir} from './fixtures/metro-geometry.mjs'


test('Kaisa moving steps stay clear of sea level at both ends of each tread',()=>{
  const geometry=createUniversityPublicGeometry('light',true,true,false,false,true)
  const cells=universityNativeWaterSections(),matrix=new Matrix4(),point=new Vector3()
  let samples=0
  try{
    geometry.group.updateMatrixWorld(true)
    for(let i=0;i<15;i++){
      geometry.update(i/15)
      geometry.group.traverse(mesh=>{
        if(!(mesh instanceof InstancedMesh)||mesh.name!=='Escalator treads')return
        for(let j=0;j<mesh.count;j++){
          mesh.getMatrixAt(j,matrix)
          for(const u of [.02,.98]){
            const {x,y,z}=point.set(u,0,0).applyMatrix4(matrix).applyMatrix4(mesh.matrixWorld)
            if(y>universityStageWaterY||y<universityStageWaterY-.2)continue
            assert(universityWaterContains(cells,x,z),JSON.stringify({x,y,z}))
            samples++
          }
        }
      })
    }
    assert(samples>0)
  }finally{geometry.dispose()}
})

test('the sea mask stays inside rendered room sections, not the streets, courts or island',t=>{
  const cells=universityNativeWaterSections(),shader=universityWaterShader(cells)
  assert(cells.length>=25&&cells.length<90, String(cells.length))
  assert.equal(shader.match(/discard;/g)?.length,cells.length)
  assert(!shader.includes('NaN'))
  for(const path of [universityCWalk,universityGWalk,universityFWalk]){
    assert(!universityWaterContains(cells,path[0][0],path[0][2]),'original street')
    assert(!universityWaterContains(cells,path[path.length-1][0],path[path.length-1][2]),'original island')
  }
  for(const [x,z] of [[53.317,-183.413],[-43,-180],[25,-181],[70,-188],[102,-182],[120,-157],[64.493,-197.345],[93.9,-213.52]])
    assert(!universityWaterContains(cells,x,z),[x,z].join(':'))
  for(const [x,z] of [[78.3,-187.7],[81.3,-188.23],[87,-188.29],[86,-164.1],[91.131,-207.813],[93.4,-212.4]]){
    assert(universityWaterContains(cells,x,z),[x,z].join(':'))
  }
  const g=createUniversityPublicGeometry('high',true,true,false,false,true)
  const up=new Vector3(0,1,0), down=new Vector3(0,-1,0)
  try {
    g.group.updateMatrixWorld(true)
    let count=0
    // Independent floor and roof rays use the real render mesh. Sample
    // interiors of every emitted cell, including the tiny stepped cuts.
    for(const cell of cells){
      const x=cell.reduce((s,v)=>s+v.x,0)/cell.length,z=cell.reduce((s,v)=>s+v.z,0)/cell.length
      assert(universityWaterContains(cells,x,z))
      assert(new Raycaster(new Vector3(x,universityStageWaterY+.001,z),down,0,4.5).intersectObject(g.group,true).length,[x,z,'missing floor'].join(':'))
      assert(new Raycaster(new Vector3(x,universityStageWaterY-.001,z),up,0,5).intersectObject(g.group,true).length,[x,z,'missing roof'].join(':'))
      count++
    }
    t.diagnostic(JSON.stringify({scopedWaterCells:count,shaderBytes:shader.length}))
  } finally {g.dispose()}
})

test('the real C stair cap cuts only exact original face 20 while retaining nearby shell and ground', {skip:!geometryDir},async t=>{
  const raw=readFileSync(geometryDir+'/tiles/0_-2.rc'), tile=hydrate(JSON.parse((raw[0]===31?gunzipSync(raw):raw).toString()))
  const normal=await fitFenniaThresholds(tile),fresh=await fitFenniaThresholds(tile,true)
  const old=normal.buildings.find(b=>b.id===fenniaPublic.C.owner),patch=fresh.buildings.find(b=>b.id===fenniaPublic.C.owner)
  assert(old?.renderSource&&patch?.renderSource)
  assert.equal(patch.tri,old.tri)
  assert.equal(fresh.h,normal.h);assert.equal(fresh.walls,normal.walls);assert.equal(fresh.ground,normal.ground)
  assert.equal(fresh.blocked,normal.blocked);assert.equal(fresh.edgePixels,normal.edgePixels)
  for(const [i,b] of fresh.buildings.entries())if(b!==patch)assert.equal(b,normal.buildings[i])
  const triangles=(b:Building,scope=false)=>{
    const pos=b.renderTri??b.tri,byFace=new Map<number,number[][]>()
    for(let i=0;i<pos.length;i+=9){
      const key=b.renderSource?.[i/9]??i/9
      if((key===20)!==scope)continue
      const values=Array.from(pos.slice(i,i+9)),list=byFace.get(key)
      if(list)list.push(values); else byFace.set(key,[values])
    }
    return byFace
  }
  assert.deepEqual(triangles(old),triangles(patch),'all non-scope faces remain byte-identical in the visible owner')
  const camera=new PerspectiveCamera(66,1320/820,.045,8000)
  camera.position.set(61.286403326083004,4.057055473327637+1.657,-193.52314377486667)
  camera.rotation.set(-.048,-3.8339076820795426,0,'YXZ')
  camera.updateMatrixWorld(true)
  const cap=(b:Building,ray:Ray)=>{
    const v=(a:number[],i:number)=>new Vector3(tile.x+96+a[i]/100,a[i+1]/100,tile.z+96+a[i+2]/100)
    return triangles(b,true).get(20)?.flatMap(a=>{
      const p=ray.intersectTriangle(v(a,0),v(a,3),v(a,6),false,new Vector3())
      return p?[p.distanceTo(ray.origin)]:[]
    }).sort((a,b)=>a-b)??[]
  }
  const rays=[]
  for(const [x,y] of [[360,550],[660,570],[920,570],[660,660],[810,492]]){
    const ray=new Raycaster()
    ray.setFromCamera(new Vector2(2*x/1320-1,1-2*y/820),camera)
    const before=cap(old,ray.ray),after=cap(patch,ray.ray)
    assert(before[0]>1&&before[0]<2.6,[x,y,before].join(','))
    assert(after.length===0||after[0]>7.5,[x,y,after].join(','))
    rays.push({x,y,before,after})
  }
  for(const [x,z] of [[65,-183],[66,-200],[47,-182],[68,-202]]){
    const ray=new Ray(new Vector3(x,9,z),new Vector3(0,-1,0)),before=cap(old,ray),after=cap(patch,ray)
    assert(before.length>0,JSON.stringify({x,z,before}))
    assert.equal(before.length,after.length)
    assert(Math.abs(before[0]-after[0])<1e-9)
  }
  const area=(b:Building)=>(triangles(b,true).get(20)??[]).reduce((sum,a)=>{
    const p=new Vector3(a[0],a[1],a[2]),u=new Vector3(a[3],a[4],a[5]).sub(p),v=new Vector3(a[6],a[7],a[8]).sub(p)
    return sum+u.cross(v).length()/20000
  },0)
  const lost=area(old)-area(patch)
  assert(lost>0&&lost<60,String(lost))
  t.diagnostic(JSON.stringify({changedOriginalFaces:[20],squareMetresRemoved:lost,squareMetresRetained:area(patch),rays}))
})
