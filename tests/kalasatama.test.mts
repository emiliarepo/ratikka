import {test} from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Raycaster,Vector3} from 'three'
import {createRedi} from '../web/town/landmarks/redi/index.js'
import {createKalasatama} from '../web/stations/metro/kalasatama/index.js'
import {alignment,type Direction} from '../web/stations/tunnel/alignment.js'
import {createMetroTrain,M300_DOORS,M300_DOOR_WIDTH} from '../web/vehicles/m300/index.js'
import {doorsAt} from '../web/travel/metro/service.js'
import type {Station} from '../web/stations/parts/platforms/index.js'
import type {Point} from '../web/stations/parts/platforms/frame.js'

const file=new URL('../.local/metro-daylight/metro.rc',import.meta.url)

test('the REDI retrofit leaves exactly one deck surface and a clear aisle on each side',()=>{
  const shell=createRedi(true),room=createKalasatama('high'),original=createRedi()
  for(const model of [shell,room,original])model.group.updateMatrixWorld()
  const down=new Vector3(0,-1,0)
  for(const [edge,side] of [[-10.42,1],[-17.63,-1]]){
    for(const x of [-71,-45,-24.5,-11,19,44]){
      for(const depth of [.01,.54,2.4]){
        const point=room.group.localToWorld(new Vector3(x,15.46,edge+side*depth))
        const ray=new Raycaster(point,down,0,2.4)
        const hits=ray.intersectObjects([shell.group,room.group])
        assert.equal(hits.length,1)
        assert.ok(Math.abs(hits[0].point.y-13.3)<.001)
        const old=ray.intersectObject(original.group)
        if(depth===.01)assert.equal(old.length,0)
        if(depth===2.4)assert.ok(Math.abs(old.at(-1)!.point.y-13.25)<.001)
      }
    }
  }
  for(const model of [shell,room,original])model.dispose()
})

for(const quality of ['light','high'] as const)for(const hz of [15,60]){
  test(`Kalasatama ${quality} ${hz} Hz, 48 right jambs and A landings`,{skip:!existsSync(file)},()=>{
    const data:{directions:Direction[];stations:(Station&{entrances:{landings:Point[]}[]})[]}=
      JSON.parse(gunzipSync(readFileSync(file)).toString())
    const station=data.stations.find(s=>s.id==='1000107')!
    const room=createKalasatama(quality),train=createMetroTrain(),shell=createRedi(true)
    shell.group.updateMatrixWorld()
    room.group.updateMatrixWorld()
    for(const d of data.directions){
      const track=alignment(d,data.stations),stop=d.stops.find(s=>s.station===station.id)!
      for(let step=0;step<=2*hz;step++){
        train.update({pose(s){
          const a=track.pose(s-1),b=track.pose(s+1),len=Math.hypot(b.x-a.x,b.z-a.z)
          return {...track.pose(s),tx:(b.x-a.x)/len,tz:(b.z-a.z)/len}
        }},stop.s,doorsAt(step/hz),'right')
      }
      train.group.updateMatrixWorld()
      for(const entrance of station.entrances){
        const landing=entrance.landings[d.id]
        assert.ok(landing,'legacy Kalasatama doors are served on both sides')
        const p=new Vector3(...landing)
        assert.ok(room.obstacles.every(o=>Math.hypot(p.x-o.x,p.z-o.z)>o.radius+.5))
        const up=new Raycaster(p.add(new Vector3(0,.01,0)),new Vector3(0,1,0),0,2.2)
        assert.equal(up.intersectObjects([room.group,shell.group]).length,0)
      }
      for(const i of M300_DOORS.keys()){
        const {x,y,z,tx,tz}=train.door(i,'right')
        const outward=new Vector3(-tz,0,tx)
        for(const offset of [-.5,.5]){
          const p=new Vector3(x,y,z).addScaledVector(new Vector3(tx,0,tz),offset*M300_DOOR_WIDTH)
          const gap=new Raycaster(p.clone().add(new Vector3(0,-.05,0)),outward,0,.2)
          const hit=gap.intersectObject(shell.group)[0]
          assert.ok(Math.abs(hit.distance-.08)<.001,`jamb ${i} gap ${hit.distance}`)
          const floor=new Raycaster(p.clone().addScaledVector(outward,.082).add(new Vector3(0,.1,0)),new Vector3(0,-1,0),0,.2)
          assert.ok(Math.abs(floor.intersectObject(room.group)[0].distance-.1)<.001)
        }
        const walk=new Raycaster(new Vector3(x,y+1.55,z).addScaledVector(outward,-.24),outward,0,3.2)
        assert.equal(walk.intersectObjects([room.group,shell.group,train.group]).length,0)
      }
    }
    room.dispose()
    shell.dispose()
    train.dispose()
  })
}
