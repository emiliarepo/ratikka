import assert from 'node:assert/strict'
import test from 'node:test'
import {Calendar,awningsOut,bikesOut,dayAfter,gritOut,iceCream,inItsWeek,lightsUp,on,polesOut,sandOn,sledgesOut,terraceOut,typical,usualOn,ydayOf,type Day} from '../web/core/calendar.js'
import {seasonOfMonth} from '../web/core/season.js'
import {temperature} from '../web/render/frost.js'
import {isGateOpen} from '../web/life/encounters/choreography.js'

const day=(month:number,date:number,warmer=0):Day=>{
  const yday=on(month,date),usual=usualOn(yday)
  return {yday,usual,mean:usual+warmer,rained:0,known:true}
}
const seasonAt=(yday:number)=>seasonOfMonth(new Date(Date.UTC(2027,0,1+yday)).getUTCMonth()+1)
const homes=Array.from({length:50},(_,i)=>i/50)

test('no day of the year contradicts itself',()=>{
  for(let yday=0;yday<365;yday++)for(const warmer of [-6,0,6]){
    const usual=usualOn(yday),now={yday,usual,mean:usual+warmer,rained:0,known:true},season=seasonAt(yday),say=(what:string)=>`${what} on day ${yday}`
    const tables=homes.filter(one=>terraceOut(now,one)!=='none').length
    if(season==='winter'){
      assert.ok(!bikesOut(now),say('city bikes in the snow'))
      assert.equal(tables,0,say('a terrace in the snow'))
      assert.ok(!awningsOut(now,12)&&!iceCream(now),say('a summer street'))
      assert.ok(gritOut(now),say('no grit'))
    }else assert.ok(!sledgesOut(now),say('a sledge without snow'))
    if(season==='summer'){
      assert.ok(bikesOut(now)&&!gritOut(now)&&!polesOut(now)&&sandOn(now)===0,say('something of the winter'))
      assert.equal(tables,homes.length,say('a closed terrace'))
      assert.equal(homes.filter(one=>lightsUp(now,one)).length,0,say('lights of Christmas'))
    }
  }
})
test('the first warm day of April brings some terraces out, with blankets',()=>{
  const out=(d:Day)=>homes.filter(one=>terraceOut(d,one)==='blankets').length/homes.length
  assert.equal(out(day(4,8,-1)),0)
  assert.ok(out(day(4,8,4))>.2&&out(day(4,8,4))<.7)
  assert.equal(terraceOut(day(7,1),.3),'open')
})
test('sand comes out of the snow in March and is gone for May Day, and lights go by the day of Nuutti',()=>{
  assert.equal(sandOn(day(2,28)),0)
  assert.ok(sandOn(day(3,25))>.95)
  assert.equal(sandOn(day(5,1)),0)
  assert.ok(lightsUp(day(1,5))&&!lightsUp(day(1,14)))
  assert.equal(homes.filter(one=>lightsUp(day(1,24),one)).length,0)
})
test('days are those of Helsinki, and a ride keeps the one that it has drawn',()=>{
  assert.equal(ydayOf(new Date('2027-02-28T22:01Z')),on(3,1))
  let state=5
  const calendar=new Calendar(()=>(state=state*16807%2147483647)/2147483647,2027),clock=14*3600
  for(const season of ['spring','summer','autumn','winter'] as const)for(let i=0;i<300;i++){
    calendar.reset()
    const date=calendar.date(season,clock)!
    assert.equal(calendar.date(season,clock)!.getTime(),date.getTime())
    assert.equal(seasonAt(ydayOf(date)),season)
    assert.equal(new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Helsinki',hour:'numeric',hourCycle:'h23'}).format(date),'14')
    // Whoever rides past midnight is in the next day.
    assert.equal(ydayOf(calendar.date(season,clock+11*3600)!),(ydayOf(date)+1)%365)
  }
  calendar.fixed=false
  assert.equal(calendar.date('winter',clock),undefined)
  assert.equal(calendar.day({season:'winter',clock,rained:0}).yday,on(1,2))
})
test('a reading of the station warms the last days, and the film of a year has the days of its year',()=>{
  const calendar=new Calendar(),date=new Date('2027-04-12T11:00Z'),at=(degrees:number)=>calendar.day({season:'spring',clock:0,date,degrees,rained:0}).mean
  assert.ok(at(15)>at(3)+5)
  assert.equal(dayAfter(0,0).yday,on(6,21))
  assert.equal(dayAfter(200,0).yday,on(1,7))
})
test('the air follows the day, and the typical day changes nothing',()=>{
  const air={hour:14,season:'winter',weather:'overcast'} as const
  assert.equal(temperature({...air,day:typical('winter')}),temperature(air))
  assert.ok(temperature({...air,day:day(3,28)})>temperature(air)+2.5)
})
test('no umbrella is up on a dry day, and things of one week wait for it',()=>{
  const gate={dry:false,minWind:.55} as const,at={hour:12,season:'autumn',wind:.9}
  assert.equal(isGateOpen(gate,{...at,weather:'clear'}),false)
  assert.equal(isGateOpen(gate,{...at,weather:'rain'}),true)
  assert.ok(inItsWeek('lucia-procession',day(12,13))&&!inItsWeek('lucia-procession',day(2,13)))
  assert.ok(inItsWeek('lucia-procession',typical('winter'))&&inItsWeek('compass',day(2,13)))
})
