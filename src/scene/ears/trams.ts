import {approach,clamp,type Pose,type Route} from '../../core/route.js'
import {Axles,partAt,type Bed,type Wheels} from '../../audio/axles.js'
import {floorOf} from '../../audio/pack.js'
import {SANDING,type Cab} from '../../travel/drive.js'
import type {Placed,SoundFrame,TramVoice} from '../../audio/index.js'
import type {Put} from './index.js'
import type {Spot} from './survey.js'

type Running=Pick<Cab,'wheels'|'direction'|'speed'|'sand'>
/** Metres that a wheel rolls in one turn. */
const ROUND=1.86
/** The sander pours for a moment. After that only what is left in the pipe comes down. */
const POURS=2.4,DRIPS=.12
/** A tram as the ears take it: where it is on its route and what its driver does. */
export interface Heard {uid:string;stock:TramVoice;wheels:Wheels;route:Route;s:number;speed:number;doors:number;flip?:boolean;traction?:number;brake?:number;/** The cab of whoever drives it, which knows what each bogie does. */running?:Running;/** A blow of its doors in this picture. */rattle?:number;far:number}
/** One of the few trams that have a sound of their own. */
class Machine{
  uid=''
  run=0
  power=0
  brake=0
  used=false
  readonly axles=new Axles()
  private speed=NaN
  /** How much faster than the car its slipping wheels run, how far each bogie has turned, and the brakes that have been handed over. */
  private off=0
  private readonly turned:number[]=[]
  private handed=NaN
  begin(uid:string,run:number){
    this.uid=uid
    this.run=run
    this.speed=NaN
    this.power=this.brake=this.off=0
    this.handed=NaN
  }
  /** The part of the car that a bogie of its driver belongs to. Whoever drives backwards has the first one at the end. */
  private part({wheels:{bogies},direction}:Running,i:number,facing:number){
    const at=bogies[i].at*direction*facing,near=bogies[0].at/2
    return at>near?0:at<-near?2:1
  }
  /** What the slip control does under this part of the car. */
  slips(sound:Placed,part:number,{running,flip}:Heard,dt:number){
    if(!running)return
    const {wheels:{bogies},sand}=running,v=Math.abs(running.speed),facing=flip?-1:1
    let slip=0,pours=0,most=0
    for(const [i,b] of bogies.entries()){
      const off=b.off(v)
      if(b.driven&&Math.abs(off)>Math.abs(most))most=off
      if(this.part(running,i,facing)!==part)continue
      slip=Math.max(slip,clamp(Math.abs(off)/2,0,1))
      if(v>.2&&b.sand>0)pours=sand>0&&sand<=SANDING-POURS?DRIPS:1
    }
    if(!part)this.off+=(most-this.off)*-Math.expm1(-dt/.04)
    sound.slip=slip
    sound.sand=pours
    sound.spin=Math.max(0,v+this.off)
  }
  /** Adds the knock of the discs that take over, and of wheels that have slid themselves flat, to those of the rail. */
  beats(knocks:number[],part:number,{running,flip}:Heard,dt:number){
    if(!running||!(dt>0))return knocks
    const {wheels}=running,v=Math.abs(running.speed),turns=v*dt/ROUND
    for(const [i,{flat}] of wheels.bogies.entries())if(this.part(running,i,flip?-1:1)===part){
      const was=this.turned[i]??i*.37,now=was+turns
      this.turned[i]=now%1
      if(flat>.02&&now>=1&&turns<4)for(let n=1;n<=now;n++)knocks.push(.15*flat*Math.min(1,v/4),(n-was)*ROUND/v)
    }
    // The callipers of all bogies close at once.
    if(wheels.handed>this.handed)knocks.push(.03+.05*wheels.blow,.004*part)
    if(part===2||!(wheels.handed>=this.handed))this.handed=wheels.handed
    return knocks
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
/** How far the rails carry a tram, in metres, how near to them one has to stand, and how far apart the places are at which they are looked for. */
const CARRIES=210,BESIDE=15,APART=6
/** Metres of rail in which its singing falls to a third. */
const FADES=49
/** Metres from which a tram is heard at all, and over which it comes in, so that none begins in a step. */
export const COMES=240
const SOFTLY=60
/** Metres within which a tram is heard with everything on it. */
const NEAR=32,MOST=3
/** What holds the rails, in decibels of the wheels and of the ground: a lawn swallows them, stones and a slab throw them back. */
const beds:Partial<Record<string,readonly [rough:number,ground:number]>>={meadow:[-3.5,-1.5],garden:[-3.5,-1.5],shrub:[-3,-1.5],ballast:[-1,-2.5],gravel:[-1,-2],
  setts:[2.5,1],roadsetts:[2.5,1],granite:[1.5,1.5],concrete:[1,2],'concrete roadway':[1,2]}
/** Pavings that leave a groove beside the head of the rail, and how much a year puts into it: grit against the ice, its dust, and leaves. */
const grooved=/^(?:setts|roadsetts|granite|asphalt|concrete|crossing)/,strewn:Partial<Record<string,number>>={winter:.8,spring:1,summer:.4,autumn:.9}
/** How far bends wear short waves into a rail. */
const waved=(curvature:number)=>.5*clamp((Math.abs(curvature)-.004)/.012,0,1)
/** Metres until the ground is looked at again. */
const STRETCH=7
/** The number of the singing rails among the things. */
const RAILS=4.9e8

/** Metres from the ears to the player's own tram. They are in it, unless they follow it from outside, and that can be from across the water. */
export function awayFrom(eye:{x:number;y:number;z:number},view:SoundFrame['view'],route:Route,s:number){
  if(view==='cab'||view==='saloon')return 0
  const p=route.pose(s)
  return Math.hypot(p.x-eye.x,p.y-eye.y,p.z-eye.z)
}

/** The trams around the ears, each as its front, middle and end and the roof with its fans. */
export function createTrams(bed:((key:string)=>Bed)|undefined,put:Put,under:(x:number,y:number,z:number)=>string=()=>''){
  const machines=Array.from({length:MOST},()=>new Machine()),pose={} as Pose
  let runs=0
  /** The ground under the ears' own tram, asked again after a few metres. */
  const floor={s:NaN,rough:0,ground:0,groove:false}
  const rail={uid:'',s:0,seen:0,far:Infinity,x:Infinity,z:Infinity}
  /** The place on the way of this tram that is nearest to the ears. It stays where it is until they walk on. */
  function besides({uid,route,s}:Heard,eye:Spot){
    if(rail.uid===uid&&(rail.x-eye.x)**2+(rail.z-eye.z)**2<1&&(rail.far<BESIDE||Math.abs(rail.seen-s)<APART))return rail
    Object.assign(rail,{uid,seen:s,far:Infinity,x:eye.x,z:eye.z})
    const look=(from:number,to:number,step:number)=>{
      for(let at=from;at<=to;at+=step){
        const p=route.pose(at,0,pose),far=Math.hypot(p.x-eye.x,p.y+1.5-eye.y,p.z-eye.z)
        if(far<rail.far){rail.far=far;rail.s=at}
      }
    }
    look(Math.max(0,s-CARRIES),Math.min(route.length,s+CARRIES),APART)
    look(Math.max(0,rail.s-APART),Math.min(route.length,rail.s+APART),1)
    return rail
  }
  /** Whoever stands beside the track hears the steel before the tram is there, and after it has gone. */
  function sings(tram:Heard,eye:Spot){
    if(Math.abs(tram.speed)<.4)return false
    const {s,far}=besides(tram,eye),away=Math.abs(s-tram.s)-14
    if(far>BESIDE||away>CARRIES-14)return false
    const p=route(tram,s),sound=put('thing',RAILS,p.x,p.y+.1,p.z,false)
    sound.type='rails'
    sound.pace=tram.speed
    // Right beside the wheels one hears them, and not the rail.
    sound.gain=Math.exp(-Math.max(0,away)/FADES)*clamp((away+14)/26,0,1)
    return true
  }
  const route=(tram:Heard,s:number)=>tram.route.pose(s,0,pose)
  /** `list` has the nearest one first, or the one that the ears are in. */
  return (list:readonly Heard[],view:SoundFrame['view'],dt:number,eye:Spot,season='summer')=>{
    const near=list.slice(0,MOST)
    if(view!=='cab'&&view!=='saloon')near.some(tram=>sings(tram,eye))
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
        if(!inside)sound.gain*=clamp((COMES-tram.far)/SOFTLY,0,1)
        sound.type=stock
        sound.machine=index
        sound.part=part
        sound.seed=m.run
        sound.other=other
        sound.speed=speed*facing
        sound.power=m.power
        sound.brake=m.brake
        m.slips(sound,part,tram,dt)
        sound.bend=p.curvature
        sound.doors=doors
        sound.setts=route.bridgeAt(s+facing*at)?1:0
        sound.knocks=part<3?m.beats(knocks[part],part,tram,dt):undefined
        const wear=part<3&&(inside||!other)?bed?.(route.key).wear?.(s+facing*at):undefined
        if(wear){
          sound.wavy=clamp(wear.wavy+waved(p.curvature),0,1)
          sound.keen=wear.keen
          if(inside)sound.filled=floor.groove?wear.filled*(strewn[season]??0):0
        }
        if(inside){
          if(part<3){
            const at=s+facing*partAt(stock,part),laid=bed?.(route.key).laid?.(at)
            if(!part&&!(Math.abs(at-floor.s)<STRETCH)){
              const kind=under(p.x,p.y,p.z),[rough,ground]=beds[kind]??[0,0]
              Object.assign(floor,{s:at,rough,ground,groove:grooved.test(kind)})
            }
            sound.rough=(laid?.rough??0)+floor.rough
            sound.ground=(laid?.ground??0)+floor.ground+(sound.setts?3:0)
          }
          const {gain,cut}=floorOf(view,part,stock)
          sound.indoor=true
          if(part===3)sound.rattle=tram.rattle
          sound.gain=gain
          sound.cut=cut
          // The floor carries the wheels at the other end better than the air does.
          if(part<3)sound.z*=.45,sound.x*=.45
          else if(view==='cab')sound.x=-.55,sound.y=.15,sound.z=.8
          else sound.x=sound.z=0,sound.y=1.1
        }
      }
    }
  }
}
