// Exercise real scheduled departures without running a whole service day.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {readRC} from './ajot.mjs'
import {fittings} from './waychecks/paths.mjs'
import {assertPaths,wholeRoutes,routesFrom} from '../web/core/route.js'
import {DutyTable,dutyRoutes} from '../web/travel/duties.js'
import {Ground,hydrate,cellKey} from '../web/town/ground/spatial.js'
import {Session} from '../web/travel/session.js'
import {fitBridges,section} from '../web/town/bridges/index.js'

const dir=process.argv[2]??'web/city'
const paths=wholeRoutes(readRC(dir,'paths'))
assertPaths(paths)
const raw=routesFrom(paths),routes=dutyRoutes(raw,paths.turns)
const table=new DutyTable(routes,readRC(dir,'timetable'),paths.turns)
const meta:unknown=JSON.parse(readFileSync(join(dir,'city.json'),'utf8'))
const ground=new class extends Ground{
  override surface(x:number,z:number,y=NaN){
    const key=cellKey(x,z)
    if(this.keys.has(key)&&!this.tiles.has(key))this.tiles.set(key,hydrate(readRC(dir,'tiles/'+key)))
    return super.surface(x,z,y)
  }
}(meta,{...paths,bridges:fitBridges(fittings(paths).bridges,raw)},section)
const game=new Session(routes,table,ground)
for(const key of ['15-0','15-1']){
  const route=routes[key]
  assert.equal(route.serviceCount,34)
  for(const [index,stop] of route.stops.entries()){
    // The arrival at each stub shares the reverse departure's boarding face.
    const last:boolean=index===route.serviceCount-1
    const departure:string|undefined=last?route.turn?.to:key,i:number=last?0:index
    assert(departure)
    const day=table.runs[departure].findIndex(runs=>runs.length>0)
    assert(day>=0)
    const trip=table.ride(departure,i,day*86400+41800)
    for(const hz of [15,60]){
      const label=key+' '+stop.code+' '+hz+' Hz'
      game.start({mode:'walk',key:departure,index:i,time:trip.time})
      game.advance(1/hz)
      assert.equal(game.boardable()?.uid,trip.uid,label+' offered departure')
      assert(game.board(),label+' board')
      game.advance(1/hz)
      assert.equal(game.train.stop,i,label+' stop')
      assert(game.alight(),label+' alight')
      const p=game.walker
      assert(p)
      assert.equal(ground.surface(p.x,p.z,p.y).source,routes[departure].stops[i].code,label+' berth')
      assert(game.board(),label+' reboard')
      assert.equal(game.controlled,trip.uid,label+' reboarded vehicle')
    }
  }
  console.log(key,route.stops.length,'calls at 15 and 60 Hz')
}
