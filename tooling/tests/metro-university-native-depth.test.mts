import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {test} from 'node:test'
import {gunzipSync} from 'node:zlib'
import {Group,InstancedMesh,Matrix4,Mesh,PerspectiveCamera,Ray,Raycaster,Scene,Vector2,Vector3} from 'three'
import {drawMetroInNativeStage} from '../web/metro/access/native-stage-frame.js'
import {hydrate} from '../web/core/spatial.js'
import {fenniaNativeCNearFragment,fenniaNativeCSkirtAt,fitFenniaThresholds,fenniaPublic} from '../web/metro/central/university-fennia.js'
import type {Building} from '../web/core/spatial.js'
import {StreetPortals} from '../web/metro/access/street-portal.js'
import {stationStep} from '../web/metro/access/walk-surface.js'
import type {Point,Station} from '../web/metro/stations/frame.js'
import {universityStation as id} from '../web/metro/central/university-public-fit.js'
import {createUniversityPublicGeometry,universityCWalk,universityFWalk,universityGWalk,universityNativeWaterSections} from '../web/metro/central/university-public-geometry.js'
import {createUniversityPublicPortals,opintoputkiArchive} from '../web/metro/central/university-public-portal.js'
import {localUniversityNativeDepth,universityNativeFrame,universityNativeOwner} from '../web/metro/central/university-native-frame.js'
import {terrainKit} from '../web/view/terrain.js'
import {universityWaterContains,universityWaterShader,universityStageWaterY} from '../web/metro/central/university-native-water.js'

const search='?qa&university-street&university-kaisa&university-vuori&university-fennia&university-cgf-native-depth'
test('private opt-in requires the exact verified archive and only the five supported doors',()=>{
  const url={hostname:'127.0.0.1',search}
  assert(localUniversityNativeDepth(opintoputkiArchive,url))
  assert(!localUniversityNativeDepth(opintoputkiArchive,{...url,hostname:'ratikka.emiliarepo.dev'}))
  assert(!localUniversityNativeDepth('f'.repeat(64),url))
  for(const f of new URLSearchParams(search).keys()){
    const q=new URLSearchParams(search); q.delete(f)
    assert(!localUniversityNativeDepth(opintoputkiArchive,{...url,search:q.toString()}),f)
  }
  for(const f of ['university-opintoputki','university-kaisaniemenkatu-east']){
    assert(!localUniversityNativeDepth(opintoputkiArchive,{...url,search:search+'&'+f}),f)
  }
})

const archive=process.env.UNIVERSITY_OPINTOPUTKI_CITY
test('exact archived C/G/F retain all physical routes and one mounted body/room/Stage authority', {skip:!archive},t=>{
  const root=readFileSync(archive+'/../release.json')
  assert.equal(createHash('sha256').update(root).digest('hex'),opintoputkiArchive)
  const raw=readFileSync(archive+'/metro.rc')
  assert.equal(createHash('sha256').update(raw).digest('hex'),JSON.parse(root.toString())['metro.rc'])
  const packed=(JSON.parse(gunzipSync(raw).toString()).stations as Station[]).find(s=>s.id===id)
  assert(packed)
  for(const quality of ['high','light'] as const){
    const list=createUniversityPublicPortals(quality,packed,true,true,false,false,true,true)
    const old=createUniversityPublicPortals(quality,packed,true,true,false,false,true)
    const registry=new StreetPortals(list,new Set([id]),new Set(['3-0']))
    const component=registry.componentsAt(id),owner=universityNativeOwner(registry.atStation(id))
    const city=new Scene(),detached=new Scene(),host=new Group(),actors=new Group(),room=new Group()
    const street=new Group(),nearTrams=new Group()
    detached.add(actors,room)
    city.add(...component.map(p=>p.group),street,nearTrams)
    const display={localClippingEnabled:false}
    try {
      assert.equal(component.length,1)
      assert(owner)
      assert.equal(owner.label,'B')
      assert(universityNativeFrame(owner,city,component))
      assert(!universityNativeFrame(owner,detached,component))
      assert(!universityNativeFrame(owner,city,[...component,...component]))
      assert(!universityNativeOwner(old))
      assert(!universityNativeOwner(list.filter(d=>d.label!=='G')))
      assert(!universityNativeOwner(list.map(d=>d.label==='C'?{...d,contact:{...d.contact}}:d)))
      assert(!universityNativeOwner(list.map(d=>d.label==='G'?{...d,entrance:'n1110723793'}:d)))
      const paths:Record<string,Point[]>={C:universityCWalk,G:universityGWalk,F:universityFWalk}
      let moves=0
      for(const [i,d] of list.entries()){
        assert.deepEqual(d.threshold,old[i].threshold)
        assert.deepEqual(d.stationRoomCut?.(),old[i].stationRoomCut?.())
        assert.equal(d.terrainCut(),old[i].terrainCut())
        assert.equal(d.fitTile instanceof Function,true)
        if(!paths[d.label])continue
        const p=paths[d.label].slice(1)
        for(const trace of [p,[...p].reverse()]){
          const [x,y,z]=trace[0],foot={x,y,z,bearing:.33,pitch:-.11}
          for(let k=1;k<trace.length;k++){
            const a=trace[k-1],b=trace[k],n=Math.ceil(Math.hypot(b[0]-a[0],b[2]-a[2])/.068)
            for(let j=1;j<=n;j++){
              const x=a[0]+(b[0]-a[0])*j/n,z=a[2]+(b[2]-a[2])*j/n
              const q=stationStep(d.contact,foot,x,z)
              assert(q,JSON.stringify({p:d.label,k,j,foot,x,z}))
              assert.deepEqual(q,stationStep(old[i].contact,foot,x,z))
              const drawable=drawMetroInNativeStage(display,city,host,[room,actors],()=>{
                assert(universityNativeFrame(owner,city,component))
                assert(street.visible&&nearTrams.visible&&display.localClippingEnabled)
                assert.equal(host.parent,city)
                assert.equal(room.parent,host)
                assert.equal(actors.parent,host)
                return true
              })
              assert(drawable)
              assert.deepEqual(detached.children,[actors,room])
              assert(!display.localClippingEnabled)
              ;[foot.x,foot.y,foot.z]=q
              moves++
            }
          }
          assert.equal(foot.bearing,.33);assert.equal(foot.pitch,-.11)
          assert.equal(trace.at(-1)?.[1]===-22, Math.abs(foot.y+22)<.01)
        }
      }
      t.diagnostic(JSON.stringify({quality,cgfContactSteps:moves}))
    } finally {list[0].dispose();old[0].dispose()}
  }
})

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

test('the real C stair cap cuts only exact original face 20 while retaining nearby shell and ground', {skip:!archive},async t=>{
  const raw=readFileSync(archive+'/tiles/0_-2.rc'), tile=hydrate(JSON.parse((raw[0]===31?gunzipSync(raw):raw).toString()))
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

test('the live C skirt rays are removed by one render-only tile fragment, not a street or LOD edit', {skip:!archive},t=>{
  const rc=(name:string)=>{
    const raw=readFileSync(archive+'/'+name+'.rc')
    return JSON.parse((raw[0]===31?gunzipSync(raw):raw).toString())
  }
  const meta=JSON.parse(readFileSync(archive+'/city.json').toString()),horizon=rc('horizon')
  const tile=hydrate(rc('tiles/0_-1')),other=hydrate(rc('tiles/0_-2'))
  const stock=terrainKit(meta,horizon,{u:{}}),fitted=terrainKit(meta,horizon,{u:{}},undefined,'',fenniaNativeCNearFragment)
  assert.match(fenniaNativeCNearFragment(0,-192,192),/uniSkirtN=cross\(dFdx\(worldPos\),dFdy\(worldPos\)\)/)
  for(const [x,z,size] of [[0,-384,192],[-192,-192,192],[0,-192,96],[0,0,192]])
    assert.equal(fenniaNativeCNearFragment(x,z,size),'')
  for(const level of [0,1,2] as const){
    for(const input of [tile,other]){
      const base=stock.create(input,level),fixed=fitted.create(input,level)
      assert(base instanceof Mesh&&fixed instanceof Mesh)
      assert.deepEqual(base.geometry.index?.array,fixed.geometry.index?.array)
      for(const a of ['position','normal'])
        assert.deepEqual(base.geometry.getAttribute(a).array,fixed.geometry.getAttribute(a).array)
      assert.equal(base.material.customProgramCacheKey()===fixed.material.customProgramCacheKey(),input===other)
      base.userData.dispose();fixed.userData.dispose()
    }
  }
  const m=fitted.create(tile,0),eye=new PerspectiveCamera(66.13832116713772,1320/820,.14,8000)
  eye.position.set(61.2726729032089,5.738758706340461,-193.51689265038135)
  eye.rotation.set(-.04278362977135442,-3.8379076820795435,.0071217693810543435,'YXZ')
  eye.updateMatrixWorld();m.updateMatrixWorld()
  let removed=0
  try{
    for(const [x,y] of [[190,400],[360,550],[660,408],[660,570],[920,570],[660,660],[810,492],[300,710],[80,170]]){
      const r=new Raycaster();r.setFromCamera(new Vector2(2*x/1320-1,1-2*y/820),eye);r.near=.14;r.far=6
      const hit=r.intersectObject(m,true)[0]
      assert(hit?.face,JSON.stringify({x,y}))
      assert.equal(hit.point.z,-192)
      assert(fenniaNativeCSkirtAt(hit.point.toArray(),hit.face.normal.toArray()),JSON.stringify({x,y,p:hit.point.toArray(),n:hit.face.normal.toArray()}))
      assert(!fenniaNativeCSkirtAt(hit.point.toArray(),[0,1,0]),'true top triangle at the seam may not be clipped')
      assert(!fenniaNativeCSkirtAt([hit.point.x,hit.point.y,-191.97],[0,0,1]),'not another wall parallel to the seam')
      removed++
    }
    for(const x of [50.5,54.5,68.5,72.5]){
      const eye=new Vector3(x,5.25,-193.4),probe=new Raycaster(eye,new Vector3(0,0,1),0,6)
      const hit=probe.intersectObject(m,true).find(r=>r.point.z===-192)
      assert(hit?.face,JSON.stringify({lane:x}))
      assert(!fenniaNativeCSkirtAt(hit.point.toArray(),hit.face.normal.toArray()),JSON.stringify({outside:x}))
    }
    const slab=new Raycaster(new Vector3(60,20,-191.98),new Vector3(0,-1,0),0,30).intersectObject(m,true)[0]
    assert(slab?.face&&slab.point.y>6)
    assert(!fenniaNativeCSkirtAt(slab.point.toArray(),slab.face.normal.toArray()))
    t.diagnostic(JSON.stringify({realCameraSkirtRaysRemoved:removed,retainedNeighboringSeamControls:4,terrainTopAndAllLodBuffersIdentical:true}))
  } finally {m.userData.dispose()}
})
