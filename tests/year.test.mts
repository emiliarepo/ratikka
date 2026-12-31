import {test} from 'node:test'
import assert from 'node:assert/strict'
import {DAYS,FILM,MIDSUMMER,dayAt,hoursAt,seasonOn,weatherAt,yearOn} from '../web/render/year.js'
import {sunPosition} from '../web/render/weather.js'
import {hourOn} from '../web/scene/year/index.js'
import {choose} from '../web/scene/year/place.js'

const RATE=30,frames=Array.from({length:FILM*RATE+1},(_,i)=>dayAt(i/RATE))
test('a year runs forward from midsummer to midsummer, and both ends are the same picture',()=>{
  assert.equal(frames[0],0)
  assert.ok(Math.abs(frames[FILM*RATE]-DAYS)<1e-9)
  for(let i=1;i<frames.length;i++)assert.ok(frames[i]>frames[i-1]&&frames[i]-frames[i-1]<1.2,`${frames[i]-frames[i-1]} days at ${i/RATE} s`)
  const {day:_,...first}=yearOn(0),{day:__,...last}=yearOn(DAYS)
  assert.deepEqual(first,{turned:0,leaves:1,leafSize:1,young:0,fallen:0,ground:0,snow:0,banks:0,fresh:0,gone:0,march:0,ice:0})
  assert.deepEqual({...last,fresh:0},first)
  const {aloft:_a,...start}=weatherAt(0),{aloft:_b,...end}=weatherAt(FILM)
  assert.deepEqual(start,end)
  assert.equal(hoursAt(0),0)
  assert.equal(hoursAt(FILM),0)
})
test('nothing jumps from one picture to the next',()=>{
  const row=(day:number,second:number)=>{const y=yearOn(day),{turning:t,wet,spell}=weatherAt(second);return [y.turned,y.leaves,y.leafSize,y.young,y.fallen,y.ground,y.snow,y.banks,y.fresh,y.gone,y.march,y.ice,t.cloud,t.mist,t.fall,t.fair,t.open,wet!,spell!.degrees!/20]}
  let before=row(0,0)
  for(const [i,day] of frames.entries()){
    const now=row(day,i/RATE)
    now.forEach((v,k)=>assert.ok(Math.abs(v-before[k])<.07,`number ${k} moves by ${Math.abs(v-before[k])} at ${i/RATE} s`))
    before=now
  }
})
test('leaves are down before snow lies, and the snow is gone before the buds open',()=>{
  for(const day of frames){
    const {leaves,snow,turned,leafSize}=yearOn(day)
    assert.ok(!leaves||!snow,`leaves and snow on day ${day}`)
    if(leaves&&day>250)assert.ok(turned===0)
    // No leaf of autumn comes out from under the melting snow.
    if(snow<1&&day>240)assert.ok(yearOn(day).ground===0&&(yearOn(day).gone===1||yearOn(day).fallen===0),`old leaves on day ${day}`)
    if(!leaves&&day>200&&day<298)assert.ok(leafSize<=1)
  }
  assert.deepEqual([0,120,200,310,364].map(seasonOn),['summer','autumn','winter','spring','summer'])
})
test('three nights take about eight of the thirty seconds, and the sun never jumps',()=>{
  let before=sunPosition(hourOn(new Date(MIDSUMMER)),'summer',undefined,new Date(MIDSUMMER)).clone(),dark=0,nights=0,down=false
  for(const [i,day] of frames.entries()){
    const date=new Date(MIDSUMMER+day*864e5),sun=sunPosition((hourOn(date)+hoursAt(i/RATE))%24,'summer',undefined,date).clone(),night=sun.y<-.02
    assert.ok(sun.angleTo(before)*180/Math.PI<12,`${sun.angleTo(before)*180/Math.PI} degrees at ${i/RATE} s`)
    if(night)dark++
    if(night&&!down)nights++
    down=night;before=sun
  }
  assert.equal(nights,3)
  assert.ok(dark/RATE>6&&dark/RATE<9,`${dark/RATE} seconds of night`)
})
test('the sky takes two seconds or more to clear or to close',()=>{
  const cloud=(second:number)=>weatherAt(second).turning.cloud
  for(let t=0;t<FILM-1.3;t+=1/RATE)assert.ok(Math.abs(cloud(t+1.3)-cloud(t))<.62,`${cloud(t)} to ${cloud(t+1.3)} at ${t} s`)
  assert.equal(weatherAt(18.6).weather,'clouds')
})
test('the eye sits on the bench of the stop with the most trees, and no tram runs through it',()=>{
  const track=(at:number)=>({nearest:(x:number)=>({distance:Math.abs(x-at)})})
  const stop=(z:number,side:number,code='H1')=>({origin:{x:side*1.35,y:5,z,tx:0,tz:-1},sign:{width:3.8,side,code}})
  const trees=Array.from({length:12},(_,i)=>[-8,8].map(x=>({x,z:-260+i*9,height:12,sheds:true}))).flat(),floor=()=>5.3,crossed=()=>0
  const found=choose({x:0,z:-280},{stops:[stop(-100,1),stop(-265,1),stop(-500,1)],tracks:[track(0),track(-3.2)],trees,floor,crossed})
  assert.ok(found&&found.x>4&&found.x<5&&Math.abs(found.z+265)<2&&found.y>6.3&&found.y<6.7)
  // It looks back at the trams that come in, across the rails.
  assert.ok(-Math.cos(found.yaw)>.8&&Math.sin(found.yaw)<-.2||Math.cos(found.yaw)<-.8&&Math.sin(found.yaw)<-.2,`${found.yaw}`)
  assert.equal(choose({x:0,z:-280},{stops:[stop(-265,1)],tracks:[track(0),track(5)],trees,floor,crossed}),undefined)
  assert.equal(choose({x:0,z:-280},{stops:[stop(-900,1),stop(-265,1,'H0872')],tracks:[track(0)],trees,floor,crossed}),undefined)
})
