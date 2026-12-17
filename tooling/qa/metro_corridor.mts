// The Python gate checks archive identity before passing the ordered chain.
// Use the game's actual data reader, save serializer and station routing here.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {readMetro,type MetroData} from '../web/metro/data.js'
import {metroService,type MetroService} from '../web/metro/service.js'
import {MetroJourney} from '../web/metro/journey.js'
import {accessPoints} from '../web/metro/entrances/index.js'
import {getStationProfile} from '../web/metro/stations/profiles.js'
import {passage} from '../web/metro/passage/layout.js'
import {platformFor} from '../web/metro/stations/frame.js'

const directions=[0,1] as const
const lines=['M1','M2'] as const
const modes=['drive','ride'] as const

function compare(a:MetroJourney,b:MetroJourney){
  assert.equal(a.clock,b.clock)
  assert.equal(a.mode,b.mode)
  assert.equal(a.station.id,b.station.id)
  assert.equal(a.direction,b.direction)
  if(a.walking){
    assert.deepEqual(b.person,a.person)
    return 0
  }
  const f=a.train!,g=b.train!
  assert.equal(f.run.id,g.run.id)
  assert.equal(f.offset,g.offset)
  assert.ok(Math.abs(f.doors-g.doors)<.001)
  assert.ok(Math.abs(f.speed-g.speed)<.003,'speed discontinuity')
  if(f.next<a.route.stops.length)assert.equal(a.route.stops[f.next].station,b.route.stops[g.next].station)
  else assert.equal(f.stop,a.route.stops.length-1,'left playable corridor')
  assert.equal(f.stop===undefined?null:a.route.stops[f.stop].station,
               g.stop===undefined?null:b.route.stops[g.stop].station)
  const p=a.route.pose(f.s),q=b.route.pose(g.s)
  const drift=Math.hypot(p.x-q.x,p.y-q.y,p.z-q.z)
  assert.ok(drift<.025,'pose discontinuity '+[f.run.id,a.station.fi,f.s,g.s,drift])
  return drift
}

function migrate(old:MetroService,next:MetroService){
  const from=old.stations.length,to=next.stations.length
  const j=new MetroJourney(old,[]),source=new MetroJourney(old,[]),target=new MetroJourney(next,[])
  let samples=0,holds=0,maxDrift=0
  const check=(held=false)=>{
    const original=j.save()
    assert.ok(original)
    if(held)assert.ok(original.holds?.length)
    // The original eight-stop client had neither origin nor dispatch
    // metadata. First-generation ten-stop holds lacked a section marker.
    for(const legacy of from===8&&!held||from===10&&held?[false,true]:[false]){
      const save=structuredClone(original)
      if(legacy&&from===8){delete save.holds;if(save.train)delete save.train.origin}
      if(legacy&&from===10)for(const h of save.holds!)delete h.section
      assert.ok(source.restore(save))
      assert.ok(target.restore(save),'rejected save '+[from,to,save.station,save.direction,legacy])
      const measure=()=>{maxDrift=Math.max(maxDrift,compare(source,target))}
      measure()
      if(save.train){
        for(let i=0;i<(held?200:1);i++){
          const dt=held?1:1/60
          source.advance(dt,{})
          target.advance(dt,{})
          measure()
        }
      }
      samples++
      if(held)holds++
    }
  }
  for(const direction of directions){
    for(let index=0;index<from;index++){
      j.start({mode:'walk',direction,index,time:43200})
      check()
      if(index===from-1)continue
      for(const line of lines)for(const mode of modes){
        j.start({mode,direction,index,time:43200,line})
        check()
        if(mode==='drive')assert.ok(j.toggleDoors())
        j.advance(28,{power:1})
        assert.ok(j.train!.speed>0)
        check()
      }
    }
    // Keep the full hold replay on a shared stretch: at the old end the
    // short run intentionally alights while the extended run carries on.
    const index=old.routes[direction].stations.findIndex(s=>s.id===(direction?'1000106':'1000102'))
    for(const line of lines){
      j.start({mode:'drive',index,direction,line,time:43200})
      j.advance(270,{})
      j.train!.s-=6
      assert.ok(j.alight()&&j.board())
      check(true)
    }
  }
  return {from,to,samples,holds,maxDrift}
}

function approaches(data:MetroData){
  const points=accessPoints(data.stations)
  let routes=0
  for(const station of data.stations){
    assert.equal(getStationProfile(station.id)?.id,station.id,'missing station model '+station.fi)
    for(const door of station.entrances){
      const point=points.find(p=>p.entrance===door.id)
      assert.ok(point)
      assert.equal(point.station,station.id)
      assert.equal(point.label,door.id==='n1369465775'?'B':door.label)
      for(const direction of directions){
        const route=passage(station,point,direction)
        const deck=platformFor(station,direction).entrances.find(e=>e.id===door.id)!
        const link=route.keila?.link??route.harbour
        const start=link?.b===door.id?link.side(0):route.sample(0)
        const end=route.sample(route.length),[x,y,z]=deck.landing
        assert.ok(Math.hypot(start.x-point.x,start.y-point.y,start.z-point.z)<.01,door.id+' street')
        assert.ok(Math.cos(start.bearing-point.bearing)<-.999,door.id+' wrong approach')
        assert.ok(Math.hypot(end.x-x,end.y-y,end.z-z)<.01,door.id+' wrong deck')
        assert.equal(route.entrance,door.id)
        assert.equal(route.label,door.label)
        const hall=route.hall
        assert.ok(hall&&hall.stationId===station.id&&hall.activeExit===door.label,door.id+' missing or wrong hall')
        assert.ok(hall.end>hall.start&&hall.start>=0&&hall.end<=route.length,door.id+' misplaced hall')
        assert.ok(route.flights.length>0,door.id+' missing escalators')
        routes++
      }
    }
  }
  assert.equal(routes,points.length*2)
  return {doors:points.length,routes}
}

const [mode,...files]=process.argv.slice(2)
assert.ok((mode==='rail-only'||mode==='playable')&&files.length,'use qa/metro_corridor.py')
const data=files.map(file=>readMetro(JSON.parse(gunzipSync(readFileSync(file)).toString())))
const services=data.map(metroService)
const migrations=services.flatMap((before,i)=>services.slice(i).map(after=>migrate(before,after)))
console.log(JSON.stringify({mode:'migration',migrations}))
if(mode==='playable')console.log(JSON.stringify({mode:'approaches',...approaches(data.at(-1)!)}))
