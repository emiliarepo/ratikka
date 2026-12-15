import {test} from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {InstancedMesh,Matrix4} from 'three'
import {createExchange,crossing} from '../web/metro/exchange/index.js'
import {createM300} from '../web/metro/m300/index.js'
import {readMetro} from '../web/metro/data.js'
import {doorSeconds,metroService} from '../web/metro/service.js'
import {MetroJourney} from '../web/metro/journey.js'

test('paths stay centred through the jambs and turn only on the island',()=>{
  for(const lane of [-1,1])for(const boarding of [true,false]){
    let before=crossing(0,lane,boarding,.99)
    for(let i=1;i<=180;i++){
      const m=crossing(i/180,lane,boarding,.99)
      if(m.distance<=.38)assert.equal(Math.abs(m.offset),0)
      assert.ok(boarding?m.step<before.step:m.step>before.step)
      assert.ok(Math.abs(m.turn-before.turn)<.04)
      assert.ok(Math.hypot(m.distance-before.distance,m.offset-before.offset)<.032)
      before=m
    }
    assert.equal(before.walking,0)
    assert.ok(Math.abs(before.offset)>1)
  }
})

for(const folder of ['metro-five','metro']){
  const path='.local/'+folder+'/metro.rc'
  test(folder+' exchanges keep both platforms populated across handoffs and pauses',{skip:!existsSync(path)},()=>{
    const service=metroService(readMetro(JSON.parse(gunzipSync(readFileSync(path)).toString())))
    const models=[createM300(),createM300()]
    for(const direction of [0,1] as const){
      const j=new MetroJourney(service,[])
      j.start({mode:'ride',index:1,direction,time:0})
      const cast=createExchange(service,'high',12)
      const route=j.route,eye=route.pose(route.stops[1].s)
      const opposite=service.routes[1-direction],i=route.stops.length-2
      const other=opposite.sample(opposite.runs[0],opposite.runs[0].calls[i].depart-7,0)
      models[1].update(opposite,other.s,1,'left')
      const run=j.train!.run
      function draw(){
        const frame=j.frames(direction).find(f=>f.run===run)!
        models[0].update(route,frame.s,frame.doors,'left')
        cast.update(j.clock,eye,[{model:models[0],direction,frame},
          {model:models[1],direction:direction===0?1:0,frame:other}])
        const mesh=cast.group.children[2]
        assert.ok(mesh instanceof InstancedMesh)
        assert.equal(mesh.count,16)
        return Array.from(mesh.instanceMatrix.array.slice(0,mesh.count*16))
      }
      const sill=models[0]
      function inside(poses:number[]){
        const p=sill.door(1,'left')
        let count=0
        for(let i=12;i<poses.length;i+=16){
          const dx=poses[i]-p.x,dz=poses[i+2]-p.z
          const d=dx*p.tz-dz*p.tx
          if(d<0&&d>-2)count++
        }
        return count
      }
      assert.equal(inside(draw()),4)
      j.advance(1,{})
      const stepping=draw()
      assert.ok(j.takeOver())
      assert.deepEqual(draw(),stepping)
      assert.ok(j.alight())
      assert.deepEqual(draw(),stepping)
      assert.ok(j.board())
      assert.deepEqual(draw(),stepping)
      assert.ok(j.takeOver())
      j.advance(2,{})
      assert.equal(inside(draw()),0)
      j.advance(6,{})
      const done=draw()
      assert.equal(inside(done),4)
      j.advance(180,{})
      assert.deepEqual(draw(),done)
      cast.dispose()
    }
    for(const m of models)m.dispose()
  })

  test(folder+' early closing clears each doorway before the leaves meet',{skip:!existsSync(path)},()=>{
    const service=metroService(readMetro(JSON.parse(gunzipSync(readFileSync(path)).toString())))
    const model=createM300()
    const route=service.routes[0],run=route.runs[0]
    const frame=route.sample(run,run.calls[1].depart-8,0)
    model.update(route,frame.s,1,'left')
    const eye=model.door(1,'left'),mat=new Matrix4()
    for(const hz of [15,60])for(const close of [.6,1,1.35,1.6,1.9,2.4,3.8,4.35,4.7,5.1,5.8]){
      const cast=createExchange(service,'light',12)
      const mesh=cast.group.children[2]
      assert.ok(mesh instanceof InstancedMesh)
      for(let k=0;k<=(close+2)*hz;k++){
        const t=k/hz
        frame.doors=Math.max(0,Math.min(1,1-(t-close)/doorSeconds))
        cast.update(t,eye,[{direction:0,model,frame}])
        assert.equal(mesh.count,12)
        for(let i=0;i<mesh.count;i++){
          mesh.getMatrixAt(i,mat)
          const dx=mat.elements[12]-eye.x,dz=mat.elements[14]-eye.z
          if(Math.abs(dx*eye.tx+dz*eye.tz)>2)continue
          const d=dx*eye.tz-dz*eye.tx
          if(Math.abs(d)<.34)assert.ok(frame.doors>.5,JSON.stringify({d,t,close,hz}))
          if(!frame.doors)assert.ok(Math.abs(d)>1)
        }
      }
      cast.dispose()
    }
    model.dispose()
  })
}
