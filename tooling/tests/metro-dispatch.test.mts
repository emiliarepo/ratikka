import assert from 'node:assert/strict'
import {test} from 'node:test'
import {MetroJourney} from '../web/metro/journey.js'
import {metroService} from '../web/metro/service.js'
import {M300_LENGTH} from '../web/metro/m300/index.js'
import type {Station} from '../web/metro/stations/frame.js'

// CI has no packed Helsinki tiles. Use the actual timetable fitter, train
// motion and dispatcher on a straight line with synthetic platform islands.
function fixture(extended=false){
  const first=extended?-2:0
  const indices=Array.from({length:4-first},(_,i)=>i+first)
  const stations=indices.map((i):Station=>{
    const x=600*i,id=i===-2?'1000119':i===-1?'1000118':String(1000101+i)
    return {id,fi:id,sv:id,platform:[[x-48,1.1,4],[x+48,1.1,4],[x+48,1.1,-4],[x-48,1.1,-4]],
      entrances:[{id:id+'-A',label:'A',x,y:0,z:0,landing:[x,1.1,0]}]}
  })
  const zero=353.279-600*first,date='2026-12-14'
  return metroService({week:date,stations,directions:[{
    id:0,limits:[[0,80]],points:[[0,-zero,0,5.6],[zero+2100,2100,0,5.6]],
    stops:stations.map(({id},i)=>({station:id,code:id,stopId:id,s:353.279+600*i,side:'left'})),
    trips:[-90,0,90,180].map(offset=>{
      const departures=indices.map(i=>43200+offset+150*i)
      return {id:String(offset),date,line:'M1',fi:'End',sv:'End',departures,arrivals:departures}
    }),
  }]})
}

test('full power after a missed stop cannot overtake the preceding scheduled M300',()=>{
  const j=new MetroJourney(fixture(),[])
  j.start({mode:'drive',direction:0,index:0,time:43200})
  assert.ok(j.toggleDoors())
  let closest=Infinity
  for(let i=0;i<60*500&&j.train!.stop!==3;i++){
    j.advance(1/60,{power:1})
    const ahead=j.frames(0).find(f=>f.run.order===0)
    if(ahead)closest=Math.min(closest,ahead.s-j.train!.s)
  }
  assert.ok(closest>=M300_LENGTH+3-1e-6&&closest<M300_LENGTH+4)
  assert.equal(j.train!.stop,3)
})

test('handover and reload retain the actual berth and the delayed departure',()=>{
  const j=new MetroJourney(fixture(),[])
  j.start({mode:'drive',direction:0,index:1,time:43200})
  j.advance(180,{})
  j.train!.s-=6
  const parked=j.train!.s
  assert.ok(j.alight()&&j.board())
  const copy=new MetroJourney(fixture(),[])
  assert.ok(copy.restore(JSON.parse(JSON.stringify(j.save()))))
  copy.advance(2,{})
  assert.equal(copy.train!.s,parked)
  assert.equal(copy.train!.doors,1)
  copy.advance(6,{})
  assert.ok(copy.train!.s>parked)
  assert.equal(copy.train!.doors,0)
})

test('legacy train saves are anchored to their old track when western stations are prepended',()=>{
  const j=new MetroJourney(fixture(),[]),copy=new MetroJourney(fixture(true),[])
  j.start({mode:'drive',direction:0,index:0,time:43200})
  assert.ok(j.toggleDoors())
  j.advance(20,{power:1})
  const save=j.save()!
  delete save.train!.origin
  assert.ok(copy.restore(save))
  assert.equal(copy.train!.next,3)
  assert.ok(Math.abs(copy.route.pose(copy.train!.s).x-j.route.pose(j.train!.s).x)<1e-6)
})
