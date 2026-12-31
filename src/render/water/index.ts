import type {Vector3} from 'three'
import type {Node} from 'three/webgpu'
import {cameraPosition,dot,float,floor,max,mix,reflect,select,smoothstep,vec3} from 'three/tsl'
import type {Pose} from '../../core/route.js'
import type {Display} from '../gpu/display.js'
import {BODY,type RoadCar} from '../rain/cars.js'
import {sheet as mirrors} from '../rainlight/around.js'
import type {Over} from '../showers.js'
import type {Sky} from '../weather.js'
import {createBed,type Lying} from './bed.js'
import {WHEELS,createField,type Wheel} from './field.js'
import {createOnset} from './onset.js'
import {CORNERS,REAL,stands,waving} from './seen.js'
import {createSheet} from './sheet.js'
import {createThrown,type Glow} from './thrown.js'

type F=Node<'float'>
/** Metres of rain in a second when it falls hardest, and of water that dries. A minute here does the work of an hour, as with all weather in the game. */
const RAIN=1.3e-5,DRIES=1.2e-5
/** Drops in a second on a square metre in such rain. */
const DROPS=26
/** Metres that a road may lie above the ground of its tile. */
const LIFT=.7
/** Half the width of a tyre and of the flange of a tram, half the gauge, and metres that a tram may stand off its middle. */
const TYRE=.115,FLANGE=.05,GAUGE=.484

/** The street as the lattice of ground/lie.ts knows it. */
export interface Street extends Lying {follow(x:number,z:number):boolean;ground(x:number,z:number):number|undefined;forget():void}
/** What a tram is to the water. */
export interface Railed {readonly entry:{uid:string|number;key:string;s:number;speed:number};readonly train:{readonly springs?:{readonly car:{readonly spec:{readonly bogies:readonly number[];readonly axle:number}}}}}
export interface Lines {readonly side:number;readonly step:number;readonly street:Street;readonly routes:Readonly<Record<string,{pose(s:number,lateral:number,out:Pose):Pose}>>}

/** The water on the street around the eye, and all that acts on it. */
export function createWater(display:Display,{u}:Pick<Sky,'u'>,over:Over,{side,step,street,routes}:Lines){
  const lamps=display.lamps,ground=createBed(u.grains.value,side,step),field=createField(display,ground.bed),sheet=createSheet(field,u.grains.value)
  /** The sky, and the lamps that shine through the drops. A lamp behind water makes all of it shine. */
  const glow:Glow=(p,sight,face)=>{
    const sky=mix(u.skyMid,u.horizon,face?smoothstep(0,.5,reflect(sight,face).y).oneMinus():.45) as unknown as Node<'vec3'>,out=vec3(sky).mul(.8).toVar(),lit=vec3(0).toVar()
    lamps?.around(p,(source,light)=>{
      const delta=source.xyz.sub(p).toVar(),d=dot(delta,delta).toVar(),reach=floor(source.w).div(16),share=max(0,float(1).sub(d.div(reach.mul(reach)))),way=delta.div(d.sqrt().max(.01))
      const onwards:F=face?max(dot(reflect(sight,face),way),0).pow(24).mul(9):smoothstep(-.2,.98,dot(way,sight)).pow(3).mul(2.4).add(.25)
      lit.addAssign(light.rgb.mul(share.mul(share)).div(d.add(5)).mul(onwards).mul(select(light.w.greaterThan(0),.06,1)))
    })
    lit.mulAssign(2)
    return out.add(lit.div(max(lit.x,max(lit.y,lit.z)).mul(1.1).add(1)).mul(u.night))
  }
  const thrown=createThrown(display,field,u.grains.value,glow,over),pose={} as Pose,rolling:Wheel[]=[],onset=createOnset()
  over.scene.add(...thrown.meshes)
  let live=false
  const roll=(eye:Vector3,cars:Iterable<RoadCar>,trams:Iterable<Railed>)=>{
    rolling.length=0
    const add=(id:string,x:number,y:number,z:number,tx:number,tz:number,half:number,speed:number,out:number)=>{
      if(speed>.3&&(x-eye.x)**2+(z-eye.z)**2<REAL*REAL&&Math.abs(y-(street.ground(x,z)??1e9))<LIFT)rolling.push({id,x,z,tx,tz,half,speed,out})
    }
    for(const {id,x,y,z,yaw,speed,type='car'} of cars){
      const body=BODY[type]
      if(!body||Math.hypot(x-eye.x,z-eye.z)>REAL+body[0])continue
      const tx=-Math.sin(yaw),tz=-Math.cos(yaw)
      for(const axle of [body[0]*.62,-body[0]*.62])for(const e of [-1,1])add(`${id} ${axle} ${e}`,x+tx*axle-tz*e*body[1],y,z+tz*axle+tx*e*body[1],tx,tz,TYRE,speed,e)
    }
    for(const {entry:{uid,key,s,speed},train:{springs}} of trams){
      const route=routes[key],spec=springs?.car.spec
      if(!route||!spec)continue
      const way=Math.sign(speed)||1
      for(const at of spec.bogies)for(const end of [spec.axle,-spec.axle]){
        const {x,y,z,tx,tz}=route.pose(s+way*(at+end),0,pose)
        if(Math.hypot(x-eye.x,z-eye.z)>REAL)continue
        for(const e of [-1,1])add(`${uid} ${at+end} ${e}`,x-tz*way*e*GAUGE,y,z+tx*way*e*GAUGE,tx*way,tz*way,FLANGE,Math.abs(speed),e)
      }
    }
    if(rolling.length>WHEELS){
      const far=(w:Wheel)=>(w.x-eye.x)**2+(w.z-eye.z)**2
      rolling.sort((a,b)=>far(a)-far(b))
    }
    return rolling
  }
  return {
    /** Once a picture, after the mirrors have been drawn. `ahead` is where the eye looks. */
    update(seconds:number,wet:number,rain:number,eye:Vector3,ahead:{x:number;z:number},cars:Iterable<RoadCar>,trams:Iterable<Railed>){
      onset.step(seconds,rain,wet)
      const wanted=wet>.03&&mirrors.width>1&&Math.abs(eye.y-(street.ground(eye.x,eye.z)??1e9))<14
      if(!wanted){
        if(live){thrown.clear();street.forget()}
        live=false
        stands.value=0
        return
      }
      if(street.follow(eye.x,eye.z)){ground.lay(street);field.relay()}
      if(!live){live=true;field.forget();thrown.clear()}
      stands.value=Math.min(1,(wet-.03)*12)
      const far=Math.hypot(ahead.x,ahead.z)||1,reach=3.6+Math.max(0,eye.y-(street.ground(eye.x,eye.z)??eye.y)-1.7)*2.4
      waving.value.set(eye.x+ahead.x/far*reach,eye.z+ahead.z/far*reach)
      const wheels=roll(eye,cars,trams)
      const steps=field.update(seconds,eye,{x:waving.value.x,z:waving.value.y},{rain:rain*RAIN*onset.runoff(wet),film:onset.film(wet),dries:rain>0?0:DRIES,drops:rain*DROPS},wheels,thrown.steps)
      thrown.update(steps,wheels.length>0)
      sheet.draw(display,mirrors,CORNERS)
    },
    /** The eye has gone to another place, or the weather has jumped. */
    clear(){onset.clear();live=false;stands.value=0;thrown.clear()},
    dispose(){for(const mesh of thrown.meshes)mesh.removeFromParent();thrown.dispose();field.dispose();sheet.dispose();ground.dispose()}
  }
}
export type Water=ReturnType<typeof createWater>
