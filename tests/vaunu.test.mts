import {shortPlatforms,supportsX54,x34Number,valmetNumber} from '../web/vehicles/stock.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {readRC} from '../qa/ajot.mjs'
import {Route,routesFrom} from '../web/core/route.js'
import {record} from '../web/core/rc.js'
import {bridgeFittings} from '../qa/waychecks/paths.mjs'
import {Cab} from '../web/travel/drive.js'
import {DutyTable,dutyRoutes} from '../web/travel/duties.js'
import {Session,isSessionSave} from '../web/travel/session.js'
import {supportsValmet} from '../web/vehicles/stock.js'
import {Ground,hydrate,cellKey} from '../web/town/ground/spatial.js'
import {fitBridges,section} from '../web/town/bridges/index.js'
import {createSharing} from '../web/travel/sharing/index.js'
import {valmetSections,boardingPoints} from '../web/vehicles/valmet/spec.js'
import {rideOptions} from '../web/ui/trip/catalogue.js'
import {valmet as V} from '../web/vehicles/valmet/interior.js'

const keys=['13-0','13-1']
test('line 13 requires right platforms and a forward loop at each end',()=>{
  const routes=Object.fromEntries(keys.map(key=>[key,new Route(key,{line:'13',length:10,first:0,last:10,
    points:[[0,0,0],[0,0,-10]],speed:[12,12],stops:[{side:1,s:0},{side:1,s:10}]})]))
  const turns=Object.fromEntries(keys.map((key,i)=>[key,{to:keys[1-i],reverse:false}]))
  assert.ok(keys.every(k=>supportsValmet(k,routes,turns)))
  assert.equal(supportsValmet('12-0',routes,turns),false)
  assert.equal(supportsValmet('13-0',routes),false)
  turns['13-1'].reverse=true
  assert.ok(keys.every(k=>!supportsValmet(k,routes,turns)))
  turns['13-1'].reverse=false
  routes['13-0'].stops[0].side=-1
  assert.ok(keys.every(k=>!supportsValmet(k,routes,turns)))
})

const dir=fileURLToPath(new URL('../web/city/',import.meta.url))
const paths=existsSync(dir+'paths.rc')&&readRC(dir,'paths')
if(record(paths)&&record(paths.routes)&&paths.routes['13-1']){
  const raw=routesFrom(paths)
  paths.bridges=fitBridges(bridgeFittings(paths.bridges),raw)
  const routes=dutyRoutes(raw,paths.turns)
  const table=new DutyTable(routes,readRC(dir,'timetable'),paths.turns)
  table.sharing=createSharing(paths.sharing)
  const ground=new Ground(JSON.parse(readFileSync(dir+'city.json','utf8')),paths,section)
  const game=()=>new Session(routes,table,ground)
  function save(g:Session){
    const copy:unknown=JSON.parse(JSON.stringify(g.save()))
    assert.ok(isSessionSave(copy,routes),g.mode)
    return copy
  }
  function restore(g:Session){
    const h=game()
    h.start(save(g))
    assert.equal(h.mode,g.mode)
    assert.equal(h.stock,g.stock)
    assert.equal(h.number,g.number)
    assert.equal(h.seat,g.seat)
    return h
  }
  if(supportsX54('4-0',routes)){
    test('road traffic replaces the selected duty exactly once and keeps parked bodies',()=>{
      const g=game()
      type Fleet=Parameters<NonNullable<Session['roads']>['advance']>[1]
      let fleet:Fleet=[]
      const seen=new Set<string>()
      g.roads={room:()=>Infinity,advance(_dt,trams){fleet=trams}}
      for(const stock of ['x54','valmet','x34','sparakoff'] as const){
        g.start({mode:'ride',key:'4-0',stock,index:1,time:36200})
        const id=g.controlled
        assert.ok(id)
        g.advance(1/60)
        assert.deepEqual(fleet.filter(t=>t.uid===id).map(t=>t.stock),[stock])
        for(const t of g.traffic){
          if(t.uid===id)continue
          const physical:Fleet[number]|undefined=fleet.find(car=>car.uid===t.uid)
          assert.ok(physical)
          assert.equal(physical.stock??'x54',t.stock??'x54')
          seen.add(t.stock??'default')
        }
        const saved=save(g)
        g.start(saved)
        assert.deepEqual(fleet.filter(t=>t.uid===id).map(t=>t.stock),[stock])
      }
      assert.ok(seen.has('default'))
      g.start({mode:'drive',key:'13-0',stock:'valmet',index:1,time:51420})
      assert.ok(g.train instanceof Cab)
      g.train.toggleDoors()
      for(let i=0;i<30;i++)g.advance(1/15)
      assert.ok(g.alight())
      g.start(save(g))
      assert.deepEqual(fleet.filter(t=>t.uid==='own').map(t=>[t.stock,t.parked]),[['valmet',true]])
      assert.ok(g.board())
      g.advance(1/60)
      assert.deepEqual(fleet.filter(t=>t.uid==='own').map(t=>[t.stock,t.parked]),[['valmet',undefined]])
    })
  }
  const services=routes['11-0']?[...keys,'11-0','11-1']:keys
  for(const key of ['4-0','4-1','5-0','5-1']){
    if(!supportsX54(key,routes))continue
    test(key+' • compact-line X54 keeps its selected fleet number on boarding and resume',()=>{
      const options={key,stock:'x54' as const,number:641,mode:'ride' as const,index:1,time:36200}
      const g=game()
      g.start(options)
      assert.equal(g.number,641)
      assert.equal(restore(g).number,641)
      assert.ok(!isSessionSave({...save(g),number:441},routes))
    })
  }
  if(supportsX54('5-0',routes)){
    test('a live map transfer to an X54 retains the number printed on the car',()=>{
      const g=game()
      g.start({mode:'ride',stock:'x34',key:'5-0',index:0,time:36172})
      const entry=g.traffic.find(t=>!t.parked&&t.stock==='x54'&&t.number!==638&&t.key==='4-0')
      assert.ok(entry&&!entry.parked)
      const options=rideOptions(g,{entry})
      assert.ok(options)
      g.start(options)
      assert.equal(g.number,entry.number)
      assert.equal(restore(g).number,entry.number)
    })
  }
  for(const key of services){
    const route=routes[key], opts={key,stock:'valmet' as const,number:77,index:1,time:51420}
    test(key+' • all five thresholds at every actual platform, including connector and departure berths',()=>{
      for(const [index,stop] of route.stops.entries()){
        const t={stop:index,s:stop.s,doors:1,doorSide:stop.side,speed:0}
        const doors=V.portals(route,t),targets=boardingPoints(valmetSections(route,t.s))
        assert.equal(doors.length,5)
        for(const [i,d] of doors.entries()){
          const p=d.point(2.1),cell=cellKey(p.x,p.z)
          if(!ground.tiles.has(cell))ground.tiles.set(cell,hydrate(readRC(dir,'tiles/'+cell)))
          const floor=ground.surface(p.x,p.z,d.y+d.sill)
          const label=stop.code+' door '+(i+1)
          assert.equal(floor.kind,'platform',label)
          assert.ok(!floor.blocked,label)
          const a=V.entrance(route,t,{...p,y:floor.y})
          assert.ok(a,label)
          assert.equal(a.d.z,d.z,label)
          const e=V.landing(route,t,ground,d.z)
          assert.ok(e&&Math.abs(d.project(e).along-d.entryOffset)<.001,label)
          const crowd=d.project(targets[i])
          assert.ok(Math.abs(crowd.along)<d.width/2-.17,label)
          assert.ok(Math.abs(crowd.out-1.35)<.001,label)
          assert.ok(Math.abs(targets[i].height(1.2)-targets[i].y-(i===2?0:.55))<.001,label)
        }
      }
    })
    test(key+' • guarded drive and ride selection, save bounds and clearing stock',()=>{
      const g=game()
      for(const mode of ['drive','ride'] as const){
        g.start({...opts,mode,seat:67,number:638})
        assert.equal(g.stock,'valmet')
        assert.equal(g.number,109)
        assert.ok(g.seat<49)
        const valid=save(g)
        for(const extra of [{number:638},{seat:49},{stock:'other'},{assignment:{uid:'',offset:0}}]){
          assert.ok(!isSessionSave({...valid,...extra},routes))
        }
        if(mode==='drive')assert.ok(!isSessionSave({...valid,manual:{...valid.manual,flip:true}},routes))
        g.start({...opts,key:'12-'+key.slice(-1),mode})
        assert.equal(g.stock,'x54')
        assert.ok(g.number>=638)
        assert.equal(save(g).stock,undefined)
        g.start({key,mode,time:opts.time})
        assert.equal(g.stock,'x54')
        assert.equal(g.interior.seats.length,68)
      }
    })
    test(key+' • waiting for a later duty and boarding it clears the assignment',()=>{
      const g=game()
      g.start({...opts,mode:'ride',view:'aisle'})
      const uid=g.controlled
      g.rider=V.aisle(0,Math.PI/2)
      assert.ok(g.alight())
      assert.equal(g.boardable()?.uid,uid)
      assert.equal(isSessionSave({...save(g),assignment:{uid:'',offset:0}},routes),false)
      g.clock+=3
      assert.ok(g.wait())
      const next=g.boardable()
      assert.ok(next&&next.uid!==uid)
      const short=shortPlatforms(routes[next.key].line)
      const expected=next.stock??'x54'
      if(short)assert.ok(expected==='valmet'||expected==='x34'||expected==='x54'&&supportsX54(next.key,routes))
      else assert.equal(expected,'x54')
      assert.ok(g.board())
      assert.equal(g.stock,expected)
      assert.equal(g.interior.seats.length,expected==='x34'?74:expected==='valmet'?49:68)
      assert.equal(save(g).assignment,undefined)
    })
    test(key+' • power limit follows rated watts per kg and survives a save',()=>{
      const traces=(['x54','valmet'] as const).map(stock=>{
        const g=game()
        g.start({...opts,mode:'drive',stock})
        // The Valmet gets going sooner. Its weaker motors show once the power is what limits both.
        for(let i=0;i<60*20;i++)g.advance(1/60,{power:1})
        const copy=restore(g)
        for(let i=0;i<60;i++){
          g.advance(1/60,{power:1})
          copy.advance(1/60,{power:1})
        }
        assert.ok(Math.abs(g.train.speed-copy.train.speed)<1e-8)
        return g.train.speed
      })
      assert.ok(traces[1]>9&&traces[1]<traces[0])
    })
    for(const hz of [15,60]){
      test(key+' • '+hz+' Hz park, restore, drive, reverse and forward loop',()=>{
        let g=game()
        g.start({...opts,mode:'drive'})
        assert.ok(g.train instanceof Cab)
        assert.equal(g.train.toggleDoors(),'opening')
        for(let i=0;i<hz*2;i++)g.advance(1/hz,{power:1})
        assert.equal(g.train.speed,0)
        assert.ok(g.alight())
        g=restore(g)
        assert.ok(g.boardable()?.parked)
        assert.equal(g.boardable()?.stock,'valmet')
        assert.ok(g.board())
        assert.equal(g.mode,'drive')
        assert.ok(g.train instanceof Cab)
        assert.equal(g.train.toggleDoors(),'closing')
        for(let i=0;i<hz*3;i++)g.advance(1/hz)
        assert.ok(g.train.reverse())
        g=restore(g)
        assert.ok(g.train instanceof Cab)
        assert.equal(g.train.direction,-1)
        assert.ok(g.train.reverse())
        for(let i=0;i<hz*4;i++)g.advance(1/hz,{power:1})
        assert.ok(g.train.speed>2)
        assert.equal(g.train.toggleDoors(),'moving')
        g.start({...opts,mode:'drive',s:route.last-1.1})
        const before=valmetSections(route,g.train.s)
        assert.ok(g.turnBack())
        assert.equal(g.stock,'valmet')
        assert.ok(!g.train.flip)
        const after=valmetSections(g.route,g.train.s)
        for(const [i,p] of after.entries())assert.ok(Math.hypot(p.x-before[i].x,p.z-before[i].z)<.001)
      })
      test(key+' • '+hz+' Hz reboard the assigned duty, walk to cab, save, take over',()=>{
        let g=game()
        g.start({...opts,mode:'ride',view:'aisle'})
        const id=g.controlled
        assert.equal(g.train.stop,1)
        for(const d of V.doors){
          g.rider=V.aisle(d.z,Math.PI/2)
          assert.ok(g.alight())
          g=restore(g)
          const entry=g.boardable()
          assert.ok(entry&&!entry.parked)
          assert.equal(entry.uid,id)
          assert.equal(entry.stock,'valmet')
          assert.equal(entry.number,77)
          for(const t of g.traffic){
            if(t.uid===id)continue
            assert.ok(!t.parked)
            const short=shortPlatforms(routes[t.key].line)
            if(short&&t.run.restaurant&&!t.flip){
              assert.equal(t.stock,'sparakoff')
              assert.equal(t.number,175)
            }else if(!short)assert.equal(t.stock,undefined)
            else if(t.stock==='x34')assert.ok(t.number!==undefined&&x34Number(t.number))
            else if(t.stock==='valmet')assert.ok(t.number!==undefined&&valmetNumber(t.number))
            else {
              assert.equal(t.stock,'x54')
              assert.ok(supportsX54(t.key,routes))
            }
          }
          const selected=rideOptions(g,{entry})
          assert.ok(selected)
          assert.equal(selected.stock,'valmet')
          assert.equal(selected.number,77)
          assert.ok(g.board())
          assert.equal(g.controlled,id)
          assert.ok(g.rider)
          assert.equal(V.beside(g.rider)?.z,d.z)
        }
        g.rider=V.aisle(.1,Math.PI/2)
        for(let i=0;i<hz&&g.standing;i++)g.advance(1/hz,{forward:1})
        assert.ok(g.walking)
        assert.ok(g.walker)
        g.walker.bearing+=Math.PI
        for(let i=0;i<hz&&g.walking;i++)g.advance(1/hz,{forward:1})
        assert.ok(g.standing)
        g.rider=V.aisle(0)
        for(let i=0;i<3*hz;i++)g.advance(1/hz,{forward:1,run:true})
        assert.equal(g.interaction(),'take')
        g=restore(g)
        assert.ok(g.takeOver())
        assert.equal(g.displaced,id)
        assert.equal(g.stock,'valmet')
        assert.equal(g.number,77)
        assert.equal(g.view,'cab')
      })
      test(key+' • '+hz+' Hz scheduled crossing of the forward loop preserves seat, number and duty',()=>{
        const run=table.runs[key][0].find(r=>r.next&&r.start>42000)
        assert.ok(run?.next)
        const next=run.next
        let g=game()
        g.start({...opts,mode:'ride',time:run.arrive[run.arrive.length-1]-1,rideId:run.uid,offset:0})
        const seat=g.seat
        for(let i=0;i<4*hz;i++)g.advance(1/hz)
        assert.equal(g.key,next.key)
        assert.equal(g.controlled,run.vehicle)
        assert.equal(g.stock,'valmet')
        assert.equal(g.seat,seat)
        assert.equal(g.number,77)
        assert.equal(g.train.flip,false)
        g=restore(g)
        assert.equal(g.controlled,run.vehicle)
        assert.equal(g.ride?.run,next)
      })
    }
  }
}
