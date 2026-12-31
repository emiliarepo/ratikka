import {ShiftTracker,type SavedScore} from './shift.js'
import {Coffee,type CoffeeLeft} from '../core/coffee.js'
import {isTrain,type TrainStock} from '../vehicles/train-type.js'
import {DOOR_DOCKING_METRES,driverDemand,passengerDoorCommand,passengerDoorFrame,type DriveInput} from './driver-controls.js'
export type {DriveInput} from './driver-controls.js'
import type {Coupled} from '../vehicles/commuter/coupling.js'
import {interior,type Stock} from '../vehicles/stock.js'
import type {DoorTimes} from '../vehicles/saloon/index.js'
import {driveOf} from './drives.js'
import {Traction} from './traction.js'
import {gripAt,grips,type Railhead} from './railhead.js'
import {needsWipers} from '../core/rounds.js'
import {clamp,type Route,type Stop} from '../core/route.js'

export const STEP=1/120
export {DOOR_DOCKING_METRES} from './driver-controls.js'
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

/** Seconds one press of the sander keeps the rails dry under the wheels. */
export const SANDING=8

/** What slows a rolling tram on the level, in m/s². */
export const resistance=(speed:number,curvature:number)=>
  .012+.0004*speed+.000115*speed*speed+Math.min(.10,.92*Math.abs(curvature))

export interface CabSave extends Coupled {
  score?: SavedScore
  coffee?: CoffeeLeft
  /** What motors, brakes and wheels were doing. */
  drive?: number[]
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

/** Metres between the looks at the rail ahead, and the slowest braking that it plans with. */
const LOOKS=8,LEAST=.2,PLANS=.9
/** Where the waves of the grip lie along a route. */
const PLACE=7

export class Cab implements CabState {
  /** What deep snow before the front takes from the speed, in m/s². */
  wading=0
  readonly scorecard: ShiftTracker
  readonly coffee: Coffee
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
  /** What lies on the rail at a place of the route. */
  rail:(s:number)=>Railhead=()=>'dry'
  /** Motors, brakes and wheels. */
  readonly wheels:Traction
  /** How far the worst wheels are from rolling, from 0 to 1. It fades within a second, or one long slip would count as many. */
  slip: number
  /** How far somebody keeps the doors from closing, from 0 to 1. */
  jam=0
  /** Seconds of sand left under the wheels. */
  sand: number
  // A fresh cab has no own flip property until a turn or restore supplies it.
  declare flip?: boolean
  // Only a driver who has touched the switch sets these. Otherwise the wipers follow the weather.
  declare wipers?: boolean
  // Only a coupled train has these.
  declare units?: number
  declare mirrored?: boolean
  // Only a commuter train has this.
  declare stock?: TrainStock

  readonly #doorTimes:DoorTimes
  constructor(route:Route,station:number,initial:Partial<CabState>={},stock:Stock='x54'){
    this.wheels=new Traction(driveOf(stock))
    this.#doorTimes=interior(stock).doorTimes
    this.route=route
    if(isTrain(stock))this.stock=stock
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
    this.slip=0
    this.sand=0
    const {score,coffee,drive,...state}=initial
    Object.assign(this,state)
    // Whoever takes over a moving tram finds its brake as it was.
    const v=Math.abs(this.speed)
    this.wheels.rest(v,v?this.acceleration+resistance(v,0):0)
    if(drive)this.wheels.load(drive)
    this.scorecard=new ShiftTracker(route,score)
    this.coffee=new Coffee(coffee)
  }
  /** The switch of the wipers. They follow the weather again as soon as that is what the driver wants. */
  switchWipers(weather:string){
    const wet=needsWipers(weather),on=!(this.wipers??wet)
    this.wipers=on===wet?undefined:on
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
    const stopped=Math.abs(this.speed)<=.09,stop=stopped?this.dockingStop():-1
    const command=passengerDoorCommand(this.open,stopped,stop>=0)
    if(command==='moving'||command==='platform')return command
    this.open=command==='opening'
    if(this.open){
      this.stop=stop
      this.doorSide=this.route.stops[stop].side
      this.holding=true
    }else this.interlock=.45
    return command
  }
  reverse(){
    if(Math.abs(this.speed)>.02||this.open||this.doors>0)return false
    this.direction*=-1
    this.holding=true
    return true
  }
  /** Metres to a stand from here with the service brake, on this rail and slope. If `within` is far beyond that, a guess does. */
  stopping(within=Infinity){
    const v=Math.abs(this.speed),dir=this.direction,gains=Math.max(0,this.acceleration),fall=Math.max(0,-this.route.pose(this.s).grade*dir)
    // Downhill it gathers way until the brake holds.
    let left=(v+(fall?gains*(gains+.5)/2.7:0))**2,run=v*1.6+gains*2+fall*16,s=this.s
    if(within<Infinity&&within>run+left/(2*LEAST)+50)return run+left/(2*PLANS)
    while(left>0){
      const [mean,varies]=grips[this.rail(s)],slope=9.80665*this.route.pose(s+dir*LOOKS/2).grade*dir
      const holds=clamp(this.wheels.surely(mean-varies)+slope,LEAST,PLANS),takes=2*holds*LOOKS
      if(takes>=left)return run+left/(2*holds)
      left-=takes
      run+=LOOKS
      s+=dir*LOOKS
    }
    return run
  }
  /** The same with all brakes. The magnets need no grip. */
  gripping(){
    const v=Math.abs(this.speed),slope=9.80665*this.route.pose(this.s).grade*this.direction
    return 1+v*.8+v*v/(2*Math.max(.4,1.3+slope))
  }
  /** Drop sand in front of the wheels. Dry rails and a standing tram need none. */
  dropSand(){
    if(this.rail(this.s)==='dry'||Math.abs(this.speed)<.3||this.sand>SANDING-1)return false
    this.sand=SANDING
    for(const b of this.wheels.bogies)b.sand=SANDING
    return true
  }
  step(dt:number,input:DriveInput={}){
    const motion=passengerDoorFrame(this.doors,this.open,this.interlock,dt,this.#doorTimes)
    this.doors=this.open?motion.doors:Math.max(motion.doors,Math.min(this.doors,this.jam))
    this.interlock=motion.interlock
    const locked=motion.locked||this.doors>0
    const ground=this.route.pose(this.s)
    const dir=this.direction,v=this.speed*dir
    this.sand=Math.max(0,this.sand-dt)
    const {emergency,brake,traction}=driverDemand(input,locked)
    this.emergency=emergency
    this.brake=brake
    this.traction=traction
    if(this.traction>0)this.holding=false
    if((locked||this.brake>0)&&v<=.035)this.holding=true
    if(this.holding||locked){
      this.speed=this.acceleration=this.slip=0
      if(this.wheels.effort||this.wheels.force)this.wheels.rest()
      return
    }
    const rolling=resistance(v,ground.curvature)+this.wading
    const force=this.wheels.step(dt,v,this,b=>{
      const at=this.s+dir*b.at
      return gripAt(this.rail(at),at,PLACE)
    })
    this.slip=Math.max(clamp(this.wheels.worst(v)/2,0,1),this.slip*Math.exp(-dt/.5))
    this.acceleration=force-rolling-9.80665*ground.grade*dir
    const next=clamp(v+this.acceleration*dt,0,dir>0?(this.route.vehicle==='sm5'?(this.stock==='sm2'?120:160)/3.6:22.22):3.34)
    if(!next&&!v)this.acceleration=0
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
    const {approach,flip,s,speed,direction,acceleration,doors,open,stop,doorSide,interlock,holding,units,mirrored}=this
    return {score:this.scorecard.save(),coffee:this.coffee.save(),drive:this.wheels.save(),approach,flip,s,speed,direction,acceleration,doors,open,stop,doorSide,interlock,holding,...(units===undefined?{}:{units,mirrored})}
  }
}
