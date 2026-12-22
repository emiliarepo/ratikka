/** Offline only. Run node qa/metro-matinkyla-guards.mjs LOCAL CANDIDATE INVENTORY_SHA256.
 * Exit 1 for changed guards, 2 for invalid inputs. Never issue a release receipt.
 */
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {isDeepStrictEqual} from 'node:util'
import {gunzipSync} from 'node:zlib'
import {record} from '../web/core/rc.js'
import {Ground,cellKey,hydrate,localSurface,SIZE,type Tile} from '../web/town/ground/spatial.js'
import {section} from '../web/town/bridges/index.js'
import {HERTSI,type AccessRoute} from '../web/stations/metro/admission/geometry.js'
import {occupied} from '../web/town/buildings/walls.js'
import {activateReleasedEast,eastAccess} from '../web/stations/metro/admission/contract.js'
import {releasedMetroFiles,verifyMetroCompanion} from '../web/stations/metro/admission/release.js'
import {readReleasedTrench} from '../web/stations/metro/itakeskus/trench-receipt.js'
import {dStudyCut} from '../web/stations/metro/itakeskus/d-study-cut.js'
import {checkedCrossings,packedEntrances} from './metro-matinkyla-entrances.mjs'
import {fitMatinkylaWestTile} from '../web/stations/metro/matinkyla/west-openings.js'
import {fitNiittykumpuTile} from '../web/stations/metro/niittykumpu/openings.js'
import {westernTracks} from '../web/scene/west-extension.js'

const hash=(data:Uint8Array)=>createHash('sha256').update(data).digest('hex')
const parse=(data:Buffer):unknown=>JSON.parse(data.toString())
const role=(key:string)=>'tiles/'+key+'.rc'

export function decodeTile(bytes:Buffer,key:string,encoding:'h'|'hPlanes'){
  const raw=parse(gunzipSync(bytes))
  assert.ok(record(raw)&&typeof raw[encoding]==='string'&&!Object.hasOwn(raw,encoding==='h'?'hPlanes':'h'))
  const tile=hydrate(raw)
  assert.equal(tile.key,key)
  return tile
}

export function changedFields(before:Tile,after:Tile){
  return [...new Set([...Object.keys(before),...Object.keys(after)])]
    .filter(k=>!isDeepStrictEqual(before[k],after[k])).sort()
}

export function terrainDelta(before:Tile,after:Tile,rows:readonly [number,number,number][]=[]){
  assert.equal(before.key,after.key)
  let changed=0,minCm=0,maxCm=0,peakIndex=0
  const point=(i:number)=>({x:before.x+i%(SIZE+1),z:before.z+Math.floor(i/(SIZE+1))})
  for(const [i,h] of before.h.entries()){
    const d=after.h[i]-h
    if(!d)continue
    changed++
    if(Math.abs(d)>Math.max(-minCm,maxCm))peakIndex=i
    minCm=Math.min(minCm,d)
    maxCm=Math.max(maxCm,d)
  }
  const mismatches=rows.flatMap(([index,old])=>{
    assert.equal(before.h[index],old)
    return after.h[index]===old?[]:[{index,...point(index),expectedCm:old,actualCm:after.h[index]}]
  })
  return {changed,minCm,maxCm,peak:changed?point(peakIndex):null,trenchRows:rows.length,mismatches}
}

export function probe(tile:Tile,x:number,z:number){
  assert.equal(cellKey(x,z),tile.key)
  const {y,blocked,id}=localSurface(tile,x,z)
  return {y,ground:id,blockedBit:blocked,collision:tile.walls?occupied(tile,x,z):blocked}
}

export function compareMesh(before:Tile,after:Tile,id:string){
  const source=before.buildings.find(b=>b.id===id),target=after.buildings.find(b=>b.id===id)
  assert.ok(source&&target)
  const a=source.tri,b=target.tri
  let maxPlanCm=0,maxHeightCm=0
  if(a.length===b.length){
    for(let i=0;i<a.length;i+=3){
      maxPlanCm=Math.max(maxPlanCm,Math.abs(a[i]-b[i]+100*(before.x-after.x)),
        Math.abs(a[i+2]-b[i+2]+100*(before.z-after.z)))
      maxHeightCm=Math.max(maxHeightCm,Math.abs(a[i+1]-b[i+1]))
    }
  }
  return {id,from:before.key,to:after.key,sourceFaces:a.length/9,targetFaces:b.length/9,
    sourceBits:a.BYTES_PER_ELEMENT*8,targetBits:b.BYTES_PER_ELEMENT*8,
    ...(a.length===b.length?{maxPlanCm,maxHeightCm}:{}),
    sourceCut:!!source.renderTri,targetCut:!!target.renderTri}
}

function meshChanges(before:Tile,after:Tile,cells:Set<string>,candidate:(key:string)=>Tile){
  type MeshChange=ReturnType<typeof compareMesh>|{id:string,neighbourOwners:string[]}
  return before.buildings.flatMap<MeshChange>(b=>{
    let target=after
    if(!after.buildings.some(o=>o.id===b.id)){
      const neighbours=[]
      for(let i=before.i-1;i<=before.i+1;i++)for(let k=before.k-1;k<=before.k+1;k++){
        const cell=i+'_'+k
        if(cells.has(cell)&&candidate(cell).buildings.some(o=>o.id===b.id))neighbours.push(candidate(cell))
      }
      if(neighbours.length!==1)return [{id:b.id,neighbourOwners:neighbours.map(t=>t.key)}]
      target=neighbours[0]
    }
    const mesh=compareMesh(before,target,b.id)
    return mesh.from!==mesh.to||mesh.sourceCut!==mesh.targetCut?[mesh]:[]
  })
}

async function westernThresholds(candidate:(key:string)=>Tile,records:ReturnType<typeof packedEntrances>){
  const doors=checkedCrossings(records).flatMap(({entrance,point})=>{
    const handoff={kind:'handoff',station:point.station,label:point.label,x:point.x,y:point.y,z:point.z}
    // Urheilupuisto hands off outside the wall. Only the other halls cut the street tile.
    if(point.station==='2000104')return [handoff]
    return [{kind:'door',station:point.station,label:entrance.label,x:entrance.x,y:entrance.y,z:entrance.z},handoff]
  })
  return Promise.all(doors.map(async door=>{
    const {x,z}=door,key=cellKey(x,z),tile=candidate(key)
    const fitted=await fitMatinkylaWestTile(await fitNiittykumpuTile(tile))
    return {...door,key,raw:probe(tile,x,z),fitted:probe(fitted,x,z)}
  }))
}

// Repeat the three lanes of qa.metro_hertsi_ground without scene or access overlays.
export function hertsiWalk(ground:Ground,route:AccessRoute){
  const [x,y,z]=route.street,s=Math.sin(route.outward),c=Math.cos(route.outward)
  return [-.31,0,.31].flatMap(offset=>[true,false].map(inbound=>{
    const start=inbound?9:-.17,end=inbound?-.17:9
    const p={x:x+start*s+offset*c,y,z:z-start*c+offset*s}
    const surface=ground.surface(p.x,p.z,y)
    p.y=surface.y
    const steps=Math.ceil(Math.abs(end-start)/.04),step=(end-start)/steps
    for(let i=0;i<steps;i++){
      if((!i&&surface.blocked)||!ground.move(p,step*s,-step*c))
        return {offset,inbound,blockedAt:start+i*step}
    }
    return {offset,inbound,blockedAt:null}
  }))
}

export async function audit(local:string,root:string,digest:string,itis?:ReadonlyMap<string,Tile>){
  const inventory=readFileSync(join(root,'candidate.json'))
  assert.equal(hash(inventory),digest)
  const index=parse(inventory)
  assert.ok(record(index)&&index.schema==='ratikka:matinkyla-offline:v1'&&index.notDeployable===true&&record(index.files))
  const files=index.files, fittedHertsi=index.hertsiOpenings===true
  const checked=(name:string)=>{
    const data=readFileSync(join(root,name))
    assert.equal(hash(data),files[name],name)
    return data
  }
  const staged=Object.hasOwn(files,'west-doors.json')
  const records=staged?parse(checked('west-doors.json')):packedEntrances()
  assert.deepStrictEqual(records,packedEntrances(),'Western entrance export differs from client')
  const archive=await releasedMetroFiles(
    '2f817d0861d42d47d9fd37999cb4c313f7437d55098c564b6312f885ef7728fb',
    'd808e97ba737eedce3c866031d8498053c676ce30ea029ff6f97a90557609bd7',
    async name=>{
      const data=checked('trunk/'+name)
      assert.ok(data.equals(readFileSync(join(local,'geometry20',name))),name)
      return Uint8Array.from(data).buffer
    })
  assert.ok(archive)
  const trunk=await activateReleasedEast(archive)
  const east=eastAccess(trunk)
  assert.ok(east)
  const {guards,sections}=await verifyMetroCompanion(archive,await archive.checked('metro-world.rc'))
  const trench=readReleasedTrench(sections.trench,archive.hashMap)
  const {stations}=await westernTracks(trunk,Uint8Array.from(checked('matinkyla.json')).buffer)
  assert.equal(hash(readFileSync(join(local,'matin40/city.json'))),index.sourceManifestSha256)
  const city=parse(checked('city/city.json'))
  assert.ok(record(city)&&Array.isArray(city.cells)&&city.tileSize===SIZE&&city.tileHeights==='hPlanes')
  const cells=new Set(city.cells.filter((k:unknown):k is string=>typeof k==='string'))
  assert.equal(cells.size,city.cells.length)
  const cache=new Map<string,Tile>()
  function candidate(key:string){
    const cached=cache.get(key)
    if(cached)return cached
    assert.ok(cells.has(key),key)
    const name=role(key)
    const tile=decodeTile(checked('city/'+name),key,'hPlanes')
    const source=decodeTile(readFileSync(join(local,'matin40',name)),key,'h')
    if(fittedHertsi&&key==='24_-15'){
      const donor=decodeTile(checked('trunk/'+name),key,'hPlanes')
      const hall='b743328'
      const opened=donor.buildings.find(b=>b.id===hall)
      const wall=donor.walls?.find(w=>w[0]===hall)
      assert.ok(opened&&wall)
      const {renderTri,renderSource,...shell}=opened
      assert.ok(renderTri&&renderSource)
      assert.deepEqual(source.buildings.find(b=>b.id===hall),shell)
      assert.deepEqual(tile,{...source,
        buildings:source.buildings.map(b=>b.id===hall?opened:b),
        walls:source.walls?.map(w=>w[0]===hall?wall:w),
      },'Unexpected Herttoniemi change')
    }else assert.deepEqual(tile,source,'Lossy compaction '+key)
    cache.set(key,tile)
    return tile
  }
  const old=new Map<string,Tile>()
  const tiles=guards.map(name=>{
    const key=name.slice(6,-3)
    const before=decodeTile(checked('trunk/'+name),key,'hPlanes'),after=candidate(key)
    old.set(key,before)
    const fields=changedFields(before,after)
    const exact=archive.hashMap[name]===files['city/'+name]
    return {key,exact,repackedOnly:!exact&&!fields.length,fields,terrain:terrainDelta(before,after,trench.get(key)),
      meshes:meshChanges(before,after,cells,candidate)}
  })
  const mall=candidate(dStudyCut.tile).buildings.find(b=>b.id===dStudyCut.owner)
  const facadeFits=mall?.tri instanceof Int32Array&&hash(new Uint8Array(mall.tri.buffer))===dStudyCut.originalTriangleSha
  // Compare the unmodified packed data above. Walk the fitted surfaces below.
  const walkTile=(key:string)=>itis?.get(key)??candidate(key)
  const paths=readFileSync(join(local,'geometry20/paths.rc'))
  assert.equal(hash(paths),archive.hashMap['paths.rc'])
  const original=new Ground(archive.city,parse(gunzipSync(paths)),section)
  const expanded=new Ground(city,parse(gunzipSync(checked('city/paths.rc'))),section)
  const hertsi=east.routes.filter(r=>r.station===HERTSI&&r.deck===0).map(route=>{
    const key=cellKey(route.street[0],route.street[2])
    const tile=old.get(key)
    assert.ok(tile)
    original.tiles.set(key,tile)
    expanded.tiles.set(key,walkTile(key))
    return {route:route.key,before:hertsiWalk(original,route),after:hertsiWalk(expanded,route)}
  })
  const entrances=trunk.stations.flatMap(s=>s.entrances.map(e=>{
    const {x,y,z}=e,key=cellKey(x,z),name=role(key)
    let before=old.get(key)
    if(!before){
      const data=readFileSync(join(local,'geometry20',name))
      assert.equal(hash(data),archive.hashMap[name])
      before=decodeTile(data,key,'hPlanes')
      old.set(key,before)
    }
    const after=walkTile(key)
    const route=east.routes.find(r=>r.id===e.id&&r.station===s.id)
    const approach=route?[.1,.2,.3,.4,.5,.6,.67].map(distance=>{
      const u=x+distance*Math.sin(route.outward),v=z-distance*Math.cos(route.outward)
      return {distance,before:probe(before,u,v),after:probe(after,u,v)}
    }):[]
    return {station:s.id,id:e.id,label:e.label,route:route?.key,key,x,y,z,before:probe(before,x,z),after:probe(after,x,z),approach}
  }))
  return {digest,notDeployable:true,fittedTiles:itis?[...itis.keys()]:[],tiles,facadeFits,entrances,hertsi,westernThresholds:await westernThresholds(candidate,records),
    stagedHandoffs:staged?records.points.length:0,
    missingPackedEntrances:stations.filter(s=>!s.entrances.length).map(s=>s.id)}
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  try{
    const report=await audit(process.argv[2],process.argv[3],process.argv[4])
    console.log(JSON.stringify(report,null,2))
    if(report.tiles.some(t=>!t.exact)||!report.facadeFits||report.missingPackedEntrances.length||
       report.entrances.some(e=>!e.before.collision&&e.after.collision)||
       report.hertsi.some(e=>e.after.some((p,i)=>p.blockedAt!==null&&e.before[i].blockedAt===null))||
       report.westernThresholds.some(e=>e.fitted.collision))process.exitCode=1
  }catch(error){
    console.error(error)
    process.exitCode=2
  }
}
