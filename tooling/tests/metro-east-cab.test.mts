import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {readEastService,readTapiolaPreview} from '../web/metro/data.js'
import {MetroJourney} from '../web/metro/journey.js'
import {metroEastCabPractice,metroService} from '../web/metro/service.js'
import {M300_LENGTH} from '../web/metro/m300/index.js'

const east=process.env.METRO_EAST_CAB||'web/city/metro-east-preview.rc'
const west=process.env.METRO_TAPIOLA_BASE||'web/city/metro-tapiola-preview.rc'
const read=(file:string)=>JSON.parse(gunzipSync(readFileSync(file)).toString())
const skip=!existsSync(east)
const part=(s:number)=>s.toFixed(5)

test('explicit 16 cab keeps scheduled Ride + west practice and refuses covered manual positions',{skip},()=>{
  const data=readEastService(read(east)),timetable=metroService(data),cab=metroEastCabPractice(data)
  assert.equal(timetable.tapiola?.duties.length,876)
  assert.equal(timetable.eastCabPractice,false)
  assert.equal(cab.eastCabPractice,true)
  assert.equal(cab.tapiola,undefined)
  for(const d of [0,1] as const){
    const floor=cab.routes[d].stops[0].s,last=cab.routes[d].stops.at(-1)!.s
    const j=new MetroJourney(cab,[])
    j.start({mode:'drive',index:0,direction:d,time:43200,line:'M2'})
    assert.equal(j.train?.s,floor)
    const snapshot=j.save()!
    assert.ok(!new MetroJourney(timetable,[]).restore(snapshot))
    for(const bad of [floor-1,last+1,last+100]){
      const mutation=structuredClone(snapshot)
      mutation.train!.s=bad
      assert.equal(new MetroJourney(cab,[]).restore(mutation),false)
    }
    assert.deepEqual(timetable.routes[d].runs.map(r=>r.calls),cab.routes[d].runs.map(r=>r.calls))
  }
  if(existsSync(west)){
    const raw=read(west),data=readTapiolaPreview(raw,true)
    assert.throws(()=>metroEastCabPractice(data),/qualified through tracks/)
    assert.equal(metroService(data).tapiolaCabPractice,true)
    assert.equal(metroService(data).eastCabPractice,false)
    assert.equal(metroService(readTapiolaPreview(raw)).tapiola?.duties.length,876)
  }
})

test('16 full manual passenger itineraries and late traffic in both directions',{skip},()=>{
  const svc=metroEastCabPractice(readEastService(read(east)))
  for(const d of [0,1] as const)for(const line of ['M1','M2'] as const)for(const delayed of [false,true]){
    const j=new MetroJourney(svc,[]),r=svc.routes[d],legs=r.stops.length-1
    j.start({mode:'drive',index:0,direction:d,line,time:43200})
    const t=()=>j.train!
    const run=t().run
    assert.equal(run.trip.line,line)
    const min=(1/60),wall=delayed?[.33,min,1/15,.24,min]:[1/15,1/60]
    let pairs=0,gap=Infinity,held=0,ticks=0,exact=0,stalls=0
    const audit=()=>{
      assert.ok(t().s>=r.stops[0].s-1e-6&&t().s<=r.stops[legs].s+1e-6)
      assert.ok(!t().path&&!t().fitTail)
      for(const row of j.frames(d)){
        if(row.run===run||Math.abs(row.s-t().s)>550)continue
        const n=Math.abs(row.s-t().s)-M300_LENGTH
        assert.ok(n>=-.02,`${line} D${d} late ${delayed}: overlap ${part(n)} at ${part(j.clock)} ${row.run.id}; train ${part(t().s)} ${part(row.s)} stop ${t().stop}`)
        gap=Math.min(gap,n);pairs++
      }
    }
    const resume=()=>{
      const save=j.save()!,clone=new MetroJourney(svc,[])
      assert.ok(clone.restore(save),JSON.stringify(save))
      const q=clone.train!
      assert.deepEqual(clone.save(),save)
      assert.deepEqual(r.pose(q.s),r.pose(t().s))
      exact++
    }
    audit();resume()
    if(delayed){
      for(let k=0;k<1100;k++){
        j.advance(.33,{power:1});if(k%9===0)audit()
      }
      assert.equal(t().s,r.stops[0].s)
      held+=j.save()!.holds?.filter(row=>row.runId!==run.id).length??0
      resume()
    }
    for(let i=1;i<=legs;i++){
      const target=r.stops[i].s,old=t().s
      assert.equal(t().stop,i-1)
      assert.ok(j.toggleDoors())
      let stallDone=false,resumed=false
      for(let k=0;k<26000;k++){
        const f=t()
        if(f.stop===i)break
        const dt=wall[k%wall.length],dist=target-f.s,s=f.speed
        const anticipated=s+1.12*dt
        const cutoff=(s*s+anticipated*anticipated)/5+(s+anticipated)*dt/4+1.0
        assert.ok(dist>-10,`overshot ${r.stops[i].station} ${dist} D${d}`)
        const brakes=dist<285&&s>11||dist<cutoff
        if(delayed&&!stallDone&&i===legs-1&&f.s>=old+520&&dist>350){
          stallDone=true
          for(let n=0;n<680;n++){
            j.advance(.33,{emergency:true});if(n%8===0)audit()
          }
          assert.equal(t().speed,0)
          const still=t().s
          for(let n=0;n<25;n++)j.advance(.33,{brake:1})
          assert.equal(t().s,still,'brake is not reverse authority')
          held+=j.save()!.holds?.filter(row=>row.runId!==run.id).length??0
          assert.equal(j.toggleDoors(),false)
          resume();stalls++
        }else{
          j.advance(dt,brakes?{brake:1}:{power:1})
          if(!resumed&&f.s-old>300&&f.speed>3){resume();resumed=true}
        }
        if(k%11===0)audit()
        ticks++
      }
      assert.equal(t().stop,i,`arrival ${r.stops[i].station} ${d} ${line}`)
      assert.equal(t().speed,0)
      assert.ok(Math.abs(t().s-target)<2.5,`marker ${r.stops[i].station} ${part(t().s-target)}`)
      assert.equal(t().doors,0)
      assert.equal(j.toggleDoors(),true)
      for(let k=0;k<8;k++){j.advance(.33,{power:1});audit()}
      assert.equal(t().doors,1)
      assert.equal(j.station.id,r.stops[i].station)
    }
    const terminal=t().s
    assert.ok(j.toggleDoors())
    for(let k=0;k<300;k++){
      j.advance(.33,{power:1});if(k%6===0)audit()
    }
    assert.equal(t().s,terminal)
    assert.equal(t().speed,0)
    assert.ok(j.toggleDoors())
    for(let k=0;k<8;k++)j.advance(.33,{})
    resume()
    assert.ok(j.alight(),'manual end can step off towards its own deck')
    assert.equal(j.station.id,r.stops[legs].station)
    assert.ok(!j.canBoard(),'no boarding in the outbound through direction')
    if(delayed)assert.ok(held>0&&stalls>0)
    console.log(JSON.stringify({direction:d,line,delayed,terminal:j.station.id,ticks,pairs,gap:part(gap),held,exact,stalls}))
  }
})
