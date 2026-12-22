import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {test} from 'node:test'
import {gunzipSync} from 'node:zlib'
import {readMetro} from '../web/travel/metro/data.js'
import {MetroJourney,type MetroSave} from '../web/travel/metro/journey.js'
import {metroService,type MetroService} from '../web/travel/metro/service.js'

const current=process.env.METRO_FILE??'web/city/metro.rc'
const old=process.env.PREVIOUS_METRO_FILE??''
const load=(file:string)=>metroService(readMetro(JSON.parse(gunzipSync(readFileSync(file)).toString())))

function compare(before:MetroJourney,service:MetroService){
  const copy=new MetroJourney(service,[])
  const save:MetroSave=JSON.parse(JSON.stringify(before.save()))
  for(const legacy of [false,true]){
    if(legacy&&save.train)delete save.train.origin
    assert.ok(copy.restore(save))
    assert.equal(copy.station.id,before.station.id)
    assert.equal(copy.clock,before.clock)
    assert.equal(copy.mode,before.mode)
    assert.equal(copy.direction,before.direction)
    assert.deepEqual(copy.person,before.person)
    if(!before.train)continue
    const a=before.train,b=copy.train!
    assert.equal(b.run.id,a.run.id)
    assert.equal(b.speed,a.speed)
    assert.equal(b.doors,a.doors)
    assert.equal(copy.route.stops[b.next].station,before.route.stops[a.next].station)
    if(a.stop!==undefined)assert.equal(copy.route.stops[b.stop!].station,before.station.id)
    const p=before.route.pose(a.s),q=copy.route.pose(b.s)
    assert.ok(Math.hypot(p.x-q.x,p.y-q.y,p.z-q.z)<.025,before.station.fi+' world pose')
    if(service===before.service)assert.equal(b.s,a.s)
    const start=b.s
    copy.advance(1/60,{})
    assert.ok(Math.abs(copy.train!.s-start-a.speed/60)<.001,'continued without a jump')
  }
}

test('Continue keeps the same train, platform and world position after adding western stations',
  {skip:!existsSync(old)||!existsSync(current)},()=>{
  const eight=load(old),ten=load(current)
  assert.equal(eight.stations.length,8)
  assert.equal(ten.stations.length,10)
  for(const service of [eight,ten]){
    const j=new MetroJourney(service,[])
    for(const direction of [0,1] as const)for(let index=0;index<service.stations.length;index++){
      const check=()=>{
        compare(j,service)
        if(service===eight)compare(j,ten)
      }
      j.start({mode:'walk',direction,index,time:43200})
      check()
      if(index===service.stations.length-1)continue
      for(const line of ['M1','M2'] as const)for(const mode of ['drive','ride'] as const){
        j.start({mode,direction,index,time:43200,line})
        check()
        if(mode==='drive')assert.ok(j.toggleDoors())
        j.advance(28,{power:1})
        assert.ok(j.train!.speed>0)
        check()
      }
    }
  }
})
