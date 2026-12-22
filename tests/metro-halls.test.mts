import assert from 'node:assert/strict'
import {checkHallRoutes} from './metro-branch-cases.mjs'
import {test} from 'node:test'
import {accessPoints} from '../web/stations/parts/entrances/index.js'
import {hallWalkHalf} from '../web/stations/parts/passage/hall.js'
import {passage} from '../web/stations/parts/passage/layout.js'
import {PassageWalk,resolveHallCollision} from './fixtures/passage-walk.mjs'
import {stationFrame,type Station} from '../web/stations/parts/platforms/frame.js'
import {getStationProfile,stationProfiles} from '../web/stations/parts/platforms/profiles.js'

// Surveyed Sörnäinen (1000106) geometry from docs/metro-stations-east.md and entrances/index.ts.
const sornainen:Station={
  id:'1000106',
  fi:'Sörnäinen',
  sv:'Sörnäs',
  platform:[
    [665,-6,-1868],
    [775,-6,-1906],
    [762,-6,-1934],
    [652,-6,-1896],
  ],
  entrances:[
    {id:'n12045265830',label:'A',x:813,y:19.88,z:-1996,landing:[761.59,-6,-1919.779]},
    {id:'n12045265841',label:'B',x:844,y:19.85,z:-1999,landing:[761.59,-6,-1919.779]},
    {id:'n269301672',label:'C',x:875,y:19.67,z:-1998,landing:[761.59,-6,-1919.779]},
    {id:'n249348929',label:'D',x:858,y:19.74,z:-1969,landing:[761.59,-6,-1919.779]},
    {id:'n249348934',label:'E',x:902,y:19.42,z:-1970,landing:[761.59,-6,-1919.779]},
  ],
}

test('Sörnäinen A–E entrances share a level ticket hall upstream of the escalator bank',()=>{
  const points=accessPoints([sornainen])
  assert.equal(points.length,5)
  for(const point of points){
    const layout=passage(sornainen,point,0)
    const hall=layout.hall
    assert.ok(hall,`expected ticket hall for Sörnäinen ${point.label}`)
    assert.equal(hall.stationId,'1000106')
    assert.equal(hall.zone,'AB')
    assert.deepEqual(hall.exits,['A','B','C','D','E'])
    assert.equal(hall.activeExit,point.label)
    assert.equal(hall.hasLift,true)
    assert.equal(hall.exitAlcoves,true)
    assert.ok(hall.ceiling>3.54&&hall.ceiling<4,'hall ceiling opens above corridor and stays below QA ray origin')
    assert.ok(hall.halfWidth>4.5&&hall.walkHalf>4,'concourse widens well past narrow corridor')
    assert.ok(hall.end-hall.start>=6.4,'hall has full concourse length')
    // Hall sits upstream of the main escalator flight and stays completely level and straight.
    const street=layout.flights[0]
    assert.ok(street&&street.s+street.run<hall.start,'street transition must finish above the main bank')
    const flight=layout.flights.at(-1)
    assert.ok(flight&&hall.end<flight.s,'ticket hall precedes escalator bank')
    const startSample=layout.sample(hall.start)
    const midSample=layout.sample((hall.start+hall.end)/2)
    const endSample=layout.sample(hall.end)
    assert.equal(midSample.carry,0)
    assert.equal(midSample.slope,0)
    assert.ok(Math.abs(startSample.y-endSample.y)<1e-6,'hall floor is level')
    assert.ok(Math.abs(startSample.bearing-endSample.bearing)<1e-6,'hall sits on a straight span')
    assert.equal(midSample.half,hall.walkHalf)
    assert.equal(hallWalkHalf(hall,hall.start),1.54)
    assert.equal(hallWalkHalf(hall,hall.end),1.54)
    // Renovated central aisle: readers at the turn, flush service bays.
    // Generic columns and a row of freestanding machines obscure the view.
    assert.deepEqual(hall.fixtures.map(f=>f.kind),['reader','reader','reader','reader'])
    assert.equal(hall.obstacles.length,4)
    // Every obstacle leaves the central ±1.65 m through-lane completely unobstructed.
    for(const obs of hall.obstacles){
      assert.ok(Math.abs(obs.offset)-obs.halfOffset>=1.65,
        `obstacle at offset ${obs.offset} encroaches on central lane`)
    }
  }
})

test('PassageWalk traverses Sörnäinen ticket halls at 15 and 60 Hz and collides with concourse fixtures',()=>{
  const point=accessPoints([sornainen])[0]
  const route=passage(sornainen,point,0)
  const hall=route.hall!
  assert.ok(hall)

  // Straight-through walk in both directions at 15 and 60 Hz reaches both ends with escalator carry.
  for(const inbound of [true,false])for(const rate of [15,60]){
    const p={...route.sample(inbound?0:route.length),pitch:0}
    const walk=new PassageWalk(route,point.entrance,inbound,p)
    let enteredHall=false,rode=false
    for(let tick=0;!walk.reached&&tick<rate*240;tick++){
      for(let step=0;step<60/rate;step++){
        walk.step(p,{forward:1},1/60)
        if(walk.s>hall.start+1&&walk.s<hall.end-1)enteredHall=true
        if(route.sample(walk.s).carry>0)rode=true
      }
    }
    assert.ok(enteredHall,'walker passed through ticket hall')
    assert.ok(rode,'walker rode escalator bank')
    assert.equal(walk.reached,inbound?'platform':'street')
  }

  // Lateral exploration inside the hall widens past 2.5 m and resolves collisions cleanly.
  const mid=(hall.start+hall.end)/2
  const midSample=route.sample(mid)
  const startPose={...midSample,pitch:0}
  const explore=new PassageWalk(route,point.entrance,true,startPose)
  explore.s=mid
  explore.offset=0
  startPose.bearing=midSample.bearing
  for(let i=0;i<180;i++)explore.step(startPose,{right:1},1/60)
  assert.ok(explore.offset>2.5&&explore.offset<=hall.walkHalf+.001,
    `expected lateral exploration > 2.5 m inside hall, got ${explore.offset}`)

  const reader=hall.fixtures.find(f=>f.kind==='reader')!
  const pushed=resolveHallCollision(hall,reader.s,reader.offset,.3)
  assert.ok(Math.hypot(pushed.s-reader.s,pushed.offset-reader.offset)>=.53,
    'collision resolution ejects walker outside card reader pillar')
})

test('station profiles use station-specific concourse and Sörnäinen styles',()=>{
  for(const id of ['1000101','1000102','1000103','1000104','1000105','1000106','1000107','1000108','1000118','1000119']){
    const profile=getStationProfile(id)
    assert.ok(profile,`missing profile for station ${id}`)
    assert.ok(profile.concourse.ceiling>3.54&&profile.concourse.ceiling<4)
  }
  for(const [id,profile] of Object.entries(stationProfiles))assert.equal(profile.id,id)
  for(const id of ['2000104','2000105','2000106','2000107','2000108']){
    assert.equal(getStationProfile(id)?.concourse.zone,id==='2000107'||id==='2000108'?'C':'B')
  }
  const keilaniemi=getStationProfile('2000101')!,aalto=getStationProfile('2000102')!
  assert.equal(keilaniemi.pierStyle,'blue-pier')
  assert.equal(keilaniemi.concourse.ceiling,3.26)
  assert.equal(aalto.island,'corten')
  assert.equal(aalto.concourse.ceiling,4.21)
  assert.equal(aalto.concourse.zone,'B')
  const kurvi=getStationProfile('1000106')!
  assert.equal(kurvi.vaultStyle,'twin-bore-rock')
  assert.equal(kurvi.ceilingStyle,'kurvi-ribbed')
  assert.equal(kurvi.pierStyle,'kurvi-enamel')
  assert.equal(kurvi.concourse.style,'slatted-taupe')
  assert.equal(kurvi.concourse.zone,'AB')
  assert.equal(kurvi.concourse.exitAlcoves,true)
  assert.equal(getStationProfile('1000105')!.concourse.style,'birch-retail')
  assert.equal(getStationProfile('1000103')!.concourse.hasCompass,true)

  // Sörnäinen platform frame keeps the shared A–E landing inside the island deck.
  const frame=stationFrame(sornainen)
  const [lx,ly,lz]=frame.local(sornainen.entrances[0].landing)
  assert.equal(ly,0)
  assert.ok(lx>0&&lx<frame.length&&Math.abs(lz)<frame.half(lx),'shared A–E landing lies on platform')
})

test('all twenty ordered Sörnäinen exit changes preserve travel through the shared room',()=>{
  checkHallRoutes(accessPoints([sornainen]).map(p=>passage(sornainen,p,0)))
})
