import assert from 'node:assert/strict'
import {test} from 'node:test'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {join} from 'node:path'
import {assembleNativeStreetRelease,type NativeStreetFactoryGroup} from '../web/metro/access/native-release-factory.js'
import {selectedNativeStreetRelease} from '../web/metro/access/native-release-config.js'
import {disposeUnadmittedNativeStreet,nativeStreetAdmission,type NativeStreetPair} from '../web/metro/access/native-activation.js'
import {createCentralStreetPortals} from '../web/metro/central/street-portals.js'
import {createKoivusaariStreet,koivusaariStation} from '../web/metro/west/koivusaari-street.js'
import {activateReleasedEast,nativeStreetPair} from '../web/metro/east-access/contract.js'
import {releasedMetroFiles} from '../web/metro/east-access/release.js'
import {draftNativeStreetContract,type PhysicalReviewInput} from '../qa/metro-native-contract-draft.mjs'

const archive=process.env.RATIKKA_METRO_PRIVATE_PACK
const local={hostname:'127.0.0.1',search:''}
const artwork={vuorikatuCover:false}
const keys={
  a:'n189437356',b:'n2261292458',o:'n1003278927',koivu:'n4107592801',
}
const leaves:PhysicalReviewInput[]=[
  {entrance:keys.a,station:'1000103',label:'A',owner:{kind:'packed',packedId:keys.a}},
  {entrance:keys.b,station:'1000103',label:'B',owner:{kind:'world'}},
  {entrance:keys.o,station:'1000103',label:'O',owner:{kind:'world'}},
  {entrance:keys.koivu,station:koivusaariStation,label:'A',owner:{kind:'packed',packedId:keys.koivu}},
]
const groups:NativeStreetFactoryGroup[]=[
  {name:'Central A B O',entrances:[keys.a,keys.b,keys.o],build:quality=>createCentralStreetPortals(quality,true,true)},
  {name:'Koivusaari A',entrances:[keys.koivu],build:(quality,stations)=>{
    const station=stations.find(s=>s.id===koivusaariStation)
    assert(station)
    return [createKoivusaariStreet(quality,station).portal]
  }},
]
async function fixture(){
  assert(archive)
  const release=readFileSync(join(archive,'release.json'))
  const revision=createHash('sha256').update(release).digest('hex')
  assert.equal(revision,'94502ad0b5e020614a641bb619455f70d4bdb2a607d143bacd3e9e990abdbfe7')
  const read=(name:string)=>name==='release.json'?release:readFileSync(join(archive,'city',name))
  const source=JSON.parse(read('metro-world.rc').toString()).core.appSourceSha256
  const files=await releasedMetroFiles(revision,source,async name=>Uint8Array.from(read(name)).buffer)
  assert(files)
  const data=await activateReleasedEast(files)
  const pair=nativeStreetPair(data)
  assert(pair)
  return {stations:data.stations,pair}
}

test('the remediation selects five reviewed inward links and B outward only, leaving O structural',()=>{
  const contract=selectedNativeStreetRelease.contract
  const entry=contract.doors.filter(d=>d.entry===undefined)
  const exits=contract.doors.filter(d=>d.entry==='exit-only')
  assert.deepEqual(entry.map(d=>d.entrance).sort(),[
    'n1110673069','n1721173720','n189437356','n189440704','n315285956'])
  assert.deepEqual(exits.map(d=>d.entrance),[keys.b])
  const structural=contract.doors.filter(d=>d.entry==='geometry-only')
  assert.deepEqual(structural.map(d=>[d.entrance,d.renderer]),[[keys.o,undefined]])
  assert.deepEqual([...new Set(contract.doors.map(d=>d.station))].sort(),['1000103','1000107'])
  assert.equal(nativeStreetAdmission(local,{revision:undefined,appSource:undefined},undefined,contract,[]).mode,'none')
})

test('an exact frozen real archive drafts four real thresholds without unlocking the public app',{skip:!archive},async()=>{
  const {stations,pair}=await fixture()
  const draft=draftNativeStreetContract(pair.world,leaves,groups,stations,artwork)
  assert.equal(draft.reviewState,'draft-only')
  assert.deepEqual(new Set(draft.contract.doors.map(d=>d.entrance)),new Set(Object.values(keys)))
  const actual=draft.contract.doors.find(d=>d.entrance===keys.a)!
  assert.deepEqual(actual.replaces,['b774580'])
  assert(draft.contract.doors.every(d=>d.threshold.halfWidth>=.26))
  const admission=nativeStreetAdmission(local,pair,pair,draft.contract,stations)
  assert.equal(admission.mode,'public') // only exercise the explicit fixture branch below
  assert.equal(nativeStreetAdmission(local,{...pair,appSource:'f'.repeat(64)},pair,selectedNativeStreetRelease.contract,stations).mode,'none')
  assert(!selectedNativeStreetRelease.contract.doors.some(d=>d.entrance===keys.koivu))
  const composed=assembleNativeStreetRelease(draft.contract,groups)
  for(const q of ['high','light'] as const){
    const generated=composed.build(q,stations,artwork,draft.contract.doors)
    try{
      assert.equal(generated.length,4)
      assert.deepEqual(new Set(generated.map(p=>p.entrance)),new Set(Object.values(keys)))
      assert(generated.find(p=>p.entrance===keys.b)?.fitTile)
    }finally{disposeUnadmittedNativeStreet(generated)}
  }
  assert.throws(()=>composed.build('high',stations,artwork,[...draft.contract.doors]),/Wrong native Metro release selection/)
})

test('a group cannot silently add unqualified Sokos doors, omit a leaf, or own a foreign threshold',{skip:!archive},async()=>{
  const {stations,pair}=await fixture()
  const draft=draftNativeStreetContract(pair.world,leaves,groups,stations,artwork)
  const extra={...groups[0],build:(quality:'high'|'light')=>createCentralStreetPortals(quality,true,true,true)}
  assert.throws(()=>draftNativeStreetContract(pair.world,leaves,[extra,groups[1]],stations,artwork),/unreviewed physical leaf/)
  assert.throws(()=>assembleNativeStreetRelease(draft.contract,[groups[0]]),/omit reviewed/)
  assert.throws(()=>assembleNativeStreetRelease(draft.contract,[groups[0],groups[1],groups[1]]),/Duplicate/)
  assert.throws(()=>assembleNativeStreetRelease(draft.contract,[{...groups[0],entrances:[keys.a,keys.b,'n1337']},groups[1]]),/unknown/)
  const wrongNative=leaves.map(leaf=>leaf.entrance===keys.a?{...leaf,owner:{kind:'world' as const}}:leaf)
  assert.throws(()=>draftNativeStreetContract(pair.world,wrongNative,groups,stations,artwork),/Wrong packed ownership/)
  const exact=assembleNativeStreetRelease(draft.contract,[extra,groups[1]])
  assert.throws(()=>exact.build('high',stations,artwork,draft.contract.doors),/entrance count differs/)
})

test('no activation can be inherited from a previous pairing',{skip:!archive},async()=>{
  const {stations,pair}=await fixture()
  const draft=draftNativeStreetContract(pair.world,leaves,groups,stations,artwork)
  const previous:NativeStreetPair={...pair,revision:'f'.repeat(64)}
  assert.equal(nativeStreetAdmission(local,pair,previous,draft.contract,stations).mode,'none')
  assert.equal(nativeStreetAdmission({...local,search:'?qa'},pair,pair,draft.contract,stations).mode,'qa')
})
