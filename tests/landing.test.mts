import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {test} from 'node:test'
import type {Chart} from '../web/ui/landing/trip.js'

const {at,last,moment,pictures,sign,stations,steps,track}=await import('../web/ui/landing/trip.js')
const chart=JSON.parse(await readFile(new URL('../web/landing/map.json',import.meta.url),'utf8')) as Chart
const tracks=chart.rides.map(track)

test('the trip never jumps where the map can be seen, also when it changes lines',()=>{
  const width=1440,step=1/4000
  let before=moment(tracks,0),worst=0
  for(let u=step;u<last;u+=step){
    const now=moment(tracks,u),open=pictures(now)
    if(open.behind<1&&open.ahead<1&&now.step===before.step){
      const scale=width/now.span
      const move=Math.hypot(now.focus[0]-before.focus[0],now.focus[1]-before.focus[1])*scale
      const pan=Math.hypot(now.centre[0]-before.centre[0],now.centre[1]-before.centre[1])*scale
      const zoom=Math.abs(Math.log(now.span/before.span))*width/2
      worst=Math.max(worst,move,pan,zoom)
    }
    // Stations are where one step hands over to the next, and only a picture may hide a difference.
    else if(now.step!==before.step)assert.ok(pictures(moment(tracks,now.step)).behind===1,'a picture covers station '+now.step)
    before=now
  }
  assert.ok(worst<4,`the map moves ${worst.toFixed(1)} px in a 4000th of a step`)
})

test('a new line starts where the walk to it ends',()=>{
  let changes=0
  let line:string|undefined
  for(let u=.3;u<last-.1;u+=.002){
    const now=moment(tracks,u),words=sign(tracks,now)
    assert.ok(words?.name,'the sign has a name at '+u.toFixed(3))
    if(line!==undefined&&words.line!==line){
      changes++
      assert.equal(words.kind,'change',`line ${line} becomes ${words.line} on foot`)
    }
    line=words.line
  }
  assert.equal(changes,3)
})

test('every stop of the trip is on the map and its sign agrees',()=>{
  for(let i=1;i<last;i++){
    const words=sign(tracks,moment(tracks,i))
    assert.equal(words?.line,stations[i].line)
    assert.equal(words?.name,stations[i].stop)
    assert.ok(chart.rides.some(ride=>ride.line===stations[i].line&&ride.stops.some(stop=>stop[0]===stations[i].stop)))
  }
  assert.equal(sign(tracks,moment(tracks,0)),undefined)
  assert.equal(steps.length,stations.length-1)
  for(const {legs} of steps)assert.ok(Math.abs(legs.reduce((sum,leg)=>sum+leg.share,0)-1)<1e-9)
})

test('a waiting vehicle has its tail straight behind the start of its track',()=>{
  const line=track({line:'1',path:[0,0,10,0,10,10],stops:[]})
  assert.deepEqual(at(line,-5),[-5,0])
  assert.deepEqual(at(line,15),[10,5])
  assert.deepEqual(at(line,99),[10,10])
})
