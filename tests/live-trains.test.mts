import assert from 'node:assert/strict'
import test from 'node:test'
import {AFTER,AHEAD,BEFORE,clockAt,LiveTrains,readTrains,readTrips} from '../web/travel/live-trains.js'
import {helsinkiTime} from '../web/travel/session.js'
import {liveDepartures} from '../web/stations/rail/live-departures.js'
import type {Berth} from '../web/stations/rail/berths.js'
import type {Departures} from '../web/stations/rail/departures.js'

const now=Date.parse('2026-12-22T14:40:00Z'),clock=helsinkiTime(new Date(now))
const iso=(minutes:number)=>new Date(now+minutes*60e3).toISOString()
const stop=(station:string,minutes:number,track='1',more={})=>['ARRIVAL','DEPARTURE'].map(type=>
  ({type,stationShortCode:station,trainStopping:true,commercialTrack:track,scheduledTime:iso(minutes),cancelled:false,...more}))
/** A whole loop from Helsinki through the airport and back, passing Pasila twice. */
const loop=(line:string,start:number,more={},pasila={})=>({trainNumber:8892,trainType:'HL',commuterLineID:line,cancelled:false,...more,
  timeTableRows:[...stop('HKI',start).slice(1),...stop('PSL',start+5,'2',pasila),...stop('LEN',start+30),...stop('PSL',start+55,'10'),...stop('HKI',start+60).slice(0,1)]})
const berth=(end:string,line='I'):Berth=>({key:line+'-0',marks:{[line+'-0']:0},index:1,line,name:'Pasila',sv:'Böle',track:'9',stop:0,side:1,
  calls:[{key:line+'-0',index:1,line,to:[end,end]}],at:()=>({x:0,y:0,z:0,tx:1,tz:0})})
const stored:Departures=({calls:[{line,to}],track},at)=>[{line,to,track,scheduled:at,expected:at,cancelled:false}]
const answer=(value:unknown,status=200)=>()=>Promise.resolve(new Response(JSON.stringify(value),{status}))

test('a loop train leaves a station twice, each time for another place',()=>{
  const trains=readTrains([loop('I',0),{...loop('',2),trainType:'IC',trainNumber:8}],'PSL')
  assert.deepEqual(trains?.map(t=>[t.line,t.track,(t.scheduled-now)/60e3]),[['I','2',5],['IC 8','2',7],['I','10',55],['IC 8','10',57]])
  assert.deepEqual(trains?.[0].calls,['LEN','PSL','HKI'])
  assert.deepEqual(trains?.[2].calls,['HKI'])
  assert.equal(readTrains({code:'BUSY'},'PSL'),null)
  assert.deepEqual(readTrains([null,{},{timeTableRows:[{}]}],'PSL'),[])
})

test('boards show the real train, its track, delay and cancellation',async()=>{
  const source=new LiveTrains(answer([loop('I',-3,{},{liveEstimateTime:iso(6)}),loop('I',7,{cancelled:true}),loop('P',1),
    loop('I',-4,{},{actualTime:iso(0)})]),()=>now)
  const news=new Promise<void>(done=>{source.onNews=done}),boards=liveDepartures(source,stored)
  assert.equal(boards(berth('Lentoasema'),clock)[0].track,'9')
  await news
  const [late,gone]=boards(berth('Lentoasema'),clock,3)
  assert.deepEqual([late.track,late.scheduled-clock,late.expected-clock,late.cancelled],['2',120,360,false])
  assert.equal(gone.cancelled,true)
  assert.deepEqual(boards(berth('Helsinki'),clock,1).map(d=>[d.track,d.scheduled-clock]),[['10',51*60]])
})

/** Answers like Fintraffic: "before" a departure is the time that is left until it. */
function fintraffic(url:string){
  const {pathname,searchParams}=new URL(url),station=pathname.split('/').at(-1)
  const [before,after]=['before','after'].map(side=>Number(searchParams.get('minutes_'+side+'_departure'))*60e3)
  return Array.from({length:40},(_,i)=>loop('I',i*10-203)).filter(train=>train.timeTableRows.some(row=>{
    const left=Date.parse(row.scheduledTime)-now
    return row.stationShortCode===station&&row.type==='DEPARTURE'&&left<=before&&-left<=after
  }))
}

test('no train is missing from the answers we ask for',async()=>{
  const source=new LiveTrains(url=>answer(fintraffic(String(url)))(),()=>now),settle=()=>new Promise(done=>setTimeout(done,5))
  source.at('PSL',clock);source.through('LEN',clock)
  await settle()
  const minutes=(times:readonly number[])=>times.map(t=>Math.round((t-now)/60e3)).sort((a,b)=>a-b)
  // Outbound trains leave Pasila at 2, 12, 22 ... minutes from now.
  assert.deepEqual(minutes((source.at('PSL',clock)??[]).filter(t=>t.calls.includes('LEN')).map(t=>t.scheduled)),[2,12,22,32,42,52])
  const passes=minutes((source.through('LEN',clock)??[]).map(t=>t.scheduled.departures[2]))
  const all=Array.from({length:60},(_,i)=>i*10-303).filter(m=>m>=-BEFORE/60&&m<=AFTER/60)
  assert.deepEqual(passes,all)
})

test('the stored timetable fills the rows after the last train we know',async()=>{
  const source=new LiveTrains(answer([loop('I',7),loop('I',57)]),()=>now),boards=liveDepartures(source,stored)
  source.at('PSL',clock)
  await new Promise(done=>setTimeout(done,5))
  assert.deepEqual(boards(berth('Lentoasema'),clock,2).map(d=>[d.track,d.scheduled-clock]),[['2',12*60],['9',AHEAD]])
})

test('a sign for a whole track shows long-distance trains from it, and no others',async()=>{
  const far={trainNumber:47,trainType:'IC',commuterLineID:'',cancelled:false,
    timeTableRows:[...stop('HKI',4,'8').slice(1),...stop('OL',400).slice(0,1)]}
  const unknown={...far,trainNumber:99,timeTableRows:[...stop('HKI',3,'8').slice(1),...stop('XX',400).slice(0,1)]}
  const source=new LiveTrains(answer([far,unknown,loop('I',7)]),()=>now)
  const boards=liveDepartures(source,()=>[],new Map([['IC 47',['Oulu','Uleåborg']]]))
  source.at('HKI',clock)
  await new Promise(done=>setTimeout(done,5))
  const platform={name:'Helsinki',track:'8',calls:[{key:'N-0',index:0,line:'IC',to:['Rovaniemi','Rovaniemi']}],whole:true} as const
  assert.deepEqual(boards(platform,clock,3).map(d=>[d.line,d.to[0],d.track,d.scheduled-clock]),[['IC 47','Oulu','8',240]])
  assert.deepEqual(boards({...platform,track:'1'},clock,3).map(d=>[d.line,d.to[0]]),[['I','Lentoasema']])
})

test('it asks rarely, sends nothing personal and falls back quietly',async()=>{
  let time=now,reply=answer([loop('I',5)])
  const asked:[string,RequestInit|undefined][]=[]
  const source=new LiveTrains((url,init)=>{asked.push([String(url),init]);return reply()},()=>time)
  const settle=()=>new Promise(done=>setTimeout(done,5)),at=()=>clockAt(time,clock)
  // Another time of day or another day has no real trains, and asks for none.
  assert.equal(source.at('PSL',clock-3600),undefined)
  assert.equal(source.at('PSL',clock+86400),undefined)
  assert.equal(asked.length,0)
  source.at('PSL',at());source.at('PSL',at())
  await settle()
  assert.equal(asked.length,1)
  assert.ok(asked[0][0].startsWith('https://rata.digitraffic.fi/api/v1/live-trains/station/PSL?'))
  assert.equal(asked[0][1]?.credentials,'omit')
  assert.equal(asked[0][1]?.referrerPolicy,'no-referrer')
  assert.equal(source.at('PSL',at())?.length,1)
  reply=()=>Promise.reject(new TypeError('offline'))
  time+=60e3
  assert.equal(source.at('PSL',at())?.length,1)
  await settle()
  time+=150e3
  assert.equal(source.at('PSL',at()),undefined)
  await settle()
  reply=answer('Sorry',503)
  time+=31e3
  assert.equal(source.at('PSL',at()),undefined)
  await settle()
  assert.equal(asked.length,4)
})

test('clock times stay beside the game clock at the turn of the week',()=>{
  const sunday=Date.parse('2026-12-20T21:59:00Z')
  assert.equal(clockAt(sunday+120e3,helsinkiTime(new Date(sunday)))-helsinkiTime(new Date(sunday)),120)
})

test('a trip keeps its tracks, and the part of its way that still runs',()=>{
  const read=(gone:(i:number)=>boolean,more={})=>{
    const train=loop('P',0,more)
    train.timeTableRows=train.timeTableRows.map((row,i)=>({...row,cancelled:gone(i)}))
    return readTrips([train])?.[0]
  }
  assert.deepEqual(read(()=>false)?.tracks,['1','1'])
  assert.equal(read(()=>false)?.part,undefined)
  // Rows: Helsinki, then an arrival and a departure at Pasila, the airport and Pasila, and Helsinki.
  assert.deepEqual(read(i=>i>3)?.part,[0,2])
  assert.deepEqual(read(i=>i<4)?.part,[2,4])
  // A single station that it skips doesn't split the trip.
  assert.equal(read(i=>i===3||i===4)?.part,undefined)
  assert.equal(read(()=>true)?.cancelled,true)
  assert.equal(read(()=>true)?.part,undefined)
})
