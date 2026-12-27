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
test('every dock stands on accessible paving in the packed city',{skip:!city},()=>{
  const read=(name:string):unknown=>JSON.parse(gunzipSync(readFileSync(city+'/'+name+'.rc')).toString())
  const ground=new Ground(JSON.parse(readFileSync(city+'/city.json','utf8')),read('paths'),section)
  const paving=new Set(['pavement','asphalt pavement','concrete','granite','gravel','setts','quay'])
  for(const station of stations){
    ground.tiles.clear()
    for(let i=0;i<station.docks;i++){
      const d=(i-(station.docks-1)/2)*.75
      const x=station.x+d*Math.cos(station.yaw),z=station.z-d*Math.sin(station.yaw)
      const key=cellKey(x,z)
      const tile=ground.tiles.get(key)??hydrate(read('tiles/'+key))
      ground.tiles.set(key,tile)
      const surface=ground.surface(x,z,localSurface(tile,x,z).y)
      assert.ok(!surface.blocked&&paving.has(surface.kind),station.id+' dock '+i+' on '+surface.kind)
    }
  }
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
