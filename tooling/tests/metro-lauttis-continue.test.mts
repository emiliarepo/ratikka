import assert from 'node:assert/strict'
import {test} from 'node:test'
import {Route} from '../web/core/route.js'
import {Cab} from '../web/core/drive.js'
import type {SessionSave} from '../web/core/session.js'
import {MetroJourney,isMetroSaveLike,type MetroSave} from '../web/metro/journey.js'
import type {MetroService} from '../web/metro/service.js'
import {stationFrame,type Point,type Station} from '../web/metro/stations/frame.js'
import {createLauttasaariStreet,otavantieMain as bank} from '../web/metro/west/lauttasaari-street.js'
import {lauttaBInclineArchive as asset,lauttisUpperEast,lauttisUpperWest} from '../web/metro/west/lauttasaari-b-admission.js'
import {lauttisCheckpointAnchor,lauttisContinueSlot,localLauttisMallContinue,makeLauttisSnapshot,readLauttisSnapshot} from '../web/metro/west/lauttasaari-b-checkpoint.js'

const station:Station={id:'1000118',fi:'Lauttasaari',sv:'Drumsö',entrances:[],platform:[
  [-3793.0859,-25,1187.3685],[-3703.1488,-25,1153.7928],[-3708.6435,-25,1138.9121],[-3798.7514,-25,1172.0267],
]}
const route={stations:[station],runs:[]} as unknown as MetroService['routes'][0]
const metroRoutes=[route,route]
const service={routes:metroRoutes,corridors:[metroRoutes],forLine:()=>metroRoutes,junction:new Map(),stations:[station]} as unknown as MetroService
const routes={'12-0':new Route('12-0',{length:40,first:0,last:40,
  points:Array.from({length:41},(_,x):Point=>[x,0,0]),speed:Array(41).fill(30),
  stops:[{s:0,side:1,code:'H1'},{s:40,side:1,code:'H2'}]})}
const surface:SessionSave={v:1,mode:'walk',view:'walk',key:'12-0',time:43200,
  point:{x:14,y:11,z:12,bearing:1.21,pitch:.1},number:638,s:0,displaced:null,meters:23,seat:3,
  queue:[{id:'test-held-tram',offset:13.22,local:14.39,speed:0,staged:true}],rider:null,manual:null,
  parked:{key:'12-0',number:638,cab:new Cab(routes['12-0'],12).save()}}
const snap=(point:Point,direction:0|1=0):MetroSave=>({v:1,kind:'metro',mode:'walk',direction,
  station:station.id,stationName:station.fi,time:43200,person:{x:point[0],y:point[1],z:point[2],bearing:1.31,pitch:.13}})
const enable='?qa&lauttasaari-street&lauttis-upper-qa&lauttis-continue-qa'
test('Lauttis native cold Continue has no gate or checkpoint writes outside its own exact loopback pilot',()=>{
  assert(localLauttisMallContinue(asset,'127.0.0.1',enable))
  assert(!localLauttisMallContinue('0'.repeat(64),'127.0.0.1',enable))
  assert(!localLauttisMallContinue(asset,'ratikka.emiliarepo.dev',enable))
  assert(!localLauttisMallContinue(asset,'127.0.0.1',enable.replace('&lauttis-continue-qa','')))
  assert(!localLauttisMallContinue(asset,'127.0.0.1',enable.replace('qa&','')))
  assert(!localLauttisMallContinue(asset,'127.0.0.1',enable+'&lauttasaari-incline-b'))
  for(const old of ['session','session-east-trunk','session-east-cab-practice','session-siili-a-local-proof'])
    assert.notEqual(lauttisContinueSlot,old)
})

test('Native B snapshots preserve walk/clock/queue payloads without accepting another leaf, source, floor or mode',()=>{
  const {a,b}=createLauttasaariStreet('high',station,true,false,true),original=structuredClone(surface)
  try{
    for(const [i,door] of b.mallPortals.entries()){
      const x=lauttisCheckpointAnchor(door)
      assert.ok(x)
      assert.equal(x.entrance,[lauttisUpperWest,lauttisUpperEast][i])
      const s=snap([-3643.848,4.69,1110.701]),ground={y:x.y+.13,kind:'paved'}
      const v=makeLauttisSnapshot(s,surface,door,ground)
      assert.ok(v)
      assert.equal(v.entrance,x.entrance)
      assert.equal(v.surface.point.y,ground.y)
      assert.deepEqual({...v.surface,point:surface.point},surface)
      s.lauttis=v
      assert(isMetroSaveLike(s))
      assert.deepEqual(readLauttisSnapshot(JSON.parse(JSON.stringify(s)),routes,door,true),JSON.parse(JSON.stringify(v)))
      assert.equal(readLauttisSnapshot(s,routes,door,false),undefined)
      assert.equal(readLauttisSnapshot(s,routes,b.mallPortals[1-i],true),undefined)
      assert.equal(readLauttisSnapshot(s,routes,b.portal,true),undefined)
      assert.equal(readLauttisSnapshot(s,routes,a.portal,true),undefined)
      assert.equal(readLauttisSnapshot({...s,time:s.time+1},routes,door,true),undefined)
      assert.equal(readLauttisSnapshot({...s,mode:'ride'},routes,door,true),undefined)
      assert.equal(readLauttisSnapshot({...s,lauttis:{...v,asset:'0'.repeat(64) as typeof asset}},routes,door,true),undefined)
      assert.equal(readLauttisSnapshot({...s,lauttis:{...v,surface:{...v.surface,point:{...v.surface.point,x:x.x+.016}}}},routes,door,true),undefined)
      assert.equal(readLauttisSnapshot({...s,lauttis:{...v,surface:{...v.surface,point:{...v.surface.point,y:x.y+1}}}},routes,door,true),undefined)
      assert.equal(readLauttisSnapshot({...s,lauttis:{...v,surface:{...v.surface,point:{...v.surface.point,bearing:1}}}},routes,door,true),undefined)
      for(const bad of [{...ground,blocked:true},{...ground,missing:true},{...ground,kind:'water'},{...ground,y:NaN}])
        assert.equal(makeLauttisSnapshot(s,surface,door,bad),undefined)
    }
    assert.deepEqual(surface,original)
  }finally{a.portal.dispose();b.portal.dispose()}
})

test('An actual B room, moving bank or original clear platform are safe cold poses; A, walls and voids are not',()=>{
  const {a,b}=createLauttasaariStreet('high',station,true,false,true),f=stationFrame(station)
  const j=new MetroJourney(service,[],undefined,new Map([[station.id,b.portal]]))
  const bodyCases:[Point,boolean][]=[
    [[-3643.848,4.69,1110.701],true],
    [bank.xyz(.55*bank.run,bank.lanesC[0]),true],
    [f.world([f.length-5,0,.3]),true],
    [f.world([f.length-5,0,f.half(f.length-5)+.9]),false],
    [f.world([f.length-5,.34,0]),false],
    [a.portal.threshold.point,false],
    [[-3643.848,4.69,1130],false],
    [bank.xyz(.55*bank.run,bank.walls[1]-.02),false],
  ]
  try{
    for(const [point,allowed] of bodyCases){
      const s=snap(point)
      assert(j.restore(s))
      assert.equal(j.lauttisCheckpointFits(b.portal),allowed,JSON.stringify(point))
      if(allowed)assert.deepEqual(j.person,s.person)
    }
  }finally{a.portal.dispose();b.portal.dispose()}
})

import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {Ground,hydrate} from '../web/core/spatial.js'
import {readReleasedEastService} from '../web/metro/data.js'
import {releasedEast} from '../web/metro/east-access/release.js'

const city=process.env.LAUTTA_LIFT_CITY
test('Both cold surface anchors are actual spawnable paving at the exact archive heights',{skip:!city},async()=>{
  const bytes=(name:string)=>readFileSync(join(city!,name))
  const digest=(raw:Buffer)=>createHash('sha256').update(raw).digest('hex')
  const manifest=bytes('../release.json')
  assert.equal(digest(manifest),asset)
  const roles=JSON.parse(manifest.toString())
  const raw=(name:string)=>{
    const b=bytes(name)
    assert.equal(digest(b),roles[name],name)
    return JSON.parse((name.endsWith('.rc')?gunzipSync(b):b).toString())
  }
  const exactMetro=readReleasedEastService(raw('metro.rc'),{
    manifestSha256:releasedEast.manifest,inventorySha256:releasedEast.world,fitSha256:releasedEast.branchFit,
  },roles['tiles/-41_-3.rc'])
  const st=exactMetro.stations.find(s=>s.id===station.id)
  assert.ok(st)
  const {a,b}=createLauttasaariStreet('high',st,true,false,true),ground=new Ground(raw('city.json'),raw('paths.rc'))
  try{
    for(const door of b.mallPortals){
      const p=lauttisCheckpointAnchor(door)
      assert.ok(p)
      const key=Math.floor(p.x/192)+'_'+Math.floor(p.z/192)
      ground.tiles.set(key,await door.fitTile!(hydrate(raw('tiles/'+key+'.rc'))))
      const current=ground.surface(p.x,p.z,p.y),v=makeLauttisSnapshot(snap([-3643.848,4.69,1110.701]),surface,door,current)
      assert.ok(v,JSON.stringify({...p,actual:current}))
      const anchor=v.surface.point
      assert.deepEqual(ground.spawn(p.x,p.z,1),{x:anchor.x,y:anchor.y,z:anchor.z})
      assert.equal(current.blocked,false)
      assert.ok(['stone','road','pavement','paved','gravel','concrete','asphalt','granite','setts','asphalt pavement'].includes(current.kind),current.kind)
    }
  }finally{a.portal.dispose();b.portal.dispose()}
})
