// Compile with the application sources but never emit this file to web/.
import {Cab,FixedClock,type CabSave,type DriveInput} from '../src/core/drive.js'
import {stepWalker,type WalkInput,type WalkGround} from '../src/core/stride.js'
import type {Route} from '../src/core/route.js'
import type {Sample} from '../src/core/service.js'
import {aisle,cabEnd,entrance,guardBody,landing,openAtRest,stride,
  type PlatformGround,type Position,type Rider} from '../src/interior/index.js'
import {sectionLayout} from '../src/interior/layout.js'

type Pedestrian = Rider & Position

export function sessionCalls(route:Route,manual:CabSave,sample:Sample & {flip:boolean},
  ground:WalkGround<Pedestrian> & PlatformGround,p:Pedestrian,input:DriveInput & WalkInput){
  const cab=new Cab(route,manual.s,manual)
  const restored:CabSave=cab.save()
  const traffic=new Cab(route,sample.s,sample)
  const v={x:0,z:0},rider=aisle()
  new FixedClock().add(1/15,dt=>{
    cab.step(dt,input)
    stride(rider,v,input,dt)
    stepWalker(p,v,input,dt,ground)
  })
  const train=sample.active?sample:cab
  guardBody(route,train,p,rider)
  const door=entrance(route,train,p)
  const exit:Pedestrian|null=landing(route,train,ground,rider.z)
  const row:[number,number]=sectionLayout(0,4,-4.4,1,false).rows[0]
  return {restored,traffic,door,exit,row,end:cabEnd(train),ready:openAtRest(train)}
}
