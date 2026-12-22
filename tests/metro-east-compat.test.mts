import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {test} from 'node:test'
import {gunzipSync} from 'node:zlib'
import {readMetro} from '../web/travel/metro/data.js'
import {MetroJourney} from '../web/travel/metro/journey.js'
import {alight,board} from './fixtures/metro-doors.mjs'
import {metroService,type MetroService} from '../web/travel/metro/service.js'

const old=(n:string)=>'.local/metro-'+n+'/metro.rc'
const load=(n:string)=>metroService(readMetro(JSON.parse(gunzipSync(readFileSync(old(n))).toString())))
const east=['1000109','1000110','1000111']
// Isolate chainage and save format using the real archived service and
// old rail, while the actual eastern physical profile is still gated.
// Never reuse this test route or its placeholder positions in a pack.
function extend(base:MetroService,direction:0|1,prefixSides:string[],suffixSides:string[]){
  const p=prefixSides.length,delta=p*1500
  const route=base.routes[direction],other={...route}
  const station=(id:string)=>({...route.stations[0],id})
  const stop=(id:string,s:number)=>({...route.stops[0],station:id,s})
  other.stations=[...prefixSides.map(station),...route.stations,...suffixSides.map(station)]
  other.stops=[...prefixSides.map((id,i)=>stop(id,353+i*1500)),
    ...route.stops.map(r=>({...r,s:r.s+delta})),
    ...suffixSides.map((id,i)=>stop(id,route.stops.at(-1)!.s+delta+1500*(i+1)))]
  other.pose=s=>route.pose(s-delta)
  const routes=[...base.routes]
  routes[direction]=other
  return {service:{...base,routes},delta,p}
}

test('published pre-origin westbound Ride/Drive saves rebase against the eight-stop Kulosaari origin',
  {skip:!existsSync(old('kulosaari'))},()=>{
    const source=load('kulosaari'),e=extend(source,1,[...east].reverse(),['1000118','1000119'])
    for(const mode of ['ride','drive'] as const)for(const age of [0,130]){
      const current=new MetroJourney(source,[]),restored=new MetroJourney(e.service,[])
      current.start({mode,direction:1,index:2,time:43200,line:'M2'})
      if(age){
        if(mode==='drive')assert.ok(current.toggleDoors())
        for(let i=0;i<age;i++)current.advance(.33,{power:1})
        assert.ok(current.train!.speed>0)
      }
      const save=current.save()!
      delete save.train!.origin
      assert.ok(restored.restore(save))
      const resumed=restored.save()!
      assert.equal(resumed.train!.next,save.train!.next+e.p)
      assert.equal(resumed.time,save.time)
      assert.ok(Math.abs(resumed.train!.s-e.delta-save.train!.s)<.00001)
      const a=current.route.pose(save.train!.s),b=restored.route.pose(resumed.train!.s)
      assert.ok(Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)<.00001)
      assert.equal(resumed.train!.runId,save.train!.runId)
      assert.equal(resumed.train!.doors,save.train!.doors)
      assert.equal(restored.restore({...save,station:'1000111'}),false,'no phantom old Itäkeskus save')
      assert.equal(restored.restore({...save,train:{...save.train!,next:99}}),false)
    }
})

test('old unmarked ten-stop holds align at both ends, preserving the parked berth and times',
  {skip:!existsSync(old('koivusaari'))},()=>{
    const source=load('koivusaari')
    for(const direction of [0,1] as const){
      const e=extend(source,direction,direction===0?['2000103','2000102','2000101']:[...east].reverse(),
        direction===0?east:['2000101','2000102','2000103'])
      const current=new MetroJourney(source,[]),restored=new MetroJourney(e.service,[])
      current.start({mode:'drive',direction,index:2,time:43200,line:'M1'})
      current.advance(380,{})
      current.train!.s-=6
      assert.ok(alight(current)&&board(current))
      const save=current.save()!
      assert.ok(save.holds?.length&&save.holds.some(r=>r.parked!==undefined))
      for(const row of save.holds)delete row.section
      assert.ok(restored.restore(save))
      const resumed=restored.save()!
      for(const [i,row] of save.holds.entries()){
        const next=resumed.holds![i]
        assert.equal(next.runId,row.runId)
        assert.deepEqual(next.shifts.slice(e.p,e.p+row.shifts.length),row.shifts)
        assert.equal(next.shifts.length,17)
        if(row.parked!==undefined){
          assert.ok(Math.abs(next.parked!-e.delta-row.parked)<.00001)
          assert.equal(next.arrived,row.arrived!+e.p)
        }
      }
      const wrong=structuredClone(save)
      wrong.holds![0].shifts.shift()
      assert.equal(restored.restore(wrong),false,'do not infer a different historical section')
    }
})
