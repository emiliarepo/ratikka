import {record} from '../../../core/rc.js'

const sha=(v:unknown):v is string=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v)
// These are the reviewed compact world and clean operational archive. The
// selected Pages revision must also bind the companion and its producer tree.
export const releasedEast={
  manifest:'8e65766c25c7d3fd07bb1ece2af05d1f5ee5e4807c45da8d596291ed87e8ff9f',
  world:'4d3fd1b2576549639724812af4dadc281fbac3bc6c08afb336a3007ea33098d1',
  metro:'abf4c2ba56e5ff651af7ebf65b68fa2bc95e5d7afa034bb98fe7b467d196fafa',
  branchFit:'ad3d0162e7a9e2ee37640bf64de434eb5100000a6c27d43e9c04bd2336a72c66',
} as const
export const guards=['-41_-3','24_-15','28_-21','28_-22','36_-23','37_-23','37_-24','38_-24','38_-25']
  .map(k=>'tiles/'+k+'.rc')
const baselineNames=['city.json','paths.rc','timetable.rc','network.rc','fronts.json','horizon.rc','kartta.rc','map.webp']
const extras=['piers.rc','traffic.rc','walkers.rc','marine.rc','signals.rc','metro.rc','metro-world.rc']
const roles=['lining','trench','formation'] as const
const keySet=(v:Record<string,unknown>,keys:readonly string[])=>Object.keys(v).sort().join()===Array.from(keys).sort().join()
const fromJSON=(b:ArrayBuffer)=>JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(b)) as unknown
function insist(value:unknown,reason:string):asserts value{if(!value)throw Error(reason)}
export async function releaseHash(bytes:BufferSource){
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))).map(v=>v.toString(16).padStart(2,'0')).join('')
}
function canonical(value:unknown):string{
  if(Array.isArray(value))return '['+value.map(canonical).join(',')+']'
  if(record(value))return '{'+Object.keys(value).sort().map(k=>JSON.stringify(k)+':'+canonical(value[k])).join(',')+'}'
  return JSON.stringify(value)
}
const encoded=(v:unknown)=>new TextEncoder().encode(canonical(v))
async function seal(role:string,v:unknown){
  return releaseHash(encoded({domain:'ratikka:world-companion:v1:'+role,value:v}))
}

/** A checked compact inventory, not a simulator or operating authority. */
export async function releasedMetroFiles(revision:string,appSource:string,load:(name:string)=>Promise<ArrayBuffer>){
  insist(sha(revision)&&sha(appSource),'Invalid Metro city and producer identifiers')
  const inventoryBytes=await load('release.json')
  insist(inventoryBytes.byteLength<1_048_576&&await releaseHash(inventoryBytes)===revision,
    'Wrong immutable city release')
  const rolesIndex=fromJSON(inventoryBytes)
  insist(record(rolesIndex)&&Object.entries(rolesIndex).every(([k,v])=>sha(v)&&
    /^(?:[a-z][a-z.-]+\.(?:json|rc|webp)|tiles\/-?\d+_-?\d+\.rc)$/.test(k)),
    'Invalid versioned city inventory')
  if(!Object.hasOwn(rolesIndex,'metro-world.rc'))return
  const hashMap=rolesIndex as Readonly<Record<string,string>>
  const checked=async (name:string)=>{
    const digest=hashMap[name]
    insist(Object.hasOwn(hashMap,name)&&sha(digest),'Missing released city role: '+name)
    const b=await load(name)
    insist(await releaseHash(b)===digest,'Changed released city role: '+name)
    return b
  }
  insist(hashMap['city.json']===releasedEast.manifest&&hashMap['metro.rc']===releasedEast.metro,
    'Not the released Metro city and timetable')
  const cityBytes=await checked('city.json'),city=fromJSON(cityBytes)
  insist(record(city)&&city.version===1&&city.partial===false&&city.tileSize===192&&city.tileHeights==='hPlanes'&&
    Array.isArray(city.cells)&&city.cells.length===3632&&city.cells.every(k=>typeof k==='string'&&/^-?\d+_-?\d+$/.test(k))&&
    new Set(city.cells).size===city.cells.length&&Array.isArray(city.extras)&&
    city.extras.length===extras.length&&extras.every(k=>(city.extras as unknown[]).includes(k)),
    'Incompatible released world layout')
  const tiles=city.cells.map(k=>'tiles/'+k+'.rc')
  insist(keySet(rolesIndex,[...baselineNames,...extras,...tiles]),'Missing or surplus immutable city roles')
  const lowerIndex=Object.fromEntries(Object.entries(hashMap).filter(([k])=>k!=='metro.rc'&&k!=='metro-world.rc'))
  insist(await releaseHash(encoded(lowerIndex))===releasedEast.world,'Wrong compact world inventory')
  return {revision,appSource,checked,city,cityBytes,hashMap}
}
export type MetroReleaseFiles=NonNullable<Awaited<ReturnType<typeof releasedMetroFiles>>>

export async function verifyMetroCompanion(files:MetroReleaseFiles,bytes:ArrayBuffer){
  insist(bytes.byteLength<3_000_000&&await releaseHash(bytes)===files.hashMap['metro-world.rc'],
    'Unreviewed Metro companion bytes')
  const w=fromJSON(bytes)
  insist(record(w)&&keySet(w,['schema','core','approvalReceiptSha256'])&&w.schema==='ratikka:metro-world-companion:v1'&&
    sha(w.approvalReceiptSha256)&&record(w.core),'Missing reviewed companion approval')
  const c=w.core
  insist(keySet(c,['schema','metroSha256','manifestSha256','inventorySha256','reviewedInputsSha256',
    'appSourceSha256','evidenceSha256','checkedTiles','sections','sectionSha256'])&&
    c.schema==='ratikka:metro-world-companion-core:v1'&&c.metroSha256===releasedEast.metro&&
    c.manifestSha256===releasedEast.manifest&&c.inventorySha256===releasedEast.world&&
    c.appSourceSha256===files.appSource&&sha(c.reviewedInputsSha256)&&sha(c.evidenceSha256)&&
    record(c.checkedTiles)&&keySet(c.checkedTiles,guards)&&guards.every(k=>(c.checkedTiles as Record<string,unknown>)[k]===files.hashMap[k])&&
    record(c.sections)&&keySet(c.sections,roles)&&record(c.sectionSha256)&&keySet(c.sectionSha256,roles),
    'Metro companion does not match this producer and city')
  const {sections,sectionSha256}=c
  const verified=await Promise.all(roles.map(async k=>sha(sectionSha256[k])&&await seal(k+'-section',sections[k])===sectionSha256[k]))
  insist(verified.every(Boolean),'Metro companion section digest mismatch')
  return {sections,sectionSha256,guards,approvalReceiptSha256:w.approvalReceiptSha256}
}

export type RegionalTerrain=NonNullable<Awaited<ReturnType<typeof cityFiles>>['regional']>
// Exact inventories that passed the regional release checks. Keep the live one while a successor is staged.
export const reviewedRegional:readonly string[]=['f1a77fb76f8a85f436e9ecf68ec59a7c8e4eb6a68be72812d55b5838417fbd29',
  'b051242118ac7e9b64cc5082553c671f8310754b95c6e996f941e8474fd8ee73',
  'bee17157fe236121a3ef0657defc145a9306a1a69aef1c582a8d75bfa8c42bb4',
  '4bcb20421c49c2af1dd3a3b9f03fbbf05eccd03d9fcf89b61ab12c391362f206',
  'cedde5beee65ed691a2047c6814445cb516c6f4a3804d1deca1b3aab8dd6f352',
  '7b2e49795a45f4014d10125c92f45b2fa483adb46973c83c8b7f0c799b574cf9',
  '628552475ccb87f15f475d13e9e843fe2f78a7ce71fb9efbdf9897a8ce4da530',
  '713169e7dfe5b70101805f150e0239bbf7f73bd4f9d469f19d7013ec88fead6d',
  'c8f556c6681452b0b2117908a1fcc2e54f4ef21a7f6e7f3901b0810674b81515',
  '99ebf5af5e54229c4dea7246d9babbfe913c17501ee77177ba2cbeffdf7db04d',
  'd26b435347f473330814302ae0c31ca260e4cac8d019515f0109562de5f527cb',
  '8989dc353ae55e235a2b5cd121e049d09e97cb515620ee47dcc69192d1cce22b',
  '93488413f1f03896457379a8b90f6d9d9e726531766765154db974f6d93100b3',
  '2a6bfffed24944f1a0eef963f0f14bd2cf75eafde829decb1acfc60a0750c344',
  '21f43c22f1f478227707cf1beffa46763a09c4cb02af7648c307b1b7e157f32f',
  'f71d44dbf3a24269c6761c365b3fa55dbc6ea433386d504c0b2bbfef9ea5f08c',
  'ca1b886c37d9c230824b6154e58ea6430a39b6b9fde7c20679986bb48d7e5a9b']

/** On its own, because a function made inside `cityFiles` would keep the bytes there as long as the city. */
const instead=(own:string,bytes:ArrayBuffer,load:(name:string)=>Promise<ArrayBuffer>)=>(name:string)=>
  name===own?Promise.resolve(bytes):load(name)

/** Keep the regional tile inventory separate from its embedded 16-station archive. */
export async function cityFiles(revision:string,producer:string,load:(name:string)=>Promise<ArrayBuffer>){
  const bytes=await load('release.json')
  insist(bytes.byteLength<2_097_152&&await releaseHash(bytes)===revision,'Wrong immutable city release')
  const inventory=fromJSON(bytes)
  if(!record(inventory)||inventory.format!==3){
    const legacy=await releasedMetroFiles(revision,producer,instead('release.json',bytes,load))
    return {legacy,regional:undefined}
  }
  insist(reviewedRegional.includes(revision)&&
    producer==='d808e97ba737eedce3c866031d8498053c676ce30ea029ff6f97a90557609bd7'&&
    keySet(inventory,['format','files'])&&record(inventory.files)&&Object.values(inventory.files).every(sha),
    'Invalid regional inventory or trunk producer')
  const files=inventory.files as Readonly<Record<string,string>>
  // The reviewed digest covers every file, city.json included.
  insist(files['trunk/release.json']==='2f817d0861d42d47d9fd37999cb4c313f7437d55098c564b6312f885ef7728fb',
    'Unexpected Metro baseline')
  const checked=async(name:string)=>{
    insist(Object.hasOwn(files,name),'Missing regional role '+name)
    const b=await load(name)
    insist(await releaseHash(b)===files[name],'Changed regional role '+name)
    return b
  }
  const city=fromJSON(await checked('city.json'))
  insist(record(city)&&Array.isArray(city.cells)&&city.cells.length>=18298,'Incomplete regional city')
  // scripts/city_release_v3.py decides which files a city has.
  return {legacy:undefined,regional:{city,checked,roles:Object.keys(files),hashMap:files}}
}
