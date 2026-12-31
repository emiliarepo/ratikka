import {test} from 'node:test'
import assert from 'node:assert/strict'
import {DAYS,FILM,MIDSUMMER,dayAt,seasonOn,weatherOn,yearOn} from '../web/render/year.js'
import {sunPosition} from '../web/render/weather.js'
import {hourOn} from '../web/scene/year/index.js'
import {choose} from '../web/scene/year/place.js'

const RATE=30,frames=Array.from({length:FILM*RATE+1},(_,i)=>dayAt(i/RATE))
test('a year runs forward from midsummer to midsummer, and both ends are the same picture',()=>{
  assert.equal(frames[0],0)
  assert.ok(Math.abs(frames[FILM*RATE]-DAYS)<1e-9)
  for(let i=1;i<frames.length;i++)assert.ok(frames[i]>frames[i-1]&&frames[i]-frames[i-1]<1.2,`${frames[i]-frames[i-1]} days at ${i/RATE} s`)
  const {day:_,...first}=yearOn(0),{day:__,...last}=yearOn(DAYS)
  assert.deepEqual(first,{turned:0,leaves:1,leafSize:1,young:0,fallen:0,ground:0,snow:0,banks:0,fresh:0})
  assert.deepEqual({...last,fresh:0},first)
  const start=weatherOn(0),end=weatherOn(DAYS)
  assert.deepEqual(start,end)
})
test('nothing jumps from one picture to the next',()=>{
  const row=(day:number)=>{const y=yearOn(day),{turning:t,wet,spell}=weatherOn(day);return [y.turned,y.leaves,y.leafSize,y.young,y.fallen,y.ground,y.snow,y.banks,y.fresh,t.cloud,t.mist,t.fall,t.fair,t.open,wet!,spell!.degrees!/20]}
  let before=row(0)
  for(const [i,day] of frames.entries()){
    const now=row(day)
    now.forEach((v,k)=>assert.ok(Math.abs(v-before[k])<.07,`number ${k} moves by ${Math.abs(v-before[k])} at ${i/RATE} s`))
    before=now
  }
})
test('leaves are down before snow lies, and the snow is gone before the buds open',()=>{
  for(const day of frames){
    const {leaves,snow,turned,leafSize}=yearOn(day)
    assert.ok(!leaves||!snow,`leaves and snow on day ${day}`)
    if(leaves&&day>250)assert.ok(turned===0)
    if(!leaves&&day>200&&day<298)assert.ok(leafSize<=1)
  }
  assert.deepEqual([0,120,200,310,364].map(seasonOn),['summer','autumn','winter','spring','summer'])
})
test('the sun only sweeps: it is up on every day, and moves by less than two degrees in a picture',()=>{
  let before=sunPosition(12,'summer',undefined,new Date(MIDSUMMER)).clone(),low=Infinity,high=0
  for(const [i,day] of frames.entries()){
    const date=new Date(MIDSUMMER+day*864e5),sun=sunPosition(hourOn(date),'summer',undefined,date).clone(),up=Math.asin(sun.y)*180/Math.PI
    if(i)assert.ok(sun.angleTo(before)*180/Math.PI<2,`${sun.angleTo(before)*180/Math.PI} degrees at ${i/RATE} s`)
    low=Math.min(low,up);high=Math.max(high,up);before=sun
  }
  assert.ok(low>3&&low<8&&high>33&&high<42,`${low} to ${high} degrees`)
})
test('the camera stands beside a track under trees, and not in a trunk or a wall',()=>{
  const pose=(s:number,q=0)=>({x:q,y:5,z:-s,tx:0,tz:-1,yaw:0,grade:0}) as never,track=(at:number)=>({length:600,stops:[{s:330}],pose:(s:number,q=0)=>pose(s,at+q),nearest:(x:number)=>({distance:Math.abs(x-at)})}),line=track(0)
  const trees=Array.from({length:12},(_,i)=>[-8,8].map(x=>({x,z:-260-i*9,height:12,sheds:true}))).flat()
  const found=choose({x:0,z:-280},{lines:[line],trees,floor:x=>Math.abs(x)<7?5:undefined,crossed:()=>0})
  assert.ok(found&&Math.abs(found.x)<7&&Math.abs(found.x)>3&&found.y>6&&found.z<=-200&&found.z>-420)
  assert.ok(trees.every(t=>Math.hypot(t.x-found.x,t.z-found.z)>3.2))
  // The other track of the street is as good as this one, and a tram would run through the eye there.
  for(const other of [3.2,-3.2,5]){
    const both=choose({x:0,z:-280},{lines:[line,track(other)],trees,floor:()=>5,crossed:()=>0})
    assert.ok(both&&[0,other].every(at=>Math.abs(both.x-at)>=4.6),`${both?.x} beside ${other}`)
  }
  assert.deepEqual(choose({x:0,z:-280},{lines:[line],trees:[],floor:()=>5,crossed:()=>0})?.score??0,0)
})
