import assert from 'node:assert/strict'
import {test} from 'node:test'
import {Group,Raycaster,Texture,Vector3} from 'three'
import {Batch,stationFrame,type Station} from '../web/stations/parts/platforms/frame.js'
import {signs} from '../web/stations/parts/platforms/finishes.js'
import {getStationProfile} from '../web/stations/parts/platforms/profiles.js'
import {pesInterior} from '../web/stations/parts/platforms/finnoo-kaitaa.js'

for(const theme of ['finnoo','kaitaa'] as const){
  test(theme+' keeps both train envelopes clear and screens only the public end',()=>{
    const station:Station={id:theme==='finnoo'?'2000107':'2000108',fi:'',sv:'',entrances:[],
      platform:[[0,0,7.6],[90,0,7],[90,0,-7],[0,0,-7.6]]}
    const profile=getStationProfile(station.id)!
    assert.equal(profile.island,theme)
    assert.equal(profile.concourse.zone,'C')
    const frame=stationFrame(station),group=new Group()
    const solid=new Batch(frame.world,undefined,{floor:0}),art=new Batch(frame.world,new Texture())
    const tiles=new Batch(frame.world),dots=new Batch(frame.world)
    pesInterior(theme,{frame,solid,tiles,dots,boards:signs(station,[station]),
      block(x,z,r){assert.ok(Math.abs(z)+r<frame.half(x)-2)},bench(){}},profile.tile,art)
    for(const batch of [solid,art,tiles,dots])batch.finish(group)
    for(const s of [-1,1]){
      const end=new Raycaster(new Vector3(45,1.5,3),new Vector3(s,0,0)).intersectObject(group)[0]
      assert.equal(end.distance<45,s===(theme==='finnoo'?-1:1))
      for(const x of [.02,3.75,22.53,45,75,89.98]){
        const edge=frame.half(x)
        const ray=(z:number,d:number)=>new Raycaster(new Vector3(x,1.6,s*z),new Vector3(0,d,0)).intersectObject(group)[0]
        assert.ok(Math.abs(ray(edge-.24,-1).point.y)<1e-6)
        assert.equal(ray(edge+.04,-1),undefined)
        assert.ok(Math.abs(ray(edge-.3,1).point.y-2.4)<.002)
        assert.ok(Math.abs(ray(edge+1.64,1).point.y-3.92)<.002)
        for(const inset of [.4,2,4.52])assert.ok(ray(edge-inset,1).point.y>3)
        for(const offset of [.08,1.64,3.2])assert.ok(ray(edge+offset,1).point.y>4.84-1.10)
        const across=new Raycaster(new Vector3(x,4,s*(edge-1)),new Vector3(0,0,s)).intersectObject(group)[0]
        assert.ok(across.distance>.4&&across.distance<.8)
      }
    }
  })
}
