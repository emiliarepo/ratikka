import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,existsSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {routesFrom} from '../web/core/route.js'
import {dutyRoutes,DutyTable} from '../web/travel/duties.js'
import {Session} from '../web/travel/session.js'
import {Ground,hydrate,cellKey,type Tile} from '../web/town/ground/spatial.js'
import {fitBridges,section} from '../web/town/bridges/index.js'
import {checkRoutes,type MapRoute} from '../web/ui/map/data.js'
import {landing} from '../web/ui/trip/landing.js'
import {catalogue,vehicles,rideOptions,search,type VehicleRow} from '../web/ui/trip/catalogue.js'

test('search uses the full stop code, Swedish aliases, route variants and direction',()=>{
  const pose={x:0,z:0}
  const network={routes:{
    out:{line:'7H',headsign:'Käpylä',headsign_sv:'Kottby',stops:[['E0776','Keilaniemi',1,2,'Kägeludden']]},
    back:{line:'7',headsign:'Keskusta',stops:[['H0776','Keilaniemi',3,4,'Kägeludden']]}
  }}
  const rows=catalogue({network,routes:{},meta:{cells:['0_0']}}).flatMap(d=>d.stops)
  for(const query of ['E 0776','e077','7h','7H kapyla','kottby','Kageludden E0776']){
    assert.deepEqual(search(rows,query,'',pose).map(r=>r.code),['E0776'])
  }
  assert.equal(search(rows,'0776','',pose).length,2)
  assert.equal(search(rows,'Kägeludden','back',pose)[0].code,'H0776')
  assert.equal(search(rows,'7','',pose).length,1)
  assert.equal(search(rows,'H0776','out',pose).length,0)
})

const folder=new URL('../web/city/',import.meta.url)
if(existsSync(new URL('paths.rc',folder))){
  const rc=(name: string)=>JSON.parse(gunzipSync(readFileSync(new URL(name+'.rc',folder))).toString())
  const meta=JSON.parse(readFileSync(new URL('city.json',folder),'utf8'))
  const data=rc('paths')
  data.bridges=fitBridges(data.bridges,data.routes)
  const routes=dutyRoutes(routesFrom(data),data.turns),table=new DutyTable(routes,rc('timetable'),data.turns)
  const ground=new Ground(meta,data,section)
  const dirs=catalogue({network:rc('network'),routes,meta})
  const stops=dirs.flatMap(d=>d.stops)
  test('shared codes prefer the playable platform unless filtered',()=>{
    const pose={x:94,z:-220}
    assert.ok(search(stops,'H0303','',pose)[0].dir.ride)
    assert.equal(search(stops,'3 H0303','',pose)[0].dir.line,'3')
  })
  test('water gaps in the tile grid allow landings on surveyed bridge footways only',async()=>{
    const g=new Session(routes,table,ground)
    checkRoutes(routes)
    const route:MapRoute=routes['12-0']
    const b=route.bridgeRanges.find(b=>'name' in b&&b.name==='Kruunuvuorensilta')
    assert.ok(b)
    let checked=0
    const noTile=()=>{throw Error('No terrain file for this span')}
    for(const [x,,z,tx,tz] of b.points){
      const on=(d:number)=>({x:x-tz*d,z:z+tx*d})
      const footway=on(9.4),water=on(35)
      if(ground.keys.has(cellKey(footway.x,footway.z))||ground.keys.has(cellKey(water.x,water.z)))continue
      const surface=ground.surface(footway.x,footway.z)
      if(surface.blocked||surface.kind!=='walk')continue
      const spot=await landing(footway,g,undefined,noTile)
      assert.ok(spot,'a dry paved bridge is a valid pin even without a terrain tile')
      assert.equal(ground.surface(spot.x,spot.z).kind,'walk')
      assert.equal(await landing(water,g,undefined,noTile),null)
      checked++
    }
    assert.ok(checked>180,checked+' bridge samples')
  })
  test('all stop landings respect compiled dry ground and coverage',async t=>{
    const g=new Session(routes,table,ground)
    const cache=new Map<string,Tile>()
    const read=(key: string)=>{
      if(!cache.has(key))cache.set(key,hydrate(rc('tiles/'+key)))
      return cache.get(key)!
    }
    const rows=[...new Map(stops.map(r=>[r.code,r])).values(),...stops.filter(r=>r.dir.ride)]
    let covered=0,landed=0
    for(const row of rows){
      const p=await landing(row,g,undefined,read)
      if(!row.covered){assert.equal(p,null);continue}
      covered++
      if(!p){assert.ok(!row.dir.ride,row.code);continue}
      landed++
      const key=cellKey(p.x,p.z)
      ground.tiles.set(key,read(key))
      const surface=ground.surface(p.x,p.z)
      assert.ok(!surface.blocked&&surface.kind!=='water'&&Number.isFinite(surface.y),row.code)
      assert.ok(Math.hypot(p.x-row.x,p.z-row.z)<30,row.code)
      ground.tiles.clear()
    }
    t.diagnostic(landed+' / '+covered+' covered test cases passed landing validation')
    assert.ok(landed>30)
    assert.equal(await landing({x:1e6,z:0},g,undefined,()=>assert.fail('outside tile fetched')),null)
    const sea={x:480,z:-864}
    ground.tiles.set('2_-5',read('2_-5'))
    assert.equal(ground.surface(sea.x,sea.z).kind,'water')
    assert.equal(await landing(sea,g,undefined,read),null)
    ground.tiles.clear()
  })
  for(const key of Object.keys(routes))for(const hz of [15,60]){
    test(key+' exact run and service time at '+hz+' Hz',()=>{
      const g=new Session(routes,table,ground)
      // Keep the second-week lookup, using the first day of actual service.
      const day=table.runs[key].findIndex(runs=>runs.length)
      assert.ok(day>=0,'expected a service day for '+key)
      g.clock=17*3600+32*60+(7+day)*86400
      // A less frequent service can have every car dwelling simultaneously.
      let row: VehicleRow|undefined,cars: VehicleRow[]=[]
      for(let i=0;i<60&&!row;i++){
        g.refresh()
        cars=vehicles(dirs,g)
        row=cars.find(c=>c.dir.key===key&&c.entry.speed>1)
        if(!row)g.clock+=10
      }
      assert.ok(row,'Expected a moving car in the next ten minutes on '+key)
      assert.ok(search(cars,'tram '+row.number,key,row).includes(row))
      const before=g.clock,options=rideOptions(g,row)
      g.traffic=[]
      assert.equal(rideOptions(g,row),null)
      assert(options)
      g.start(options)
      assert.equal(g.clock,before)
      assert.equal(g.train.s,row.entry.s)
      assert.equal(g.ride?.run,row.entry.run)
      assert.equal(g.ride?.offset,row.entry.offset)
      for(let i=0;i<5*hz;i++)g.advance(1/hz)
      const live=g.traffic.find(t=>t.run===row.entry.run)
      assert(live)
      assert.equal(g.train.s,live.s)
    })
  }
}
