import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {test} from 'node:test'
import {readReleasedEastService,type MetroData,type MetroReleaseWorld} from '../web/metro/data.js'
import {HAKANIEMI,HAKANIEMI_A,HAKANIEMI_D,hakaniemiAccess,hakaniemiPlatformData} from '../web/metro/east/hakaniemi-access.js'
import {metroService} from '../web/metro/service.js'
import {MetroJourney} from '../web/metro/journey.js'
import type {Entrance,Point} from '../web/metro/stations/frame.js'

const snapshot='2026-12-14'
const A={id:HAKANIEMI_A,label:'A'}
const B={id:'fixture-b',label:'B'}
const D={id:HAKANIEMI_D,label:'D'}
const others=[
  {id:'fixture-c',label:'C'},{id:'fixture-e',label:'E'},{id:'fixture-f',label:'F'},
  {id:'fixture-market-hall',label:'market-hall-link'},
]
const coordinates:Pick<Entrance,'x'|'y'|'z'|'landing'>={x:215,y:4,z:-1200,landing:[220,-21,-1190]}
const platform:Point[]=[[230,-21,-1260],[220,-21,-1260],[220,-21,-1130],[230,-21,-1130]]
const fixtureDoor=(label:string)=>[A,B,D,...others].find(e=>e.label===label)!
const access=(label:string)=>{
  const e=fixtureDoor(label)
  return hakaniemiAccess(snapshot,HAKANIEMI,e.id,e.label)
}

test('official December access separates two platform doors, two retail doors and three closures',()=>{
  assert.equal(access('A'),'platform')
  assert.equal(access('B'),'platform')
  assert.equal(access('D'),'market-hall-only')
  assert.equal(access('E'),'market-hall-only')
  for(const key of ['C','F','market-hall-link'])assert.equal(access(key),'closed',key)
  assert.equal(hakaniemiAccess(snapshot,HAKANIEMI,HAKANIEMI_D),'market-hall-only','old links have an ID but no label')
  assert.equal(hakaniemiAccess(snapshot,'1000106','other-d','D'),'platform','do not filter another station')
  assert.equal(hakaniemiAccess('2026-09-14',HAKANIEMI,HAKANIEMI_D,'D'),'platform','September archive predates works')
  assert.equal(hakaniemiAccess('2027-06-07',HAKANIEMI,HAKANIEMI_D,'D'),'platform','do not presume a reopening date')
})

test('temporary access preserves original city data, platform geometry and every unrelated station',()=>{
  const hakaniemi={id:HAKANIEMI,fi:'Hakaniemi',sv:'Hagnäs',platform,entrances:[A,B,D,...others].map(e=>({...coordinates,...e}))}
  const sibling={...hakaniemi,id:'1000106'}
  const data:MetroData={week:snapshot,stations:[hakaniemi,sibling],directions:[]}
  const current=hakaniemiPlatformData(data)
  assert.deepEqual(current.stations[0].entrances.map(e=>e.label),['A','B'])
  assert.deepEqual(data.stations[0].entrances.map(e=>e.label),['A','B','D','C','E','F','market-hall-link'])
  assert.equal(current.stations[0].platform,platform)
  assert.equal(current.stations[1],sibling)
  assert.equal(current.directions,data.directions)
  assert.equal(hakaniemiPlatformData(current),current,'idempotent')
  const archive={...data,week:'2026-09-14'}
  assert.equal(hakaniemiPlatformData(archive),archive)
})

const path=process.env.HAKANIEMI_PACK
test('corrected 16-stop service keeps trains and makes the old D entry unreachable in both directions',{skip:!path},()=>{
  const raw=JSON.parse(gunzipSync(readFileSync(path!)).toString()) as {releaseWorld:MetroReleaseWorld}
  const source=readReleasedEastService(raw,raw.releaseWorld,'a'.repeat(64))
  assert.equal(source.week,snapshot)
  assert.equal(source.stations.length,16)
  assert.ok(source.stations.find(s=>s.id===HAKANIEMI)?.entrances.some(e=>e.id===HAKANIEMI_D))
  const service=metroService(source)
  for(const direction of [0,1] as const){
    const route=service.routes[direction],index=route.stations.findIndex(s=>s.id===HAKANIEMI)
    assert.equal(route.stops.length,16)
    assert.ok(route.stops.some(s=>s.station===HAKANIEMI))
    assert.ok(route.runs.length>0)
    assert.deepEqual(route.stations[index].entrances.map(e=>e.id),[HAKANIEMI_A])
    const journey=new MetroJourney(service,[])
    journey.start({direction,index,mode:'walk',time:43200,entrance:HAKANIEMI_A})
    const before=journey.save(), opposite=direction===0?1:0
    assert.equal(journey.nearestExit()?.id,HAKANIEMI_A)
    assert.throws(()=>journey.start({direction:opposite,index:service.routes[opposite].stations.findIndex(s=>s.id===HAKANIEMI),
      mode:'walk',time:10,entrance:HAKANIEMI_D}),/does not serve the Metro platform/)
    assert.deepEqual(journey.save(),before,'reject without changing the walking session')
  }
})
