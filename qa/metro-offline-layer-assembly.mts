/** One offline, activation-free receipt for currently retained visual/walk fits. */
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {gunzipSync} from 'node:zlib'
import {Mesh} from 'three'
import {Ground,hydrate,SIZE,type Tile} from '../web/town/ground/spatial.js'
import {section} from '../web/town/bridges/index.js'
import {readReleasedEastService} from '../web/travel/metro/data.js'
import {releasedEast} from '../web/stations/metro/admission/release.js'
import {hApproachCell,hApproachGeometry,hApproachPavement,hApproachReviewed,fitsHApproach} from '../web/stations/metro/tapiola/h-approach.js'
import {helmakujaDeck} from '../web/stations/metro/tapiola/h-deck.js'
import {H_POINT} from '../web/stations/metro/tapiola/h-route.js'
import {hShaftTerrainFragment} from '../web/stations/metro/tapiola/h-shaft-optics.js'
import {createKulosaariNativeA,fitKulosaariShell,kuloTiles} from '../web/stations/metro/kulosaari/native-a.js'
import {gradePrototype,fitted} from '../web/stations/metro/kulosaari/native-underpass.js'
import {kulosaariFormationOwner} from '../web/stations/metro/kulosaari/rail-aperture.js'
import {hertsiFormationDraftContract,prepareHertsiFormationDraft} from '../web/stations/metro/hertsi/formation-draft.js'
import {hertsiHallTerrainFragment} from '../web/stations/metro/hertsi/hall-ground-render.js'

const hash=(b:Uint8Array|string)=>createHash('sha256').update(b).digest('hex')
const arrayHash=(v:ArrayBufferView)=>hash(new Uint8Array(v.buffer,v.byteOffset,v.byteLength))
type Effect='building-render'|'terrain-fragment'|'pedestrian-overlay'|'alignment-study'|'detached-lining'
export type Layer={id:string;archive:string;tiles:Readonly<Record<string,string>>;
  claims:readonly {effect:Effect;scope:string}[]}
const original=hertsiFormationDraftContract.sourceArchive
const layer=(id:string,tiles:Layer['tiles'],claims:readonly [Effect,string][]):Layer=>({
  id,archive:original,tiles,claims:claims.map(([effect,scope])=>({effect,scope})),
})
const approved=[
  layer('Tapiola/H',{['tiles/'+hApproachCell+'.rc']:hApproachReviewed.tile},
    [['pedestrian-overlay','Tapiola/H'],['terrain-fragment','-41_-3/H lift shaft']]),
  layer('Kulosaari/A',kuloTiles,[['building-render','17_-11/b771667'],
    ['terrain-fragment','17_-11/A underpass'],['terrain-fragment','17_-12/A underpass'],
    ['pedestrian-overlay','Kulosaari/A'],['alignment-study','Kulosaari/real east and west berth'],
    ['detached-lining','Kulosaaren rata/four retained skins']]),
  layer('Herttoniemi/formation',hertsiFormationDraftContract.tiles,
    [['building-render','23_-15/b740114'],['building-render','24_-15/b743328'],
      ['building-render','24_-15/b743764'],['terrain-fragment','24_-15/Herttoniemi A+B upper hall'],
      ['detached-lining','Herttoniemi/exact dry + apron + slit']]),
] as const
const pinnedNames=approved.map(v=>v.id)
export const offlineLayerPlan=()=>structuredClone(approved)
const allowedEffects=new Set<Effect>(['building-render','terrain-fragment','pedestrian-overlay','alignment-study','detached-lining'])
export function reconcileOfflineLayers(layers:readonly Layer[]){
  const names=new Set<string>(),claims=new Set<string>(),terrainTiles=new Set<string>(),tiles=new Map<string,string>()
  for(const l of layers){
    assert.equal(l.archive,original,'Incompatible archive for '+l.id)
    assert.ok(!names.has(l.id),'Duplicate source layer '+l.id)
    names.add(l.id)
    for(const [role,sha] of Object.entries(l.tiles)){
      assert.match(role,/^tiles\/-?\d+_-?\d+\.rc$/)
      assert.match(sha,/^[0-9a-f]{64}$/)
      assert.ok(!tiles.has(role)||tiles.get(role)===sha,'Conflicting immutable tile '+role)
      tiles.set(role,sha)
    }
    for(const item of l.claims){
      const {scope,effect}=item
      assert.ok(scope&&allowedEffects.has(effect),'Unsupported effect in '+l.id)
      const [tile,subject]=scope.split('/')
      if(effect==='building-render'||effect==='terrain-fragment'){
        assert.ok(subject&&l.tiles['tiles/'+tile+'.rc'],'Scope lacks its exact tile preimage: '+scope)
      }
      const key=effect+':'+scope
      assert.ok(!claims.has(key),'Duplicate draw/contact scope '+key)
      if(effect==='terrain-fragment'){
        assert.ok(!terrainTiles.has(tile),'Multiple terrain layers on the same tile require a reviewed composition: '+tile)
        terrainTiles.add(tile)
      }
      claims.add(key)
    }
  }
  assert.deepEqual([...names].sort(),[...pinnedNames].sort(),'Unexpected or missing source layer')
  for(const l of layers){
    const expected=approved.find(v=>v.id===l.id)!
    assert.deepEqual(l.tiles,expected.tiles,'Wrong or missing immutable preimage for '+l.id)
    assert.deepEqual(l.claims,expected.claims,'Different physical plan for '+l.id)
  }
  return {tiles:Object.fromEntries([...tiles].sort(([a],[b])=>a.localeCompare(b))),
    effects:[...claims].sort()}
}

export async function assembleOfflineCorridor(archive:string){
  const manifest=readFileSync(join(archive,'release.json'))
  assert.equal(hash(manifest),original,'Different exact archive')
  assert.equal(hApproachReviewed.archive,original)
  const index=JSON.parse(manifest.toString()) as Record<string,string>
  const inventory=reconcileOfflineLayers(approved)
  const raws=new Map<string,Buffer>([['release.json',manifest]])
  const raw=(role:string)=>{
    const existing=raws.get(role)
    if(existing)return existing
    const bytes=readFileSync(join(archive,'city',role))
    assert.ok(index[role]&&hash(bytes)===index[role],'Changed immutable '+role)
    raws.set(role,bytes)
    return bytes
  }
  const value=(role:string)=>{
    const b=raw(role)
    return JSON.parse((b[0]===31?gunzipSync(b):b).toString())
  }
  const stock=new Map<string,Tile>()
  for(const [role,sha] of Object.entries(inventory.tiles)){
    assert.equal(index[role],sha,'Wrong original tile '+role)
    const t=hydrate(value(role));assert.equal(role,'tiles/'+t.key+'.rc')
    stock.set(t.key,t)
  }
  assert.equal(hash(raw('city.json')),releasedEast.manifest)
  assert.equal(hash(raw('metro.rc')),releasedEast.metro)
  raw('traffic.rc')
  const data=readReleasedEastService(value('metro.rc'),{
    manifestSha256:releasedEast.manifest,inventorySha256:releasedEast.world,fitSha256:releasedEast.branchFit,
  },index['tiles/-41_-3.rc'])
  const city=value('city.json'),paths=value('paths.rc')
  const open=await prepareHertsiFormationDraft(async name=>Uint8Array.from(raw(name)).buffer)
  const outputs=new Map<string,Tile>()
  for(const tile of stock.values()){
    const kua=await fitKulosaariShell(tile)
    const out=await open.fitTile(kua)
    outputs.set(tile.key,out)
  }

  const changedOwners=[]
  const changedTiles=new Set<string>()
  for(const [key,t] of stock){
    const out=outputs.get(key)!
    for(const k of Object.keys(t) as (keyof Tile)[])if(k!=='buildings')
      assert.equal(out[k],t[k],key+' original '+String(k)+' changed')
    for(const [i,b] of t.buildings.entries()){
      const next=out.buildings[i]
      assert.equal(next.id,b.id)
      if(next===b)continue
      for(const k of Object.keys(b) as (keyof typeof b)[])if(k!=='renderTri'&&k!=='renderSource')
        assert.equal(next[k],b[k],'Changed non-render building field '+b.id)
      const scope=key+'/'+b.id
      assert.ok(inventory.effects.includes('building-render:'+scope),'Unowned cut '+scope)
      assert.ok(next.renderTri&&next.renderSource)
      changedTiles.add(key)
      changedOwners.push({tile:key,owner:b.id,outputTriangles:next.renderSource.length,
        renderTriSha256:arrayHash(next.renderTri),sourceIdsSha256:arrayHash(next.renderSource)})
    }
  }
  assert.deepEqual(changedOwners.map(v=>v.owner).sort(),['b740114','b743328','b743764','b771667'])
  assert.equal(changedTiles.size,3)
  assert.equal(stock.size,5)

  const terrainFragmentTiles:{H:string[];Herttoniemi:string[]}={H:[],Herttoniemi:[]}
  for(const t of stock.values()){
    if(hShaftTerrainFragment(t.x,t.z,SIZE))terrainFragmentTiles.H.push(t.key)
    if(hertsiHallTerrainFragment(t.x,t.z,SIZE))terrainFragmentTiles.Herttoniemi.push(t.key)
  }
  assert.deepEqual(terrainFragmentTiles,{H:[hApproachCell],Herttoniemi:['24_-15']})
  assert.ok(fitsHApproach({helmakuja:data.helmakuja,stations:data.stations}))
  const footing=new Ground(city,paths,section)
  const combined=new Ground(city,paths,section)
  for(const [k,t] of stock)footing.tiles.set(k,t)
  for(const [k,t] of outputs)combined.tiles.set(k,t)
  const controls=[H_POINT,hApproachPavement,[3382.9354,8.2211,-2044.7935],[4725.9381,11.85,-2783.1599],
    [4635.835,11.85,-2716.222],[4802.292,8.48,-2882.4002]]
  for(const [x,y,z] of controls)assert.deepEqual(combined.surface(x,z,y),footing.surface(x,z,y),'Changed original Ground')
  const approach=hApproachGeometry(),deck=helmakujaDeck(true,()=>combined.tiles.has(hApproachCell))
  try{
    combined.tapiola=deck
    const [X,Y,Z]=H_POINT
    assert.equal(combined.surface(X,Z,Y).source,'helmakuja-h')
    const [x,,z]=hApproachPavement
    assert.equal(footing.surface(x,z).kind,'setts')
  }finally{deck.dispose();combined.tapiola=undefined}

  const rail=gradePrototype(data)
  assert.ok(kulosaariFormationOwner(rail.directions)&&!kulosaariFormationOwner(data.directions))
  const changedRailPoints=rail.directions.map((d,i)=>d.points.filter((p,j)=>{
    const old=data.directions[i].points[j]
    assert.deepEqual([p[0],p[1],p[3]],[old[0],old[1],old[3]],'Non-vertical alignment edit')
    return p!==old
  }).length)
  const [station]=rail.stations.filter((s,i)=>s!==data.stations[i])
  assert.equal(rail.stations.filter((s,i)=>s!==data.stations[i]).length,1)
  assert.equal(station.id,'1000108')
  const kulo=createKulosaariNativeA(combined,station)
  const lining=open.makeLining()
  let triangles=0
  try{
    assert.equal(kulo.group.parent,null)
    assert.equal(lining.group.parent,null)
    lining.group.traverse(o=>{if(o instanceof Mesh)triangles+=o.geometry.getAttribute('position').count/3})
    assert.equal(triangles,10_350)
    const poses=rail.directions.map((d,i)=>{
      assert.equal(d.trips,data.directions[i].trips)
      assert.equal(d.stops,data.directions[i].stops)
      return d.stops.find(s=>s.station===station.id)!.code
    })
    const payload={
      schema:'ratikka:offline-corridor-source-study:v1',
      scope:'exact detached CPU composition only',
      archive:original,metro:releasedEast.metro,cityManifest:releasedEast.manifest,
      archiveFilesModified:0,immutableInputTileCount:stock.size,inMemoryRenderTileCount:changedTiles.size,
      immutableTileInputs:inventory.tiles,renderChangedOwners:changedOwners,terrainFragmentTiles,
      effects:inventory.effects,
      tapiola:{approachFaces:approach.top.length,visibleApproachFaces:approach.visible.length,owners:['helmakuja-h-approach','helmakuja-h']},
      kulosaari:{entrance:kulo.entrance,boardableDeck:fitted.deck,changedRailPoints,retainedCallCodes:poses},
      herttoniemi:{detachedLiningTriangles:triangles,groups:lining.group.children.map(o=>o.name)},
      browserQualified:false,authorityGranted:false,deploymentApproved:false,
    }
    return {...payload,compositionSha256:hash(JSON.stringify(payload))}
  }finally{kulo.dispose();lining.dispose()}
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const [archive]=process.argv.slice(2)
  if(!archive)throw Error('Usage: node qa/metro-offline-layer-assembly.mjs ORIGINAL_ARCHIVE')
  console.log(JSON.stringify(await assembleOfflineCorridor(archive),null,2))
}
