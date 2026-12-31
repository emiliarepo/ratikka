import type {Points} from '../../core/survey.js'
import type {Passer} from '../../render/stir/air.js'
import {inhabit,type Animal} from '../wildlife/motion.js'

export interface Floor {readonly y:number;readonly kind:string;readonly blocked?:boolean;readonly missing?:boolean;readonly object?:unknown}
type FloorAt=(x:number,z:number)=>Floor
type Place={readonly x:number;readonly y:number;readonly z:number}
/** Metres of track that draw one lot, and the share of them where birds look for crumbs: on a street for cars, and where people walk. */
const PIECE=16,LOTS=.03,WALKS=.08
/** Metres from the eye within which a flock comes, never closer than the first of them, and after which it is forgotten. */
const FROM=60,TO=95,GONE=110
/** Seconds of a round in the air, and in which the last bird follows the first. */
const ROUND={pigeon:6.4,seagull:8.6},WAVE=.55
/** Birds go this many seconds before a vehicle is there, and come down only if none will be for so long. */
const NOTICE=1.9,CALM=4.5
/** Metres beside a vehicle in which a bird is in its way, and in which a shy one flees from a tram or a bus. About half of them are shy. */
const HIT=1.3,SHY=3.6,BIG=.8,TIMID=.5
/** Metres within which a bird keeps an eye on whoever chased it, and how fast it turns, in radians a second. */
const WARY=16,TURN=2.4
/** Seconds between two looks for a place. */
const LOOK=.8
const lot=(a:number,b=0)=>{const v=Math.sin(a*127.1+b*311.7)*43758.5453;return v-Math.floor(v)}
const soft=(t:number)=>{const u=Math.max(0,Math.min(1,t));return u*u*(3-2*u)}
/** Paving between the rails, where crumbs lie open. Not grass or ballast. */
const paving=new Map([...['asphalt','roadsetts','concrete roadway'].map(kind=>[kind,LOTS] as const),...['setts','granite','pavement','asphalt pavement','tracks','platform'].map(kind=>[kind,WALKS] as const)])

interface Bird {animal:Animal;home:Place;/** Which way it turns, and how wide and high it goes. */side:number;wide:number;high:number;/** When it reacts, as a share of `WAVE`. */late:number;/** Seconds in the air, or below 0 on the ground. */up:number;/** Whether it also flees from what only passes beside it. */shy:boolean;/** Whether it has made up its mind to come down in this round. */lands:boolean;/** Whether somebody on foot chased it. */wary:boolean}
interface Site extends Place {tx:number;tz:number}

/** Seconds until a vehicle is over a place, or infinity if it never will be. What stands there now is as good as due. */
export function dueAt({x,z}:{x:number;z:number},passers:Iterable<Passer>,/** Whether what is big counts too if it only passes close by. */shy=false){
  let soon=Infinity
  for(const b of passers){
    const dx=x-b.x,dz=z-b.z,along=dx*b.tx+dz*b.tz,side=Math.abs(dz*b.tx-dx*b.tz)
    if(side>b.wide+(shy&&b.bulk>=BIG&&b.speed>1?SHY:HIT)||along<-b.half-1)continue
    const gap=Math.max(0,along-b.half)
    soon=Math.min(soon,b.speed>1?gap/b.speed:gap<1?0:Infinity)
  }
  return soon
}

/** Which side of the track at `site` leads away from the vehicle that comes closest beside a bird: 1, -1, or 0 if it comes right over it. */
function away({x,z}:{x:number;z:number},passers:Iterable<Passer>,{tx,tz}:{tx:number;tz:number}){
  let near=HIT+SHY,way=0
  for(const b of passers){
    const dx=x-b.x,dz=z-b.z,along=dx*b.tx+dz*b.tz,ox=dx-along*b.tx,oz=dz-along*b.tz,side=Math.hypot(ox,oz)
    if(b.bulk<BIG||side>=near||along<-b.half-1)continue
    near=side
    way=side<b.wide+.3?0:Math.sign(oz*tx-ox*tz)
  }
  return way
}

/** Pigeons that pick at crumbs between the rails, or gulls by the water. They wait until a tram is almost there, go up one after another in one
 * wave, fly a round and come down again behind it. One flock at a time, and most stretches of a line have none. */
export function createFlock(routes:Readonly<Record<string,{points:Points}>>){
  const birds:Bird[]=[],shown:Animal[]=[],lines=Object.values(routes)
  let site:Site|undefined,wait=0,met=0
  const leave=()=>{birds.length=shown.length=0;site=undefined}
  /** Whether a round over there stays clear of houses. */
  const roomy=(at:Site,floor:FloorAt)=>{
    for(const r of [3,6.5])for(let n=0;n<8;n++){
      const p=floor(at.x+r*Math.cos(n*Math.PI/4),at.z+r*Math.sin(n*Math.PI/4))
      if(p.missing||p.blocked||p.object||Math.abs(p.y-at.y)>.8)return false
    }
    return true
  }
  const search=(eye:Place,ahead:{x:number;z:number},floor:FloorAt,passers:readonly Passer[],share:number)=>{
    let best=TO
    for(const {points} of lines)for(let i=0;i+2<points.length;i+=PIECE){
      const x=points.x(i),z=points.z(i),far=Math.hypot(x-eye.x,z-eye.z)
      // Services on one track share its points, so the lot goes with the place.
      if(far<FROM||far>=best||(x-eye.x)*ahead.x+(z-eye.z)*ahead.z<far*.5||lot(Math.floor(x/PIECE),Math.floor(z/PIECE))>WALKS*share||Math.abs(points.y(i)-eye.y)>6)continue
      const p=floor(x,z),ux=points.x(i+2)-x,uz=points.z(i+2)-z,long=Math.hypot(ux,uz)
      if(!long||p.missing||p.object||lot(Math.floor(x/PIECE),Math.floor(z/PIECE))>=(paving.get(p.kind)??0)*share||Math.abs(p.y-points.y(i))>.5)continue
      const at={x,y:p.y,z,tx:ux/long,tz:uz/long}
      if(dueAt(at,passers)<CALM||!roomy(at,floor))continue
      best=far
      site=at
    }
    if(!site)return
    met++
    const {x,y,z,tx,tz}=site,key=Math.floor(lot(x,z)*9973)
    let water=false
    for(let n=0;n<8&&!water;n++)for(const r of [25,50])if(floor(x+r*Math.cos(n*Math.PI/4),z+r*Math.sin(n*Math.PI/4)).kind==='water')water=true
    const species=water?'seagull' as const:'pigeon' as const,count=water?3+key%2:5+key%4
    for(let i=0;i<count;i++){
      // They keep half a metre from each other, spread along the track.
      const along=(i-(count-1)/2)*(water?1.1:.62)+(lot(key,i)-.5)*.4,off=(lot(key,i+20)-.5)*1.5,px=x+tx*along-tz*off,pz=z+tz*along+tx*off
      const home={x:px,y:floor(px,pz).y,z:pz}
      birds.push({home,side:lot(key,i+40)<.72?1:-1,wide:(water?6:4.2)+1.6*lot(key,i+60),high:(water?7.5:6)+2*lot(key,i+80),late:lot(key,i+100),up:-1,shy:lot(key,i+160)<TIMID,lands:false,wary:false,
        animal:inhabit({...home,species,yaw:lot(key,i+120)*6.28,scale:.94+.12*lot(key,i+140),seed:key+i*71,swimming:false})})
    }
    shown.push(...birds.map(b=>b.animal))
  }
  return {
    /** What there is to draw. */
    shown:shown as readonly Animal[],
    /** How many flocks there have been, for a test that counts them over a ride. */
    get met(){return met},
    /** `share` is how many of the usual places have birds in this weather and at this hour, from 0 to 1. */
    update(step:number,eye:Place,/** The way that the eye looks. */ahead:{x:number;z:number},passers:readonly Passer[],floor:FloorAt,share:number){
      if(site&&(Math.hypot(site.x-eye.x,site.z-eye.z)>GONE||share<=0))leave()
      if(!(step>0&&step<.5))return
      if(!site){
        wait-=step
        if(wait>0||share<=0)return
        wait=LOOK
        search(eye,ahead,floor,passers,share)
        return
      }
      for(const b of birds){
        const {animal:a,home}=b,round=ROUND[a.species as keyof typeof ROUND]
        a.d2=(a.x-eye.x)**2+(a.y-eye.y)**2+(a.z-eye.z)**2
        const due=dueAt(home,passers,b.shy),close=Math.hypot(home.x-eye.x,home.z-eye.z)<2.6&&Math.abs(home.y-eye.y)<3
        if(b.up<0){
          a.phase+=step*.39
          // The wave runs through the flock. Whoever stands right before the wheels does not wait for it.
          if(!close&&due>NOTICE+WAVE*(1-b.late)*.9){
            if(b.wary){
              const watches=a.d2<WARY*WARY,way=Math.atan2(eye.x-a.x,eye.z-a.z)-a.yaw
              a.state=watches?'alert':'idle'
              if(watches)a.yaw+=Math.max(-TURN*step,Math.min(TURN*step,Math.atan2(Math.sin(way),Math.cos(way))))
            }
            continue
          }
          b.up=0
          b.wary||=close&&due>NOTICE+WAVE
          b.side=away(home,passers,site)||b.side
          b.lands=false
          a.state='fly'
        }
        const before=b.up
        b.up+=step
        if(b.lands&&Math.floor(before/round)!==Math.floor(b.up/round)){
          b.up=-1
          Object.assign(a,{x:home.x,y:home.y,z:home.z,state:'idle',spread:0,pitch:0,roll:0,phase:0})
          continue
        }
        const x=a.x,z=a.z,turn=b.up/round*2*Math.PI,{tx,tz}=site
        // Sideways first, out of the way of the tram, and round over its roof. Two seconds before the end of a round it decides whether to come down.
        const left=round-b.up%round
        if(left<2&&left+step>=2)b.lands=due>CALM&&!close
        const down=b.lands?soft(left/2):1
        const off=b.side*b.wide*Math.sin(turn),along=b.wide*(1-Math.cos(turn))*.9,rise=b.high*soft(b.up/2)*down
        a.x=home.x+tx*along-tz*off
        a.z=home.z+tz*along+tx*off
        a.y=home.y+rise
        a.yaw=Math.atan2(a.x-x,a.z-z)
        a.spread=Math.min(1,b.up*6,down<1?left*4:1)
        a.pitch=down<1?.2*(1-down):-.25*(1-soft(b.up/2))
        a.roll=-b.side*.35*soft(b.up)*down
        a.phase+=step*(a.species==='pigeon'?(rise<b.high*.95&&down===1?6.5:4.6):3)
      }
    },
    clear:leave
  }
}
export type Flock=ReturnType<typeof createFlock>
