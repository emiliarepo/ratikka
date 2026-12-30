import type {Scene,Vector3} from 'three'
import type {Level} from '../../render/levels.js'
import type {Sky} from '../../render/weather.js'
import type {MidnightNight} from './index.js'
import {GAIN,createFire} from './fire.js'
import {createFar} from './far.js'
import {createGlow} from './glow.js'
import {createSmoke} from './smoke.js'
import type {Ground} from './plan.js'

/** Metres a second of a strong wind above the roofs, and which way it blows. The rain goes the same way. */
const GALE=8,WAY=[.91,-.41] as const

/** The picture of the night: rockets, and the light that they throw. */
export function createShow(scene:Scene,sky:Sky,level:Level,ground:Ground,land:{relief(x:number,z:number):number|undefined}){
  const height=(x:number,z:number)=>Math.max(0,land.relief(x,z)??0),fire=createFire(level,height),glow=createGlow(sky),far=createFar(level,ground,height,fire.u),smoke=createSmoke(level,height)
  fire.group.add(far.mesh,smoke.mesh)
  scene.add(fire.group)
  return {
    restore:glow.restore,
    update(night:MidnightNight,eye:Vector3,dt:number,wind:number,open:number,calm:boolean,share=1){
      const {t}=night
      fire.group.visible=t!==undefined&&open>.01
      if(t===undefined)return
      const blows={x:WAY[0]*GALE*wind,z:WAY[1]*GALE*wind}
      fire.update(night.plan,t,eye,blows)
      far.update(eye)
      fire.u.gain.value=GAIN*share
      glow.light(fire.flying,t,dt,eye,height,open*share,calm)
      const {r,g,b}=sky.u.horizon.value
      smoke.update(fire.flying,t,eye,blows,{r:r*.8,g:g*.8,b:b*.8},share)
    },
    dispose(){scene.remove(fire.group);fire.dispose();far.dispose();smoke.dispose()},
  }
}
export type MidnightShow=ReturnType<typeof createShow>
