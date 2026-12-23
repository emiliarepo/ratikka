import assert from 'node:assert/strict'
import {parseArgs} from 'node:util'
import {m300Side} from '../web/vehicles/m300/geometry.js'
import {stockGeometry} from '../web/vehicles/metro-stock.js'
import {callAt,type MetroRoute,type MetroRun} from '../web/travel/metro/service.js'
import type {DirectionId,MetroJourney} from '../web/travel/metro/journey.js'
import {wholeMetro} from './metro_stations.mjs'

/** Whole Metro rides with the walking keys, on every station floor. See docs/metro.md#checks. */
const {values,positionals:[stage]}=parseArgs({allowPositionals:true,options:{
  only:{type:'string',default:''},list:{type:'boolean'},verbose:{type:'boolean'},
}})
assert.ok(stage,'node qa/metro_rides.mjs STAGE [--only TEXT] [--list]')
const city=await wholeMetro(stage),{service}=city
const days=[['Wednesday',2],['Saturday',5],['Sunday',6]] as const,rates=[15,60] as const
const name=(id:string)=>city.metro.stations.find(s=>s.id===id)!.fi

interface Case {title:string;play():object}
const cases:Case[]=[]

/** Turn to the open side and walk until the train is behind or around the passenger. */
function walk(j:MetroJourney,dt:number,done:()=>boolean,seconds:number){
  for(let t=0;t<seconds;t+=dt){
    if(done())return true
    j.advance(dt,{forward:1})
  }
  return done()
}
function stepOff(j:MetroJourney,dt:number,index:number){
  const {rider}=j
  assert.ok(rider,'nobody aboard')
  rider.bearing=m300Side(j.route.stops[index].side)*Math.PI/2
  assert.ok(walk(j,dt,()=>j.walking,6),'cannot step off')
}
function stepOn(j:MetroJourney,dt:number,route:MetroRoute,index:number,run:MetroRun){
  const p=route.pose(route.stops[index].s),dx=p.x-j.person.x,dz=p.z-j.person.z,along=dx*p.tx+dz*p.tz
  j.person.bearing=Math.atan2(dx-along*p.tx,along*p.tz-dz)
  assert.ok(walk(j,dt,()=>j.mode==='ride'&&!j.crossing,8),'cannot step on')
  assert.equal(j.train?.run.id,run.id,'boarded another train')
}

function ride(route:MetroRoute,direction:DirectionId,run:MetroRun,hz:number){
  // Only the Vuosaari branch goes by its line. A few M1 trains start at Mellunmäki.
  const line=route===service.corridors[1][direction]?'M1':undefined
  const j=city.journey(),dt=1/hz,due=(i:number)=>callAt(run,i)
  j.start({mode:'ride',direction,index:run.first,line,time:due(run.first).depart-9})
  assert.equal(j.train?.run.id,run.id)
  const faults:string[]=[]
  let still=0,frozen=0,late=0,served=run.first-1,at=j.train.s,quickest=0
  const from=j.clock
  while(served<run.last){
    const f=j.train
    assert.ok(f,'lost the train')
    if(f.stop!==undefined&&f.stop>served&&f.doors>=.95&&!j.crossing){
      served=f.stop
      const here=name(route.stops[served].station)
      late=Math.max(late,j.clock-due(served).arrive)
      try{
        stepOff(j,dt,served)
        assert.equal(j.station.id,route.stops[served].station)
        if(served<run.last)stepOn(j,dt,route,served,run)
      }catch(error){
        faults.push(here+': '+(error as Error).message)
        if(served===run.last)break
        // Carry on from the next stop, so that one bad platform does not hide the others.
        j.start({mode:'ride',direction,index:served+1<run.last?served+1:served,line,time:due(Math.min(served+1,run.last-1)).depart-9})
        if(served+1===run.last)break
      }
      at=j.train?.s??at
      still=0
      continue
    }
    j.advance(dt,{})
    const now=j.train
    if(!now)continue
    quickest=Math.max(quickest,now.speed)
    if(Math.abs(now.s-at)>dt*30)faults.push('jump of '+(now.s-at).toFixed(1)+' m at '+at.toFixed(0))
    still=now.speed===0&&now.stop===undefined?still+dt:0
    frozen=Math.max(frozen,still)
    at=now.s
    if(j.clock-from>7200)throw Error('still riding after two hours')
  }
  if(frozen>45)faults.push('stood still for '+frozen.toFixed(0)+' s')
  if(late>300)faults.push('late by '+late.toFixed(0)+' s')
  return {run:run.id,stops:run.last-run.first+1,minutes:Math.round((j.clock-from)/60),kmh:Math.round(quickest*3.6),late:Math.round(late),faults}
}

// The two lines have three pairs of termini between them.
for(const pair of service.corridors)for(const direction of [0,1] as const){
  const route=pair[direction]
  for(const [day,n] of days){
    const seen=new Set<string>()
    for(const run of route.runs){
      const time=callAt(run,run.first).depart,key=run.trip.line+run.first+'-'+run.last
      if(time<n*86400+43200||time>n*86400+86400||seen.has(key))continue
      seen.add(key)
      const title=run.trip.line+' '+name(route.stops[run.first].station)+' to '+name(route.stops[run.last].station)+' '+day
      for(const hz of rates)cases.push({title:title+' '+hz+' Hz',play:()=>ride(route,direction,run,hz)})
    }
  }
  }

/** Drive an M2 into Tapiola, through the turnback and out again. */
function turnback(hz:number,day:number){
  const j=city.journey(),dt=1/hz,west=service.routes[1],east=service.routes[0]
  const run=west.runs.find(r=>r.trip.tapiolaCall==='drop-off only'&&callAt(r,r.first).depart>day*86400+43200)!
  j.start({mode:'drive',direction:1,index:run.last-1,line:'M2',time:callAt(run,run.last-1).depart-9})
  const phases=['close','drive','unload','turn','walk','sit','berth','leave'] as const
  let phase=0,arrived=j.clock
  const from=j.clock,next=()=>{phase++;arrived=j.clock}
  while(phases[phase]!=='leave'){
    assert.ok(j.clock-arrived<900,'stuck in phase '+phases[phase])
    const f=j.train
    assert.ok(f,'lost the train in phase '+phases[phase])
    let input={}
    switch(phases[phase]){
      case 'close':
        if(j.clock-from>10&&j.doorOpen)j.toggleDoors()
        if(j.clock-from>14)next()
        break
      case 'drive':{
        const left=west.stops[run.last].s-f.s
        input=f.speed**2>2*.9*Math.max(0,left-.3)?{brake:.8}:{power:1}
        if(f.stop===run.last&&!f.speed){j.toggleDoors();next()}
        break
      }
      case 'unload':
        if(j.clock-arrived>10&&j.doorOpen)j.toggleDoors()
        if(j.canTurn){assert.ok(j.reverse());next()}
        // The last metres to the end of the platform.
        else if((j.turnbackGap??0)>0)input={power:.3}
        break
      case 'turn':
        if(j.canChangeCab){assert.ok(j.reverse());next()}
        break
      case 'walk':
        if(j.rider&&!j.crossing){j.rider.bearing=Math.PI;input={forward:1,run:true}}
        // The other cab is at the far end of the car.
        if(j.returnCabDistance<=1&&j.canTakeOver){assert.ok(j.takeOver());next()}
        break
      case 'sit':
        if(!j.turning)next()
        break
      case 'berth':
        assert.equal(j.station.id,'2000103')
        assert.equal(j.direction,0)
        assert.equal(f.stop,east.tapiola)
        next()
        break
    }
    j.advance(dt,input)
  }
  return {run:run.id,minutes:Math.round((j.clock-from)/60),out:j.train?.run.id,faults:[] as string[]}
}
for(const [day,n] of days)for(const hz of rates)cases.push({title:'Turnback at Tapiola '+day+' '+hz+' Hz',play:()=>turnback(hz,n)})

/** At a terminus everybody gets off. The next departure must take them back. */
function comeBack(branch:number,direction:DirectionId,hz:number,day:number){
  const j=city.journey(),dt=1/hz,pair=service.corridors[branch],route=pair[direction],last=route.stops.length-1
  const run=route.runs.find(r=>r.last===last&&callAt(r,r.last).arrive>day*86400+43200)!
  j.start({mode:'ride',direction,index:last-1,line:branch?'M1':undefined,time:callAt(run,last-1).depart-9})
  for(let t=0;t<900&&!(j.train?.stop===last&&j.train.doors>=.95);t+=dt)j.advance(dt,{})
  stepOff(j,dt,last)
  const back=(1-direction) as DirectionId
  assert.ok(j.wait(back),'no train back')
  return {run:run.id,waited:Math.round(j.clock-callAt(run,last).arrive),next:j.next(back)?.id,faults:[] as string[]}
}
for(const [branch] of service.corridors.entries())for(const direction of [0,1] as const)for(const [day,n] of days)for(const hz of rates)
  cases.push({title:'Way back from '+name(service.corridors[branch][direction].stops.at(-1)!.station)+(branch?' (M1) ':' (M2) ')+day+' '+hz+' Hz',
    play:()=>comeBack(branch,direction,hz,n)})

/** Whoever steps off at any door of any train has to be able to walk on. */
function doors(route:MetroRoute,direction:DirectionId,index:number,branch:number){
  const j=city.journey(),stop=route.stops[index],faults:string[]=[]
  const last=index===route.stops.length-1
  for(const stock of ['M100','M200','M300'] as const){
    const run=route.runs.find(r=>r.stock===stock&&r.first<=index&&r.last>=index&&(last||r.last>index))
    if(!run)continue
    for(const [k,at] of stockGeometry(stock).doors.entries()){
      // Everybody rides in from the stop before, except where the line begins.
      const from=last?index-1:index
      j.start({mode:'ride',direction,index:from,line:branch?'M1':undefined,time:callAt(run,from).depart-9})
      if(last)j.advance(callAt(run,index).arrive+5-callAt(run,from).depart+8,{})
      assert.equal(j.train?.run.id,run.id)
      j.rider={x:m300Side(stop.side)*.9,z:-at,bearing:0,pitch:0}
      const foot=j.doorFoot
      if(!foot){faults.push(stock+' door '+k+' has no landing');continue}
      j.leaveTrain(foot)
      const ways=Array.from({length:16},(_,n)=>n*Math.PI/8).filter(a=>{
        const p={...foot}
        for(let i=0;i<8;i++)if(!j.move(p,.05*Math.sin(a),-.05*Math.cos(a)))return false
        return true
      })
      if(ways.length<4)faults.push(stock+' door '+k+' leaves '+ways.length+' of 16 ways to walk')
    }
  }
  return {faults}
}
for(const [branch,pair] of service.corridors.entries())for(const direction of [0,1] as const)for(const [index,{station}] of pair[direction].stops.entries()){
  if(branch&&service.corridors[0][direction].stops.some(s=>s.station===station))continue
  cases.push({title:'Doors at '+name(station)+' towards the '+(direction?'west':'east'),play:()=>doors(pair[direction],direction,index,branch)})
}

let failed=0,count=0
for(const {title,play} of cases){
  if(!title.includes(values.only))continue
  count++
  if(values.list){console.log(title);continue}
  let row:{faults?:string[]}
  try{row=play()}
  catch(error){row={faults:[(error as Error).message]}}
  const ok=!row.faults?.length
  if(!ok)failed++
  console.log(ok?'ok  ':'FAIL',title,values.verbose||!ok?JSON.stringify(row):'')
}
console.log(count+' cases, '+failed+' failed, city '+city.release.slice(0,8))
if(failed||!count)process.exitCode=1
