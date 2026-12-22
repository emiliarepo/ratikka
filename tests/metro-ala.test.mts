import {complete} from '../web/core/works.js'
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {Group,Raycaster,Vector3} from 'three'
import {Batch,stationFrame,type Station} from '../web/stations/parts/platforms/frame.js'
import {signs} from '../web/stations/parts/platforms/finishes.js'
import {getStationProfile} from '../web/stations/parts/platforms/profiles.js'
import {alaHall,type AlaHall} from '../web/stations/parts/platforms/ala.js'

// Packed corners from the Kivenlahti supplement exercise both taper and
// float32 precision at the western end of the network without a city bake.
const halls:Record<AlaHall,Station['platform']>={
  soukka:[[-15391.1585,-13.7,3104.5951],[-15305.7039,-13.7,3132.8354],[-15300.2808,-13.7,3118.4169],[-15385.6244,-13.7,3089.8429]],
  espoonlahti:[[-16215.983,-13.5,2205.8809],[-16154.5337,-13.5,2271.6379],[-16143.1609,-13.5,2261.158],[-16203.8311,-13.5,2194.6815]],
  kivenlahti:[[-17240.9603,-24,1538.8287],[-17160.5792,-24,1579.3117],[-17153.0047,-24,1564.8229],[-17233.2615,-24,1524.094]],
}
for(const theme of ['soukka','espoonlahti','kivenlahti'] as const)for(const high of [false,true]){
  test(theme+' '+(high?'high':'light')+' closes the hall and clears both boarding edges',()=>{
    const id={soukka:'2000109',espoonlahti:'2000110',kivenlahti:'2000111'}[theme]
    const profile=getStationProfile(id)!
    assert.equal(profile.island,theme)
    assert.equal(profile.concourse.zone,'C')
    const station:Station={id,fi:theme,sv:'',entrances:[],platform:halls[theme]}
    const frame=stationFrame(station),group=new Group(),level=frame.centre[1]
    const solid=new Batch(frame.world,undefined,{floor:0}),tiles=new Batch(frame.world),dots=new Batch(frame.world)
    const blocks:number[]=[]
    complete(alaHall(theme,{frame,solid,tiles,dots,high,boards:signs(station,[station]),
      block(x,z,r){assert.ok(Math.abs(z)+r<frame.half(x)-2);blocks.push(x)},
      bench(x,z){assert.ok(Math.abs(z)+.5<frame.half(x)-2)}},0xffffff))
    assert.equal(blocks.length,3)
    for(const batch of [solid,tiles,dots])batch.finish(group)
    for(const end of [0,frame.length]){
      const origin=new Vector3(...frame.world([end===0?.5:end-.5,1.32,0]))
      const dir=new Vector3(...frame.world([end,1.32,0])).sub(origin).normalize()
      assert.ok(new Raycaster(origin,dir,0,.7).intersectObject(group)[0])
    }
    for(const s of [-1,1])for(const x of [.02,5,12,23,45,67,78,85,frame.length-.02]){
      const ray=(d:number,dy:number)=>{
        const origin=new Vector3(...frame.world([x,1.6,s*(frame.half(x)+d)]))
        return new Raycaster(origin,new Vector3(0,dy,0)).intersectObject(group)[0]
      }
      assert.ok(Math.abs(ray(-.3,1).point.y-level-2.4)<.002)
      assert.ok(Math.abs(ray(1.64,1).point.y-level-3.92)<.002)
      for(const inset of [.23,.7,1.9,4.4]){
        assert.ok(Math.abs(ray(-inset,-1).point.y-level)<1e-5)
        assert.ok(ray(-inset,1).point.y-level>3)
      }
      for(const offset of [.04,1.64,3.2]){
        assert.equal(ray(offset,-1),undefined)
        assert.ok(ray(offset,1).point.y-level>4.84-1.10)
      }
    }
  })
}
