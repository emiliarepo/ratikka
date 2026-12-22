import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Mesh,CircleGeometry,Vector3} from 'three'
import {createSignals} from '../web/town/streets/signals/index.js'
import {Priority,request,validData,type Snapshot} from '../web/travel/signals.js'
import {routesFrom} from '../web/core/route.js'

const head={id:'west',x:0,y:0,z:0,yaw:0}
const movement:Parameters<typeof request>[0][number]={key:'12-0',entry:300,exit:340,head:head.id,axis:[[0,0],[1,0]]}
const moves=[movement,{...movement,key:'11-1'},{...movement,key:'12-1',head:'east'},
  {...movement,key:'11-0',head:null}]
const train={s:260,direction:1,speed:5}
const game:Snapshot={key:'12-0',mode:'drive',train,traffic:[]}
const npc={...train,key:'12-0',uid:'run'}
const walk:Snapshot={mode:'walk',key:'12-0',train:null,traffic:[npc]}
const crossing={kind:'car',x:0,z:9,yaw:0,speed:6}

test('drive, ride, NPC and full rear clearance on every arm',()=>{
  for(const m of moves){
    for(const mode of ['drive','ride']){
      assert.equal(request(moves,{...game,key:m.key,mode})?.move,m)
    }
    const active=(car:Partial<Snapshot['traffic'][number]>)=>request(moves,{...walk,traffic:[{...npc,key:m.key,...car}]})
    assert.equal(active({s:143})?.move,m)
    assert.equal(active({s:357})?.move,m)
    for(const car of [{direction:-1},{parked:true},{s:142.99},{s:357.01},{s:200,speed:0}]){
      assert.equal(active(car),undefined)
    }
  }
  for(const field of ['controlled','displaced'])assert.equal(request(moves,{...walk,[field]:'run'}),undefined)
  assert.equal(request(moves,{...game,mode:'walk'}),undefined)
  assert.equal(request(moves,{...game,key:'13-1'}),undefined)
})

test('cross traffic, clearance, direction and release at 60 and 12 Hz',()=>{
  for(const hz of [60,12])for(const m of moves){
    const p=new Priority(moves),g={...game,key:m.key}
    for(let i=0;i<7*hz;i++){
      const t=i/hz
      p.update(t,t<4?g:{...g,train:{...train,s:358}},t<1?[crossing]:[])
      const open=m.key==='11-1'?'turn':'go'
      for(const id of ['east','west']){
        assert.equal(p.aspect(id),id!==m.head||t<2||t>=6?'stop':t<4?open:'caution')
      }
    }
  }
})

test('conflicting requests, committed movement, seek and changed road demand',()=>{
  const p=new Priority(moves)
  const inbound={...npc,key:'11-0',s:290}
  p.update(0,walk,[])
  p.update(1,walk,[])
  assert.equal(p.aspect('west'),'go')
  p.update(1.25,walk,[crossing])
  assert.equal(p.aspect('west'),'caution')
  p.update(0,walk,[])
  assert.equal(p.aspect('west'),'stop')
  p.update(1,walk,[])
  p.update(1.2,{...game,train:{...train,s:270}},[crossing])
  assert.equal(p.aspect('west'),'go')
  p.update(1.3,{...game,traffic:[inbound]},[])
  assert.equal(p.aspect('west'),'caution')
  p.update(3.3,{...game,traffic:[inbound]},[])
  p.update(4.5,{...game,traffic:[inbound]},[])
  assert.equal(p.aspect('west'),'stop')
  p.update(10,walk,[])
  assert.equal(p.aspect('west'),'stop')
})

test('trams on tracks that stay apart go at the same time, and the platform waits for the junction',()=>{
  const south={...movement,key:'11-0',head:null},back={...movement,key:'12-1',head:'east',axis:[[0,4],[1,4]] as [number,number][]}
  const p=new Priority([movement,back,{...movement,key:'11-1',head:'north'},south])
  const at=(key:string,s:number,speed:number,doors=0)=>({key,uid:key,s,speed,doors})
  const see=(clock:number,...traffic:ReturnType<typeof at>[])=>p.update(clock,{...walk,traffic},[])
  see(0,at('12-0',250,5),at('12-1',250,5));see(1,at('12-0',250,5),at('12-1',250,5))
  assert.deepEqual([p.aspect('west'),p.aspect('east')],['go','go'])
  // Boarding right before the points, with another tram on its way across them.
  see(9,at('12-0',276,0,1));see(10,at('12-0',276,0,1))
  assert.equal(p.aspect('west'),'go')
  for(const t of [10.5,11.5,12.5,13.5])see(t,at('12-0',276,0,1),at('11-1',220,5))
  assert.deepEqual([p.aspect('west'),p.aspect('north')],['stop','turn'])
})
for(const hz of [15,60])test('a tram brakes gently for a signal at stop and goes on by itself at '+hz+' Hz',()=>{
  const p=new Priority(moves),own={...npc,s:100,speed:12}
  let stood=0,hardest=0
  for(let i=0;i<60*hz&&own.s<360;i++){
    const t=i/hz,before={...own}
    p.update(t,{...walk,traffic:[own]},t<40?[crossing]:[])
    // The movement of a delayed tram in Separation.
    const room=p.room(own),v=own.speed,next=room<1e-5?0:Math.min(12,v+1.2/hz,Math.sqrt(2*Math.max(0,room-v/hz)))
    own.s+=Math.min(room,(v+next)/2/hz);own.speed=next
    hardest=Math.max(hardest,(v-next)*hz)
    if(next<.1)stood+=1/hz
    assert.ok(!p.passed(before,own))
  }
  assert.ok(own.s>=360,'still waiting at '+own.s)
  assert.ok(stood>5&&stood<25,'stood '+stood)
  assert.ok(hardest<2.5,'braked at '+hardest)
})
for(const hz of [15,60])test('an hour of trams on every arm never blocks the junction at '+hz+' Hz',()=>{
  const line=(x0:number,z0:number,x1:number,z1:number)=>Array.from({length:41},(_,i):[number,number]=>[x0+(x1-x0)*i/40,z0+(z1-z0)*i/40])
  // Both directions of one line, and a branch to the south that shares its western tracks.
  const arms=[{...movement,axis:line(0,0,40,0)},{...movement,key:'12-1',head:'east',axis:line(40,-3.4,0,-3.4)},
    {...movement,key:'11-1',axis:line(0,0,25,25)},{...movement,key:'11-0',head:null,axis:line(29,25,0,-3.4)}]
  const p=new Priority(arms),pairs=[['12-0','11-1'],['12-0','11-0'],['12-1','11-0']]
  const meets=(a:string,b:string)=>pairs.some(k=>a!==b&&k.includes(a)&&k.includes(b))
  interface Run {uid:string;key:string;s:number;speed:number;doors:number;dwell:number;held:number}
  let runs:Run[]=[],seed=7,through=0,worst=0
  const chance=()=>(seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32
  const inside=(r:Run)=>r.s+17>=300&&r.s-17<=340
  for(let i=0;i<3600*hz;i++){
    const t=i/hz
    if(i%(45*hz)===0)for(const {key} of arms)if(!runs.some(r=>r.key===key&&r.s<60))
      runs.push({uid:key+i,key,s:-60*chance(),speed:12,doors:0,dwell:20,held:0})
    const cars=t%70<9?[crossing]:[]
    p.update(t,{...walk,traffic:runs},cars)
    for(const r of runs){
      const was={...r},ahead=Math.min(...runs.filter(q=>q.key===r.key&&q.s>r.s).map(q=>q.s-r.s-38))
      // At the platform before the points, and the general rule that tracks in use are not entered.
      const stop=r.key==='12-0'&&r.dwell>0?276-r.s:Infinity
      const busy=!inside(r)&&runs.some(q=>inside(q)&&meets(q.key,r.key))?Math.max(0,282-r.s):Infinity
      const room=Math.max(0,Math.min(ahead,stop,busy,p.room(r)))
      const next=room<1e-3?0:Math.min(12,r.speed+1.2/hz,Math.sqrt(2*Math.max(0,room-r.speed/hz)))
      r.s+=Math.min(room,(r.speed+next)/2/hz);r.speed=next
      r.doors=stop<.5&&next<.1?1:0
      if(r.doors)r.dwell-=1/hz
      r.held=next<.1&&!r.doors?r.held+1/hz:0
      worst=Math.max(worst,r.held)
      assert.ok(!p.passed(was,r),r.uid+' passed a signal at stop')
    }
    for(const a of runs)for(const b of runs)assert.ok(!(inside(a)&&inside(b)&&meets(a.key,b.key)),a.uid+' met '+b.uid+' at '+t)
    through+=runs.filter(r=>r.s>400).length
    runs=runs.filter(r=>r.s<=400)
  }
  assert.ok(through>300,through+' trams went through')
  assert.ok(worst<60,'a tram stood for '+worst+' s')
})
test('a driver who does not stop has passed the signal',()=>{
  const p=new Priority(moves),at=(s:number)=>({key:'12-0',s,speed:3})
  p.update(0,{...walk,traffic:[{...npc,s:250}]},[crossing])
  assert.ok(p.passed(at(282.9),at(283.1)))
  assert.ok(!p.passed(at(281),at(282))&&!p.passed(at(284),at(285)))
  assert.equal(p.room(at(273)),9)
  assert.equal(p.room(at(284)),Infinity)
  assert.equal(p.room({key:'11-0',s:273}),Infinity)
  p.update(.1,{...walk,traffic:[]},[]);p.update(1.2,walk,[]);p.update(2.3,walk,[])
  assert.equal(p.aspect('west'),'go')
  assert.ok(!p.passed(at(282.9),at(283.1)))
})

test('one shell and lamp per head, culling, invalid input and disposal',()=>{
  const data={version:2,heads:[head],movements:[movement]}
  assert.throws(()=>createSignals({...data,heads:[{...head,x:NaN}]}))
  const kit=createSignals(data)
  const [body]=kit.group.children,[disc]=body.children
  assert.ok(disc instanceof Mesh&&disc.geometry instanceof CircleGeometry)
  assert.equal(disc.geometry.parameters.radius,.105)
  for(const [clock,name] of [[0,'stop'],[1,'go'],[2,'caution']] as const){
    kit.priority?.update(clock,clock<2?game:{...game,mode:'walk'},[])
    kit.update({night:.4},new Vector3(0,2,8))
    assert.equal(disc.name,name)
    assert.equal(body.visible,true)
  }
  kit.update({night:0},new Vector3(300,0,0))
  assert.equal(body.visible,false)
  kit.dispose()
  assert.equal(kit.group.children.length,0)
  createSignals(null).dispose()
})

const file=(name:string)=>new URL('../web/city/'+name+'.rc',import.meta.url)
const read=(name:string):unknown=>JSON.parse(gunzipSync(readFileSync(file(name))).toString())
test('sweep articulated X54 body against both full head envelopes',
  {skip:!existsSync(file('signals'))},()=>{
    const routes=routesFrom(read('paths'))
    const data=read('signals')
    assert.ok(validData(data))
    const {heads,movements}=data
    for(const m of movements){
      const route=routes[m.key]
      for(const [station,point] of [[m.entry,m.axis[0]],[m.exit,m.axis[m.axis.length-1]]] as const){
        assert.ok(Math.abs(route.nearest(...point).s-station)<.02)
      }
    }
    for(const h of heads){
      for(const route of Object.values(routes)){
        const near=route.nearest(h.x,h.z)
        if(near.distance>10)continue

        for(let i=-250;i<=250;i++){
          const lengths=[8.8,5.15,6.1,5.15,8.8]
          const cars=route.sections(near.s+i/10,lengths)
          for(const [j,c] of cars.entries()){
            const x=h.x-c.x,z=h.z-c.z,co=Math.cos(c.yaw),si=Math.sin(c.yaw)
            const a=Math.max(0,Math.abs(x*co-z*si)-1.25)
            const b=Math.max(0,Math.abs(x*si+z*co)-lengths[j]/2)
            assert.ok(Math.hypot(a,b)>.42+.5,h.id)
          }
        }
      }
    }
  })
