import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {test} from 'node:test'
import {readMetro} from '../web/travel/metro/data.js'
import {metroService,week} from '../web/travel/metro/service.js'
import {MetroJourney,berthTolerance} from '../web/travel/metro/journey.js'
import {stationFrame} from '../web/stations/parts/platforms/frame.js'
import {M300_LENGTH} from '../web/vehicles/m300/index.js'
import {alight,board,settle,standAtDoor,takeOver} from './fixtures/metro-doors.mjs'
const file=process.env.METRO_FILE??'.local/metro/metro.rc'
const source=()=>metroService(readMetro(JSON.parse(gunzipSync(readFileSync(file)).toString())))
const packed={skip:!existsSync(file)}

test('step off, reboard the same M300, and finish on foot at either edge of the section',packed,()=>{
  const service=source()
  for(const direction of [0,1] as const)for(const hz of [15,60]){
    const j=new MetroJourney(service,[])
    j.start({direction,index:0,mode:'ride',time:43200})
    const trip=j.train!.run.id
    assert.equal(j.train!.doors,1)
    assert.equal(alight(j),true)
    assert.equal(j.mode,'walk')
    assert.ok(standAtDoor(j))
    assert.equal(board(j),true)
    assert.equal(j.train!.run.id,trip)
    const calls=new Set<number>()
    const duration=j.train!.run.calls.at(-1)!.depart-j.train!.run.calls[0].depart+10
    for(let i=0;i<duration*hz&&!j.walking;i++){
      j.advance(1/hz,{})
      const f=j.train
      if(!f)break
      if(f.speed>0)assert.equal(alight(j),false)
      if(f.doors===1)calls.add(f.stop!)
    }
    assert.deepEqual([...calls],[...j.route.stops.keys()])
    assert.ok(alight(j))
    assert.equal(j.station.id,service.routes[direction].stations.at(-1)!.id)
    assert.equal(board(j),false)
    j.wait()
    assert.equal(j.direction,1-direction)
    assert.ok(standAtDoor(j))
    assert.equal(board(j),true)
    assert.notEqual(j.train!.run.id,trip)
  }
})

test('all station landing points and door positions meet the walkable platform at both frame rates',packed,()=>{
  const service=source()
  for(const [index,station] of service.stations.entries())for(const entrance of station.entrances){
    for(const hz of [15,60]){
      const j=new MetroJourney(service,[])
      j.start({mode:'walk',direction:0,index,time:week-1,entrance:entrance.id})
      assert.equal(j.station.id,station.id)
      j.wait()
      assert.equal(j.train,undefined)
      assert.ok(j.clock>=week)
      assert.ok(standAtDoor(j))
      for(let i=0;i<5*hz;i++)j.advance(1/hz,{forward:1,run:true})
      const platform=stationFrame(j.station)
      const [x,,z]=platform.local([j.person.x,j.person.y,j.person.z])
      assert.ok(x>=.4&&x<=platform.length-.4)
      assert.ok(Math.abs(z)<platform.half(x)-.29)
    }
  }
})

test('manual M300 obeys doors and safe stops, including delayed departures and a following train',packed,()=>{
  const service=source()
  for(const direction of [0,1] as const)for(const hz of [15,60]){
    const j=new MetroJourney(service,[])
    j.start({mode:'drive',index:0,time:43000,direction})
    const origin=j.train!.s
    for(let n=0;n<200*hz;n++){
      j.advance(1/hz,{power:1})
      if(n%hz===0)for(const f of j.frames(direction))if(f.run.id!==j.train!.run.id)
        assert.ok(Math.abs(f.s-j.train!.s)>=M300_LENGTH)
    }
    assert.equal(j.train!.s,origin)
    for(let stop=1;stop<j.route.stops.length;stop++){
      assert.ok(j.toggleDoors())
      const before=j.train!.s,wait=j.seconds(j.train!,stop-1)
      for(let n=0;n<Math.floor(wait*hz)-1;n++){
        j.advance(1/hz,{power:1})
        assert.equal(j.train!.s,before)
        assert.equal(j.train!.speed,0)
      }
      let max=0
      const targetS=j.route.stops[stop].s
      const scheduled=j.train!.run.calls[stop].arrive-j.train!.run.calls[stop-1].depart
      for(let n=0;n<Math.max(120,scheduled+15)*hz;n++){
        const f=j.train!
        const rem=targetS-f.s
        const braking=stop<j.route.stops.length-1&&rem<=f.speed*f.speed/(2*1.1)+4
        j.advance(1/hz,braking?{brake:1}:{power:1})
        if(f.stop===stop)break
        if(f.speed>0){
          assert.equal(j.toggleDoors(),false)
          assert.equal(f.doors,0)
          max=Math.max(max,f.speed)
        }
        assert.ok(f.speed<=j.route.limit(f.s)+.01)
      }
      assert.ok(Math.abs(j.train!.s-j.route.stops[stop].s)<=12)
      assert.ok(max>13)
      assert.equal(j.train!.speed,0)
      assert.ok(j.toggleDoors())
      for(let n=0;n<3*hz;n++)j.advance(1/hz,{})
      assert.equal(j.train!.doors,1)
    }
    assert.equal(alight(j),true)
    assert.equal(j.station.id,j.route.stations.at(-1)!.id)
  }
})

test('a driver arriving early can alight and ride the very same train without rolling back',packed,()=>{
  const service=source()
  for(const direction of [0,1] as const)for(const hz of [15,60]){
    const j=new MetroJourney(service,[]),run=service.routes[direction].runs[0]
    j.start({direction,index:0,time:run.calls[0].arrive,mode:'drive'})
    assert.ok(j.toggleDoors())
    const stop1=j.route.stops[1].s
    for(let n=0;n<150*hz&&j.train!.stop!==1;n++){
      const f=j.train!
      const braking=stop1-f.s<=f.speed*f.speed/(2*1.1)+4
      j.advance(1/hz,braking?{brake:1}:{power:1})
    }
    assert.equal(j.train!.stop,1)
    assert.ok(j.toggleDoors())
    j.advance(2,{})
    const s=j.train!.s
    assert.ok(alight(j))
    const same=j.frames(direction).filter(f=>f.run===run)
    assert.equal(same.length,1)
    assert.equal(same[0].s,s)
    assert.equal(same[0].doors,1)
    assert.ok(board(j))
    assert.equal(j.train!.run,run)
    j.advance(2,{})
    assert.equal(j.train!.s,s)
    assert.equal(j.train!.doors,1)
    const until=j.seconds(j.train!,1)
    j.advance(until+1,{})
    assert.ok(j.train!.s>s)
    assert.equal(j.train!.doors,0)
  }
})

test('finishing a late shift keeps other moving trains in place through handover',packed,()=>{
  const service=source()
  for(const direction of [0,1] as const){
    const j=new MetroJourney(service,[]),route=service.routes[direction]
    const run=route.runs.find(r=>route.at(r.calls[0].arrive+300).some(t=>t.run.order<r.order&&t.speed>0))??
      route.runs.find(r=>route.at(r.calls[0].depart).some(t=>t.run!==r&&t.speed>0))??
      route.runs.find(r=>route.at(r.calls[0].depart).some(t=>t.run!==r))
    assert.ok(run)
    j.start({direction,index:0,time:run.calls[0].arrive,mode:'drive'})
    j.advance(300,{})
    const before=j.frames(direction)
    assert.ok(j.alight())
    assert.ok(before.length>1)
    for(const f of before){
      const current=j.frames(direction).find(t=>f.run===t.run)
      assert.equal(current?.s,f.s)
    }
    assert.ok(settle(j))
    assert.ok(board(j))
    j.advance(2,{})
    assert.equal(j.train!.doors,1)
    j.advance(5,{})
    assert.ok(j.train!.speed>0)
  }
})

function closestPair(r:ReturnType<typeof source>['routes'][number],index:number){
  const headway=(i:number)=>r.runs[i+1].calls[index].depart-r.runs[i].calls[index].depart
  return r.runs.slice(1,-1).reduce((a,b)=>headway(b.order)<headway(a.order)?b:a)
}

test('releasing the same cab repeatedly keeps the next train outside the occupied platform',packed,()=>{
  const service=source()
  for(const direction of [0,1] as const)for(const hz of [15,60]){
    const j=new MetroJourney(service,[]),r=service.routes[direction],index=1
    const run=closestPair(r,index)
    j.start({direction,index,time:run.calls[index].arrive,mode:'drive'})
    j.advance(8,{})
    const clear=()=>{
      const rows=j.frames(direction).sort((a,b)=>a.s-b.s)
      for(let i=1;i<rows.length;i++)
        assert.ok(rows[i].s-rows[i-1].s>=M300_LENGTH,'train on the occupied platform')
    }
    for(let k=0;k<52;k++){
      assert.ok(alight(j))
      clear()
      assert.ok(board(j))
      assert.equal(j.train!.run,run)
      assert.ok(takeOver(j))
      for(let n=0;n<6*hz;n++){j.advance(1/hz,{});clear()}
    }
    assert.ok(alight(j))
    const following=r.runs[r.runs.indexOf(run)+1]
    let served=false
    for(let n=0;n<240*hz;n++){
      j.advance(1/hz,{})
      clear()
      if(j.frames(direction).some(f=>f.run===following&&f.stop===index&&f.doors===1)){served=true;break}
    }
    assert.ok(served,'queued service never reached the released platform')
  }
})

test('a late driver restarting cannot move any other train faster than its speed limit',packed,()=>{
  const service=source()
  for(const direction of [0,1] as const){
    const j=new MetroJourney(service,[]),r=service.routes[direction]
    for(let index=0;index<r.stops.length-1;index++){
      j.start({direction,index,mode:'drive',time:43200})
      j.advance(300,{})
      assert.ok(j.toggleDoors())
      let prev=j.frames(direction)
      for(let n=0;n<120*60;n++){
        j.advance(1/60,{power:1})
        const frames=j.frames(direction)
        for(const f of frames){
          if(f===j.train)continue
          const p=prev.find(p=>p.run===f.run)
          if(!p)continue
          const v=(f.s-p.s)*60
          assert.ok(v>=-1e-6&&v<=r.limit(p.s)+.03,'background train velocity '+v)
          assert.ok(Math.abs(v-f.speed)<.03,'reported '+f.speed+' but moved at '+v)
        }
        prev=frames
        if(j.train!.stop===index+1)break
      }
    }
  }
})

test('a late driver holds following services at stations without delaying the trains ahead',packed,()=>{
  const service=source()
  for(const direction of [0,1] as const){
    const j=new MetroJourney(service,[]),r=service.routes[direction],index=1
    const run=closestPair(r,index)
    j.start({direction,index,time:run.calls[index].arrive,mode:'drive'})
    const following=r.runs[run.order+1]
    let waiting=false
    for(let i=0;i<600;i++){
      j.advance(1,{})
      const rows=j.frames(direction)
      for(const leading of r.at(j.clock)){
        if(leading.run.order>=run.order)continue
        const frame=rows.find(f=>f.run===leading.run)
        assert.equal(frame?.s,leading.s)
        assert.equal(frame?.speed,leading.speed)
      }
      const next=rows.find(f=>f.run===following)
      if(!next)continue
      assert.ok(next.s<=r.stops[0].s+.001)
      if(next.stop===0&&next.doors>.95)waiting=true
    }
    assert.ok(waiting,'the next service never opened its doors at the preceding platform')
    assert.ok(alight(j))
    const departure=r.next(0,j.clock,j.changes)
    assert.equal(departure.run,following)
    assert.ok(departure.depart>=j.clock+6-1e-6)
    let arrived=false
    for(let n=0;n<12*60;n++){
      j.advance(1,{})
      const rows=j.frames(direction).sort((a,b)=>a.s-b.s)
      for(let k=1;k<rows.length;k++)
        assert.ok(rows[k].s-rows[k-1].s>=M300_LENGTH,'waiting train entered an occupied block')
      if(rows.some(f=>f.run===following&&f.stop===index&&f.doors===1))arrived=true
    }
    assert.ok(arrived)
  }
})

test('the chosen M1 or M2 serves every departure platform even across the week boundary',packed,()=>{
  const service=source()
  for(const mode of ['drive','ride'] as const)for(const direction of [0,1] as const){
    const j=new MetroJourney(service,[])
    for(const line of ['M1','M2'] as const)for(const time of [43200,week-1])
      for(let index=0;index<service.stations.length-1;index++){
        j.start({mode,direction,index,time,line})
        assert.equal(j.train?.run.trip.line,line)
        assert.equal(j.train?.stop,index)
        assert.ok(j.clock+8>=time&&j.clock<time+86400)
      }
  }
})

test('handing over at either edge of a platform keeps doors and motion aligned until the next stop',packed,()=>{
  const service=source()
  for(const direction of [0,1] as const)for(const end of [-1,1]){
    const j=new MetroJourney(service,[]),r=service.routes[direction]
    for(let i=0;i<r.stops.length-1;i++){
      const leg=(run:typeof r.runs[number])=>run.calls[i+1].arrive-run.calls[i].depart
      const fastest=r.runs.reduce((a,b)=>leg(a)<leg(b)?a:b)
      j.start({mode:'drive',direction,index:i,time:fastest.calls[i].arrive})
      // Both endpoints of the manual door window, even on the shortest slot.
      const parked=j.train!.s+=end*berthTolerance(r.stations[i],direction,j.stockFor(j.train!))
      assert.ok(alight(j))
      assert.ok(standAtDoor(j))
      assert.ok(j.wait(direction))
      assert.ok(board(j))
      assert.equal(j.train!.run,fastest)
      assert.equal(j.train!.s,parked)
      for(let n=0;n<(leg(fastest)+16)*60&&j.train!.stop!==i+1;n++){
        const {speed,s}=j.train!
        j.advance(1/60,{})
        const f=j.train!
        assert.ok(f.s>=s&&Math.abs(f.s-s-(speed+f.speed)/120)<.0001)
        assert.ok(f.speed<=r.limit(f.s)+.001&&Math.abs(f.speed-speed)*60<=1.201)
        if(f.speed>0)assert.equal(f.doors,0)
      }
      assert.equal(j.train!.stop,i+1)
      assert.equal(j.train!.s,r.stops[i+1].s)
      j.advance(2,{})
      assert.equal(j.train!.doors,1)
    }
  }
})

test('Continue keeps the delayed rider and surrounding services in place after a cab handover',packed,()=>{
  const service=source(),reloaded=source()
  const frames=(j:MetroJourney)=>[...j.frames(0),...j.frames(1)].map(({run,...f})=>({id:run.id,...f}))
  for(const direction of [0,1] as const){
    const j=new MetroJourney(service,[]),copy=new MetroJourney(reloaded,[])
    j.start({mode:'drive',direction,index:Math.min(2,service.stations.length-2),time:43200})
    j.advance(270,{})
    const resume=()=>{
      const save=JSON.parse(JSON.stringify(j.save()))
      assert.ok(save.holds.length>1&&JSON.stringify(save).length<8192)
      assert.ok(copy.restore(save))
      assert.deepEqual(frames(copy),frames(j))
      assert.deepEqual(copy.save(),save)
      for(const holds of [[save.holds[0],save.holds[0]],[{...save.holds[0],runId:'missing'}],
        [{...save.holds[0],shifts:[0,-1]}],[{...save.holds[0],parked:1e6,arrived:0}]]){
        assert.equal(copy.restore({...save,holds}),false)
        assert.deepEqual(copy.save(),save)
      }
    }
    resume()
    assert.ok(alight(j))
    resume()
    assert.ok(board(j))
    resume()
    const parked=j.train!.s
    copy.advance(1/60,{})
    j.advance(1/60,{})
    assert.equal(copy.train!.s,parked)
    assert.deepEqual(frames(copy),frames(j))
    for(let second=0;second<200;second++){
      copy.advance(1,{})
      j.advance(1,{})
      assert.deepEqual(frames(copy),frames(j))
    }
    assert.ok(copy.train!.s>parked)
    resume()
    for(let second=0;second<900&&!(j.train!.stop===j.train!.run.last&&j.canAlight());second++)j.advance(1,{})
    j.advance(120,{})
    assert.equal(j.train!.doors,1,'a passenger who stays aboard can still leave at the terminus')
    assert.ok(alight(j))
    j.advance(7200,{})
    assert.equal(j.save()?.holds,undefined)
  }
})

test('a passenger who never gets off is walked to the platform and the trains behind recover',packed,()=>{
  const service=source()
  for(const direction of [0,1] as const)for(const hz of [15,60])for(const z of [0,-31.7,17.3]){
    let j=new MetroJourney(service,[])
    j.start({mode:'ride',direction,index:service.routes[direction].stations.length-2,time:43200})
    assert.ok(alight(j)&&board(j))
    settle(j)
    const run=j.train!.run
    while(j.train!.stop!==run.last||!j.canAlight())j.advance(1,{})
    j.advance(100,{})
    Object.assign(j.rider!,{x:0,z})
    const saved=JSON.parse(JSON.stringify(j.save()))
    j=new MetroJourney(service,[])
    assert.ok(j.restore(saved))
    assert.equal(j.canAlight(),false,'out of reach of the doors')
    for(let i=0;i<120*hz&&!j.walking;i++){
      assert.equal(j.train!.doors,1)
      j.advance(1/hz,{})
    }
    assert.equal(j.mode,'walk')
    assert.equal(j.station.id,service.routes[direction].stations.at(-1)!.id)
    assert.ok(j.nativePlatformFoot(direction,run.last,[j.person.x,j.person.y,j.person.z]))
    j.advance(1800,{})
    assert.equal(j.save()?.holds,undefined,'the trains behind are back on time')
  }
})

test('missing every intermediate call cannot drive an M300 through the preceding train',packed,()=>{
  const service=source()
  for(const direction of [0,1] as const)for(const hz of [15,60])for(const line of ['M1','M2'] as const){
    const j=new MetroJourney(service,[])
    j.start({mode:'drive',direction,index:0,time:43200,line})
    assert.ok(j.toggleDoors())
    const last=j.route.stops.length-1,previous=j.route.runs[j.train!.run.order-1]
    let min=Infinity
    for(let n=0;n<1600*hz&&j.train!.stop!==last;n++){
      const before=j.train!.s
      j.advance(1/hz,{power:1})
      const f=j.train!
      assert.ok(f.stop===undefined||f.stop===0||f.stop===last,'must still brake manually for calls')
      assert.ok(f.s>=before)
      if(f.speed>0)assert.equal(f.doors,0)
      for(const row of j.frames(direction)){
        if(row===f)continue
        const gap=row.s-f.s
        assert.ok(Math.abs(gap)>=M300_LENGTH,'train overlap')
        if(row.run===previous)min=Math.min(min,gap)
      }
    }
    assert.ok(min>=M300_LENGTH+3-1e-6)
    assert.equal(j.train!.stop,last)
  }
})

test('a stopped leader protects its rear across takeover and Continue, then releases the follower',packed,()=>{
  const service=source()
  for(const direction of [0,1] as const)for(const hz of [15,60]){
    let j=new MetroJourney(service,[])
    j.start({mode:'ride',direction,index:0,time:43200,line:'M2'})
    for(let n=0;n<3;n++)assert.ok(takeOver(j)&&alight(j)&&board(j))
    assert.ok(takeOver(j))
    const route=j.route,leader=route.runs[j.train!.run.order-1]
    const parked=route.stops[1].s,delay=j.clock+260-leader.calls[1].depart
    assert.ok(delay>0)
    // Inject a long hold on the next platform after the player took the cab.
    j.changes.set(leader,{offset:0,arrived:1,parked,
      shifts:[0,0,...route.stops.slice(1).map(()=>delay)]})
    assert.ok(j.toggleDoors())
    let stopped=false
    for(let n=0;n<290*hz;n++){
      const before=j.train!.speed
      j.advance(1/hz,{power:1})
      const f=j.train!,ahead=j.frames(direction).find(t=>t.run===leader)!
      assert.ok(ahead.s-f.s>=M300_LENGTH+3-1e-6)
      assert.ok((before-f.speed)*hz<=1.121)
      if(stopped||f.stop!==undefined||f.speed!==0)continue
      stopped=true
      assert.equal(j.toggleDoors(),false)
      const copy=new MetroJourney(service,[])
      assert.ok(copy.restore(JSON.parse(JSON.stringify(j.save()))))
      assert.equal(copy.train!.s,f.s)
      assert.equal(copy.frames(direction).find(t=>t.run===leader)!.s,parked)
      j=copy
    }
    assert.ok(stopped)
    assert.ok(j.train!.speed>5,'resume behind the departing leader')
  }
})
