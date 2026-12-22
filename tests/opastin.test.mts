import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Mesh,CircleGeometry,Vector3} from 'three'
import {createSignals} from '../web/town/streets/signals/index.js'
import {Priority,request,validData,type Snapshot} from '../web/town/streets/signals/priority.js'
import {routesFrom} from '../web/core/route.js'

const head={id:'west',x:0,y:0,z:0,yaw:0}
const movement:Parameters<typeof request>[0][number]={key:'12-0',entry:300,exit:340,head:head.id,axis:[[0,0],[1,0]]}
const moves=[movement,{...movement,key:'11-1'},{...movement,key:'12-1',head:'east'},
  {...movement,key:'11-0',head:null}]
const train={s:275,direction:1,speed:5}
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
    assert.equal(active({s:178})?.move,m)
    assert.equal(active({s:357})?.move,m)
    for(const car of [{direction:-1},{parked:true},{s:177.99},{s:357.01},{s:200,speed:0}]){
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
  p.update(1.2,{...game,train:{...train,s:295}},[crossing])
  assert.equal(p.aspect('west'),'go')
  p.update(1.3,{...game,traffic:[inbound]},[])
  assert.equal(p.aspect('west'),'caution')
  p.update(3.3,{...game,traffic:[inbound]},[])
  p.update(4.5,{...game,traffic:[inbound]},[])
  assert.equal(p.aspect('west'),'stop')
  p.update(10,walk,[])
  assert.equal(p.aspect('west'),'stop')
})

test('one shell and lamp per head, culling, invalid input and disposal',()=>{
  const data={version:2,heads:[head],movements:[movement]}
  assert.throws(()=>createSignals({...data,heads:[{...head,x:NaN}]}))
  const kit=createSignals(data)
  const [body]=kit.group.children,[disc]=body.children
  assert.ok(disc instanceof Mesh&&disc.geometry instanceof CircleGeometry)
  assert.equal(disc.geometry.parameters.radius,.105)
  for(const [clock,name] of [[0,'stop'],[1,'go'],[2,'caution']] as const){
    kit.update({clock,night:.4},new Vector3(0,2,8),clock<2?game:{...game,mode:'walk'})
    assert.equal(disc.name,name)
    assert.equal(body.visible,true)
  }
  kit.update({clock:0,night:0},new Vector3(300,0,0),game)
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
