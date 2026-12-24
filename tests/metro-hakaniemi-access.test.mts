import {geometry,geometryDir} from './fixtures/metro-geometry.mjs'
import {visibleStreetRows} from '../web/town/buildings/shopfronts/model.js'
import {createHakaniemiMarket} from '../web/stations/metro/hakaniemi/front.js'
import type {Plan} from '../web/stations/parts/access/passage.js'

import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {test} from 'node:test'
import {readReleasedEastService,type MetroData,type MetroReleaseWorld} from '../web/travel/metro/data.js'
import {HAKANIEMI,HAKANIEMI_D,hakaniemiAccess,hakaniemiPlatformData} from '../web/stations/metro/hakaniemi/access.js'
import {metroService} from '../web/travel/metro/service.js'
import {MetroJourney} from '../web/travel/metro/journey.js'
import type {Entrance,Point} from '../web/stations/parts/platforms/frame.js'

const snapshot='2026-12-14'
const HAKANIEMI_A='n189412266',A={id:HAKANIEMI_A,label:'A'}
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
    assert.throws(()=>journey.start({direction:opposite,index:service.routes[opposite].stations.findIndex(s=>s.id===HAKANIEMI),
      mode:'walk',time:10,entrance:HAKANIEMI_D}),/does not serve the Metro platform/)
    assert.deepEqual(journey.save(),before,'reject without changing the walking session')
  }
})

test('D and E join through the shops, reverse on real treads and leave the street overhead intact',
  {skip:!geometryDir},async()=>{
    const {ground}=geometry(['0_-6','1_-6'])
    for(const tier of ['light','high'] as const){
      const hall=createHakaniemiMarket(tier)
      try{
        const t=ground.tiles.get('0_-6')!
        const shell=await hall.fitTile(t)
        const house=shell.buildings.find(o=>o.id==='b741113')
        assert.ok(house?.renderTri)
        const [{wall:[a,b,c,d],shops}]=visibleStreetRows(JSON.parse(readFileSync(geometryDir+'/fronts.json','utf8')).b741113,house)
        assert.ok(shops.length,'the pharmacy stays beside door E')
        for(const {x,width} of shops)for(const end of [x-width/2,x+width/2]){
          const z=b+(d-b)*end/Math.hypot(c-a,d-b)
          assert.ok(z< -1051.8||z> -1044.7,'a shop window stands in door E or behind its panels at '+z)
        }
        ground.passageContact=hall.streetMove
        ground.passageSurface={surface:hall.streetSurface}
        for(const offset of [-.36,.37]){
          const x=238+offset,u=195.25+offset
          const route:Plan[]=[[x,-1057],[x,-1065],[x,-1061],[x,-1077],[214,-1077],[200,-1066],
            [u,-1066],[u,-1057],[u,-1061],[u,-1048],[205,-1048]]
          const p={x,y:ground.surface(x,-1057).y,z:-1057}
          for(const [a,b] of [...route,...route.reverse()]){
            const n=Math.max(1,Math.ceil(Math.hypot(a-p.x,b-p.z)/.134))
            const dx=(a-p.x)/n,dz=(b-p.z)/n
            for(let i=0;i<n;i++){
              const before=p.y
              assert.ok(ground.move(p,dx,dz),JSON.stringify({p,a,b}))
              assert.ok(Math.abs(before-p.y)<.2)
            }
            if(a===214)assert.ok(Math.abs(p.y+2.4)<.02)
            if(a===205||a===x&&b===-1057)assert.ok(p.y>2.7)
          }
        }
        assert.equal(hall.streetSurface(233,-1077,2.95),undefined)
        assert.equal(hall.streetMove([238,-21,-1060],238,-1060.05),undefined)
        const visitor={x:216,y:-2.4,z:-1077}
        assert.equal(ground.move(visitor,0,-13),false)
      }finally{hall.dispose()}
    }
  })

test('E serves only the retail level by a through lift and two counter-running escalators',()=>{
  const {contact,streetMove,dispose}=createHakaniemiMarket('light')
  try{
    function walk(at:Point,end:number){
      const n=Math.ceil(Math.abs(at[2]-end)/.13),step=(end-at[2])/n
      for(let i=0;i<n;i++){
        const next=at[2]+step,y=streetMove(at,at[0],next)
        assert.ok(typeof y==='number',JSON.stringify(at))
        at[1]=y;at[2]=next
      }
    }
    const p:Point=[201.23,2.95,-1050]
    for(const level of [-2.4,2.95]){
      walk(p,-1053.18)
      assert.ok(contact.interaction?.(p,true)?.handled)
      assert.equal(contact.canSave?.(p),false)
      for(let j=0;j<480;j++){
        const y=contact.advanceSupport!(p,1/60)!
        assert.ok(Math.abs(y-p[1])<.025)
        p[1]=y
        if(j===240)assert.equal(streetMove(p,p[0]+.81,p[2]),false)
      }
      assert.equal(p[1],level)
      walk(p,level<0?-1066:-1050)
    }
    for(const [x,sign] of [[197.36,1],[199.2,-1]]){
      const at:Point=[x,2.95,-1050]
      walk(at,-1056)
      assert.equal(Math.sign(contact.carry!(at)!.z),sign)
      walk(at,-1065)
      assert.ok(Math.abs(at[1]+2.4)<.01)
      walk(at,-1050)
      assert.ok(Math.abs(at[1]-2.95)<.01)
    }
  }finally{dispose()}
})
