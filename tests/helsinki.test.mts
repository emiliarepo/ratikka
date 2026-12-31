import assert from 'node:assert/strict'
import test from 'node:test'
import {Today,readObservation,seasonNow} from '../web/render/helsinki.js'

const now=Date.parse('2026-12-22T12:32:00Z')
const row=(name:string,value:number|string,at='2026-12-22T12:30:00Z')=>
  `<BsWfs:Time>${at}</BsWfs:Time>\n <BsWfs:ParameterName>${name}</BsWfs:ParameterName>\n <BsWfs:ParameterValue>${value}</BsWfs:ParameterValue>`
const read=(values:Record<string,number|string>)=>{
  const found=readObservation(Object.entries(values).map(([name,value])=>row(name,value)).join(''),now)
  return found&&[found.weather,found.label].join(':')
}

test('seasons follow the calendar in Helsinki, not in UTC',()=>{
  assert.equal(seasonNow(new Date('2026-12-22T12:00Z')),'winter')
  // March is still winter there.
  assert.equal(seasonNow(new Date('2027-03-31T20:59Z')),'winter')
  assert.equal(seasonNow(new Date('2027-03-31T21:01Z')),'spring')
  assert.equal(seasonNow(new Date('2027-06-15T00:00Z')),'summer')
  assert.equal(seasonNow(new Date('2027-09-15T00:00Z')),'autumn')
})

test('station readings become one of the six skies',()=>{
  assert.equal(read({t2m:-3,n_man:8,wawa:71,vis:6000}),'snow:light snow')
  assert.equal(read({t2m:-3,n_man:8,wawa:73}),'snow:heavy snow')
  assert.equal(read({t2m:5,n_man:8,wawa:62}),'rain:rain')
  assert.equal(read({t2m:.4,n_man:8,wawa:67}),'snow:sleet')
  assert.equal(read({t2m:3,n_man:8,wawa:67}),'rain:sleet')
  assert.equal(read({n_man:8,wawa:33,vis:300}),'mist:fog')
  assert.equal(read({n_man:1,wawa:0,vis:40000}),'clear:clear')
  assert.equal(read({n_man:5,wawa:0,vis:40000}),'clouds:partly cloudy')
  assert.equal(read({n_man:8,wawa:0,vis:20000}),'overcast:cloudy')
  // The gauge still counts when the present weather sensor is down.
  assert.equal(read({t2m:-6,n_man:8,wawa:'NaN',ri_10min:.4}),'snow:snow')
})

test('stale, empty and broken answers are refused',()=>{
  assert.equal(readObservation('',now),null)
  assert.equal(readObservation('<html>Sorry</html>',now),null)
  assert.equal(read({t2m:5,vis:20000}),null)
  assert.equal(read({n_man:'NaN',wawa:'NaN'}),null)
  assert.equal(readObservation(row('n_man',0,'2026-12-22T09:00:00Z'),now),null)
  assert.equal(readObservation(row('n_man',8)+row('n_man',0,'2026-12-22T12:10:00Z'),now)?.weather,'overcast')
})

test('today asks rarely, sends nothing personal and falls back quietly',async()=>{
  let time=now,answer=()=>Promise.resolve(new Response(row('t2m',-2)+row('n_man',8)+row('wawa',72)))
  const asked:[string,RequestInit|undefined][]=[]
  const today=new Today((url,init)=>{asked.push([String(url),init]);return answer()},()=>time)
  assert.deepEqual([today.season,today.weather,today.label],['winter','overcast',''])
  assert.equal(await today.refresh(),true)
  assert.deepEqual([today.weather,today.label],['snow','snow'])
  assert.equal(await today.refresh(),false)
  assert.equal(asked.length,1)
  const [url,init]=asked[0]
  assert.ok(url.startsWith('https://opendata.fmi.fi/wfs?')&&url.endsWith('starttime=2026-12-22T11:50:00Z'))
  assert.equal(init?.credentials,'omit')
  assert.equal(init?.referrerPolicy,'no-referrer')
  assert.ok(init?.signal)
  // The last answer holds through a short outage, then gives way.
  answer=()=>Promise.reject(new TypeError('offline'))
  time+=31*60e3
  assert.equal(await today.refresh(),false)
  assert.equal(today.label,'snow')
  time+=2*3600e3
  answer=()=>Promise.resolve(new Response('busy',{status:503}))
  assert.equal(await today.refresh(),false)
  assert.deepEqual([asked.length,today.weather,today.label],[3,'overcast',''])
})

test('streets are wet for half an hour after the last rain',async()=>{
  const at=(minutes:number)=>new Date(now-minutes*60e3).toISOString()
  const wet=async(...rows:string[])=>{
    const today=new Today(()=>Promise.resolve(new Response(rows.join(''))),()=>now)
    await today.refresh()
    return Math.round(today.wet*100)/100
  }
  const dry=row('t2m',8)+row('n_man',5)+row('wawa',0)+row('ri_10min',0)
  assert.equal(await wet(dry),0)
  assert.equal(await wet(row('ri_10min',.6,at(12)),dry),.8)
  assert.equal(await wet(row('wawa',61,at(24)),dry),.6)
  assert.equal(await wet(row('wawa',81,at(35)),dry),0)
  assert.equal(await wet(row('wawa',71,at(12)),dry),0)
  // Snow in the gauge leaves no water.
  assert.equal(await wet(row('ri_10min',.6,at(12)),row('t2m',-4)+row('n_man',5)+row('wawa',0)),0)
  assert.equal(new Today().wet,0)
})
