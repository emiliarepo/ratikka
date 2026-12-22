import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Raycaster,Vector3} from 'three'
import {helmakujaLift} from '../web/stations/metro/tapiola/h-architecture.js'
import {H_HALL_Y,H_POINT} from '../web/stations/metro/tapiola/h-route.js'

test('the moving cabin blocks oblique shaft views at both ends and its own landing doors stay open',()=>{
  // Geometry only: the lift signs' canvas text is not used by the ray test.
  const prior=Object.getOwnPropertyDescriptor(globalThis,'document')
  const paint={fillRect(){},fillText(){}}
  Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement(){return {getContext:()=>paint}}}})
  try{
    const lift=helmakujaLift(),car=lift.group.children[0]
    lift.move({y:.92,door:0})
    lift.group.updateMatrixWorld(true)
    let misses=0
    for(const x of [-.30,0,.30])for(const z of [-.55,0,.55])
      for(let k=0;k<72;k++)for(const pitch of [-.72,-.36,0,.36,.72]){
        const az=k*Math.PI/36,eye=new Vector3(x,1.64,z)
        const dir=new Vector3(Math.sin(az)*Math.cos(pitch),Math.sin(pitch),Math.cos(az)*Math.cos(pitch))
        const ray=new Raycaster(car.localToWorld(eye),car.localToWorld(new Vector3(x,1.64,z).add(dir)).sub(eye).normalize(),0,3)
        if(!ray.intersectObject(car,true).length)misses++
      }
    assert.equal(misses,0,'no ocean/terrain aperture from inside the moving cabin')
    for(const [y,sign] of [[H_POINT[1],1],[H_HALL_Y,-1]]){
      lift.move({y,door:1});lift.group.updateMatrixWorld(true)
      const eye=car.localToWorld(new Vector3(0,1.64,0))
      const norm=car.localToWorld(new Vector3(0,1.64,sign)).sub(eye).normalize()
      assert.equal(new Raycaster(eye,norm,0,1.29).intersectObject(car,true).length,0,'both correct landing door centres remain open')
    }
    lift.dispose()
  }finally{
    if(prior)Object.defineProperty(globalThis,'document',prior)
    else Reflect.deleteProperty(globalThis,'document')
  }
})

import {tapiolaEndLining} from '../web/stations/metro/tapiola/platform.js'
import {tapiolaPlan} from '../web/stations/metro/tapiola/layout.js'
import {stationFrame,type Station} from '../web/stations/parts/platforms/frame.js'

test('native undercroft end shells leave both real train bores and both moving stairs open',()=>{
  const station:Station={id:'2000103',fi:'Tapiola',sv:'Hagalund',entrances:[],platform:[
    [-7929.1062,-24,-565.858],[-7842.3107,-24,-589.66],
    [-7846.7001,-24,-605.6065],[-7933.4085,-24,-581.4891]]}
  const frame=stationFrame(station)
  const plan=tapiolaPlan({platform:-24,hall:H_HALL_Y,terminal:1,westHalf:-9})
  const panels=tapiolaEndLining(station,plan.banks)
  assert.deepEqual(tapiolaEndLining(station,[]),[],'existing detached-renderer art is untouched')
  for(const [stop,r,y] of [[0,-1.740479,2.290201],[frame.length,-3.140658,1.871119]] as const){
    const filled=(z:number,y:number)=>panels.some(([x,lo,hi,bottom,top])=>
      Math.abs(x-stop)<.01&&z>=lo&&z<=hi&&y>=bottom&&y<=top)
    assert.equal(filled(0,9),true,'blocks native sky over the platform end')
    assert.equal(filled(frame.half(stop)+2.3,4.81),true,'blocks native sky over the tunnel head')
    for(const sign of [-1,1]){
      for(let lateral=.04;lateral<4.68;lateral+=.12)for(let y=-1.45;y<4.12;y+=.12)
        assert.equal(filled(sign*(frame.half(stop)+lateral),y),false,'never closes rail or train cross section')
    }
    for(let j=-2.9;j<=2.9;j+=.12)for(let h=.02;h<3.3;h+=.12)
      assert.equal(filled(r+j,y+h),false,'keeps the actual passenger and handrail opening at the stair end')
  }
})

import {hShaftOpticsAt,hShaftSeaCut,hShaftTerrainFragment,hShaftWorld} from '../web/stations/metro/tapiola/h-shaft-optics.js'

test('the H moving shaft exclusion is the exact car aperture and two rendered height bands only',()=>{
  assert.equal(hShaftOpticsAt('water',hShaftWorld(0,.20,0)),true)
  assert.equal(hShaftOpticsAt('terrain',hShaftWorld(0,3.43,0)),true)
  for(const layer of ['water','terrain'] as const){
    const y=layer==='water'?.20:3.43
    for(const sign of [-1,1]){
      assert.equal(hShaftOpticsAt(layer,hShaftWorld(sign*1.02,y,0)),false)
      assert.equal(hShaftOpticsAt(layer,hShaftWorld(0,y,sign*1.26)),false)
      assert.equal(hShaftOpticsAt(layer,hShaftWorld(sign*3,y,sign*3)),false)
    }
    for(const controlY of [-17.2,-.12,1.6,3.17,3.81,8.0974,11.10])
      assert.equal(hShaftOpticsAt(layer,hShaftWorld(0,controlY,0)),false)
  }
  assert.match(hShaftSeaCut(),/vSurface\.y/)
  assert.match(hShaftTerrainFragment(-7872,-576,192),/worldPos\.y/)
  assert.equal(hShaftTerrainFragment(-7680,-576,192),'','unrelated neighboring tiles have no shader hook')
})
