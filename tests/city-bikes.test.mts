import {Group,MeshBasicMaterial} from 'three'
import {createRedi} from '../web/town/landmarks/redi/index.js'
import {createRacks} from '../web/life/people/racks.js'
import type {Solid} from '../web/town/ground/solids.js'
import {Session,type Pedestrian} from '../web/travel/session.js'
import type {BikeHire} from '../web/travel/bike-hire.js'
import {journeyCommand} from '../web/ui/journey-command.js'
import {tramSession} from './fixtures/tram-session.mjs'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {section} from '../web/town/bridges/index.js'
import {Ground,hydrate,cellKey,localSurface} from '../web/town/ground/spatial.js'
import {bikeDots} from '../web/ui/map/bikes.js'
import {lettering} from '../web/ui/map/lettering.js'
import {mapPalette} from '../web/ui/map/palette.js'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {stations,dockOccupied} from '../web/travel/city-bikes.js'

test('city bike stations have distinct identities and fit their source capacity',()=>{
  assert.equal(new Set(stations.map(s=>s.id)).size,stations.length)
  for(const name of ['Rautatientori','Keilaniemi','Rillitori'])assert.ok(stations.some(s=>s.name.startsWith(name)),name)
  for(const station of stations){
    assert.ok(station.docks<=station.capacity,station.id)
    assert.ok(station.bikes>0&&station.bikes<station.docks,station.id)
    assert.ok([station.x,station.z,station.yaw].every(Number.isFinite),station.id)
  }
})

test('the rack and map agree at every stock level',()=>{
  for(const docks of new Set(stations.map(s=>s.docks))){
    for(let bikes=0;bikes<=docks;bikes++){
      const row=Array.from({length:docks},(_,i)=>dockOccupied(i,bikes,docks))
      assert.equal(row.filter(Boolean).length,bikes)
    }
  }
})

const city=process.env.RATIKKA_CITY
test('walk up, take a bike, ride 30 m and accept a return at every paved rack',{skip:!city},()=>{
  const read=(name:string):unknown=>JSON.parse(gunzipSync(readFileSync(city+'/'+name+'.rc')).toString())
  const ground=new Ground(JSON.parse(readFileSync(city+'/city.json','utf8')),read('paths'),section)
  ground.redi=createRedi(true,new Set(['kalasatama-street']),true)
  const paving=new Set(['pavement','asphalt pavement','concrete','granite','gravel','setts','quay'])
  const fixture=tramSession()
  const draw=createRacks(new Group(),new MeshBasicMaterial(),ground)
  function load(x:number,z:number){
    const key=cellKey(x,z)
    if(!ground.keys.has(key))return
    const tile=ground.tiles.get(key)??hydrate(read('tiles/'+key))
    ground.tiles.set(key,tile)
    return tile
  }
  function depart(row:typeof stations[number]){
    const game=new Session(fixture.routes,fixture.table,ground)
    const furnish=()=>{
      const bodies:Solid[]=[]
      draw(row,45,bodies,false)
      game.solids!.furnish(bodies)
    }
    const c=Math.cos(row.yaw),s=Math.sin(row.yaw),half=row.docks*.375
    for(const x of [-40,40])for(const z of [-40,40])load(row.x+x,row.z+z)
    furnish()
    // Try both sides and both ends, starting on the nearest strip of paving outside hire range.
    for(const gap of [2.6,3.5,5,7])for(const along of [0,.56,-.56,.96,-.96,1])for(const side of [1,-1]){
      const end=along===1
      const dx=side*(end?c:s),dz=side*(end?-s:c)
      const x=row.x+(end?dx*half:c*along*half)+dx*gap
      const z=row.z+(end?dz*half:-s*along*half)+dz*gap
      const start=ground.surface(x,z)
      if(start.blocked||!paving.has(start.kind)||!game.solids!.free(start))continue
      const bearing=Math.atan2(-dx,dz),p={x,y:start.y,z,bearing,pitch:0}
      game.startOnFoot(100,p)
      for(let i=0;i<105&&!game.bikeOffer();i++)game.stride(1/30,{forward:1})
      const offer=game.bikeOffer()
      if(offer?.label!=='Take a bike'||offer.station!==row)continue
      const pickup={...p}
      // Straight away first. Where a yard has a fence, a rider who comes to a stop turns and goes on along it.
      for(const turn of [0,45,-45])for(const degrees of [90,-90,180,135,-135,110,-110,155,-155]){
        Object.assign(p,pickup,{bearing:bearing+degrees*Math.PI/180})
        journeyCommand('transfer',game)
        assert.ok(game.bicycle,row.name)
        furnish()
        for(let i=0,stops=0,since=0;i<(turn?450:180);i++){
          game.stride(1/15,{forward:1})
          if(Math.hypot(p.x-pickup.x,p.z-pickup.z)>=30)return {hire:game.hire,pickup}
          if(i-since>10&&game.bicycle.speed<.05){
            if(!turn||++stops>6)break
            p.bearing+=turn*Math.PI/180
            since=i
          }
        }
        game.hire.reset()
      }
      furnish()
    }
    assert.fail(row.name+' has no clear 30 m departure from nearby paving')
  }
  function dock(hire:BikeHire,at:Pedestrian,row:typeof stations[number]){
    const offer=hire.offer(at,ground)
    assert.ok(offer?.label==='Return bike'&&offer.station===row,row.name)
    hire.use(offer,at)
    assert.equal(hire.active,false)
  }
  let previous:BikeHire|undefined,first:Pedestrian|undefined
  for(const station of stations){
    ground.tiles.clear()
    const c=Math.cos(station.yaw),s=Math.sin(station.yaw)
    for(let i=0;i<station.docks;i++)for(const across of [0,-.89,.89]){
      const d=(i-(station.docks-1)/2)*.75
      const x=station.x+d*c+across*s,z=station.z-d*s+across*c
      const tile=load(x,z)
      assert.ok(tile,station.id)
      const surface=ground.surface(x,z,localSurface(tile,x,z).y)
      assert.ok(!surface.blocked&&paving.has(surface.kind),station.id+' dock '+i+' on '+surface.kind)
    }
    const {hire,pickup}=depart(station)
    if(previous)dock(previous,pickup,station)
    first??=pickup
    previous=hire
  }
  assert.ok(first&&previous)
  load(first.x,first.z)
  load(stations[0].x,stations[0].z)
  dock(previous,first,stations[0])
})

test('availability is part of the name and never a line number in a dot',()=>{
  const texts:string[]=[],arcs:number[]=[]
  const context={
    save(){},restore(){},beginPath(){},moveTo(){},fill(){},stroke(){},strokeText(){},
    arc(x:number,y:number,r:number){arcs.push(r)},
    measureText(name:string){return {width:name.length*6}},
    fillText(name:string){texts.push(name)}
  } as unknown as CanvasRenderingContext2D
  const station=stations[0]
  const screen=(x:number,z:number):[number,number]=>x===station.x&&z===station.z?[180,100]:[-1,-1]
  assert.deepEqual(bikeDots(context,screen,390,844,.015),[])
  const rows=bikeDots(context,screen,390,844,1)
  assert.equal(arcs.length,2)
  assert.ok(arcs[0]<arcs[1])
  assert.deepEqual(texts,[])
  const view={x:0,z:0,w:390,h:844,k:1,screen}
  lettering(context,view,[],mapPalette('light')).bikes(rows)
  assert.equal(texts.join(''),station.name+', '+station.bikes+' bikes')
})
