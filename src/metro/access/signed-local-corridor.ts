// Isolated private-app adapter. The ordinary deploy source never imports
// this file. This key is per artifact and cannot issue operator approval.
import {record} from '../../core/rc.js'
import {releasedMetroFiles,releaseHash,type MetroReleaseFiles} from '../east-access/release.js'

export const localBaseRevision='94502ad0b5e020614a641bb619455f70d4bdb2a607d143bacd3e9e990abdbfe7'
export const localBaseSource='ffd814c50b5cf44126e713142f44c1aeb9ab3f39b17d90eacf12d8dda03d9418'
export const localBaseCompanion='9c94763d9904ace6a47345ba65b280b6c982aea9024885d1fc895219a7c94166'
export const localCorridorRoles=['central-existing-a-b-o-and-k-l','kulosaari-original-westbound-grade-and-a',
  'kalasatama-a-dual-lift-and-exact-westbound-receiver','herttoniemi-exact-render-formation','herttoniemi-original-a-b-c-pedestrian','keilaniemi-f-original-paving-and-side-stair','keilaniemi-g-original-line15-mouth-and-depth','itakeskus-a-b-opposed-original-west-hall',
  'aalto-b-tietotie-original-paving-and-bank'] as const
export const localCorridorPurpose='ratikka:local-corridor-companion:v1'
export type LocalCorridorSeal=Readonly<{appSource:string;revision:string;profile:typeof localCorridorPurpose}>
const localSeals=new WeakMap<object,LocalCorridorSeal>()
const checkedSeals=new WeakSet<LocalCorridorSeal>()
export function isExactLocalCorridorSeal(seal:LocalCorridorSeal){
  return checkedSeals.has(seal)
}
export function exactLocalCorridorSeal(proof:VerifiedLocalCorridor){
  return localSeals.get(proof)
}
const signingKey='MCowBQYDK2VwAyEA6H0CVE5M+dZvXeJeAr3tlREs1K+1dIoIibNumrj7LZ8='
const utf8=new TextEncoder()
const encode=(x:string)=>utf8.encode(x)
const parse=(x:ArrayBuffer)=>JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(x)) as unknown
const keys=(x:Record<string,unknown>,want:readonly string[])=>Object.keys(x).sort().join()===want.slice().sort().join()
const hex=(x:unknown):x is string=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x)
function decode(b64:string){
  if(!/^[A-Za-z0-9+/]+={0,2}$/.test(b64))throw Error('Bad private signature encoding')
  return Uint8Array.from(atob(b64),s=>s.charCodeAt(0))
}
function canonical(x:unknown):string{
  if(Array.isArray(x))return '['+x.map(canonical).join(',')+']'
  if(record(x))return '{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+canonical(x[k])).join(',')+'}'
  return JSON.stringify(x)
}
export const isLocalCorridorPage=({hostname,pathname,search,hash}:Pick<Location,'hostname'|'pathname'|'search'|'hash'>)=>
  hostname==='127.0.0.1'&&pathname==='/'&&!search&&!hash

/** A local test signature is evidence of exact composition, not authorisation
 * to transfer the old operator approval to the newly assembled application. */
export async function exactLocalCorridorStatement(stamp:MetroReleaseFiles,wire:ArrayBuffer,publicKey=signingKey){
  if(wire.byteLength>8192||!hex(stamp.appSource)||await releaseHash(wire)!==stamp.hashMap['metro-world.rc'])return false
  try{
    const o=parse(wire)
    if(!record(o)||!keys(o,['schema','publicationApproved','statement','signature'])||
       o.schema!==localCorridorPurpose||o.publicationApproved!==false||typeof o.signature!=='string'||
       !record(o.statement))return false
    const s=o.statement,roles=s.roles
    if(!keys(s,['appSource','baseRevision','baseCompanion','roles','productionApproved'])||
       s.appSource!==stamp.appSource||s.baseRevision!==localBaseRevision||s.baseCompanion!==localBaseCompanion||
       s.productionApproved!==false||!Array.isArray(roles)||roles.length!==localCorridorRoles.length||
       !localCorridorRoles.every((r,i)=>roles[i]===r))return false
    const key=await crypto.subtle.importKey('spki',decode(publicKey),'Ed25519',false,['verify'])
    return await crypto.subtle.verify('Ed25519',key,decode(o.signature),encode(localCorridorPurpose+'\n'+canonical(s)))
  }catch{return false}
}

export async function openLocalCorridorBase(stamp:MetroReleaseFiles,original:()=>Promise<ArrayBuffer>,
  location:Pick<Location,'hostname'|'pathname'|'search'|'hash'>,publicKey=signingKey){
  if(!isLocalCorridorPage(location))throw Error('This isolated package runs only at its ordinary local root.')
  const originalWorld=await original()
  if(await releaseHash(originalWorld)!==localBaseCompanion)throw Error('Original reviewed Metro companion changed')
  const raw=encode(canonical({...stamp.hashMap,'metro-world.rc':localBaseCompanion})).buffer
  if(await releaseHash(raw)!==localBaseRevision)throw Error('Original archived inventory was not preserved')
  const files=await releasedMetroFiles(localBaseRevision,localBaseSource,
    async name=>name==='release.json'?raw:name==='metro-world.rc'?originalWorld:stamp.checked(name))
  if(!files)throw Error('Original reviewed world is absent')
  // Either outcome retains the exact original. Missing or corrupted
  // private overlays never turn the Metro menu off or modify the base.
  const accepted=await stamp.checked('metro-world.rc').then(
    bytes=>exactLocalCorridorStatement(stamp,bytes,publicKey),()=>false)
  const proof=Object.freeze({original:files,originalIndex:()=>raw.slice(0),accepted})
  if(accepted){
    const seal=Object.freeze({appSource:stamp.appSource,revision:stamp.revision,profile:localCorridorPurpose})
    checkedSeals.add(seal);localSeals.set(proof,seal)
  }
  return proof
}
export type VerifiedLocalCorridor=Awaited<ReturnType<typeof openLocalCorridorBase>>
