import type {Stock} from './stock.js'
import {valmetSpec} from '../valmet/spec.js'
import {x34Spec} from '../x34/spec.js'
import {clamp,approach,type Route,type Stop} from './route.js'

export const STEP=1/120
export const DOOR_DOCKING_METRES=10
export class FixedClock{
  left=0
  ticks=0
  add(seconds:number,tick:(dt:number)=>void){
    this.left+=Math.min(.5,Math.max(0,seconds))
    while(this.left>=STEP-1e-10){
      this.left-=STEP
      this.ticks++
      tick(STEP)
    }
    return this.left/STEP
  }
}

export interface DriveInput {
  power?: number
  brake?: number
  emergency?: boolean
}

export interface CabSave {
  approach: number
  flip?: boolean
  s: number
  speed: number
  direction: -1 | 1
  acceleration: number
  doors: number
  open: boolean
  stop: number
  doorSide: Stop['side']
  interlock: number
  holding: boolean
}

export interface CabState extends CabSave {
  traction: number
  brake: number
  emergency: boolean
}

export class Cab implements CabState {
  route: Route
  s: number
  approach: number
  speed: number
  acceleration: number
  traction: number
  brake: number
  direction: -1 | 1
  doors: number
  open: boolean
  doorSide: Stop['side']
  interlock: number
  stop: number
  emergency: boolean
  holding: boolean
  // A fresh cab has no own flip property until a turn or restore supplies it.
  declare flip?: boolean

  // Approximate the power-limited region with rated watts per kg.
  // This is an empty-car bound. Low-speed adhesion and jerk stay shared.
  readonly #specificPower:number
  constructor(route:Route,station:number,initial:Partial<CabState>={},stock:Stock='x54'){
    const equipment=stock==='valmet'?valmetSpec:stock==='x34'?x34Spec:null
    this.#specificPower=equipment?equipment.powerKW*1000/equipment.massKg:10.6
    this.route=route
    this.s=station
    this.approach=route.first
    this.speed=0
    this.acceleration=0
    this.traction=0
    this.brake=0
    this.direction=1
    this.doors=0
    this.open=false
    this.doorSide=1
    this.interlock=0
    this.stop=-1
    this.emergency=false
    this.holding=true
    Object.assign(this,initial)
  }
  dockingStop(){
    let nearest=-1,distance=Infinity
    for(const [i,stop] of this.route.stops.entries()){
      const gap=Math.abs(stop.s-this.s)
      // When paired markers overlap, keep the platform side of the nearest one.
      if(gap<=DOOR_DOCKING_METRES&&gap<distance){nearest=i;distance=gap}
    }
    return nearest
  }
  toggleDoors(){
    if(Math.abs(this.speed)>.09)return 'moving'
    const stop=this.dockingStop()
    if(stop<0&&!this.open)return 'platform'
    this.open=!this.open
    if(this.open){
      this.stop=stop
      this.doorSide=this.route.stops[stop].side
      this.holding=true
    }else this.interlock=.45
    return this.open?'opening':'closing'
  }
  reverse(){
    if(Math.abs(this.speed)>.02||this.open||this.doors>0)return false
    this.direction*=-1
    this.holding=true
    return true
  }
  step(dt:number,{power=0,brake=0,emergency=false}:DriveInput={}){
    const before=this.doors
    this.doors=approach(before,this.open?1:0,dt/(this.open?1.38:1.75))
    if(this.doors===0)this.interlock=Math.max(0,this.interlock-dt)
    const locked=this.open||this.doors>0||this.interlock>0
    const ground=this.route.pose(this.s)
    const dir=this.direction,v=this.speed*dir
    this.emergency=emergency
    this.brake=emergency?1:clamp(brake,0,1)
    this.traction=locked||this.brake>0?0:clamp(power,0,1)
    if(this.traction>0)this.holding=false
    if((locked||this.brake>0)&&v<=.035)this.holding=true
    if(this.holding||locked){
      this.speed=this.acceleration=0
      return
    }
    const rolling=.012+.0004*v+.000115*v*v+Math.min(.10,.92*Math.abs(ground.curvature))
    const pull=Math.min(1.22,this.#specificPower/Math.max(v,1))*this.traction
    const brakeForce=this.brake*(emergency?2.45:1.35)
    const target=pull-brakeForce-rolling-9.80665*ground.grade*dir
    this.acceleration=approach(this.acceleration,target,dt*(emergency?5.8:1.11))
    const next=clamp(v+this.acceleration*dt,0,dir>0?22.22:3.34)
    if(!next && (this.brake>0||this.traction===0))this.holding=true
    this.speed=next*dir
    this.s+=dir*(next+v)*.5*dt
    if(this.s>=this.route.first)this.approach=this.route.first
    if(this.s<this.approach || this.s>this.route.last){
      this.s=clamp(this.s,this.approach,this.route.last)
      this.speed=this.acceleration=0
      this.holding=true
    }
    if(this.speed!==0)this.stop=-1
  }
  save():CabSave{
    const {approach,flip,s,speed,direction,acceleration,doors,open,stop,doorSide,interlock,holding}=this
    return {approach,flip,s,speed,direction,acceleration,doors,open,stop,doorSide,interlock,holding}
  }
}
