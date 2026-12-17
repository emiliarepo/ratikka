import type {MetroData} from '../data.js'
import type {Point} from '../stations/frame.js'
import type {AccessRoute,Deck} from './geometry.js'
import type {easternAccessScene} from './scene.js'
import type {createBranchLining} from '../east/branch-lining.js'

export interface EastPin {
  readonly pack:string
  readonly city:string
  readonly rails:string
  readonly branchReceipt:string
  readonly branchLining:string
  readonly portalsReceipt:string
  readonly decksReceipt:string
  readonly apertureProof:string
  readonly tiles:Readonly<Record<string,string>>
}
export const eastPreviewId='east-trunk-local-v1'
export const eastSlot='session-east-trunk-preview'
// NO authorized 16-stop artifact yet. A release must intentionally replace
// this with the reviewed exact pack, city and required tile bytes together.
// A URL, candidate metadata, station count, preflight JSON or synthetic
// source fixture cannot issue an authority.
export function reviewedEastPin():EastPin|undefined{return undefined}
export interface EastAccessProof {
  readonly pack:string
  readonly routes:readonly AccessRoute[]
  readonly scene:typeof easternAccessScene
  readonly lining:()=>ReturnType<typeof createBranchLining>
}
const issued=new WeakMap<object,EastAccessProof>()
const payloadsFor=new WeakMap<object,Map<string,ArrayBuffer>>()
const ordinal=[
  '2000103','2000102','2000101','1000119','1000118','1000101','1000102','1000103',
  '1000104','1000105','1000106','1000107','1000108','1000109','1000110','1000111',
]
const expected=[
  [['1000109','H0031','1431601','left'],['1000110','H0033','1431603','left'],['1000111','H0035','1453601','right']],
  [['1000109','H0030','1431602','left'],['1000110','H0032','1431604','left'],['1000111','H0034','1453602','left']],
] as const
const pos=(p:Point,q:Point)=>Math.hypot(p[0]-q[0],p[1]-q[1],p[2]-q[2])<.025
const shas=(x:string)=>/^[a-f0-9]{64}$/.test(x)
export function eastAccess(data:object|undefined){return data&&issued.get(data)}
export function eastSessionSlot(data:MetroData|undefined){
  return eastAccess(data)?eastSlot:data?.tapiolaCabPractice?'session-tapiola-cab-practice':
    data?.experimental?'session-tapiola-preview':'session'
}
export function verifyEastInventory(data:MetroData,routes:readonly AccessRoute[]):readonly AccessRoute[]{
  if(data.stations.map(s=>s.id).join()!==ordinal.join()||data.directions.length!==2)
    throw Error('Wrong eastern corridor inventory')
  if(!data.helmakuja||!data.tapiolaPocket)throw Error('Western preview identity lost')
  for(const d of [0,1] as const){
    const t=data.directions[d]
    if(t.id!==d||t.stops.length!==16||t.stops.some((s,i)=>s.station!==ordinal[d===0?i:15-i])||
       expected[d].some(([station,code,id,side])=>!t.stops.some(s=>s.station===station&&s.code===code&&s.stopId===id&&s.side===side)))
      throw Error('Wrong native east boarding side or service tape')
  }
  // The actual shared walker for Herttoniemi is not yet attached. The
  // gate refuses a 16-stop pack that would advertise only two of the
  // three new stations' entrance atlases.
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

export async function activateReviewedEast(
  location:{hostname:string;protocol:string;search:string}, asset:(path:string)=>Promise<ArrayBuffer>,
  decode:(bytes:ArrayBuffer)=>Promise<MetroData>,
){
  if(location.protocol!=='http:'||!['localhost','127.0.0.1'].includes(location.hostname)||
     new URLSearchParams(location.search).get('metro-preview')!=='east')return
  const pin=reviewedEastPin()
  if(!pin)return
  const exactTiles=['24_-15','28_-21','28_-22','37_-24','38_-24','38_-25','-41_-3']
  if(exactTiles.some(k=>!pin.tiles['tiles/'+k+'.rc'])||
     pin.tiles['tiles/38_-25.rc']!=='613b70f8d912d81ef101a9d94171ee36ac9ac12d5cbd7e688acfe0a7afe1025b')
    throw Error('Missing reviewed east access tile or wrong D cut source')
  const assets:[string,string][]=[['metro-east-preview.rc',pin.pack],['city.json',pin.city],
    ['east16.rail-study.gz',pin.rails],['itis-lining-study.rc',pin.branchLining],...Object.entries(pin.tiles)]
  if(!assets.every(([path,digest])=>shas(digest)&&/^(metro-east-preview\.rc|city\.json|east16\.rail-study\.gz|itis-lining-study\.rc|tiles\/-?\d+_-?\d+\.rc)$/.test(path)))
    throw Error('Invalid reviewed east asset receipt')
  const payloads=await Promise.all(assets.map(async ([name,digest])=>{
    const bytes=await asset(name)
    const sum=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))).map(x=>x.toString(16).padStart(2,'0')).join('')
    if(sum!==digest)throw Error('Unreviewed east asset '+name)
    return bytes
  }))
  const data=await decode(payloads[0])
  const e=data.eastProvenance
  if(!e||e.citySha!==pin.city||e.railStudySha!==pin.rails||e.branchReceiptSha!==pin.branchReceipt||
     e.portalSha!==pin.portalsReceipt||e.deckSha!==pin.decksReceipt||e.hertsiApertureOnly!==pin.apertureProof)
    throw Error('Compiled service and verified east receipts differ')
  const [{eastRoutes},{easternAccessScene},{readEastDockWitness},{readBranchLining,createBranchLining}]=await Promise.all([
    import('./routes.js'),import('./scene.js'),import('./dock-study.js'),import('../east/branch-lining.js'),
  ])
  const {fit,rows}=readEastDockWitness(await decodeEastAsset(payloads[2]),pin.rails)
  const routes=verifyEastInventory(data,eastRoutes(true))
  for(const r of rows)for(const e of r.edges){
    const t=data.directions[r.direction],berth=t.stops.find(s=>s.station===e.stationId)!
    // Compare relative to the stop (a fitted terminal tail may shift the
    // distance origin). Decline new door rails rather than just drawing them.
    const delta=berth.s-e.s
    for(const [s,x,y,z] of e.points.filter(p=>Math.abs(p[0]-e.s)<43)){
      const sample=s+delta,i=t.points.findIndex(p=>p[0]>=sample)
      if(i<=0)throw Error('No packed rail behind authored boarding surface')
      const [a,u,v,w]=t.points[i-1],[b,q,h,k]=t.points[i],p=(sample-a)/(b-a)
      if(!pos([x,y,z],[u+(q-u)*p,v+(h-v)*p,w+(k-w)*p]))
        throw Error('Rail drift from the reviewed art witness at '+e.stationId)
    }
  }
  const lining=readBranchLining(await decodeEastAsset(payloads[3]),pin.pack,pin.branchReceipt)
  issued.set(data,{pack:pin.pack,routes,scene:quality=>easternAccessScene(quality,fit,true,true),
    lining:()=>createBranchLining(lining)})
  payloadsFor.set(data,new Map(assets.slice(1).map(([name],i)=>[name,payloads[i+1]])))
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
