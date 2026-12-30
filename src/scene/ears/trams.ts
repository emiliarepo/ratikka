import {approach,clamp,type Pose,type Route} from '../../core/route.js'
import {Axles,partAt,type Bed,type Wheels} from '../../audio/axles.js'
import {floorOf} from '../../audio/pack.js'
import type {Placed,SoundFrame,TramVoice} from '../../audio/index.js'
import type {Put} from './index.js'

/** A tram as the ears take it: where it is on its route and what its driver does. */
export interface Heard {uid:string;stock:TramVoice;wheels:Wheels;route:Route;s:number;speed:number;doors:number;flip?:boolean;traction?:number;brake?:number;/** Sand that falls and wheels that slip, from 0 to 1. */sand?:number;slip?:number;far:number}
/** One of the few trams that have a sound of their own. */
class Machine{
  uid=''
  run=0
  power=0
  brake=0
  used=false
  readonly axles=new Axles()
  private speed=NaN
  begin(uid:string,run:number){
    this.uid=uid
    this.run=run
    this.speed=NaN
    this.power=this.brake=0
  }
  /** Whoever keeps to a timetable has no levers, but the speed shows what the car does. */
  drive({speed,traction,brake}:Heard,dt:number){
    const v=Math.abs(speed),pull=traction===undefined?undefined:traction*Math.sign(speed||traction)
    const change=dt>0&&!Number.isNaN(this.speed)?(v-this.speed)/dt:0
    this.speed=v
    this.power=approach(this.power,clamp(pull??(change>.05?.25+change/1.3:0),0,1),dt*5)
    this.brake=approach(this.brake,clamp(brake===undefined?change<-.05?.15-change/1.5:0:Math.max(brake,-(pull??0)),0,1),dt*5)
  }
}
/** Metres within which a tram is heard with everything on it. */
const NEAR=32,MOST=3

/** Metres from the ears to the player's own tram. They are in it, unless they follow it from outside, and that can be from across the water. */
export function awayFrom(eye:{x:number;y:number;z:number},view:SoundFrame['view'],route:Route,s:number){
  if(view==='cab'||view==='saloon')return 0
  const p=route.pose(s)
  return Math.hypot(p.x-eye.x,p.y-eye.y,p.z-eye.z)
}

/** The trams around the ears, each as its front, middle and end and the roof with its fans. */
export function createTrams(bed:((key:string)=>Bed)|undefined,put:Put){
  const machines=Array.from({length:MOST},()=>new Machine()),pose={} as Pose
  let runs=0
  /** `list` has the nearest one first, or the one that the ears are in. */
  return (list:readonly Heard[],view:SoundFrame['view'],dt:number)=>{
    const near=list.slice(0,MOST)
    for(const m of machines)m.used=near.some(({uid})=>uid===m.uid)
    for(const [n,tram] of near.entries()){
      const {uid,stock,wheels,route,s,speed,doors}=tram,facing=tram.flip?-1:1
      let index=machines.findIndex(m=>m.uid===uid)
      if(index<0){
        index=machines.findIndex(m=>!m.used)
        machines[index].begin(uid,++runs)
        machines[index].used=true
      }
      const m=machines[index],inside=n===0&&(view==='cab'||view==='saloon'),other=!inside&&tram.far>NEAR
      m.drive(tram,dt)
      const knocks=m.axles.step(wheels,s,speed,facing,bed?.(route.key))
      for(const part of [0,1,2,3]){
        if(other&&part===1)continue
        const at=part===3?0:partAt(stock,part),p=route.pose(s+facing*at,0,pose)
        const sound:Placed=put('tram',m.run*8+part,p.x,p.y+(part===3?3.3:.4),p.z,!inside)
        sound.type=stock
        sound.machine=index
        sound.part=part
        sound.seed=m.run
        sound.other=other
        sound.speed=speed*facing
        sound.power=m.power
        sound.brake=m.brake
        sound.sand=tram.sand
        sound.slip=tram.slip
        sound.bend=p.curvature
        sound.doors=doors
        sound.setts=route.bridgeAt(s+facing*at)?1:0
        sound.knocks=part<3?knocks[part]:undefined
        if(inside){
          const {gain,cut}=floorOf(view,part)
          sound.indoor=true
          sound.gain=gain
          sound.cut=cut
          // The floor carries the wheels at the other end better than the air does.
          if(part<3)sound.z*=.45,sound.x*=.45
          else sound.x=sound.z=0,sound.y=1.1
        }
      }
    }
  }
}
