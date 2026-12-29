import {ShiftTracker,type SavedScore} from './shift.js'
import {Coffee,type CoffeeLeft} from '../core/coffee.js'
import {isTrain,type TrainStock} from '../vehicles/train-type.js'
import {DOOR_DOCKING_METRES,driverDemand,passengerDoorCommand,passengerDoorFrame,type DriveInput} from './driver-controls.js'
export type {DriveInput} from './driver-controls.js'
import type {Coupled} from '../vehicles/commuter/coupling.js'
import {interior,type Stock} from '../vehicles/stock.js'
import type {DoorTimes} from '../vehicles/saloon/index.js'
import {valmetSpec} from '../vehicles/valmet/spec.js'
import {x34Spec} from '../vehicles/x34/spec.js'
import {needsWipers} from '../core/rounds.js'
import {clamp,approach,type Route,type Stop} from '../core/route.js'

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

/** Rail steel-on-steel adhesion multiplier for Helsinki seasons and weather.
 *  1.0 in dry summer/spring; lower in rain, autumn wet leaves (lehtikeli), and snow. */
export function railAdhesion(season?: string, weather?: string): number {
  if (weather === 'snow') return season === 'winter' ? 0.72 : 0.78
  if (weather === 'rain') return season === 'autumn' ? 0.74 : 0.84
  if (weather === 'mist') return season === 'autumn' ? 0.78 : 0.92
  if (season === 'winter') return 0.88
  if (season === 'autumn') return 0.94
  return 1
}

/** What slows a rolling tram on the level, in m/s². */
export const resistance=(speed:number,curvature:number)=>
  .012+.0004*speed+.000115*speed*speed+Math.min(.10,.92*Math.abs(curvature))

export interface CabSave extends Coupled {
  score?: SavedScore
  coffee?: CoffeeLeft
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

// Rated watts per kg. The others have what the Sm5 has.
const trainPower:Partial<Record<TrainStock,number>>={sm2:620/76.5,sm4:1200/114}

export class Cab implements CabState {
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
  adhesion: number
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

  // Approximate the power-limited region with rated watts per kg.
  // This is an empty-car bound. Low-speed adhesion and jerk stay shared.
  readonly #specificPower:number
  readonly #doorTimes:DoorTimes
  constructor(route:Route,station:number,initial:Partial<CabState>={},stock:Stock='x54'){
    const equipment=stock==='valmet'?valmetSpec:stock==='x34'?x34Spec:null
    this.#specificPower=isTrain(stock)?(trainPower[stock]??2000/132):equipment?equipment.powerKW*1000/equipment.massKg:10.6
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
    this.adhesion=1
    this.slip=0
    this.sand=0
    const {score,coffee,...state}=initial
    Object.assign(this,state)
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
  /** Drop sand in front of the wheels. Dry rails and a standing tram need none. */
  dropSand(){
    if(this.adhesion>=.99||Math.abs(this.speed)<.3||this.sand>SANDING-1)return false
    this.sand=SANDING
    return true
  }
  step(dt:number,input:DriveInput={}){
    const motion=passengerDoorFrame(this.doors,this.open,this.interlock,dt,this.#doorTimes)
    this.doors=this.open?motion.doors:Math.max(motion.doors,Math.min(this.doors,this.jam))
    this.interlock=motion.interlock
    const locked=motion.locked||this.doors>0
    const ground=this.route.pose(this.s)
    const dir=this.direction,v=this.speed*dir
    const grip=this.sand>0?1:clamp(this.adhesion,.55,1)
    this.sand=Math.max(0,this.sand-dt)
    const {emergency,brake,traction}=driverDemand(input,locked)
    this.emergency=emergency
    this.brake=brake
    this.traction=traction
    if(this.traction>0)this.holding=false
    if((locked||this.brake>0)&&v<=.035)this.holding=true
    if(this.holding||locked){
      this.speed=this.acceleration=this.slip=0
      return
    }
    const rolling=resistance(v,ground.curvature)
    const pull=Math.min(1.22,this.#specificPower/Math.max(v,1))*this.traction*grip
    // Magnetic track brake (emergency) stays decisive even on wet leaves or snow.
    const brakeForce=this.brake*(emergency?2.45*(.85+.15*grip):1.35*grip)
    const demand=Math.max(this.traction,this.brake)
    this.slip=grip<.99&&!emergency&&v>.4&&demand>grip*.85
      ?clamp((demand-grip*.85)/(1-grip*.85),0,1):0
    const target=pull-brakeForce-rolling-9.80665*ground.grade*dir
    this.acceleration=approach(this.acceleration,target,dt*(emergency?5.8:1.11))
    const next=clamp(v+this.acceleration*dt,0,dir>0?(this.route.vehicle==='sm5'?(this.stock==='sm2'?120:160)/3.6:22.22):3.34)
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
    return {score:this.scorecard.save(),coffee:this.coffee.save(),approach,flip,s,speed,direction,acceleration,doors,open,stop,doorSide,interlock,holding,...(units===undefined?{}:{units,mirrored})}
  }
}
