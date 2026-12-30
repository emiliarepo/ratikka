import {random} from '../../core/random.js'
import type {Strike} from '../../core/storm.js'
import {BURST} from '../../audio/engine/midnight.js'
import {SHOTS} from '../../audio/engine/packet.js'
import type {Shot,SoundFrame} from '../../audio/index.js'
import {SOUND,type Piece,type StormPlan} from '../storm/plan.js'
import {overRoofs,type createRoofs,type Spot} from './survey.js'

export interface ThunderMoment {plan:StormPlan;/** Seconds of the storm. */t:number;eye:Spot;ahead:Spot;dt:number}
/** One stretch of a channel that somebody hears as one push of air. */
export interface Clap {at:number;x:number;y:number;z:number;/** How much air it moves: metres of the channel, by its brightness. */force:number;/** Whether it belongs to the way through the cloud. */deep?:true}
/** Metres of a channel that make one push. The way that a push has through the cloud before it comes down, and its metres. */
const STRETCH=22,CLOUD=150,STEP=48
/** The strength of a push, as the size of a shell, and what those within the cloud keep. */
const NEAR=230,FAINT=.95
/** What a push has of the force of such a shell, and metres after which the crack of the whole channel, which arrives almost at once from afar, is half as strong. */
const FORCE=.17,DULLS=700
/** Seconds for which it rolls in the distance after the last push, and how loud. */
const ROLLS=11,ROLL=.14

/** The pushes of a strike: along its channel down to the ground, and along the way that it has gone inside the cloud, over kilometres. */
export function clapsOf(strike:Strike,channel:readonly Piece[],seed:number):Clap[]{
  const out:Clap[]=[]
  let long=0
  for(const {x0,y0,z0,x1,y1,z1,share} of channel){
    if(share<.25)continue
    long+=Math.hypot(x1-x0,y1-y0,z1-z0)*share
    if(long<STRETCH)continue
    out.push({at:strike.at,x:x1,y:y1,z:z1,force:share*Math.min(2,long/STRETCH)})
    long=0
  }
  const roll=random(seed*611953+strike.id*97+3)
  let a=roll()*2*Math.PI,{x,z,top:y}=strike
  for(let i=0;i<CLOUD*strike.power;i++){
    a+=(roll()-.5)*1.1
    x+=Math.cos(a)*STEP
    z+=Math.sin(a)*STEP
    y=Math.max(500,y+(roll()-.42)*60)
    // Some bends of the way face the ear, and boom.
    out.push({at:strike.at,x,y,z,force:FAINT*(.2+1.7*roll()**3)*(1-.75*i/CLOUD),deep:true})
  }
  return out
}

/** What is heard of the storm: every push as late as its way through the air is long. */
export function createThunderEars(roofs:ReturnType<typeof createRoofs>){
  let coming:Clap[]=[],last=NaN,met=0,rolls=0
  const known={gain:1,cut:2e4}
  return {
    listen({plan,t,eye,ahead,dt}:ThunderMoment):NonNullable<SoundFrame['rockets']>{
      const shots:Shot[]=[],strikes=plan.strikesSoFar
      if(!(Math.abs(t-last)<1.5)){coming=[];met=rolls=0}
      last=t
      if(met>strikes.length)met=0
      for(;met<strikes.length;met++)if(t-strikes[met].at<30)coming.push(...clapsOf(strikes[met],strikes[met].great?plan.channel(strikes[met]):[],plan.seed))
      if(dt>0){
        let kept=0,loudest=0
        for(const one of coming){
          const dx=one.x-eye.x,dy=one.y-eye.y,dz=one.z-eye.z,far=Math.hypot(dx,dy,dz),due=one.at+far/SOUND
          if(due>t+dt||shots.length>=SHOTS){if(due>t-.4)coming[kept++]=one;continue}
          if(due<t-.4)continue
          known.gain=1;known.cut=2e4
          overRoofs(roofs,eye,one.x,one.y,one.z,known)
          shots.push({what:BURST,kind:'salute',x:dx,y:dy,z:dz,calibre:NEAR,long:.4,gain:known.gain*one.force*FORCE*(one.deep?1+far/4000:1/(1+far/DULLS)),cut:known.cut,delay:Math.max(0,due-t)})
          loudest=Math.max(loudest,one.force/(1+far/2500))
        }
        coming.length=kept
        rolls=Math.max(loudest,rolls*Math.exp(-dt/ROLLS*2.2))
      }
      return {busy:ROLL*rolls,shots,yaw:Math.atan2(ahead.x,-ahead.z)}
    },
    rest(){coming.length=0;last=NaN},
  }
}
