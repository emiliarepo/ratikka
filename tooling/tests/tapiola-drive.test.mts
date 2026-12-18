import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {test} from 'node:test'
import {gunzipSync} from 'node:zlib'
import {readMetro,readTapiolaPreview} from '../web/metro/data.js'
import {metroService,week} from '../web/metro/service.js'
import {MetroJourney} from '../web/metro/journey.js'

const packed='.local/tapiola-drive/metro-tapiola-preview.rc'
const old='.local/metro-aalto/metro.rc'
const withH='.local/tapiola-helmakuja/metro-tapiola-preview.rc'
const available=existsSync(packed)&&existsSync(old)
const bytes=(name:string)=>JSON.parse(gunzipSync(readFileSync(name)).toString())
const data=()=>readTapiolaPreview(bytes(packed))
const near=(a:number,b:number,e=.005)=>assert.ok(Math.abs(a-b)<e,a+' != '+b)

test('private Tapiola pack preserves the shared service and regular parser refuses it',{skip:!available},()=>{
  assert.throws(()=>readMetro(bytes(packed)),/Invalid metro private preview/)
  const previous=metroService(readMetro(bytes(old))),now=metroService(data())
  for(const [i,r] of now.routes.entries()){
    const p=previous.routes[i]
    assert.equal(r.stops.length,13)
    for(const [k,c] of r.runs.entries()){
      assert.equal(c.id,p.runs[k].id)
      assert.deepEqual(i===0?c.calls.slice(1):c.calls.slice(0,-1),p.runs[k].calls)
    }
  }
  assert.equal(now.tapiola!.duties.length,876)
  assert.equal(now.routes[0].runs.filter(f=>f.trip.line==='M2'&&f.trip.tapiolaCall==='through').length,67)
})

test('in actual MetroJourney, M1 and M2 both reach Tapiola and board the other direction',{skip:!available},()=>{
  const service=metroService(data())
  for(const hz of [15,60])for(const line of ['M1','M2'] as const){
    const j=new MetroJourney(service,[])
    j.start({mode:'ride',index:11,direction:1,line,time:43200})
    const trip=j.train!.run
    assert.equal(j.station.id,'2000102')
    const at=trip.calls.at(-1)!.depart+j.train!.offset
    assert.ok(at-j.clock<240&&at-j.clock>100)
    for(let i=0;j.clock<at&&i<14400;i++)j.advance(1/hz,{})
    assert.equal(j.station.id,'2000103')
    assert.ok(j.walking,'passenger must alight at the playable limit')
    assert.ok(j.wait(0)&&j.canBoard()&&j.board())
    assert.equal(j.direction,0)
    const train=j.train!
    const point=j.route.pose(train.s)
    const copy=new MetroJourney(service,[])
    assert.ok(copy.restore(j.save()!))
    near(copy.clock,j.clock)
    near(copy.route.pose(copy.train!.s).x,point.x)
    near(copy.route.pose(copy.train!.s).z,point.z)
    assert.equal(copy.train!.run.id,train.run.id)
    assert.equal(j.takeOver(),false)
    const next=train.run.calls[1].arrive+train.offset+5
    for(let i=0;j.clock<next&&i<14400;i++)j.advance(1/hz,{})
    assert.equal(j.station.id,'2000102')
  }
})

test('same M2 train traverses all physical stages and hands off everywhere in exact weekly service',{skip:!available},()=>{
  const service=metroService(data()),t=service.tapiola!
  const j=new MetroJourney(service,[])
  for(const d of t.duties)for(const offset of [0,week]){
    const ticks=d.times.map(v=>v+offset)
    const end=d.end+offset
    const frames=(clock:number)=>{
      j.clock=clock
      return [...j.frames(1),...j.frames(0)].filter(a=>t.id(a.run)===d.id&&a.offset===offset)
    }
    const last=frames(ticks[0]-.01)
    assert.equal(last.length,1);assert.equal(last[0].run,d.input);assert.ok(!last[0].path)
    const start=frames(ticks[0])
    assert.equal(start.length,1);assert.equal(start[0].run,d.input);assert.ok(start[0].path)
    const a=service.routes[1].pose(last[0].s),b=start[0].path!.pose(start[0].s)
    near(a.x,b.x,.01);near(a.z,b.z,.01);near(a.y,b.y,.01)
    const reverse=frames(ticks[2]-1e-4).find(x=>x.run===d.input)!
    const departed=frames(ticks[2]).find(x=>x.run===d.output)!
    assert.equal(reverse.speed,0);assert.equal(departed.speed,0)
    const before=reverse.path!.pose(reverse.s),after=departed.path!.pose(departed.s)
    near(before.x,after.x);near(before.y,after.y);near(before.z,after.z)
    assert.ok(before.tx*after.tx+before.tz*after.tz<-.999)
    const passing=frames(end-.001)
    assert.equal(passing.length,1);assert.equal(passing[0].doors,0);assert.ok(passing[0].path)
    const arrive=frames(end)
    assert.equal(arrive.length,1);assert.ok(!arrive[0].path)
    const x=passing[0].path!.pose(passing[0].s),y=service.routes[0].pose(arrive[0].s)
    near(x.x,y.x,.01);near(x.y,y.y,.01);near(x.z,y.z,.01)
    assert.equal(arrive[0].run,d.output)
  }
})

test('old 12-station Ride and Walk migrate without moving on the shared rail',{skip:!available},()=>{
  const old=metroService(readMetro(bytes('.local/metro-aalto/metro.rc'))),now=metroService(data())
  for(const direction of [0,1] as const)for(const mode of ['ride','walk'] as const){
    const j=new MetroJourney(old,[]),next=new MetroJourney(now,[])
    const index=j.service.routes[direction].stops.findIndex(s=>s.station==='1000103')
    j.start({mode,direction,time:43200,line:'M1',index})
    if(mode==='ride')j.advance(34,{})
    const saved=j.save()!
    assert.ok(next.restore(saved))
    const after=next.save()!
    assert.deepEqual(after.person,saved.person)
    assert.equal(after.time,saved.time)
    if(j.train&&next.train){
      assert.equal(j.train.run.id,next.train.run.id)
      for(let f=0;f<120;f++){
        const a=j.route.pose(j.train.s),b=next.route.pose(next.train.s)
        near(a.x,b.x);near(a.y,b.y);near(a.z,b.z)
        j.advance(1/60,{})
        next.advance(1/60,{})
      }
    }
  }
})

test('only the independent private H proof enables its one exact doorway',{skip:!existsSync(withH)},()=>{
  const raw=bytes(withH)
  assert.throws(()=>readMetro(raw),/Invalid metro private preview/)
  const preview=readTapiolaPreview(raw)
  assert.ok(preview.helmakuja)
  assert.deepEqual(preview.stations[0].entrances.map(e=>e.label),['H'])
  assert.equal(metroService(preview).tapiola!.duties.length,876)
  const alteredCity=structuredClone(raw)
  alteredCity.experimental.helmakuja.citySha='0'.repeat(64)
  assert.throws(()=>readTapiolaPreview(alteredCity),{message:"Invalid metro Helmakuja geometry"})
  const unapproved=structuredClone(raw)
  delete unapproved.experimental.helmakuja
  assert.throws(()=>readTapiolaPreview(unapproved),/Invalid metro unverified Tapiola entrances/)
  const fake=structuredClone(raw)
  fake.stations[0].entrances[0].y=4.61
  assert.throws(()=>readTapiolaPreview(fake),{message:"Invalid metro Helmakuja geometry"})
  const movedLanding=structuredClone(raw)
  movedLanding.stations[0].entrances[0].landing[0]+=.05
  assert.throws(()=>readTapiolaPreview(movedLanding),{message:"Invalid metro Helmakuja geometry"})
})

test('actual weekly train frames keep four-car bodies separated at Tapiola',{skip:!available},()=>{
  const service=metroService(data()),ops=service.tapiola!,j=new MetroJourney(service,[])
  const routes=service.routes
  type Position={x:number,z:number}
  type Axis={centre:Position,tx:number,tz:number}
  type Body={centre:Position,cars:Axis[]}
  const halves=[-.375,-.125,.125,.375]
  function body(path:{pose(s:number):Position},s:number):Body{
    const p=path.pose(s)
    const cars=halves.map(part=>{
      const c=s+part*88.22,a=path.pose(c-7.85),b=path.pose(c+7.85)
      const dx=b.x-a.x,dz=b.z-a.z,n=Math.hypot(dx,dz)
      assert.ok(n>15.5&&n<15.71)
      return {centre:{x:(a.x+b.x)/2,z:(a.z+b.z)/2},tx:dx/n,tz:dz/n}
    })
    return {centre:p,cars}
  }
  function gap(a:Axis,b:Axis){
    const dx=b.centre.x-a.centre.x,dz=b.centre.z-a.centre.z
    let best=-Infinity
    for(const [x,z] of [[a.tx,a.tz],[a.tz,-a.tx],[b.tx,b.tz],[b.tz,-b.tx]]){
      const ext=(p:Axis)=>Math.abs(x*p.tx+z*p.tz)*11.055+Math.abs(x*p.tz-z*p.tx)*1.6
      best=Math.max(best,Math.abs(dx*x+dz*z)-ext(a)-ext(b))
    }
    return best
  }
  const start=[routes[0].stops[0].s,routes[1].stops.at(-1)!.s]
  const seen=new Set<string>()
  let all=Infinity,n=0,poses=0
  function evaluate(t:number){
    j.clock=t
    const relevant=[0,1].flatMap(d=>j.frames(d as 0|1).filter(f=>f.path||
      Math.abs(f.s-start[d])<600).map(f=>({f,d,axis:f.path??routes[d]})))
    for(const {f} of relevant){
      const id=ops.id(f.run)+'/'+f.offset
      assert.ok(!seen.has(id),'duplicated vehicle '+id+' @ '+t)
      seen.add(id)
    }
    seen.clear()
    const approximations=relevant.map(a=>a.axis.pose(a.f.s))
    let detailed:(Body|undefined)[]|undefined
    for(let i=0;i<relevant.length;i++)for(let k=i+1;k<relevant.length;k++){
      const a=approximations[i],b=approximations[k]
      if(Math.hypot(a.x-b.x,a.z-b.z)>109)continue
      const x=relevant[i],y=relevant[k]
      detailed??=new Array(relevant.length)
      const aa=detailed[i]??=(body(x.axis,x.f.s)),bb=detailed[k]??=(body(y.axis,y.f.s))
      for(const A of aa.cars)for(const B of bb.cars){
        const g=gap(A,B)
        assert.ok(g>.5,`M300 body gap ${g}m at ${t}: ${x.f.run.id} vs ${y.f.run.id}`)
        all=Math.min(all,g)
      }
      n++
    }
    poses+=relevant.length
  }
  // Sweep every time both railway geometries can interact, across a full
  // service week and the rollover. Add both limits of each phase seam.
  for(const d of ops.duties){
    for(let t=d.times[0]-45;t<d.end+35;t+=.5)evaluate(t)
    for(const s of [...d.times,d.end])for(const offset of [-.01,0,.01])evaluate(s+offset)
  }
  for(let t=week-120;t<week+120;t+=.25)evaluate(t)
  assert.ok(n>30000&&poses>250000&&all>.5,JSON.stringify({n,poses,gap:all}))
  console.log('Tapiola actual-week full-body observations:',JSON.stringify({pairs:n,poses,minGapMetres:all}))
})

test('private cab mode: both M1/M2 directions, missed markers, late traffic and Continue',{skip:!available},()=>{
  const packet=bytes(packed)
  const service=metroService(readTapiolaPreview(packet,true))
  const scheduled=metroService(readTapiolaPreview(packet))
  assert.ok(service.tapiolaCabPractice&&!service.tapiola&&scheduled.tapiola)
  let pairs=0,waiting=0
  for(const direction of [0,1] as const)for(const line of ['M1','M2'] as const)
    for(const mode of ['early','late','missed marker'] as const)for(const walls of [[1/60],[.4,.15,1/15,.31]]){
      const late=mode==='late'
      const route=service.routes[direction],j=new MetroJourney(service,[])
      const target=route.stops.findIndex(s=>s.station===(direction===0?'2000102':'2000103'))
      j.start({mode:'drive',index:target-1,direction,line,time:43200})
      const f=()=>j.train!
      assert.equal(f().run.trip.line,line)
      assert.equal(f().s,route.stops[target-1].s,'spawn on exact caller berth')
      assert.equal(j.alight(),true)
      assert.ok(j.canBoard()&&j.board()&&j.takeOver())
      assert.equal(f().run.trip.line,line)
      const mark=route.stops[target].s
      const finish=f().run.calls[target].arrive+f().offset
      const origin=route.stops[target-1].s
      function compare(other:MetroJourney){
        const copy=other.train!
        near(copy.s,f().s,.00001);near(copy.speed,f().speed,.00001);near(copy.doors,f().doors,.00001)
        assert.equal(copy.run,f().run)
      }
      function nearby(){
        const thisTrain=f()
        for(const row of j.frames(direction))if(row.run!==thisTrain.run&&Math.abs(row.s-thisTrain.s)<600){
          assert.ok(Math.abs(row.s-thisTrain.s)>=88.22-.02,
            `physical overlap ${line} direction ${direction} ${mode} t=${j.clock}: ${row.s} vs ${thisTrain.s}`)
          pairs++
        }
      }
      if(late){
        // Keep doors open through two following departures; the
        // live route dispatch (not an empty test map) holds their entry.
        for(let i=0;i<1650;i++){j.advance(.30,{power:1});if(i%15===0)nearby()}
        assert.equal(f().s,origin)
        const held=j.save()!
        assert.ok(held.holds&&held.holds.some(h=>h.runId!==f().run.id))
        waiting+=held.holds!.filter(h=>h.runId!==f().run.id).length
        const resumed=new MetroJourney(service,[])
        assert.ok(resumed.restore(held))
        compare(resumed)
        assert.deepEqual(resumed.save()!.holds,held.holds)
      }
      assert.ok(j.toggleDoors())
      let continuing=false,checkedPassed=false
      for(let k=0;k<12500;k++){
        if(f().stop===target)break
        const dt=Math.min(.33,walls[k%walls.length]),{s,speed}=f(),remaining=mark-s
        if(remaining<-10){
          checkedPassed=true
          break
        }
        const next=Math.min(route.limit(s),speed+1.12*dt)
        const now=speed*speed/(2*1.25)
        const later=(speed+next)*dt/2+next*next/(2*1.25)
        const brake=mode!=='missed marker'&&(remaining<290&&speed>11||remaining<=(now+later)/2+1)
        const controls=brake?{brake:1}:{power:1}
        if(!continuing&&s-origin>700&&remaining>200&&speed>3){
          const snap=j.save()!,resumed=new MetroJourney(service,[])
          assert.ok(resumed.restore(snap))
          compare(resumed)
          // Continue in motion with an active driver plus any real held
          // services and identical .33 second wall-clamped controls.
          resumed.advance(dt,controls)
          j.advance(dt,controls)
          compare(resumed)
          assert.deepEqual(resumed.save()!.holds,j.save()!.holds)
          continuing=true
        }else j.advance(dt,controls)
        if(k%10===0)nearby()
      }
      assert.ok(continuing)
      if(mode==='missed marker'&&direction===0){
        assert.ok(checkedPassed&&f().stop===undefined,'an intermediate stop is not automatic')
        assert.equal(j.toggleDoors(),false)
      }else{
        assert.equal(f().stop,target,`${line} ${mode} ${direction}`)
        assert.equal(f().speed,0)
        assert.ok(Math.abs(f().s-mark)<5.04)
        if(late)assert.ok(j.clock>finish+300)
        else assert.ok(j.clock<finish+10)
        assert.equal(f().doors,0)
        assert.ok(j.toggleDoors())
        for(let n=0;n<12;n++)j.advance(.30,{})
        assert.equal(f().doors,1)
        assert.ok(j.alight())
        assert.equal(j.station.id,route.stops[target].station)
        assert.ok(j.save()!.person)
      }
    }
  assert.ok(waiting>0&&pairs>0,JSON.stringify({waiting,pairs}))
  console.log('Tapiola live practice conflicts held:',JSON.stringify({waiting,pairs}))
})
