import {test} from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {InstancedMesh,Matrix4} from 'three'
import {createExchange,crossing} from '../web/life/metro-exchange/index.js'
import {metroPeople} from '../web/life/metro-crowd/bodies.js'
import {createMetroTrain} from '../web/vehicles/m300/index.js'
import {readMetro} from '../web/travel/metro/data.js'
import {metroService} from '../web/travel/metro/service.js'
import {doorSeconds} from '../web/vehicles/metro-stock.js'
import {MetroJourney} from '../web/travel/metro/journey.js'
import {geometry,geometryDir} from './fixtures/metro-geometry.mjs'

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

test('waiting passengers walk to the stopping train’s actual middle doors',{skip:!geometryDir},t=>{
  const {service}=geometry([]),route=service.routes[0],stop=route.stops[1],eye=route.pose(stop.s)
  for(const stock of ['M100','M200','M300'] as const){
    const run=route.runs.find(r=>r.stock===stock)!
    const model=createMetroTrain({stock}),cast=createExchange(service,'light',2,metroPeople())
    t.after(()=>{model.dispose();cast.dispose()})
    const mesh=cast.group.children[2]
    assert.ok(mesh instanceof InstancedMesh)
    let previous:number[][]=[],aboard=4,unloaded=false
    for(let n=0;n<220;n++){
      const time=run.calls[1].arrive+n/20,frame=route.sample(run,time,0)
      frame.s+=stock==='M100'?2:stock==='M300'?-2:0
      model.update(route,frame.s,frame.doors,stop.side)
      cast.update(time,eye,[{model,direction:0,frame}])
      const coords=mesh.instanceMatrix.array
      const now=Array.from({length:mesh.count},(_,k)=>[coords[k*16+12],coords[k*16+14]])
      if(previous.length)for(const [x,z] of now)
        assert.ok(previous.some(([a,b])=>Math.hypot(a-x,b-z)<.14),stock+' at '+n/20+' s')
      aboard=now.filter(([x,z])=>Math.abs((x-eye.x)*eye.tz-(z-eye.z)*eye.tx)<1.6).length
      if(!aboard)unloaded=true
      previous=now
    }
    assert.ok(unloaded)
    assert.equal(aboard,4)
  }
})

test('The M2 unloads at Tapiola before turning empty and accepting new passengers on track 1',{skip:!geometryDir},()=>{
  const {service}=geometry([]),pocket=service.tapiola!,duty=pocket.duties[0]
  const cast=createExchange(service,'high',2,metroPeople()),model=createMetroTrain()
  const mesh=cast.group.children[2],matrix=new Matrix4()
  function aboard(time:number){
    assert(mesh instanceof InstancedMesh)
    const direction=time<duty.times[2]?1:0,run=direction?duty.input:duty.output
    const route=service.routes[direction]
    const frame=time>=duty.times[0]&&time<duty.end?pocket.frame(duty,time,0):route.sample(run,time,0)
    const path=frame.path??route,eye=path.pose(frame.s)
    model.update(path,frame.s,frame.doors,'left')
    cast.update(time,eye,[{model,direction,frame}])
    let count=0
    for(let i=0;i<mesh.count;i++){
      mesh.getMatrixAt(i,matrix)
      const dx=matrix.elements[12]-eye.x,dz=matrix.elements[14]-eye.z
      if(Math.abs(dx*eye.tz-dz*eye.tx)<1.6)count++
    }
    return count
  }
  try{
    assert.equal(aboard(duty.times[0]-10),4)
    for(const time of [duty.times[0]-3,duty.times[2]-10,duty.times[2]+2,duty.end,duty.end+2])
      assert.equal(aboard(time),0,'riders at '+time)
    assert.equal(aboard(duty.end+9),4)
  }finally{cast.dispose();model.dispose()}
})

for(const folder of ['metro-five','metro','metro-daylight']){
  const path='.local/'+folder+'/metro.rc'
  test(folder+' exchanges keep both platforms populated across handoffs and pauses',{skip:!existsSync(path)},()=>{
    const service=metroService(readMetro(JSON.parse(gunzipSync(readFileSync(path)).toString())))
    const models=[createMetroTrain(),createMetroTrain()]
    for(const direction of [0,1] as const){
      const j=new MetroJourney(service,[])
      j.start({mode:'ride',index:1,direction,time:0})
      const cast=createExchange(service,'high',12,metroPeople())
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
    const model=createMetroTrain()
    const route=service.routes[0],run=route.runs[0]
    const frame=route.sample(run,run.calls[1].depart-8,0)
    model.update(route,frame.s,1,'left')
    const eye=model.door(1,'left'),mat=new Matrix4()
    for(const hz of [15,60])for(const close of [.6,1,1.35,1.6,1.9,2.4,3.8,4.35,4.7,5.1,5.8]){
      const cast=createExchange(service,'light',12,metroPeople())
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

const daylight='.local/metro-daylight/metro.rc'
test('Kalasatama exchanges cross all four right sills in both directions',{skip:!existsSync(daylight)},()=>{
  const service=metroService(readMetro(JSON.parse(gunzipSync(readFileSync(daylight)).toString())))
  const model=createMetroTrain()
  for(const route of service.routes)for(const hz of [15,60]){
    const index=route.stations.findIndex(s=>s.id==='1000107')
    const run=route.runs[0],start=run.calls[index].arrive
    const cast=createExchange(service,'high',12,metroPeople()),mesh=cast.group.children[2]
    assert.ok(mesh instanceof InstancedMesh)
    const eye=route.pose(route.stops[index].s)
    const crossed=new Set<number>(),a=mesh.instanceMatrix.array
    for(let k=0;k<=12*hz;k++){
      const frame=route.sample(run,start+k/hz,0)
      model.update(route,frame.s,frame.doors,'right')
      cast.update(start+k/hz,eye,[{model,direction:route.id,frame}])
      assert.equal(mesh.count,12)
      for(const d of [1,4,7,10]){
        const sill=model.door(d,'right')
        const distances:number[]=[]
        for(let i=12;i<mesh.count*16;i+=16){
          const dx=a[i]-sill.x,dz=a[i+2]-sill.z
          const along=dx*sill.tx+dz*sill.tz,out=dz*sill.tx-dx*sill.tz
          if(Math.abs(along)>2||out< -4)continue
          assert.ok(Math.abs(out)<=1.8)
          if(Math.abs(out)<.15){
            assert.ok(Math.abs(along)<.001&&frame.doors>.9)
            crossed.add(d)
          }
          distances.push(out)
        }
        assert.equal(distances.length,2)
        if(k===0||k===12*hz)assert.equal(distances.filter(v=>v<0).length,1)
        if(k===5*hz)assert.ok(distances.every(v=>v>0))
      }
    }
    assert.equal(crossed.size,4)
    cast.dispose()
  }
  model.dispose()
})
