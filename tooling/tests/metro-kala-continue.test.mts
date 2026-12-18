import assert from 'node:assert/strict'
import {test} from 'node:test'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import {gunzipSync} from 'node:zlib'
import {Scene} from 'three'
import {cellKey,Ground,hydrate} from '../web/core/spatial.js'
import {DutyTable,dutyRoutes} from '../web/core/duties.js'
import {routesFrom} from '../web/core/route.js'
import {Session} from '../web/core/session.js'
import {fitBridges,section} from '../web/bridges/index.js'
import {StreetPortals} from '../web/metro/access/street-portal.js'
import {readReleasedEastService} from '../web/metro/data.js'
import {releasedEast} from '../web/metro/east-access/release.js'
import {isMetroSaveLike,MetroJourney,type MetroSave} from '../web/metro/journey.js'
import {metroService} from '../web/metro/service.js'
import {createKalasatamaStreetA,kalaGround,kalaSouthDeck,kalaStreetStation,kalaWorld} from '../web/metro/kalasatama/street-a.js'
import {kalaAnchor,kalaContinueSlot,kalaGroundMatches,kalaOrigin,localKalaContinue,makeKalaSnapshot,readKalaSnapshot} from '../web/metro/kalasatama/checkpoint.js'
import type {Point} from '../web/metro/stations/frame.js'

const archive='94502ad0b5e020614a641bb619455f70d4bdb2a607d143bacd3e9e990abdbfe7'
const enable='?qa&kalasatama-street-a&kalasatama-north-lift&kalasatama-south-lift&kalasatama-continue-qa'
const city=process.env.RATIKKA_KALA_ARCHIVE
const person=([x,y,z]:Point)=>({x,y,z,bearing:1.235,pitch:-.178})

test('Cold Kalasatama Continue needs its exact privately mounted flags and cannot use other save slots',()=>{
  const verify=(s:string)=>localKalaContinue(archive,'127.0.0.1',s)
  assert(verify(enable))
  for(const missing of enable.replace('?','').split('&')){
    const s='?'+enable.replace('?','').split('&').filter(v=>v!==missing).join('&')
    assert(!verify(s),s)
  }
  for(const flag of ['lauttis-continue-qa','itakeskus-a-same-world','itakeskus-b-same-world','itakeskus-c-same-world',
      'siilitie-a-same-world','siilitie-b-same-world','siilitie-joint-same-world'])assert(!verify(enable+'&'+flag),flag)
  assert(!localKalaContinue('0'.repeat(64),'127.0.0.1',enable))
  assert(!localKalaContinue(archive,'ratikka.emiliarepo.dev',enable))
  assert(!['session','session-east-trunk','session-east-cab-practice','session-siili-a-local-proof',
    'session-lauttis-mall-native-local-proof'].includes(kalaContinueSlot))
})

test('Exact data cold Continue rehydrates both original A launches with neither pose repair nor scene fallback',{skip:!city},()=>{
  const root=city!,sha=(b:Buffer)=>createHash('sha256').update(b).digest('hex')
  const marker=readFileSync(join(root,'release.json'))
  assert.equal(sha(marker),archive)
  const inv=JSON.parse(marker.toString())
  const read=(name:string)=>{
    const b=readFileSync(join(root,'city',name))
    assert.equal(sha(b),inv[name],name)
    return JSON.parse((b[0]===31&&b[1]===139?gunzipSync(b):b).toString())
  }
  const rail=readReleasedEastService(read('metro.rc'),{
    manifestSha256:releasedEast.manifest,inventorySha256:releasedEast.world,fitSha256:releasedEast.branchFit,
  },inv['tiles/-41_-3.rc'])
  const station=rail.stations.find(x=>x.id===kalaStreetStation)!
  const paths=read('paths.rc')
  paths.bridges=fitBridges(paths.bridges,paths.routes)
  const routes=dutyRoutes(routesFrom(paths),paths.turns),table=new DutyTable(routes,read('timetable.rc'),paths.turns)
  const ground=new Ground(read('city.json'),paths,section)
  const service=()=>metroService(rail)
  const fresh=()=>{
    const a=createKalasatamaStreetA('high',station,true,true)
    const scene=new Scene(),registry=new StreetPortals(a.doors,new Set([kalaStreetStation]),new Set(['13-0']))
    scene.add(...registry.components.map(x=>x.group))
    return {a,scene,registry,s:service(),mapped:new Map([[kalaStreetStation,registry.components[0]]])}
  }
  const original=fresh(),off=createKalasatamaStreetA('high',station,true)
  try{
    assert.equal(original.registry.components.length,1)
    const [north,south]=original.a.doors
    assert.equal(kalaOrigin(new Scene(),original.a.doors,north.entrance),undefined)
    assert.equal(kalaOrigin(original.scene,[north],north.entrance),undefined)
    const old=new Scene();old.add(off.doors[0].group)
    assert.equal(kalaOrigin(old,off.doors,north.entrance),undefined)
    assert.equal(kalaOrigin(original.scene,original.a.doors,'n999999'),undefined)
    for(const door of [north,south]){
      assert.equal(kalaOrigin(original.scene,original.a.doors,door.entrance),door)
      const anchor=kalaAnchor(door)!
      const k=cellKey(anchor.x,anchor.z)
      ground.tiles.set(k,hydrate(read('tiles/'+k+'.rc')))
      const h=ground.surface(anchor.x,anchor.z,anchor.y)
      assert(!h.blocked&&!h.missing&&h.kind!=='water')
      assert.deepEqual(ground.spawn(anchor.x,anchor.z,1),{x:anchor.x,y:h.y,z:anchor.z})
      const app=new Session(routes,table,ground)
      const time=302400.317
      app.start({mode:'walk',key:door.surfaceKey,time,point:{...anchor,y:h.y},meters:72.1})
      const origin=app.save()!
      assert(origin.mode==='walk')
      for(const direction of [0,1] as const){
        const lobby=direction===0?kalaWorld([-24.47,kalaSouthDeck,-3.27]):kalaWorld([-24.61,kalaSouthDeck,-23.33])
        const platform=direction===0?kalaWorld([-18.66,kalaSouthDeck,-7.8]):kalaWorld([-18.66,kalaSouthDeck,-20.31])
        const j=new MetroJourney(original.s,[],undefined,original.mapped)
        const index=j.service.routes[direction].stations.findIndex(v=>v.id===kalaStreetStation)
        j.start({mode:'walk',direction,index,time})
        for(const position of [lobby,platform]){
          j.person=person(position)
          assert(j.kalaCheckpointFits(door))
          const save=j.save()!
          assert(save)
          assert.equal(!!save.mappedCentral,position===lobby)
          const checkpoint=makeKalaSnapshot(save,origin,door,h)
          assert(checkpoint)
          assert.deepEqual({...checkpoint.surface,point:origin.point},origin)
          const checkpointed:MetroSave=JSON.parse(JSON.stringify({...save,kalaA:checkpoint}))
          assert(isMetroSaveLike(checkpointed))
          assert.deepEqual(readKalaSnapshot(checkpointed,routes,door,true),JSON.parse(JSON.stringify(checkpoint)))
          assert(!readKalaSnapshot(checkpointed,routes,door,false))
          const wrong=door===north?south:north
          assert(!readKalaSnapshot(checkpointed,routes,wrong,true))
          assert(!readKalaSnapshot({...checkpointed,mode:'drive'},routes,door,true))
          assert(!readKalaSnapshot({...checkpointed,time:time+.5},routes,door,true))
          assert(!readKalaSnapshot({...checkpointed,station:rail.stations[0].id},routes,door,true))
          for(const bad of [{...h,missing:true},{...h,blocked:true},{...h,kind:'water'},{...h,y:h.y+.11},{...h,y:NaN}])
            assert(!makeKalaSnapshot(save,origin,door,bad))
          assert(!readKalaSnapshot({...checkpointed,kalaA:{...checkpoint,surface:{...checkpoint.surface,
            point:{...checkpoint.surface.point,x:checkpoint.surface.point.x+.02}}}},routes,door,true))
          const cold=fresh()
          try{
            assert.notEqual(cold.scene,original.scene)
            const d=kalaOrigin(cold.scene,cold.a.doors,door.entrance)!
            const k=new MetroJourney(cold.s,[],undefined,cold.mapped)
            assert(k.restore(checkpointed))
            assert(k.kalaCheckpointFits(d))
            assert.deepEqual(k.person,save.person)
            const outside=new Session(routes,table,ground)
            outside.start(checkpoint.surface)
            assert.deepEqual(outside.save(),checkpoint.surface)
            const keys=[outside.separation,outside.table]
            assert(outside.shareWalk(k.clock,k.person,k.walkVelocity))
            assert.deepEqual(outside.walker,save.person)
            assert.equal(outside.separation,keys[0])
            assert.equal(outside.table,keys[1])
            const blocked=(q:Point)=>{k.person=person(q);assert(!k.kalaCheckpointFits(d),JSON.stringify(q))}
            blocked(kalaWorld([-22.582,kalaSouthDeck,-2.821]))
            blocked(kalaWorld([-23.52,kalaSouthDeck,-23.388]))
            blocked(kalaWorld([-23.7,10,-4.2]))
            blocked(kalaWorld([-24.18,kalaGround+(kalaSouthDeck-kalaGround)/2,-15]))
            blocked(kalaWorld([-18.66,kalaSouthDeck,direction===0?-20.31:-7.8]))
            const savedGround=checkpoint.surface.point.y
            assert(kalaGroundMatches(savedGround,h))
            assert(!kalaGroundMatches(savedGround,{...h,y:savedGround+.026}))
          }finally{cold.registry.components[0].dispose()}
        }
      }
    }
  }finally{original.registry.components[0].dispose();off.doors[0].dispose()}
})
