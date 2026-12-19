import assert from 'node:assert/strict'
import {test} from 'node:test'
import {isolateNativeRoomCheckpointStorage,localNativeRoomSaveQuarantine,nativeRoomCheckpointQuarantine} from '../web/metro/access/native-room-pilot-storage.js'
import {localKalaContinue,kalaContinueSlot} from '../web/metro/kalasatama/checkpoint.js'
import {lauttaBInclineArchive,localLauttaBIncline,localLauttisJointNative,localLauttisMallNative} from '../web/metro/west/lauttasaari-b-admission.js'
import {lauttisContinueSlot,localLauttisMallContinue} from '../web/metro/west/lauttasaari-b-checkpoint.js'
import {isMetroSaveLike,type MetroSave} from '../web/metro/journey.js'
import {eastCabPracticeSlot,eastJourneySlot} from '../web/metro/menu-mode.js'
import {itisAReviewed} from '../web/metro/itakeskus/a-approach-study.js'
import {itisDSlot,readItisDOutdoorCheckpoint} from '../web/metro/itakeskus/a-preview.js'
import type {Routes} from '../web/core/route.js'

const pack=lauttaBInclineArchive,host='127.0.0.1',
  kala='kalasatama-street-a&kalasatama-north-lift&kalasatama-south-lift&kalasatama-continue-qa',
  lautta='lauttasaari-street&lauttis-upper-qa&lauttis-continue-qa',
  both='?qa&'+kala+'&'+lautta,normal=()=>localNativeRoomSaveQuarantine(pack,host,'')
const keys=['session',eastJourneySlot,eastCabPracticeSlot,kalaContinueSlot,lauttisContinueSlot]
test('exact combined local pilots quarantine all journey read/write callbacks but not physical approach eligibility',()=>{
  assert(localNativeRoomSaveQuarantine(pack,host,both))
  assert(localLauttisMallNative(pack,host,both))
  assert(!localKalaContinue(pack,host,both))
  assert(localKalaContinue(pack,host,'?qa&'+kala))
  assert(localLauttisMallContinue(pack,host,'?qa&'+lautta))
  // Storage callbacks should never reach the real saved records in this mode.
  const io=isolateNativeRoomCheckpointStorage(true,
    ()=>{throw Error('unexpected read from private pilot conflict')},
    ()=>{throw Error('unexpected write from private pilot conflict')})
  for(const key of keys){
    assert.equal(io.read(key),null)
    assert(!io.write(key,{shouldNeverWrite:true}))
  }
})
test('ordinary and single-pilot contexts preserve their actual read/write destinations',()=>{
  assert(!normal())
  for(const [rev,name,query] of [[pack,host,'?qa&'+kala],[pack,host,'?qa&'+lautta],
    [pack,'ratikka.emiliarepo.dev',both],['f'.repeat(64),host,both],[pack,host,both.replace('?qa&','?')]] as const)
    assert(!localNativeRoomSaveQuarantine(rev,name,query))
  const originals=new Map(keys.map((k,i)=>[k,{sentinel:i,key:k}]))
  const io=isolateNativeRoomCheckpointStorage(normal(),key=>originals.get(key), (key,value)=>{
    originals.set(key,value as {key:string;sentinel:number})
    return true
  })
  for(const [i,key] of keys.entries())assert.deepEqual(io.read(key),{sentinel:i,key})
  assert(io.write('session',{key:'normal trip',sentinel:19}))
  for(const [i,key] of keys.slice(1).entries())assert.deepEqual(io.read(key),{sentinel:i+1,key})
})
test('native storage cannot reinterpret a dual-station payload as one ordinary trip',()=>{
  const north:MetroSave={kind:'metro',v:1,mode:'walk',direction:0,station:'1000107',stationName:'Kalasatama',time:125,
    person:{x:1,y:2,z:3,bearing:.1,pitch:.13}}
  const west={...north,station:'1000118',stationName:'Lauttasaari'}
  const a={v:'kalasatama-a-native-1',asset:pack,entrance:'n1721173720',surface:{mode:'walk'}}
  const b={v:'lauttis-mall-native-1',asset:pack,entrance:'n4418310984',surface:{mode:'walk'}}
  assert(isMetroSaveLike(north))
  assert(isMetroSaveLike(west))
  assert(isMetroSaveLike({...north,kalaA:a}))
  assert(isMetroSaveLike({...west,lauttis:b}))
  assert(!isMetroSaveLike({...north,kalaA:a,lauttis:b}))
  assert(!isMetroSaveLike({...west,kalaA:a,lauttis:b}))
})


const dFlag='itakeskus-d-same-world',dQuery='?qa&'+dFlag,dPack=itisAReviewed.release
test('each exact D and another private checkpoint intent quarantines even the existing reserved slots',()=>{
  const combinations=['kalasatama-continue-qa','lauttis-continue-qa','itakeskus-a-same-world','itakeskus-b-same-world',
    'itakeskus-c-same-world','siilitie-a-same-world','siilitie-b-same-world','siilitie-joint-same-world']
  for(const k of combinations){
    const query=dQuery+'&'+k
    assert(localNativeRoomSaveQuarantine(dPack,host,query),k)
    assert(!localNativeRoomSaveQuarantine(undefined,host,query),k)
    assert(!localNativeRoomSaveQuarantine('f'.repeat(64),host,query),k)
    assert(!localNativeRoomSaveQuarantine(dPack,'ratikka.emiliarepo.dev',query),k)
    assert(!localNativeRoomSaveQuarantine(dPack,host,query.replace('?qa&','?')),k)
    assert(!localNativeRoomSaveQuarantine(dPack,host,'?qa&'+k),k)
  }
  assert(!localKalaContinue(dPack,host,dQuery+'&'+kala))
  assert(!localNativeRoomSaveQuarantine(dPack,host,dQuery))
  assert(!localNativeRoomSaveQuarantine(dPack,host,dQuery+'&itakeskus-ballast-view'))
  const io=isolateNativeRoomCheckpointStorage(true,()=>{throw Error('unexpected read')},
    ()=>{throw Error('unexpected write')},itisDSlot)
  for(const key of [...keys,itisDSlot,'session-itis-a-local-proof','session-siili-a-local-proof']){
    assert.equal(io.read(key),null)
    assert.equal(io.write(key,{shouldNeverWrite:true}),false)
  }
})
test('single D context can only touch its own outdoor slot and cannot restore a cab or Metro checkpoint',()=>{
  const outdoor={v:1 as const,mode:'walk' as const,view:'walk' as const,key:'12-0',time:43200,
    s:0,number:638,displaced:null,meters:0,seat:0,queue:[],rider:null,manual:null,parked:null,
    point:{x:7405.37,y:11.071,z:-4529.75,bearing:2.616,pitch:-.048}}
  const routes={'12-0':{length:100}} as unknown as Routes
  assert.equal(readItisDOutdoorCheckpoint(outdoor,routes),outdoor)
  assert.equal(readItisDOutdoorCheckpoint({...outdoor,mode:'drive'},routes),null)
  assert.equal(readItisDOutdoorCheckpoint({...outdoor,key:'unknown'},routes),null)
  assert.equal(readItisDOutdoorCheckpoint({kind:'metro',v:1,mode:'walk',station:'1000111'},routes),null)
  const values=[...keys,itisDSlot].map(k=>[k,k===itisDSlot?outdoor:{marker:k}] as const)
  const stored=new Map<string,unknown>(values),reads:string[]=[],writes:string[]=[]
  const io=isolateNativeRoomCheckpointStorage(false,key=>{reads.push(key);return stored.get(key)},
    (key,value)=>{writes.push(key);stored.set(key,value);return true},itisDSlot)
  for(const key of keys){
    assert.equal(io.read(key),null)
    assert.equal(io.write(key,{mustNotChange:true}),false)
    assert.deepEqual(stored.get(key),{marker:key})
  }
  assert.equal(io.read(itisDSlot),outdoor)
  assert.equal(io.write(itisDSlot,{...outdoor,time:43201}),true)
  assert.deepEqual(reads,[itisDSlot])
  assert.deepEqual(writes,[itisDSlot])
})

const joined='?qa&lauttasaari-street&lauttis-joint-b-qa'
test('only the exact local joined B fixture quarantines saves while its physical origin stays eligible',()=>{
  for(const suffix of ['', '&lauttis-continue-qa', '&'+kala,'&itakeskus-d-same-world']){
    const query=joined+suffix
    assert(localLauttisJointNative(pack,host,query),suffix)
    assert(localNativeRoomSaveQuarantine(pack,host,query),suffix)
    assert(!localLauttisMallContinue(pack,host,query))
    assert(!localLauttaBIncline(pack,host,query))
    const io=isolateNativeRoomCheckpointStorage(localNativeRoomSaveQuarantine(pack,host,query),
      ()=>{throw Error('a joined session read a saved slot')},
      ()=>{throw Error('a joined session wrote a saved slot')},suffix.includes(dFlag)?itisDSlot:undefined)
    for(const key of [...keys,itisDSlot]){
      assert.equal(io.read(key),null);assert(!io.write(key,{private:true}))
    }
  }
  for(const [rev,name,q] of [[pack,'ratikka.emiliarepo.dev',joined],[undefined,host,joined],['f'.repeat(64),host,joined],
    [pack,host,joined.replace('qa&','')],[pack,host,joined+'&lauttis-upper-qa'],
    [pack,host,joined+'&lauttasaari-incline-b'],[pack,host,'?qa&keilaniemi-g-street'],
    [pack,host,'?qa&'+lautta],[pack,host,'?qa&'+kala],[pack,host,dQuery]] as const){
    assert(!localLauttisJointNative(rev,name,q))
    assert(!localNativeRoomSaveQuarantine(rev,name,q))
  }
})


test('public Kulosaari preserves ordinary Continue reads and writes, including on loopback',()=>{
  const modes=['public',undefined] as const
  for(const name of ['ratikka.emiliarepo.dev',host])for(const kulosaari of modes){
    const stored=new Map<string,unknown>([['session',{mode:'walk',v:1}], [eastJourneySlot,{kind:'metro',v:1}]])
    const io=isolateNativeRoomCheckpointStorage(nativeRoomCheckpointQuarantine(pack,name,'',{
      localItisWest:false,kulosaari,
    }),key=>stored.get(key), (key,value)=>{stored.set(key,value);return true})
    assert.deepEqual(io.read('session'),{mode:'walk',v:1})
    assert.deepEqual(io.read(eastJourneySlot),{kind:'metro',v:1})
    const newer={mode:'drive',v:1}
    assert(io.write(eastJourneySlot,newer))
    assert.deepEqual(io.read(eastJourneySlot),newer)
    assert.deepEqual(io.read('session'),{mode:'walk',v:1})
  }
  for(const rooms of [{localItisWest:false,kulosaari:'local'}, {localItisWest:true,kulosaari:undefined}] as const){
    const io=isolateNativeRoomCheckpointStorage(nativeRoomCheckpointQuarantine(pack,host,'?qa',rooms),
      ()=>{throw Error('unexpected private read')},()=>{throw Error('unexpected private write')})
    assert.equal(io.read('session'),null)
    assert.equal(io.write(eastJourneySlot,{}),false)
  }
  assert(nativeRoomCheckpointQuarantine(pack,host,both,{localItisWest:false,kulosaari:'public'}))
})
