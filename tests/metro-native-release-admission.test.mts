import assert from 'node:assert/strict'
import {test} from 'node:test'
import {bindNativeStreetDoors,disposeUnadmittedNativeStreet,nativeStreetAdmission,
  type NativeStreetContract,type NativeStreetDoor,type NativeStreetPair} from '../web/stations/metro/admission/native-activation.js'
import type {Station} from '../web/stations/parts/platforms/frame.js'
import type {StreetPortal} from '../web/stations/parts/access/street-portal.js'

const a='a'.repeat(64),b='b'.repeat(64),c='c'.repeat(64),d='d'.repeat(64)
const world={manifest:'1'.repeat(64),inventory:'2'.repeat(64),metro:'3'.repeat(64),fit:'4'.repeat(64)}
const proof:NativeStreetPair={appSource:a,revision:b,companion:c,compositionReceipt:d,world}
const stamps={revision:b,appSource:a}
const fixture=(id:string,...ids:string[]):Station=>({id,fi:'',sv:'',platform:[],entrances:
  ids.map(id=>({id,label:id,x:0,y:0,z:0,landing:[0,0,0]}))})
const central='1000103',another='1000104'
const stations=[fixture(central,'n912','n108'),fixture(another,'n106')]
const authored:NativeStreetDoor={entrance:'roof-gallery-A',station:central,label:'A',surfaceKey:'7-1',
  threshold:{point:[-302,4.14,-93],outward:1.291,halfWidth:1.01},owner:{kind:'world'},
  replaces:['b564'],supersedes:['n108']}
const packed:NativeStreetDoor={entrance:'n912',station:central,label:'B',surfaceKey:'12-0',
  threshold:{point:[-280,4.32,-90],outward:-1.291,halfWidth:1.05},owner:{kind:'packed',packedId:'n912'}}
const contract=(...doors:NativeStreetDoor[]):NativeStreetContract=>({
  schema:'ratikka:native-street-contract:v1',world,doors})
const original=contract(authored,packed)
const grant=(doors=original,pair:NativeStreetPair|undefined=proof,meta=stamps,worldStations=stations)=>
  nativeStreetAdmission(meta,pair,doors,worldStations)

test('unconfigured world cannot turn a private gate on, even with a valid archived companion',()=>{
  assert.equal(nativeStreetAdmission(stamps,proof,undefined,stations),undefined)
  assert.equal(grant(contract()),undefined)
  assert.equal(nativeStreetAdmission(stamps,undefined,original,stations),undefined)
})

test('old companion, missing approval, wrong app, wrong fit, wrong city pin all fail closed',()=>{
  assert.deepEqual(grant(),[authored,packed])
  for(const pair of [{...proof,revision:c},{...proof,appSource:b},{...proof,companion:''},
    {...proof,compositionReceipt:''},{...proof,world:{...world,fit:c}}])
    assert.equal(grant(original,pair),undefined)
  assert.equal(grant(original,proof,{...stamps,revision:a}),undefined)
  assert.equal(grant(original,proof,{...stamps,appSource:b}),undefined)
  assert.equal(grant({...original,world:{...world,inventory:c}}),undefined)
})

test('source-owned IDs cannot impersonate packed thresholds or subsume other stations',()=>{
  for(const doors of [
    contract({...authored,entrance:'n912'},packed),
    contract({...authored,entrance:'n106'}),
    contract({...authored,station:'1000999'}),
    contract({...authored,supersedes:['n106']},packed),
    contract({...authored,supersedes:['n912']},packed),
    contract({...authored,supersedes:['n108','n108']},packed),
    contract({...authored,owner:{kind:'packed',packedId:'n108'}},packed),
    contract(authored,{...packed,threshold:authored.threshold}),
    contract(authored,{...packed,threshold:{...authored.threshold,outward:0,halfWidth:2}}),
    contract(authored,{...packed,threshold:{...packed.threshold,halfWidth:Number.NaN}}),
    contract(authored,{...packed,threshold:{...packed.threshold,halfWidth:.21}}),
    contract(authored,{...packed,threshold:{...packed.threshold,outward:Infinity}}),
    contract(authored,{...packed,surfaceKey:'undefined'}),
  ])assert.equal(grant(doors),undefined)
  assert.equal(grant(original,proof,stamps,[...stations,fixture(another,'n912')]),undefined)
})

const asPort=(proof:NativeStreetDoor,extra:Partial<StreetPortal>={})=>
  ({...proof,group:{},dispose(){},...extra}) as unknown as StreetPortal
test('exact factory compares every real door, dimensions, body and archive supersession',()=>{
  const aa=asPort(authored),bb=asPort(packed)
  assert.deepEqual(bindNativeStreetDoors(original.doors,[bb,aa]),[bb,aa])
  for(const received of [[aa],[aa,aa],[aa,bb,asPort(packed,{entrance:'unknown'})],
    [aa,asPort(packed,{entrance:'unknown'})],
    [aa,asPort(packed,{surfaceKey:'15-0'})],
    [aa,asPort(packed,{station:another})],
    [asPort(authored,{supersedes:['n106']}),bb],
    [asPort(authored,{replaces:['b999']}),bb],
    [asPort(authored,{threshold:{...authored.threshold,halfWidth:1.02}}),bb]])
    assert.throws(()=>bindNativeStreetDoors(original.doors,received),/native Metro/)
})

test('rejected component geometry is disposed once per actual shared owner',()=>{
  const nullGroup={} as StreetPortal['group']
  let dispose=0
  disposeUnadmittedNativeStreet([asPort(authored,{group:nullGroup,dispose:()=>{dispose++}}),
    asPort(packed,{group:nullGroup,dispose:()=>{dispose++}}),asPort(packed,{dispose:()=>{dispose++}})])
  assert.equal(dispose,2)
})
