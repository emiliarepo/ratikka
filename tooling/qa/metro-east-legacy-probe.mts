import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {readMetro} from '../web/metro/data.js'
import {metroService,type MetroService} from '../web/metro/service.js'
import {MetroJourney} from '../web/metro/journey.js'
import {Dispatch} from '../web/metro/dispatch.js'

const [older='.local/metro-ruoholahti/metro.rc',held='.local/metro-koivusaari/metro.rc']=process.argv.slice(2).filter(x=>!x.startsWith('--'))
const service=(path:string)=>metroService(readMetro(JSON.parse(gunzipSync(readFileSync(path)).toString())))

// Isolate prefix indexing from eastern geometry and timetable fitting.
// The added placeholder is not a rail scene, service plan or playable pack.
function shifted(svc:MetroService):MetroService{
  const west=svc.routes[1],delta=1400
  return {...svc,routes:[svc.routes[0],{...west,
    stops:[{...west.stops[0],station:'1000109',s:350},...west.stops.map(x=>({...x,s:x.s+delta}))],
    pose:s=>west.pose(s-delta),
  }]}
}

const eight=service(older)
assert.equal(eight.stations.length,8)
const old=new MetroJourney(eight,[])
old.start({mode:'ride',direction:1,index:2,time:43200,line:'M2'})
old.advance(38,{})
const saved=old.save(),comparison=new MetroJourney(shifted(eight),[])
assert.ok(saved?.train&&old.train)
const origin=old.route.pose(old.train.s)
let broken=0
for(const legacy of [false,true]){
  const snap=structuredClone(saved)
  if(legacy)delete snap.train!.origin
  const accepted=comparison.restore(snap)
  const p=accepted?comparison.route.pose(comparison.train!.s):null
  const xyz=p?Math.hypot(p.x-origin.x,p.y-origin.y,p.z-origin.z):null
  if(xyz===null||xyz>.025)broken++
  console.log(JSON.stringify({checkpoint:'eight-west',legacy,accepted,xyzDriftMetres:xyz}))
}

const ten=service(held)
assert.equal(ten.stations.length,10)
const pending=new MetroJourney(ten,[])
pending.start({mode:'drive',direction:1,index:3,time:43200,line:'M1'})
pending.advance(270,{})
assert.ok(pending.train)
pending.train.s-=6
assert.ok(pending.alight()&&pending.board())
const holds=pending.save()?.holds
assert.ok(holds?.length,'Real delayed timetable witness required')
for(const legacy of [false,true]){
  const rows=structuredClone(holds)
  if(legacy)for(const h of rows)delete h.section
  const accepted=new Dispatch().load(shifted(ten),rows)
  if(!accepted)broken++
  console.log(JSON.stringify({checkpoint:'ten-west-holds',legacy,accepted,rows:rows.length}))
}

if(process.argv.includes('--require-fixed'))assert.equal(broken,0,'East prefix legacy migrations failed')
