import {complete} from '../web/core/works.js'
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {Group,Raycaster,Vector3} from 'three'
import {Batch,stationFrame,type Station} from '../web/stations/parts/platforms/frame.js'
import {getStationProfile} from '../web/stations/parts/platforms/profiles.js'
import {signs} from '../web/stations/parts/platforms/finishes.js'
import {espooHall} from '../web/stations/parts/platforms/espoo.js'

// Deliberately taper through the full range of the three 90 m islands.
for(const [id,theme] of [['2000104','rings'],['2000105','meadow'],['2000106','clouds']] as const){
  test(id+' closes its roof and leaves both train paths clear on a taper',()=>{
    const station:Station={id,fi:'',sv:'',entrances:[],platform:[[0,0,8.1],[90,0,7],[90,0,-7],[0,0,-8.1]]}
    const profile=getStationProfile(id)!
    assert.equal(profile.island,theme)
    assert.equal(profile.concourse.zone,'B')
    const frame=stationFrame(station),group=new Group()
    const solid=new Batch(frame.world,undefined,{floor:0}),tiles=new Batch(frame.world),dots=new Batch(frame.world)
    const blocks:number[]=[]
    complete(espooHall(theme,{frame,solid,tiles,dots,high:true,boards:signs(station,[station]),
      block(x,z,r){assert.ok(Math.abs(z)+r<frame.half(x)-2);blocks.push(x)},bench(){}},profile.tile))
    for(const batch of [solid,tiles,dots])batch.finish(group)
    assert.equal(blocks.length,theme==='rings'?14:2)
    for(const s of [-1,1])for(const x of [.02,3.75,22.53,45,75,89.98]){
      const edge=frame.half(x)
      const ray=(z:number,d:number)=>new Raycaster(new Vector3(x,1.6,s*z),new Vector3(0,d,0)).intersectObject(group)[0]
      assert.ok(Math.abs(ray(edge-.24,-1).point.y)<1e-6)
      assert.equal(ray(edge+.04,-1),undefined)
      assert.ok(Math.abs(ray(edge-.3,1).point.y-2.4)<.002)
      assert.ok(Math.abs(ray(edge+1.64,1).point.y-3.92)<.002)
      for(const inset of [.4,2,4.52])assert.ok(ray(edge-inset,1).point.y>3)
      for(const offset of [.08,1.64,3.2]){
        // Packed railhead is 1.10 m below the island surface.
        assert.ok(ray(edge+offset,1).point.y>4.84-1.10)
      }
    }
  })
}
