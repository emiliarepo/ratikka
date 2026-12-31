import {part} from '../../../core/part.js'
import type {MetroData} from '../../../travel/metro/data.js'
import type {NativeStreetPair} from './native-activation.js'
import {dPlatformTileSha,dStudyCut} from '../itakeskus/d-study-cut.js'
import {guards as eastGuards,releaseHash,releasedEast,verifyMetroCompanion,type MetroReleaseFiles} from './release.js'
import {readReleasedEastService} from '../../../travel/metro/data.js'
import {hydrate} from '../../../town/ground/spatial.js'
import type {Point} from '../../parts/platforms/frame.js'
import type {AccessRoute,Deck} from './geometry.js'
import type {easternAccessScene,easternAccessSteps} from './scene.js'
import type {createBranchLining} from '../east/branch-lining.js'
import type {Trench} from '../itakeskus/trench-receipt.js'

export interface EastAccessProof {
  readonly pack:string
  readonly production:true
  readonly routes:readonly AccessRoute[]
  readonly scene:(quality:'high'|'light',itisStreets?:boolean)=>ReturnType<typeof easternAccessScene>
  /** With `defer` a station is built when the player comes near. */
  readonly sceneSteps:(quality:'high'|'light',itisStreets?:boolean,defer?:boolean)=>ReturnType<typeof easternAccessSteps>
  readonly lining:()=>ReturnType<typeof createBranchLining>
  readonly directions?:MetroData['directions']
  readonly westTrench?:Trench
  readonly westFormation?:true
}
const issued=new WeakMap<object,EastAccessProof>()
const payloadsFor=new WeakMap<object,Map<string,ArrayBuffer>>()
const nativePairs=new WeakMap<object,NativeStreetPair>()
export function nativeStreetPair(data:object|undefined){return data&&nativePairs.get(data)}
const ordinal=[
  '2000103','2000102','2000101','1000119','1000118','1000101','1000102','1000103',
  '1000104','1000105','1000106','1000107','1000108','1000109','1000110','1000111',
]
const expected=[
  [['1000109','H0031','1431601','left'],['1000110','H0033','1431603','left'],['1000111','H0035','1453601','right']],
  [['1000109','H0030','1431602','left'],['1000110','H0032','1431604','left'],['1000111','H0034','1453602','left']],
] as const
const pos=(p:Point,q:Point)=>Math.hypot(p[0]-q[0],p[1]-q[1],p[2]-q[2])<.025
export function eastAccess(data:object|undefined){return data&&issued.get(data)}
export function verifyEastInventory(data:MetroData,routes:readonly AccessRoute[]):readonly AccessRoute[]{
  if(data.stations.map(s=>s.id).join()!==ordinal.join()||data.directions.length!==2)
    throw Error('Wrong eastern corridor inventory')
  if(!data.helmakuja||!data.tapiolaPocket)throw Error('Western corridor identity lost')
  for(const d of [0,1] as const){
    const t=data.directions[d]
    if(t.id!==d||t.stops.length!==16||t.stops.some((s,i)=>s.station!==ordinal[d===0?i:15-i])||
       expected[d].some(([station,code,id,side])=>!t.stops.some(s=>s.station===station&&s.code===code&&s.stopId===id&&s.side===side)))
      throw Error('Wrong native east boarding side or service tape')
  }
  // Don't advertise a new station without every exact registered door
  // and its corresponding one- or two-sided passenger route.
  const sites=[
    ['1000109',['n418089230','n418089231','n11665735058','n11665735059'],[]],
    ['1000110',['n2118430349','n13070295133'],[]],
    ['1000111',['n663817612','n663817610'],[['n664811218',1],['n11947656005',0]]],
  ] as const
  const expectedPaths=new Set(sites.flatMap(([site,both,one])=>[
    ...both.flatMap(id=>[site+' '+id+' 0',site+' '+id+' 1']),
    ...one.map(([id,deck])=>site+' '+id+' '+deck),
  ]))
  if(routes.length!==expectedPaths.size||routes.some(r=>!expectedPaths.delete(r.station+' '+r.id+' '+r.deck)))
    throw Error('Missing witnessed east routes')
  for(const [id] of sites){
    const s=data.stations.find(s=>s.id===id)!
    const declared=routes.filter(r=>r.station===id)
    const portals=new Set(declared.map(r=>r.id))
    if(s.entrances.length!==portals.size||s.entrances.some(e=>!portals.has(e.id)))throw Error('Unproven public portal')
    for(const r of declared){
      const e=s.entrances.find(e=>e.id===r.id)!
      // Inner, not outer D is the persistent key; the packed position is
      // its actual registered ground-world pickup, the verified outer door.
      const landing=e.landings?e.landings[r.deck]:e.landing
      if(e.label!==r.door||!pos([e.x,e.y,e.z],r.street)||!landing||!pos(landing,r.landing)||
         id==='1000111'&&(!e.landings||([0,1] as const).some(dir=>
           !!e.landings![dir]!==declared.some(p=>p.id===r.id&&p.deck===dir))))
        throw Error('Packed portal or handoff differs: '+r.key)
    }
  }
  return routes
}

/** The code that checks and draws the eastern Metro. */
export const easternParts=()=>Promise.all([
  part(import('./routes.js')),part(import('./scene.js')),part(import('./dock-study.js')),part(import('../east/branch-lining.js')),
  part(import('../itakeskus/trench-receipt.js')),part(import('../itakeskus/formation-mask.js')),
])
export const guardTiles=eastGuards.map(name=>'trunk/'+name)

export async function activateReleasedEast(files:MetroReleaseFiles){
  const [pack,world]=await Promise.all([files.checked('metro.rc'),files.checked('metro-world.rc')])
  const {sections,sectionSha256,guards,approvalReceiptSha256}=await verifyMetroCompanion(files,world)
  const data=readReleasedEastService(await decodeEastAsset(pack),{
    manifestSha256:releasedEast.manifest,inventorySha256:releasedEast.world,fitSha256:releasedEast.branchFit,
  },files.hashMap['tiles/-41_-3.rc'])
  const [[{eastRoutes},{easternAccessScene,easternAccessSteps},{publishedEastDock},{readReleasedLining,createBranchLining},
    {readReleasedTrench,correctItisTrench},{readReleasedFormation}],tiles]=await Promise.all([easternParts(),Promise.all(guards.map(files.checked))])
  const {fit,rows}=await publishedEastDock()
  const routes=verifyEastInventory(data,eastRoutes(true))
  for(const r of rows)for(const e of r.edges){
    const t=data.directions[r.direction],berth=t.stops.find(s=>s.station===e.stationId)!
    const delta=berth.s-e.s
    for(const [s,x,y,z] of e.points.filter(p=>Math.abs(p[0]-e.s)<43)){
      const sample=s+delta,i=t.points.findIndex(p=>p[0]>=sample)
      if(i<=0)throw Error('No packed rail behind authored boarding surface')
      const [a,u,v,w]=t.points[i-1],[b,q,h,k]=t.points[i],p=(sample-a)/(b-a)
      if(!pos([x,y,z],[u+(q-u)*p,v+(h-v)*p,w+(k-w)*p]))
        throw Error('Rail drift from the reviewed art witness at '+e.stationId)
    }
  }
  const lining=readReleasedLining(sections.lining,releasedEast.branchFit,data.directions)
  const trench=readReleasedTrench(sections.trench,files.hashMap)
  const formation=readReleasedFormation(sections.formation,String(sectionSha256.trench))
  // Check real compact old-height rows before granting any access. Keep the
  // exact bytes for the scenery streamer, which applies the fit only once.
  await Promise.all(guards.map(async (name,i)=>{
    const key=name.slice(6,-3)
    if(!trench.has(key)&&key!==dStudyCut.tile)return
    const tile=hydrate(await decodeEastAsset(tiles[i]))
    if(tile.key!==key)throw Error('Wrong compact Itäkeskus tile identity')
    if(key===dStudyCut.tile){
      const mall=tile.buildings.find(o=>o.id===dStudyCut.owner)
      if(files.hashMap[name]!==dPlatformTileSha||!(mall?.tri instanceof Int32Array)||
        await releaseHash(new Int32Array(mall.tri))!==dStudyCut.originalTriangleSha)
        throw Error('Wrong Itäkeskus D facade above the platform')
    }
    if(trench.has(key))correctItisTrench(tile,trench)
  }))
  issued.set(data,{production:true,pack:releasedEast.metro,routes,scene:(quality,itisStreets)=>easternAccessScene(quality,fit,true,true,itisStreets),
    sceneSteps:(quality,itisStreets,defer)=>easternAccessSteps(quality,fit,true,true,itisStreets,defer),
    lining:()=>createBranchLining(lining),directions:data.directions,westTrench:trench,westFormation:formation})
  const bytes=new Map<string,ArrayBuffer>(guards.map((name,i)=>[name,tiles[i]]))
  bytes.set('city.json',files.cityBytes)
  payloadsFor.set(data,bytes)
  nativePairs.set(data,{
    revision:files.revision,appSource:files.appSource,companion:files.hashMap['metro-world.rc'],
    compositionReceipt:approvalReceiptSha256,world:{
      manifest:releasedEast.manifest,inventory:releasedEast.world,metro:releasedEast.metro,fit:releasedEast.branchFit,
    },
  })
  return data
}

export function eastPortal(data:MetroData,id:string,deck?:Deck){
  return eastAccess(data)?.routes.find(r=>r.id===id&&(deck===undefined||r.deck===deck))
}

export function eastAsset(data:object|undefined,name:string){
  return data&&payloadsFor.get(data)?.get(name)
}
export async function decodeEastAsset(bytes:ArrayBuffer):Promise<unknown>{
  const source=new Uint8Array(bytes)
  if(source[0]===31)return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).json()
  return JSON.parse(new TextDecoder().decode(bytes))
}
