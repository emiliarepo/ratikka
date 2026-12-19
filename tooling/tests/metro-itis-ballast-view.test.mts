import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {gunzipSync} from 'node:zlib'
import {join} from 'node:path'
import {Group,InstancedMesh,Matrix4,Ray,Raycaster,Vector3} from 'three'
import {geometry,geometryDir,withStationCanvas} from './fixtures/metro-geometry.mjs'
import {cellKey,Ground,hydrate,localSurface} from '../web/core/spatial.js'
import {createFlora} from '../web/flora/index.js'
import {alignment} from '../web/metro/bore/alignment.js'
import {createItisWestApproach} from '../web/metro/east/itis-west-approach.js'
import {publishedEastDock} from '../web/metro/east-access/dock-study.js'
import {eastMeshProbe} from '../web/metro/east-access/mesh-probe.js'
import {paint} from '../web/view/mesh.js'
import {itisAReviewed} from '../web/metro/itakeskus/a-approach-study.js'
import {fitItisWestCover,itisBallastHidesTerrain,itisBallastRenderPlants,itisBallastSourceTiles,itisBallastTerrainFragment,
  itisCentralBallast,localItisBallastPreview} from '../web/metro/itakeskus/ballast-view.js'
import {ceilingY,itisLocal,itisWorld,platformY,shoulderY,streetY,tallinnanaukioCover} from '../web/metro/itakeskus/layout.js'
import {buildItisPlatforms} from '../web/metro/itakeskus/platform.js'

const city=process.env.METRO_ITIS_A_CITY
const sha=(bytes:Buffer)=>createHash('sha256').update(bytes).digest('hex')
const f=itisCentralBallast
test('ballast preview requires the sealed local revision, released rail and explicit flag',()=>{
  const q='?qa&itakeskus-station-ballast-proof',r=itisAReviewed
  assert.ok(localItisBallastPreview(r.release,r.metro,'127.0.0.1',q))
  for(const [release,metro,host,query] of [
    [r.release,r.metro,'ratikka.emiliarepo.dev',q],
    [r.release,r.metro,'127.0.0.1','?qa&itakeskus-b-same-world'],
    [r.release,undefined,'127.0.0.1',q],
    [undefined,r.metro,'127.0.0.1',q],
    [r.release,r.metro,'127.0.0.1','?itakeskus-station-ballast-proof'],
  ] as const)assert.equal(localItisBallastPreview(release,metro,host,query),false)
})
test('the renderer cut fits the existing ballast and does not reach a ledge, platform, roof or neighbor',()=>{
  const testPoint=(x:number,y:number,z:number)=>itisBallastHidesTerrain(itisWorld([x,y,z]))
  assert.ok(testPoint(4.54,5.3,13.05))
  for(const y of [4.645,5.61,platformY,9.985,streetY])assert.equal(testPoint(4.54,y,13.05),false)
  for(const [x,z] of [[f.x0-.01,13.05],[f.x1+.01,13.05],[4.54,f.z0-.01],[4.54,f.z1+.01],[-30,5.31],[-30,18.19],[96,1.20]])
    assert.equal(testPoint(x,5.3,z),false)
  for(const [i,k] of [[37,-24],[38,-24]])assert.match(itisBallastTerrainFragment(i*192,k*192,192),/discard;/)
  for(const [i,k] of [[36,-24],[37,-23],[38,-25],[39,-24]])assert.equal(itisBallastTerrainFragment(i*192,k*192,192),'')
})
test('the station mask clears the westbound sleepers only where the platform model provides ballast',{skip:!geometryDir},async()=>{
  const {ground}=geometry(['37_-24','38_-24']),group=new Group()
  const dispose=buildItisPlatforms(group,'light',(await publishedEastDock()).fit.itis)
  try{
    const probe=eastMeshProbe(group)
    const middle=ground.tiles.get('38_-24')!
    const plants=itisBallastRenderPlants(middle,true,'station')
    for(const plant of middle.plants){
      const [x,y,z,h]=plant
      if(y>=platformY||y<=shoulderY){assert.ok(plants.includes(plant));continue}
      const top=probe.renderedFloor([x,platformY,z],x,z)
      if(top!==undefined&&Math.abs(top-platformY)<.006&&y+h>platformY)
        assert.ok(!plants.includes(plant),'plant on the island at '+[x,y,z])
      if(!plants.includes(plant)){
        const bottom=probe.renderedFloor([x,shoulderY,z],x,z)
        assert.ok(!!top&&Math.abs(top-platformY)<.006||!!bottom&&Math.abs(bottom-shoulderY)<.006,
          'uncovered plant at '+[x,y,z])
      }
    }
    const [u,,v]=itisWorld([-28.19,0,-2.53]),tile=ground.tiles.get('37_-24')!
    const level=localSurface(tile,u,v).y
    assert.ok(level>5.087)
    assert.equal(itisBallastHidesTerrain([u,level,v]),false)
    assert.ok(itisBallastHidesTerrain([u,level,v],'station'))
    assert.notEqual(itisBallastTerrainFragment(tile.x,tile.z,192,'station'),itisBallastTerrainFragment(tile.x,tile.z,192))
    for(let x=-45.69;x<88;x+=1.5)for(const z of [-6.50,-2.53,.64,7.09,16.88]){
      const lower=itisWorld([x,shoulderY,z])
      assert.ok(itisBallastHidesTerrain(itisWorld([x,5.17,z]),'station'))
      assert.ok(!itisBallastHidesTerrain(itisWorld([x,platformY,z]),'station'))
      const floor=probe.renderedFloor(lower,lower[0],lower[2])
      assert.ok(floor!==undefined&&Math.abs(floor-shoulderY)<.001,JSON.stringify({x,z,floor}))
    }
  }finally{dispose()}
})
test('both covered rail alignments stay on ballast and below a clear slab under Tallinnanaukio',{skip:!geometryDir},async()=>{
  const {data,ground}=geometry(['38_-24']),group=new Group()
  const dispose=buildItisPlatforms(group,'light',(await publishedEastDock()).fit.itis)
  try{
    const probe=eastMeshProbe(group),tile=ground.tiles.get('38_-24')!
    const {start,end}=tallinnanaukioCover
    for(const dir of data.directions){
      const track=alignment(dir,data.stations)
      const section=dir.id?dir.corridorSections![0]:dir.corridorSections!.at(-1)!
      assert.equal(section.kind,'covered')
      let count=0
      for(let s=section.fromS;s<section.toS;s+=.38){
        const [u]=itisLocal(track.world([s,0,0]))
        if(u<start+.1||u>end-.1)continue
        for(const lateral of [-1.76,0,1.76]){
          const [x,y,z]=track.world([s,0,lateral])
          const groundY=localSurface(tile,x,z).y
          assert.ok(!itisBallastHidesTerrain([x,groundY,z]))
          assert.ok(itisBallastHidesTerrain([x,groundY,z],'station'))
          const low=probe.renderedFloor([x,shoulderY,z],x,z)
          const high=probe.renderedFloor([x,ceilingY-.32,z],x,z)
          assert.ok(low!==undefined&&Math.abs(low-shoulderY)<.001)
          assert.ok(high!==undefined&&high-y>3.97)
        }
        for(const h of [.04,2.1])assert.ok(!probe.body(track.world([s,h,-1.76]),track.world([s,h,1.76])),probe.debug())
        count++
      }
      assert.ok(count>94)
    }
    for(const p of [[end+.1,5.2,0],[start+1,platformY,0],[end-1,5.2,21],[end-1,5.2,-6.8]] as const)
      assert.ok(!itisBallastHidesTerrain(itisWorld([...p]),'station'))
  }finally{dispose()}
})

test('both western tracks clear the terrain only over their physical bed, with or without the optional formation',{skip:!geometryDir},()=>{
  const {data,ground}=geometry(['37_-24']),mat=paint()
  const ray=new Raycaster(),eye=new Vector3(),down=new Vector3(0,-1,0)
  for(const formation of [false,true]){
    const cover=createItisWestApproach(data.directions,data.stations,mat,formation)
    const bed=cover.group.getObjectByName('Itis west rail formation')!
    cover.group.updateMatrixWorld(true)
    for(const [x,z] of [[-93.77,15.28],[-59.08,-2.45]]){
      const [u,,v]=itisWorld([x,0,z]),terrain=localSurface(ground.tiles.get('37_-24')!,u,v)
      assert.ok(terrain.y>5.205&&itisBallastHidesTerrain([u,terrain.y,v],'station'))
    }
    for(const x of [-104.95,-68,-45.71]){
      for(const z of [-2.5,15.2]){
        assert.ok(itisBallastHidesTerrain(itisWorld([x,5.19,z]),'station'))
        for(const y of [4.85,platformY,streetY])assert.ok(!itisBallastHidesTerrain(itisWorld([x,y,z]),'station'))
        if(formation&&x===-104.95)assert.ok(cover.ground?.contains(...itisWorld([x,5.19,z])))
      }
      for(const z of [-5.7,18.64])assert.ok(!itisBallastHidesTerrain(itisWorld([x,5.19,z]),'station'))
    }
    for(let x=-108;x<f.x0;x+=.5)for(let z=-6;z<19;z+=.25){
      const at=itisWorld([x,5.19,z])
      if(!itisBallastHidesTerrain(at,'station'))continue
      ray.set(eye.set(...at),down)
      const hit=ray.intersectObject(bed)[0]
      assert.ok(hit&&Math.abs(hit.point.y-4.855)<.001,JSON.stringify({x,z}))
    }
    cover.dispose()
  }
  mat.dispose()
})
test('only western roots and crowns that intersect the covered railway leave the rendering',{skip:!geometryDir},()=>{
  const {data,ground}=geometry(['37_-24']),tile=ground.tiles.get('37_-24')!
  const mat=paint(),cover=createItisWestApproach(data.directions,data.stations,mat)
  const bed=cover.group.getObjectByName('Itis west rail formation')!
  cover.group.updateMatrixWorld(true)
  const flora=withStationCanvas(()=>createFlora())
  const ray=new Raycaster(),eye=new Vector3(),down=new Vector3(0,-1,0),matrix=new Matrix4()
  function intersectsBed(){
    ray.set(eye,down)
    return eye.y<9.455&&!!ray.intersectObject(bed)[0]
  }
  try{
    const kept=itisBallastRenderPlants(tile,false,'station')
    assert.equal(itisBallastRenderPlants(tile),tile.plants)
    const removed=tile.plants.flatMap((plant,i)=>kept.includes(plant)?[]:[i])
    assert.deepEqual(removed,[...Array.from({length:15},(_,i)=>30+i),
      ...Array.from({length:30},(_,i)=>192+i),223,1054,1055,1056,1057,1058])
    for(const i of [...removed,222,224]){
      const plant=tile.plants[i]
      eye.set(plant[0],plant[1],plant[2])
      if(intersectsBed())continue
      const mesh=flora.makeTile([plant]).children[0]
      assert.ok(mesh instanceof InstancedMesh)
      mesh.getMatrixAt(0,matrix)
      const p=mesh.geometry.getAttribute('position')
      let touches=false
      for(let j=0;j<p.count&&!touches;j++){
        eye.fromBufferAttribute(p,j).applyMatrix4(matrix)
        touches=intersectsBed()
      }
      assert.equal(touches,removed.includes(i),String(i))
    }
  }finally{flora.dispose();cover.dispose();mat.dispose()}
})
test('the west cover clears a train under the deck and preserves the building beside it',{skip:!geometryDir},()=>{
  const {ground,sha}=geometry(['37_-24']),tile=ground.tiles.get('37_-24')!
  const owner=tile.buildings.find(o=>o.id==='bw1336426505')!
  assert.equal(sha('tiles/37_-24.rc'),itisBallastSourceTiles['37_-24'])
  assert.equal(fitItisWestCover(tile,'unrelated'),tile)
  const view=fitItisWestCover(tile,itisAReviewed.metro)
  assert.equal(fitItisWestCover(view,itisAReviewed.metro),view)
  assert.equal(view.h,tile.h)
  assert.equal(view.blocked,tile.blocked)
  const changed=view.buildings.filter((o,i)=>o!==tile.buildings[i])
  assert.equal(changed.length,1)
  const [cut]=changed
  assert.equal(cut.tri,owner.tri)
  assert.ok(cut.renderTri&&!owner.renderTri)
  function crosses(tri:ArrayLike<number>,y:number,z:number){
    const point=(i:number)=>new Vector3(tile.x+96+tri[i]/100,tri[i+1]/100,tile.z+96+tri[i+2]/100)
    const from=new Vector3(...itisWorld([-93,y,z])),to=new Vector3(...itisWorld([-99,y,z]))
    const ray=new Ray(from,to.clone().sub(from).normalize()),hit=new Vector3()
    for(let i=0;i<tri.length;i+=9)
      if(ray.intersectTriangle(point(i),point(i+3),point(i+6),false,hit)&&hit.distanceTo(from)<6)return true
    return false
  }
  for(const z of [11.65,13.1,15.27,17.4,18.55])for(const y of [5.20,6.65,8.98]){
    assert.ok(crosses(owner.tri,y,z))
    assert.equal(crosses(cut.renderTri,y,z),z===11.65||z===18.55)
  }
})
test('exact released terrain protrusions are removed only visually; all 25 known lower plants and no others leave the draw',{skip:!city},()=>{
  assert.ok(city)
  const read=(n:string)=>readFileSync(join(city,n))
  const index=read('../release.json')
  assert.equal(sha(index),itisAReviewed.release)
  const manifest=JSON.parse(String(index)) as Record<string,string>
  const decode=(n:string)=>{
    const bytes=read(n)
    assert.equal(sha(bytes),manifest[n],n)
    return JSON.parse((bytes[0]===31?gunzipSync(bytes):bytes).toString())
  }
  const tiles=new Map(Object.entries(itisBallastSourceTiles).map(([k,digest])=>{
    const n='tiles/'+k+'.rc'
    assert.equal(manifest[n],digest,k)
    return [k,hydrate(decode(n))] as const
  }))
  const west=tiles.get('37_-24')!,east=tiles.get('38_-24')!
  assert.equal(itisBallastRenderPlants(west),west.plants)
  const view=itisBallastRenderPlants(east)
  const removed=east.plants.flatMap((p,i)=>view.includes(p)?[]:[i])
  assert.deepEqual(removed,[8,9,12,13,18,19,119,123,124,125,127,128,129,130,131,134,135,136,137,138,139,143,147,149,150])
  const higher=east.plants[8].slice() as typeof east.plants[number]
  higher[1]=10.90
  assert.equal(itisBallastRenderPlants({key:east.key,plants:[higher]})[0],higher)
  const different=east.plants[147].slice() as typeof east.plants[number]
  different[5]+=1
  assert.equal(itisBallastRenderPlants({key:east.key,plants:[different]})[0],different)
  const g=new Ground(decode('city.json'),decode('paths.rc'))
  for(const [k,tile] of tiles)g.tiles.set(k,tile)
  const metro=decode('metro.rc'),cases=[0,1] as const
  const count={before:0,hidden:0,west:0,concreteEnd:0}
  for(const dir of cases){
    const d=metro.directions[dir],route=alignment(d,metro.stations)
    const berth=d.stops.find((s:{station:string})=>s.station==='1000111').s
    for(let advance=-90;advance<=90;advance+=.5){
      const p=route.pose(berth+advance)
      const [x]=itisLocal([p.x,p.y,p.z]),key=cellKey(p.x,p.z),tile=tiles.get(key)
      if(!(x>=-45.88&&x<=88.14)||!tile)continue
      const at=localSurface(tile,p.x,p.z)
      const ground=g.surface(p.x,p.z)
      const visible=itisBallastHidesTerrain([p.x,at.y,p.z])
      assert.equal(g.surface(p.x,p.z).y,ground.y)
      if(dir===0&&at.y>p.y+.015){
        count.before++
        if(visible)count.hidden++
        else {assert.ok(x<=f.x0||x>=f.x1);count.concreteEnd++}
      }
      if(dir===1&&visible)count.west++
    }
  }
  assert.deepEqual(count,{before:53,hidden:52,west:0,concreteEnd:1})
  assert.equal(g.tiles.get(east.key),east)
  assert.ok(east.plants.length>view.length)
})
