import assert from 'node:assert/strict'
import test from 'node:test'
import {AHEAD,clockAt,LiveTrains,readCarriages,readTrains,readTrips} from '../web/travel/live-trains.js'
import {helsinkiTime} from '../web/travel/session.js'
import {liveDepartures} from '../web/stations/rail/live-departures.js'
import type {Berth} from '../web/stations/rail/berths.js'
import {listed,status,type Departures} from '../web/stations/rail/departures.js'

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

test('a coast line station shows every train by its track, and the list at the way in shows all of them',async()=>{
  const train=(line:string,to:string,minutes:number,track:string,more={},row={})=>({trainNumber:8100+minutes,trainType:'HL',commuterLineID:line,cancelled:false,...more,
    timeTableRows:[...stop('KLH',minutes,track,row).slice(1),...stop(to,minutes+30).slice(0,1)]})
  const at=(track:string,line:string,end:string):Berth=>({...berth(end,line),name:'Kauklahti',sv:'Köklax',track,whole:true})
  // Two trains stop at different places on track 2, so it has two signs.
  const signs=[at('1','U','Kirkkonummi'),at('2','U','Helsinki'),at('2','L','Helsinki'),at('3','E','Helsinki')]
  const trains=[train('U','KKN',4,'1',{},{liveEstimateTime:iso(9)}),train('E','HKI',6,'3',{cancelled:true}),
    // This one leaves from another track than usual.
    train('U','HKI',8,'3'),train('L','HKI',12,'2')]
  const source=new LiveTrains(answer(trains),()=>now),news=new Promise<void>(done=>{source.onNews=done}),boards=liveDepartures(source,stored)
  boards(signs[0],clock)
  await news
  const next=signs.map(s=>boards(s,clock)[0])
  assert.deepEqual(next.map(d=>[d.line,d.to[0],d.track,d.cancelled]),
    [['U','Kirkkonummi','1',false],['L','Helsinki','2',false],['L','Helsinki','2',false],['E','Helsinki','3',true]])
  assert.deepEqual(boards(signs[3],clock,2).map(d=>d.line),['E','U'])
  assert.equal(next[0].expected-next[0].scheduled,300)
  assert.deepEqual(listed(signs,boards,clock).slice(0,4).map(d=>[d.line,d.track,(d.scheduled-clock)/60,d.cancelled]),
    [['U','1',4,false],['E','3',6,true],['U','3',8,false],['L','2',12,false]])

  // Without an answer the signs and the list show the stored trains.
  const broken=liveDepartures(new LiveTrains(()=>Promise.reject(Error('offline')),()=>now),stored)
  for(let i=0;i<2;i++){
    assert.deepEqual(signs.map(s=>broken(s,clock)[0].track),['1','2','2','3'])
    assert.deepEqual(listed(signs,broken,clock).map(d=>d.line+d.track),['U1','U2','L2','E3'])
    await new Promise(done=>setTimeout(done,5))
  }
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
/** The same trains as the service gives them that sends only some fields. */
const brief=(trains:readonly ReturnType<typeof loop>[])=>({data:{trains:trains.map(t=>({number:t.trainNumber,line:t.commuterLineID,
  type:{name:t.trainType},cancelled:t.cancelled,deleted:null,rows:t.timeTableRows.map(r=>({type:r.type,plan:r.scheduledTime,actual:null,
    estimate:null,cancelled:r.cancelled,track:r.commercialTrack,at:{code:r.stationShortCode}}))}))}})

test('no departure is missing from the answers we ask for',async()=>{
  const source=new LiveTrains(url=>answer(fintraffic(String(url)))(),()=>now)
  source.at('PSL',clock)
  await new Promise(done=>setTimeout(done,5))
  const minutes=(times:readonly number[])=>times.map(t=>Math.round((t-now)/60e3)).sort((a,b)=>a-b)
  // Outbound trains leave Pasila at 2, 12, 22 ... minutes from now.
  assert.deepEqual(minutes((source.at('PSL',clock)??[]).filter(t=>t.calls.includes('LEN')).map(t=>t.scheduled)),[2,12,22,32,42,52])
})

test('whole trips and carriages come in short answers, once a minute and four times an hour',async()=>{
  let time=now
  const asked:RequestInit[]=[]
  const source=new LiveTrains((url,init)=>{
    assert.equal(String(url),'https://rata.digitraffic.fi/api/v2/graphql/graphql')
    asked.push(init!)
    return answer(brief([loop('I',0)]))()
  },()=>time)
  const both=async()=>{
    const trips=source.through('PSL',clockAt(time,clock))
    source.carriages(clockAt(time,clock))
    await new Promise(done=>setTimeout(done,5))
    return trips?.length
  }
  await both()
  assert.equal(asked.length,2)
  for(const {method,credentials,referrerPolicy,body} of asked){
    assert.deepEqual([method,credentials,referrerPolicy],['POST','omit','no-referrer'])
    assert.match(String(body),/station:.{1,3}PSL/)
  }
  time+=59e3
  assert.equal(await both(),1)
  assert.equal(asked.length,2)
  time+=1e3
  await both()
  assert.equal(asked.length,3)
  for(time+=60e3;time<now+15*60e3;time+=60e3)await both()
  assert.equal(asked.filter(a=>String(a.body).includes('wagons')).length,1)
})

test('a long-distance train has a name and its carriages from the front',()=>{
  const far={...loop('',0),trainType:'IC',trainNumber:47},empty={...loop('',0),trainType:'SAA',trainNumber:60001}
  assert.deepEqual(readTrips(brief([far,empty,far]))?.map(t=>[t.name,t.line,t.number]),[['IC 47','',47]])
  const place=(code:string)=>({at:{code}}),wagon=(type:string,length=2640)=>({type,length})
  const train=(number:number,name:string,length:number,wagons:object[],engine:string,from='HKI',to='OL')=>({number,type:{name},
    made:[{sections:[{length:99,from:place('TPE'),to:place('OL'),wagons:[wagon('Ed')],engines:[{type:'Dr19'}]},
      {length,from:place(from),to:place(to),wagons,engines:[{type:engine}]}]}]})
  const found=readCarriages({data:{trains:[train(47,'IC',99,[wagon('Ed'),wagon('CEd'),wagon('Edo',2740)],'Sr3'),
    // A locomotive that pushes is listed first too.
    train(48,'IC',99,[wagon('Edo',2740),wagon('CEd'),wagon('Ed')],'Sr2','OL','HKI'),
    train(61,'S',160,[2814,2590,2590,2590,2590,2814].map(l=>wagon('Sm3',l)),'Sm3'),{number:5,type:{name:'IC'},made:[]},
    {...train(8001,'HL',75,[wagon('Sm5')],'Sm5')}]}})
  assert.deepEqual([...found??[]],[[47,{cars:'Sr3 Ed CEd Edo',length:99}],[48,{cars:'Edo CEd Ed Sr2',length:99}],
    [61,{cars:'Sm3 Sm3 Sm3 Sm3 Sm3 Sm3',length:159.9}]])
  for(const bad of [null,{errors:[]},{data:null}])assert.deepEqual([readTrips(bad),readCarriages(bad)],[null,null])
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
  assert.deepEqual(boards({...platform,track:'7',liveTrack:'8'},clock,3).map(d=>d.track),['8'])
  assert.deepEqual(boards({...platform,track:'1'},clock,3).map(d=>[d.line,d.to[0]]),[['I','Lentoasema']])
})

test('a track without a train in the next hour does not show the stored ones of that hour',async()=>{
  const source=new LiveTrains(answer([loop('I',7)]),()=>now),boards=liveDepartures(source,stored)
  source.at('PSL',clock)
  await new Promise(done=>setTimeout(done,5))
  const track=(name:string):Berth=>({...berth('Lentoasema'),track:name,whole:true})
  assert.deepEqual(boards(track('2'),clock,1).map(d=>d.scheduled-clock),[12*60])
  assert.deepEqual(boards(track('3'),clock,1).map(d=>d.scheduled-clock),[AHEAD])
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
    return readTrips(brief([train]))?.[0]
  }
  assert.deepEqual(read(()=>false)?.tracks,['1','2','1','10','1'])
  assert.equal(read(()=>false)?.part,undefined)
  // Rows: Helsinki, then an arrival and a departure at Pasila, the airport and Pasila, and Helsinki.
  assert.deepEqual(read(i=>i>3)?.part,[0,2])
  assert.deepEqual(read(i=>i<4)?.part,[2,4])
  // A single station that it skips doesn't split the trip.
  assert.equal(read(i=>i===3||i===4)?.part,undefined)
  assert.equal(read(()=>true)?.cancelled,true)
  assert.equal(read(()=>true)?.part,undefined)
})

test('a late train stays on the board past midnight, on its new track',async()=>{
  // It should have left at five to twelve, and it is ten past now.
  const at=Date.parse('2026-12-22T22:10:00Z'),game=helsinkiTime(new Date(at)),time=(m:number)=>new Date(at+m*60e3).toISOString()
  const call=(station:string,type:string,m:number,track:string,more={})=>({type,stationShortCode:station,trainStopping:true,commercialTrack:track,
    scheduledTime:time(m),cancelled:false,...more})
  const train={trainNumber:269,trainType:'PYO',commuterLineID:'',cancelled:false,
    timeTableRows:[call('HKI','DEPARTURE',-15,'11',{liveEstimateTime:time(8)}),call('KLI','ARRIVAL',800,'1')]}
  const source=new LiveTrains(answer([train]),()=>at),boards=liveDepartures(source,()=>[])
  const platform=(track:string)=>({name:'Helsinki',track,calls:[{key:'M62-0',index:0,line:'IC',to:['Rovaniemi','Rovaniemi']}],whole:true}) as const
  boards(platform('11'),game)
  await new Promise(done=>setTimeout(done,5))
  const [row]=boards(platform('11'),game)
  assert.deepEqual([row.line,row.to[0],row.scheduled-game,row.expected-game],['PYO 269','Kolari',-900,480])
  assert.deepEqual(status(row),{time:'23:55',struck:true,notes:['0:18']})
  // The timetable had it on track 9.
  assert.deepEqual(boards(platform('9'),game),[])
})
