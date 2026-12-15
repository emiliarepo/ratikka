import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {test} from 'node:test'
import {readMetro} from '../web/metro/data.js'
import {metroService,week} from '../web/metro/service.js'
import {MetroJourney} from '../web/metro/journey.js'
import {stationFrame} from '../web/metro/stations/frame.js'
import {M300_LENGTH} from '../web/metro/m300/index.js'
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
    assert.equal(j.alight(),true)
    assert.equal(j.mode,'walk')
    assert.ok(j.canBoard())
    assert.equal(j.board(),true)
    assert.equal(j.train!.run.id,trip)
    const calls=new Set<number>()
    const duration=j.train!.run.calls.at(-1)!.depart-j.train!.run.calls[0].depart+10
    for(let i=0;i<duration*hz&&!j.walking;i++){
      j.advance(1/hz,{})
      const f=j.train
      if(!f)break
      if(f.speed>0)assert.equal(j.alight(),false)
      if(f.doors===1)calls.add(f.stop!)
    }
    assert.deepEqual([...calls],[...j.route.stops.keys()])
    assert.equal(j.mode,'walk')
    assert.equal(j.station.id,service.routes[direction].stations.at(-1)!.id)
    assert.ok(j.arrived)
    assert.equal(j.board(),false)
    j.wait()
    assert.equal(j.direction,1-direction)
    assert.ok(j.canBoard())
    assert.equal(j.board(),true)
    assert.notEqual(j.train!.run.id,trip)
  }
})

test('all station landing points and door positions meet the walkable platform at both frame rates',packed,()=>{
  const service=source()
  for(const [index,station] of service.stations.entries())for(const entrance of station.entrances){
    for(const hz of [15,60]){
      const j=new MetroJourney(service,[])
      j.start({mode:'walk',direction:0,index,time:week-1,entrance:entrance.id})
      assert.equal(j.nearestExit()!.id,entrance.id)
      assert.equal(j.station.id,station.id)
      j.wait()
      assert.equal(j.train,undefined)
      assert.ok(j.clock>=week)
      assert.ok(j.canBoard())
      for(let i=0;i<5*hz;i++)j.advance(1/hz,{forward:1,run:true})
      const platform=stationFrame(station)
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
      let max=0
      for(let n=0;n<120*hz;n++){
        j.advance(1/hz,{power:1})
        const f=j.train!
        if(f.stop===stop)break
        if(f.speed>0){
          assert.equal(j.toggleDoors(),false)
          assert.equal(f.doors,0)
          max=Math.max(max,f.speed)
        }
        assert.ok(f.speed<=j.route.limit(f.s)+.01)
      }
      assert.equal(j.train!.s,j.route.stops[stop].s)
      assert.ok(max>13)
      assert.equal(j.train!.speed,0)
      assert.ok(j.toggleDoors())
      for(let n=0;n<3*hz;n++)j.advance(1/hz,{})
      assert.equal(j.train!.doors,1)
    }
    assert.equal(j.alight(),true)
    assert.equal(j.station.id,j.route.stations.at(-1)!.id)
  }
})
