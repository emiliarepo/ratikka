import test from 'node:test'
import assert from 'node:assert/strict'
import {section} from '../web/town/bridges/profile.js'
import {DutyTable,surfaceRoutes} from '../web/travel/duties.js'
import {createSharing} from '../web/travel/sharing/index.js'
import {routesFrom,type Paths} from '../web/core/route.js'
import {Session} from '../web/travel/session.js'
import {Cab} from '../web/travel/drive.js'
import {Ground,levelPaths,cellKey} from '../web/town/ground/spatial.js'
import {createRata} from '../web/stations/rail/index.js'
import {coastCrossings} from '../web/stations/rail/coast-crossings.js'
import {createYard} from '../web/town/landmarks/yard/index.js'
import type {YardData} from '../web/town/landmarks/yard/data.js'
import {interior} from '../web/vehicles/stock.js'
import {read,skip,TilesOnDemand} from './fixtures/baseline.mjs'

/** How late a driver who keeps the limits may be at the last stop, with the other trains of the day around. */
const LATE=120

function world(){
  const pen:object=new Proxy({},{get:(_,key)=>key==='measureText'?()=>({width:1}):
    String(key).includes('Gradient')?()=>({addColorStop(){}}):()=>undefined,set:()=>true})
  Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>({getContext:()=>pen})}})
  const paths=read('paths.rc') as Paths&{sharing:unknown,yard:YardData}
  const routes=surfaceRoutes(routesFrom(paths),paths.turns)
  const table=new DutyTable(routes,read('timetable.rc') as ConstructorParameters<typeof DutyTable>[1],paths.turns)
  table.sharing=createSharing(paths.sharing)
  const rata=createRata(paths,true)
  assert.ok(rata&&levelPaths(paths)&&paths.crossings)
  const ground=new Ground(read('city.json') as ConstructorParameters<typeof Ground>[0],
    {...paths,crossings:coastCrossings(paths.crossings)} as ConstructorParameters<typeof Ground>[1],section)
  ground.rata=rata
  // The platforms at Helsinki belong to the yard of the main station.
  ground.terminus={surface:createYard(paths.yard,true).surface,blocks:()=>false}
  const tiles=new TilesOnDemand(ground.keys)
  const open=(x:number,z:number)=>{const tile=tiles.get(cellKey(x,z));if(tile)ground.tiles.set(cellKey(x,z),tile)}
  return {routes,table,ground,open}
}

let city:ReturnType<typeof world>|undefined
// E is not here: it has the track and the stops of U. One step takes a few milliseconds with the trains of a whole
// day around, so a drive at 60 Hz takes minutes.
const hz=15
for(const line of ['A','U','L'])test(line+' can be driven from end to end in both directions',{skip},t=>{
  const {routes,table,ground,open}=city??=world(),faults:string[]=[]
  for(const direction of [0,1]){
    const key=line+'-'+direction,route=routes[key],name=key+' at '+hz+' Hz'
    // The first weekday train after half past eight, or after midnight on L.
    const day=table.runs[key].findIndex(runs=>runs.length),runs=table.runs[key][day]
    const run=runs.find(r=>r.trip.departures[0]>=30600)??runs.at(-1)!
    const offset=day*86400,{arrivals,departures}=run.trip,last=route.serviceCount-1
    const g=new Session(routes,table)
    g.start({mode:'drive',key,time:offset+departures[0]-45,displaced:run.vehicle??run.uid})
    let next=0,opened=0,over=0,held=0,most=0,late=0
    const limits:number[]=[]
    for(let s=0;s<=route.length;s+=5)limits.push(route.pose(s).limit/3.6)
    // The highest speed at each place from which every later limit can be met with gentle braking.
    const allowed=limits.slice()
    for(let i=allowed.length-2;i>=0;i--)allowed[i]=Math.min(allowed[i],Math.sqrt(allowed[i+1]**2+2*.6*5))
    const deadline=g.clock+arrivals.at(-1)!-departures[0]+1800
    while(next<=last){
      const cab=g.train
      assert.ok(cab instanceof Cab)
      if(g.clock>deadline){faults.push(`${name} stands ${cab.s.toFixed(0)} m from the start, before ${route.stops[next].name}`);break}
      const stop=route.stops[next],gap=stop.s-cab.s
      if(cab.open){
        opened+=1/hz
        if(cab.doors===1&&opened<=4&&opened+1/hz>4){
          if(cab.stop!==next||cab.doorSide!==stop.side)faults.push(`${name}: doors at ${stop.name} on the wrong side or stop`)
          for(const door of interior(g.stock).portals(route,cab)){
            const {x,z}=door.point(2.4)
            open(x,z)
            const floor=ground.surface(x,z,door.y+.55)
            if(floor.kind!=='platform'||floor.blocked||Math.abs(floor.y-door.y-.55)>.3)
              faults.push(`${name}: no platform at a door at ${stop.name}, ${floor.kind} ${floor.y-door.y}`)
          }
          late=g.clock-offset-arrivals[next]
          most=Math.max(most,late)
        }
        if(opened>12&&(next===last||g.clock>=offset+departures[next]-3)){
          cab.toggleDoors()
          opened=0
          next++
          if(next>last)break
        }
        g.advance(1/hz,{brake:.4})
        continue
      }
      if(cab.doors||cab.interlock){g.advance(1/hz,{brake:.4});continue}
      if(Math.abs(gap)<1.2&&Math.abs(cab.speed)<.03){
        const answer=cab.toggleDoors()
        if(answer!=='opening'){faults.push(`${name}: doors at ${stop.name}: ${answer}`);break}
        continue
      }
      const here=Math.floor(cab.s/5)
      const goal=Math.min(Math.min(...allowed.slice(here,here+4))*.97,Math.sqrt(2*.6*Math.max(0,gap-.3)))
      if(cab.speed-route.pose(cab.s).limit/3.6>over)over=cab.speed-route.pose(cab.s).limit/3.6
      if(g.drivenCar()?.held)held+=1/hz
      const off=goal-cab.speed
      g.advance(1/hz,off<0?{brake:Math.min(1,-off*1.6)}:{power:Math.min(1,off*1.35)})
    }
    if(over>.3)faults.push(`${name}: ${(over*3.6).toFixed(1)} km/h over the limit`)
    if(next>last&&late>LATE)faults.push(`${name}: ${late.toFixed(0)} s late at the last stop`)
    t.diagnostic(`${name}, ${run.trip.trip_id}: ${next} of ${last+1} stops, last ${late.toFixed(0)} s, worst ${most.toFixed(0)} s, over ${(over*3.6).toFixed(1)} km/h, held ${held.toFixed(0)} s`)
  }
  assert.deepEqual(faults,[])
})
