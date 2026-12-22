// Compile with the application sources but never emit this file to web/.
import {Cab,FixedClock,type CabSave,type DriveInput} from '../../src/travel/drive.js'
import {stepWalker,type WalkInput,type WalkGround} from '../../src/core/stride.js'
import type {Route} from '../../src/core/route.js'
import type {Sample} from '../../src/travel/service.js'
import {cabEnd,openAtRest,
  type PlatformGround,type Position,type Rider} from '../../src/vehicles/saloon/index.js'
import {sectionLayout} from '../../src/vehicles/saloon/layout.js'
import {x54} from '../../src/vehicles/artic/interior.js'

type Pedestrian = Rider & Position

export function sessionCalls(route:Route,manual:CabSave,sample:Sample & {flip:boolean},
  ground:WalkGround<Pedestrian> & PlatformGround,p:Pedestrian,input:DriveInput & WalkInput){
  const cab=new Cab(route,manual.s,manual)
  const restored:CabSave=cab.save()
  const traffic=new Cab(route,sample.s,sample)
  const v={x:0,z:0},rider=x54.aisle()
  new FixedClock().add(1/15,dt=>{
    cab.step(dt,input)
    x54.stride(rider,v,input,dt)
    stepWalker(p,v,input,dt,ground)
  })
  const train=sample.active?sample:cab
  x54.guardBody(route,train,p,rider)
  const door=x54.entrance(route,train,p)
  const exit:Pedestrian|null=x54.landing(route,train,ground,rider.z)
  const row:[number,number]=sectionLayout(0,4,-4.4,1,false).rows[0]
  return {restored,traffic,door,exit,row,end:cabEnd(train),ready:openAtRest(train)}
}
