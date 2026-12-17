import type {MetroData} from '../data.js'
import type {Point} from '../stations/frame.js'
import type {AccessRoute,Deck} from './geometry.js'
import type {easternAccessScene} from './scene.js'
import type {createBranchLining} from '../east/branch-lining.js'
import type {readItisTrench} from '../east/itis-trench-receipt.js'

export interface EastPin {
  readonly pack:string
  readonly city:string
  readonly rails:string
  readonly branchReceipt:string
  readonly branchLining:string
  readonly portalsReceipt:string
  readonly decksReceipt:string
  readonly apertureProof:string
  readonly westTrench?:string
  readonly westFormation?:string
  readonly tiles:Readonly<Record<string,string>>
}
export const eastPreviewId='east-trunk-local-v1'
export const eastSlot='session-east-trunk-preview'
const eastCabSlot='session-east-trunk-cab-practice'
// NO authorized 16-stop artifact yet. A release must intentionally replace
// this with the reviewed exact pack, city and required tile bytes together.
// A URL, candidate metadata, station count, preflight JSON or synthetic
// source fixture cannot issue an authority.
export function reviewedEastPin():EastPin|undefined{return {
  "pack": "7ce1eb8d8147b5ef4843a95297652e5a001216a3b93fa2cd3b06ec88557c8a54",
  "city": "8e7505b4fc7f6c947dd0cfe675021f831aa3c503f678217f23e0c9689bc880e1",
  "rails": "a6a3c12913c64d430cd812cd5068cd8c4f3bad6dc449999af16582817384aa0c",
  "branchReceipt": "ad3d0162e7a9e2ee37640bf64de434eb5100000a6c27d43e9c04bd2336a72c66",
  "branchLining": "99c2d6e22c16f953d8b0b9aecc1a438f714cb241392af8a8f1f8aa191e447f0b",
  "portalsReceipt": "e9e6d39e152d5b03b77e4bca2d2a2b57b957584ef5a0504f268b665d7255e443",
  "decksReceipt": "1a7ac3f4c650ad13f2bffe161ae135e6529d65e018312d31d945cb3580f59f0d",
  "apertureProof": "b4a49053f83238e47244290ca2886a7354828b536dc0ad86f9b79442a1534b75",
  "westTrench": "7b2f1381c8e7b7957345dfdc5d08221a973f9431441465d019e4edd45117ecf1",
  "westFormation": "9acb87c3dbf56583098752a3721cecadd1204de5508bb79bcf93f4138718297c",
  "tiles": {
    "tiles/36_-23.rc": "85251240eb23c0f2e698e526b11283f9db64680b4cf7a39b7d0c520d3a0806fa",
    "tiles/37_-23.rc": "f048a9e9c34793da8999ad2e3bda4fe06708fef1256952fc6290f0281e23e1c3",
    "tiles/24_-15.rc": "b4a49053f83238e47244290ca2886a7354828b536dc0ad86f9b79442a1534b75",
    "tiles/28_-21.rc": "78e4f361eabb3c4ca4b208a28cb53fa9138d24eb5f6208c473f0eb471bd5ecb1",
    "tiles/28_-22.rc": "c87b6191aad3a18bbc952c320dbd8cc2f89d9d7f23e2ce0362b157c7d09ad75f",
    "tiles/37_-24.rc": "831ca32faab4befeb04f2e56e054b0bb6b314a6487e937d290d68530a9685666",
    "tiles/38_-24.rc": "f761210dcf3da8ec9d155771814d70d6674e1c01a709eca3f89849a75b39ac40",
    "tiles/38_-25.rc": "613b70f8d912d81ef101a9d94171ee36ac9ac12d5cbd7e688acfe0a7afe1025b",
    "tiles/-41_-3.rc": "f3c9b1a2221af380f8296c9b033ff854e4aa2aa4720176dc9d8ee4780970a429"
  }
}}
export interface EastAccessProof {
  readonly pack:string
  readonly cabPractice:boolean
  readonly routes:readonly AccessRoute[]
  readonly scene:typeof easternAccessScene
  readonly lining:()=>ReturnType<typeof createBranchLining>
  readonly westTrench?:ReturnType<typeof readItisTrench>
  readonly westFormation?:true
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
  const east=eastAccess(data)
  return east?east.cabPractice?eastCabSlot:eastSlot:data?.tapiolaCabPractice?'session-tapiola-cab-practice':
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
  const session=new URLSearchParams(location.search)
  if(location.protocol!=='http:'||!['localhost','127.0.0.1'].includes(location.hostname)||
     session.get('metro-preview')!=='east')return
  const pin=reviewedEastPin()
  if(!pin)return
  const exactTiles=['24_-15','28_-21','28_-22','37_-24','38_-24','38_-25','-41_-3']
  if(exactTiles.some(k=>!pin.tiles['tiles/'+k+'.rc'])||
     pin.tiles['tiles/38_-25.rc']!=='613b70f8d912d81ef101a9d94171ee36ac9ac12d5cbd7e688acfe0a7afe1025b')
    throw Error('Missing reviewed east access tile or wrong D cut source')
  const assets:[string,string][]=[['metro-east-preview.rc',pin.pack],['city.json',pin.city],
    ['east16.rail-study.gz',pin.rails],['itis-lining-study.rc',pin.branchLining],...Object.entries(pin.tiles)]
  if(pin.westTrench)assets.push(['itis-west-trench-study.rc',pin.westTrench])
  if(pin.westFormation)assets.push(['itis-west-formation-view.rc',pin.westFormation])
  if(!assets.every(([path,digest])=>shas(digest)&&/^(metro-east-preview\.rc|city\.json|east16\.rail-study\.gz|itis-lining-study\.rc|itis-west-trench-study\.rc|itis-west-formation-view\.rc|tiles\/-?\d+_-?\d+\.rc)$/.test(path)))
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
  const insight=(name:string)=>decodeEastAsset(payloads[assets.findIndex(([path])=>path===name)])
  const trench=pin.westTrench?(await import('../east/itis-trench-receipt.js')).readItisTrench(
    await insight('itis-west-trench-study.rc'),pin.pack,pin.city,pin.tiles):undefined
  const formation=pin.westFormation?(await import('../east/itis-formation-mask.js')).readItisFormation(
    await insight('itis-west-formation-view.rc'),pin.pack,pin.city,pin.westTrench):undefined
  // The byte-exact archive retains its Ride/Walk metadata. An explicitly
  // selected, local-only practice session can substitute manual authority
  // after verifying the same approved art/rail/cover receipts.
  issued.set(data,{pack:pin.pack,cabPractice:session.get('metro-cab')==='practice',routes,scene:quality=>easternAccessScene(quality,fit,true,true),
    lining:()=>createBranchLining(lining),westTrench:trench,westFormation:formation})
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
