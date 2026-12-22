import assert from 'node:assert/strict'
import {test} from 'node:test'
import {Vector3} from 'three'
import {createMetroTrain,M300_DOORS,type M300Pose,type M300Side} from '../web/vehicles/m300/index.js'
import {m300DoorFrame} from '../web/vehicles/m300/geometry.js'
import {nativePassengerAperture} from '../web/stations/metro/admission/native-passenger-aperture.js'

const fixture=(bend:number,grade:number,offset=0)=>({pose(s:number):M300Pose{
  const t=(s+offset)*bend
  return{x:bend?(1-Math.cos(t))/bend:0,y:grade*s,z:bend?Math.sin(t)/bend:s,tx:Math.sin(t),tz:Math.cos(t)}
}})
const sides=['left','right'] as const
const base={rail:fixture(.006,.016),s:43,doorIndex:4,side:'left' as M300Side,openness:.97,speed:0}
function foot(options:typeof base,lateral=1.25,along=0,height=.05){
  const {sill,out,forward,up}=m300DoorFrame(options.rail,options.s,options.doorIndex,options.side,.97)!
  return sill.addScaledVector(out,lateral).addScaledVector(forward,along).addScaledVector(up,height).toArray()
}

test('all 12 physical apertures exactly share rendered M300 car chords, curve, grade, and door side',()=>{
  const model=createMetroTrain({detail:'far'})
  for(const rail of [fixture(0,0),fixture(.006,.025),fixture(-.004,-.031),fixture(.003,.012,200)]){
    for(const side of sides){
      model.update(rail,41,1,side)
      for(const index of M300_DOORS.keys()){
        const g=m300DoorFrame(rail,41,index,side,1)!
        const b=model.door(index,side),eye=model.passengerDoorEye(index)
        assert(g.sill.distanceTo(new Vector3(b.x,b.y,b.z))<1e-9)
        assert(g.floor.clone().addScaledVector(g.up,1.58).distanceTo(new Vector3(eye.x,eye.y,eye.z))<1e-9)
        assert(g.clearHalf<=.65)
        const options={...base,rail,s:41,doorIndex:index,side}
        for(const along of [-.29,0,.29]){
          const r=nativePassengerAperture({...options,foot:foot(options,1.24,along)},()=>true)
          assert(r);assert.equal(r.side,side);assert.equal(r.doorIndex,index)
          assert(Math.abs(r.along-along)<1e-9)
          assert(new Vector3(...r.sill).sub(new Vector3(...r.inside)).dot(g.out)>1.59)
        }
      }
    }
  }
  model.dispose()
})
test('refuses the nearby window, other side, too-far walkers, different floor and absent original platform',()=>{
  for(const side of sides){
    const input={...base,side}
    for(const args of [
      [1.24,.46,.05],[1.24,1.7,.05],[1.24,-1.7,.05],[1.91,0,.05],[.12,0,.05],
      [-1.24,0,.05],[1.24,0,.24],[1.24,0,-.24],
    ]){
      assert.equal(nativePassengerAperture({...input,foot:foot(input,...args)},()=>true),undefined)
    }
    assert.equal(nativePassengerAperture({...input,foot:foot(input)},()=>false),undefined)
    for(const overrides of [{speed:.17},{openness:.17},{openness:NaN},{doorIndex:12},{s:Infinity}]){
      assert.equal(nativePassengerAperture({...input,foot:foot(input),...overrides},()=>true),undefined)
    }
    assert.equal(nativePassengerAperture({...input,foot:[NaN,0,0]},()=>true),undefined)
  }
})
test('the near edge clamps to the current morph clearance, not the 1.3 m decorative outline',()=>{
  const point=foot(base,1.23,.41)
  assert.equal(nativePassengerAperture({...base,openness:.942,foot:point},()=>true),undefined)
  assert(nativePassengerAperture({...base,openness:.98,foot:point},()=>true))
})
