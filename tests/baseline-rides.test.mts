import assert from 'node:assert/strict'
import {test} from 'node:test'
import {fitBridges,section} from '../web/town/bridges/index.js'
import {DutyTable,surfaceRoutes} from '../web/travel/duties.js'
import {routesFrom,type Paths} from '../web/core/route.js'
import {Session,type JourneyInput} from '../web/travel/session.js'
import {Ground} from '../web/town/ground/spatial.js'
import {WorkCars} from '../web/travel/workcars.js'
import {activateReleasedEast} from '../web/stations/metro/admission/contract.js'
import {cityFiles} from '../web/stations/metro/admission/release.js'
import {MetroJourney} from '../web/travel/metro/journey.js'
import {metroService} from '../web/travel/metro/service.js'
import {archivedFiles,westernTracks} from '../web/scene/west-extension.js'
import {createSharing} from '../web/travel/sharing/index.js'
import {metroPrompt,surfacePrompt,type DoorDuty} from '../web/ui/prompt.js'
import {buffer,read,release,skip,TilesOnDemand,Trace} from './fixtures/baseline.mjs'

const appSource='d808e97ba737eedce3c866031d8498053c676ce30ea029ff6f97a90557609bd7'
const fixed=(...values:readonly number[])=>values.map(v=>(Object.is(v,-0)||Math.abs(v)<.005?0:v).toFixed(2)).join(' ')

/** What a careful driver does: keep below the limit, call at every stop and shut the doors after ten seconds. */
class Driver {
  private waited=0
  served=-1
  input(at:{s:number;speed:number;target:number;limit:number;stop:number;docked:boolean;open:boolean;shut:boolean},
    toggle:()=>unknown,dt:number):JourneyInput{
    const standing=at.speed<.02,left=at.target-at.s
    if(standing&&at.docked&&at.stop!==this.served){
      if(!at.open){toggle();this.waited=0}
      this.served=at.stop
      return {brake:.4}
    }
    if(at.open){
      this.waited+=dt
      if(this.waited>10)toggle()
      return {brake:.4}
    }
    if(!at.shut)return {brake:.4}
    // Leave the stop that was served before looking for the next one.
    if(standing&&at.docked)return {power:.8}
    if(at.speed*at.speed>2*.8*Math.max(0,left-.4))return {brake:.75}
    return at.speed<at.limit*.9?{power:.8}:{}
  }
}

const rates=[15,60] as const

/** The city as the surface game sees it. Street traffic has its own tests. */
function surface(name:string){
  const paths=read('paths.rc') as Paths&{bridges:Parameters<typeof fitBridges>[0];routes:Parameters<typeof fitBridges>[1];sharing:unknown}
  paths.bridges=fitBridges(paths.bridges,paths.routes)
  const routes=surfaceRoutes(routesFrom(paths),paths.turns)
  const table=new DutyTable(routes,read('timetable.rc') as ConstructorParameters<typeof DutyTable>[1],paths.turns)
  table.sharing=createSharing(paths.sharing)
  table.works=new WorkCars(table)
  const ground=new Ground(read('city.json') as ConstructorParameters<typeof Ground>[0],paths as ConstructorParameters<typeof Ground>[1],section)
  ground.tiles=new TilesOnDemand(ground.keys)
  const trace=new Trace()

  function ride(name:string,hz:number,play:(g:Session,run:(seconds:number,input?:JourneyInput|(()=>JourneyInput))=>void)=>void){
    const g=new Session(routes,table,ground),duty:DoorDuty={served:false,departing:false},rows:string[]=[]
    play(g,(seconds,input={})=>{
      for(let second=0;second<seconds;second++){
        for(let i=0;i<hz;i++)g.advance(1/hz,typeof input==='function'?input():input)
        const t=g.train,p=g.walker??g.pose
        if(g.walking||g.stop<0||Math.abs(t.speed)>=.1)duty.served=duty.departing=false
        else if(t.open||t.doors>.01)duty.served=true
        const near=g.traffic.filter(c=>Math.abs(c.s-t.s)<2000&&c.key===g.key)
        rows.push([fixed(g.clock),g.mode,g.view,g.key,g.stock,g.stop,fixed(t.s,t.speed,t.doors),fixed(p.x,p.y,p.z,p.bearing??0),
          g.rider?fixed(g.rider.x,g.rider.z,g.rider.bearing):'-',g.traffic.length,near.length,
          fixed(near.reduce((sum,c)=>sum+c.s,0)),surfacePrompt(g,duty)?.label??'-'].join(' | '))
      }
    })
    trace.add(name+' at '+hz+' Hz',rows)
  }
  const drive=(g:Session,hz:number)=>{
    const driver=new Driver()
    return ()=>{
      const t=g.train
      assert.ok('toggleDoors' in t)
      // The served stop is behind the driver, even while the tram still stands at it.
      const stop=t.dockingStop(),next=stop>=0&&stop===driver.served?stop+1:g.route.stops.findIndex(s=>s.s>t.s-1)
      return driver.input({s:t.s,speed:t.speed,target:g.route.stops[next]?.s??g.route.last,limit:g.route.pose(t.s).limit/3.6,
        stop,docked:stop>=0,open:t.open,shut:t.doors===0&&t.interlock===0},()=>t.toggleDoors(),1/hz)
    }
  }

  return {routes,ride,drive,compare:()=>trace.compare(name)}
}

for(const hz of rates){
  test('trams and a commuter train carry their riders as recorded at '+hz+' Hz',{skip},()=>{
    const {routes,ride,compare}=surface('rides-'+hz)
    // Line 12 both ways, a loop line, light rail and a commuter train.
    for(const key of ['12-0','12-1','6-0','15-0',Object.keys(routes).find(k=>routes[k].vehicle==='sm5')!])
      ride('Ride '+key,hz,(g,run)=>{
        g.start({mode:'walk',key,index:1,time:45000})
        run(5,{forward:1,turn:.3})
        run(3)
        g.start({mode:'walk',key,index:1,time:45000})
        assert.ok(g.wait(),key+' wait')
        run(1)
        assert.ok(g.board(),key+' board')
        run(4,{forward:.6})
        run(30)
        g.start({mode:'ride',key,index:1,time:45000})
        run(80)
        run(3,{forward:-.5,turn:.8})
        g.rate=4
        run(60)
        g.rate=1
        for(let i=0;i<240&&!(g.stop>=0&&g.train.doors>.95);i++)run(1)
        assert.ok(g.takeOver(),key+' take over')
        run(2)
        // Commuter platforms belong to the rendered stations, which this test leaves out.
        if(g.route.vehicle==='sm5')return
        assert.ok(g.alight(),key+' step off')
        run(10,{forward:1,run:true})
      })
    compare()
  })
  test('trams drive, stop and turn back as recorded at '+hz+' Hz',{skip},()=>{
    const {routes,ride,drive,compare}=surface('drives-'+hz)
    for(const key of ['12-0','12-1','15-1'])
      ride('Drive '+key,hz,(g,run)=>{
        g.start({mode:'drive',key,index:2,time:45000})
        const autopilot=drive(g,hz)
        run(300,autopilot)
        run(8,{power:1})
        run(8,{emergency:true})
        run(60,autopilot)
      })
    // The last stop, the turn and the first stops of the way back.
    ride('Turn 12-0',hz,(g,run)=>{
      g.start({mode:'drive',key:'12-0',index:routes['12-0'].serviceCount-2,time:45000})
      let autopilot=drive(g,hz),turned=false
      for(let i=0;i<360;i++){
        run(1,autopilot)
        if(turned||!g.atEnd||g.train.open||g.train.doors)continue
        turned=g.turnBack()
        autopilot=drive(g,hz)
      }
      assert.ok(turned,'turned back')
    })
    compare()
  })
}

test('the Metro rides, drives and waits as recorded',{skip},async()=>{
  const {regional:terrain}=await cityFiles(release!,appSource,buffer)
  assert.ok(terrain)
  const metro=await activateReleasedEast(await archivedFiles(terrain.checked))
  Object.assign(metro,await westernTracks(metro,await terrain.checked('matinkyla.json'),await terrain.checked('kivenlahti.json')))
  const service=metroService(metro),trace=new Trace()

  function ride(name:string,hz:number,play:(j:MetroJourney,run:(seconds:number,input?:JourneyInput|(()=>JourneyInput),rate?:number)=>void)=>void){
    const j=new MetroJourney(service,[]),duty:DoorDuty={served:false,departing:false},rows:string[]=[]
    play(j,(seconds,input={},rate=1)=>{
      for(let second=0;second<seconds;second++){
        for(let i=0;i<hz;i++)j.advance(1/hz,typeof input==='function'?input():input,rate)
        const t=j.train,p=j.person
        if(t?.stop===undefined)duty.served=duty.departing=false
        else if(j.doorOpen||t.doors>.01)duty.served=true
        const others=([0,1] as const).flatMap(d=>j.frames(d))
        rows.push([fixed(j.clock),j.mode,j.direction,j.station.id,t?.run.trip.line??'-',t?.stop??'-',t?fixed(t.s,t.speed,t.doors):'-',
          fixed(p.x,p.y,p.z,p.bearing),j.rider?fixed(j.rider.x,j.rider.z,j.rider.bearing):'-',others.length,
          fixed(others.reduce((sum,f)=>sum+f.s,0)),metroPrompt(j,duty)?.label??'-'].join(' | '))
      }
    })
    trace.add(name+' at '+hz+' Hz',rows)
  }
  for(const hz of rates)for(const direction of [0,1] as const){
    ride('Ride direction '+direction,hz,(j,run)=>{
      j.start({mode:'walk',direction,index:2,time:45000})
      run(5,{forward:1,turn:.4})
      j.start({mode:'ride',direction,index:2,time:45000})
      run(4,{forward:.5,turn:.3})
      run(180)
      run(150,{},4)
      for(let i=0;i<240&&!(j.train?.stop!==undefined&&j.train.doors>.95);i++)run(1)
      assert.ok(j.alight(0,-.12,true),'step off')
      run(20)
    })
    ride('Drive direction '+direction,hz,(j,run)=>{
      j.start({mode:'drive',direction,index:5,time:45000})
      const driver=new Driver()
      const autopilot=()=>{
        const f=j.train!
        return driver.input({s:f.s,speed:f.speed,target:j.route.stops[f.stop===undefined?f.next:Math.min(f.stop+1,f.run.last)].s,
          limit:j.route.limit(f.s),stop:f.stop??-1,docked:f.stop!==undefined,open:j.doorOpen,shut:f.doors===0},()=>j.toggleDoors(),1/hz)
      }
      run(360,autopilot)
      run(8,{power:1})
      run(8,{emergency:true})
      run(60,autopilot)
    })
  }
  trace.compare('rides-metro')
})
