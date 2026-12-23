import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {readRC} from './ajot.mjs'
import {bridgeFittings} from './waychecks/paths.mjs'
import {fitBridges,section} from '../web/town/bridges/index.js'
import {record} from '../web/core/rc.js'
import {routesFrom} from '../web/core/route.js'
import {DutyTable,dutyRoutes,type DutyRun} from '../web/travel/duties.js'
import {Session,isSessionSave,numberFor} from '../web/travel/session.js'
import {Ground,cellKey,hydrate} from '../web/town/ground/spatial.js'
import {supportsValmet,supportsX54} from '../web/vehicles/stock.js'
import {createSharing} from '../web/travel/sharing/index.js'
import {rideOptions} from '../web/ui/trip/catalogue.js'

type Model='x34'|'x54'
export function replay(dir:string,legacy=false){
  const paths=readRC(dir,'paths')
  assert.ok(record(paths))
  const raw=routesFrom(paths)
  paths.bridges=fitBridges(bridgeFittings(paths.bridges),raw)
  const routes=dutyRoutes(raw,paths.turns)
  const table=new DutyTable(routes,readRC(dir,'timetable'),paths.turns)
  table.sharing=createSharing(paths.sharing)
  const meta:unknown=JSON.parse(readFileSync(join(dir,'city.json'),'utf8'))
  const ground=new Ground(meta,paths,section)
  const session=()=>new Session(routes,table,ground)
  function resume(g:Session){
    const save:unknown=JSON.parse(JSON.stringify(g.save()))
    assert.ok(isSessionSave(save,routes),'invalid '+g.mode+' save')
    const copy=session()
    copy.start(save)
    assert.deepEqual([copy.mode,copy.stock,copy.number,copy.seat,copy.controlled],
      [g.mode,g.stock,g.number,g.seat,g.controlled])
    return copy
  }
  for(const line of ['4','5','5T'])for(const d of [0,1]){
    const key=line+'-'+d,allowed=!legacy&&line!=='5T'
    assert.ok(routes[key],key)
    assert.equal(supportsX54(key,routes),allowed,key)
    const g=session()
    g.start({mode:'drive',stock:'x54',key,time:40000})
    assert.equal(g.stock==='x54',allowed,key)
    assert.equal(isSessionSave({...g.save(),stock:'x54',number:638},routes),allowed,key)
  }
  if(legacy)return {legacy:true}
  const runs=[...table.byId.values()]
  const eligible=Object.keys(routes).filter(k=>supportsValmet(k,routes,table.turns))
  for(const line of ['1','1T','2','3','4','5','5T','6','7','8','9','10','11','13'])
    for(const d of [0,1])assert.ok(eligible.includes(line+'-'+d),line+'-'+d)
  function start(run:DutyRun,stock:Model,local:number){
    const g=session(),offset=run.day*86400
    g.start({mode:'ride',stock,key:run.key,number:stock==='x34'?467:644,
      rideId:run.uid,time:offset+local,offset})
    assert.equal(g.stock,stock)
    assert.equal(g.controlled,run.vehicle)
    assert.equal(g.number,stock==='x34'?467:644)
    return g
  }
  function handoff(run:DutyRun,stock:Model,hz:number){
    const next=run.next
    assert.ok(next)
    const g=start(run,stock,run.arrive[run.arrive.length-1]-.1)
    assert.equal(g.ride?.uid,run.uid)
    const number=g.number
    for(let i=0;i<hz*60&&g.ride?.uid!==next.uid;i++)g.advance(1/hz)
    assert.equal(g.ride?.uid,next.uid,'handoff '+run.uid)
    assert.equal(g.key,next.key)
    const manual=table.turns[run.key].to
    if(next.key!==manual){
      assert.ok(table.sharedTurns?.get(run.key)?.has(next.key),'unregistered shared terminal '+next.key)
      assert.equal(routes[next.key].stops[0].code,routes[manual].stops[0].code)
    }
    assert.equal(g.controlled,run.vehicle)
    assert.equal(g.number,number)
    assert.equal(g.stock,stock)
    resume(g)
  }
  function street(run:DutyRun,stock:Model,hz:number){
    const route=routes[run.key]
    // Pick a sloping length of street track beside a loaded road surface.
    for(let s=route.first+50;s<route.last-50;s+=10){
      const pose=route.pose(s)
      if(Math.abs(pose.grade)<.005||route.atStop(s,25)>=0)continue
      const p=route.pose(s,4),tile=cellKey(p.x,p.z)
      if(!ground.keys.has(tile))continue
      if(!ground.tiles.has(tile))ground.tiles.set(tile,hydrate(readRC(dir,'tiles/'+tile)))
      const road=ground.surface(p.x,p.z,p.y)
      if(road.blocked||!['asphalt','roadsetts','crossing'].includes(road.kind)||Math.abs(road.y-p.y)>.5)continue
      const q=route.pose(s+2,4),ahead=ground.surface(q.x,q.z,q.y)
      if(ahead.blocked||ahead.kind!==road.kind||Math.abs(ahead.y-road.y)<.005)continue
      const g=session()
      g.start({mode:'drive',stock,key:run.key,s,time:run.day*86400+run.start})
      for(let i=0;i<hz;i++)g.advance(1/hz,{power:1})
      assert.equal(g.stock,stock)
      assert.ok(g.train.s>s&&Number.isFinite(g.pose.y),'street traction')
      assert.ok(Math.abs(g.pose.y-pose.y)>1e-5,'flat cab path on graded track')
      const copy=resume(g)
      assert.equal(copy.train.s,g.train.s)
      return
    }
    assert.fail('no graded street on '+run.key)
  }
  function doors(run:DutyRun,stock:Model,hz:number){
    let g=start(run,stock,run.start-8)
    const number=g.number
    assert.equal(g.train.doorSide,1)
    const portals=g.interior.portals(g.route,g.train)
    assert.equal(portals.length,5)
    for(const door of portals){
      g.view='aisle'
      g.rider=g.interior.aisle(door.z)
      assert.ok(g.alight(),'alight '+door.z)
      const p=g.walker
      assert.ok(p)
      const surface=ground.surface(p.x,p.z,p.y)
      assert.equal(surface.kind,'platform')
      assert.equal(surface.y,p.y)
      assert.ok(Math.abs(surface.y-door.y)<.65,'landing height '+door.z)
      assert.ok(Math.abs(door.project(p).along)<.5,'wrong exit '+door.z)
      const {x,z}=p
      g.advance(1/hz,{forward:1})
      assert.ok(Math.hypot(p.x-x,p.z-z)>0,'platform walk')
      g=resume(g)
      assert.equal(g.boardable()?.uid,run.vehicle)
      assert.ok(g.board())
      assert.equal(g.number,number)
      assert.equal(g.stock,stock)
      assert.ok(g.rider&&Math.abs(g.rider.z-door.z)<.6,'wrong entrance '+door.z)
    }
    const seat=g.interior.seats.findIndex((_,i)=>i!==g.seat&&!g.interior.occupied(number,i))
    assert.ok(seat>=0)
    g.seat=seat
    g.view='saloon'
    g=resume(g)
    g.stand()
    assert.ok(g.standing&&g.rider)
    assert.ok(g.takeOver()&&g.alight())
    g=resume(g)
    assert.ok(g.boardable()?.parked&&g.board())
    assert.equal(g.mode,'drive')
    assert.equal(g.number,number)
    assert.equal(g.stock,stock)
    resume(g)
    for(const model of ['x34','x54']){
      const entry=g.traffic.find(t=>!t.parked&&t.stock===model&&t.uid!==g.controlled)
      assert.ok(entry&&!entry.parked)
      const options=rideOptions(g,{entry})
      assert.ok(options)
      g.start(options)
      assert.equal(g.controlled,entry.uid)
      assert.equal(g.stock,model)
      assert.equal(g.number,numberFor(entry),'map '+entry.run.uid)
      g=resume(g)
    }
  }
  let links=0,cycles=0
  for(const key of eligible){
    const run=runs.find(r=>r.key===key&&r.next&&!r.flip&&!r.restaurant&&r.start>36000)
    assert.ok(run,key)
    for(const stock of ['x34','x54'] as const){
      if(stock==='x54'&&!['4','5'].includes(routes[key].line??''))continue
      for(const hz of [15,60]){
        try{
          handoff(run,stock,hz)
          links++
          if(['4','5'].includes(routes[key].line??'')){
            street(run,stock,hz)
            doors(run,stock,hz)
            cycles+=5
          }
        }catch(e){throw Error([key,stock,hz,run.uid].join(' '),{cause:e})}
      }
    }
  }
  return {directions:eligible.length,links,cycles}
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))
  console.log(replay(process.argv.slice(2).find(arg=>arg!=='--legacy')??'web/city',process.argv.includes('--legacy')))
