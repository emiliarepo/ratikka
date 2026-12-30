import type {FogExp2,Scene,Vector3} from 'three'
import type {Level} from '../../render/levels.js'
import type {Sky} from '../../render/weather.js'
import type {MidnightNight} from './index.js'
import {outshone} from '../../render/frost.js'
import {GAIN,createFire} from './fire.js'
import {createFar} from './far.js'
import {createGlow} from './glow.js'
import {createSmoke} from './smoke.js'
import {Firelight} from './swell.js'
import {fullness,type Ground} from './plan.js'
import {approach,mix,smooth} from '../../core/route.js'

/** How much of its light the picture keeps while the sky is full. */
const DIM=.56
/** Metres a second of a strong wind above the roofs, and which way it blows. The rain goes the same way. */
const GALE=8,WAY=[.91,-.41] as const

/** What all the powder leaves between the houses, from 0 to 1: it gathers for ten minutes, lies there while the last ones go up, and clears. */
export const powder=(t:number)=>smooth(t/600)*(1-smooth((t-2100)/2400))

/** What is left of the light pillars while rockets fly. */
const LEFT=.1
/** What the light pillars of a deep frost keep at a time of the night. They stand in full until the first stroke, and again when the sky is quiet. */
export const pillars=(t:number)=>t<0?1:mix(LEFT,1,smooth((t-700)/800))
/** Seconds in which they step back. */
const STEP=3

/** The picture of the night: rockets, and the light that they throw. */
export function createShow(scene:Scene,display:{toneMappingExposure:number},sky:Sky,level:Level,ground:Ground,land:{relief(x:number,z:number):number|undefined}){
  const height=(x:number,z:number)=>Math.max(0,land.relief(x,z)??0),fire=createFire(level,height),glow=createGlow(sky),far=createFar(level,ground,height,fire.u),smoke=createSmoke(level,ground,height),lit=new Firelight()
  fire.group.add(far.mesh,smoke.mesh)
  scene.add(fire.group)
  let before=NaN
  return {
    restore:glow.restore,
    update(night:MidnightNight,eye:Vector3,dt:number,wind:number,open:number,calm:boolean,share=1){
      const {t}=night
      fire.group.visible=t!==undefined&&open>.01
      // Whoever comes later finds them as they are by then.
      outshone.value=t===undefined?1:Math.abs(t-before)<2?approach(outshone.value,pillars(t),dt*(1-LEFT)/STEP):pillars(t)
      before=t??NaN
      if(t===undefined)return
      // The eye gets used to fire in the sky, as slowly as the town begins and ends.
      const full=smooth(fullness(t)*1.6)*open*share
      display.toneMappingExposure*=mix(1,DIM,full)
      // Worked out anew by the sky in every frame. A wind takes most of it away.
      const thicker=1+.6*powder(t)*(1-.7*Math.min(1,wind))*share
      sky.u.haze.value*=thicker
      if(scene.fog&&'density' in scene.fog)(scene.fog as FogExp2).density*=thicker
      const blows={x:WAY[0]*GALE*wind,z:WAY[1]*GALE*wind}
      fire.update(night.plan,t,eye,blows)
      far.update(eye)
      fire.u.gain.value=GAIN*share
      lit.step(fire.flying,t,dt,eye,height,calm)
      glow.light(lit,t,eye,height,open*share,full)
      const {r,g,b}=sky.u.horizon.value
      smoke.update(fire.flying,lit,t,eye,blows,{r:r*.5,g:g*.5,b:b*.5},share)
    },
    dispose(){scene.remove(fire.group);fire.dispose();far.dispose();smoke.dispose()},
  }
}
export type MidnightShow=ReturnType<typeof createShow>
