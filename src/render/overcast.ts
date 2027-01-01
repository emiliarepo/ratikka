import {Color,type HemisphereLight} from 'three'
import type {Node} from 'three/webgpu'
import {dot,exp,exp2,float,max,mix,sin,vec2} from 'three/tsl'
import {mix as between,smooth} from '../core/route.js'
import {whiteSky} from './daylight.js'
import {number} from './gpu/nodes.js'
import type {SkyUniforms} from './weather.js'

/* The closed sky of a grey day, and the light that comes from it, on every level whose clouds have a body. The street, the dome,
 * the sea, wet ground, the rays and the panes of a cab all take it from `vault`, so what one sees up there is what lights
 * the street. `skyClosed` says how far cloud closes the sky, and `closeSky` turns the light of the street into the light of the sky. Whoever
 * adds a cloud of their own lowers `vault` after that, and everything below gets darker with it. */

type F=Node<'float'>
type V2=Node<'vec2'>
type V3=Node<'vec3'>
/** The mean height of what lights level ground under an even sky, as the height of a unit vector. The sky is as bright there as `vault`. */
const MIDDLE=2/3
/** How much more light comes from overhead than from the horizon, over bare ground and over snow, which lights the clouds from below. */
const RISE=[.35,.22] as const
/** How much brighter the sky is before the sun. */
const PALE=.42
/** The share of the light that clouds full of rain hold back. */
const HELD=.25
/** Stops between a thinner or a thicker place of the clouds and their mean. */
export const SWING=.19
/** Clouds that move so many seconds in one picture are in a hurry, and such places would flicker. */
const HURRY=.4
const tint=new Color()
/** How far a grey day closes the sky, for what has no air of its own to ask: steel, and the lamps of what drives. */
export const grey=number()
/** Everybody drives with lamps on, and on a grey day one sees them. `night` goes from 0 to 1. */
export const headlit=(night:number)=>Math.max(night,.15*grey.value)

/** How far a deck has gathered for rain, with dark folds hanging out of it. An ordinary grey day has none. */
export const gathered=(cloud:number)=>smooth((cloud-.94)/.05)
/** How far cloud closes the sky by day, from 0 to 1. `height` is that of a unit vector to the sun. By night the lamps of the city light the clouds instead. */
export const skyClosed=(cloud:number,height:number)=>smooth((cloud-.65)/.28)*smooth((height+.06)/.12)
/** How far mist closes the sky while the sun is high. A low sun shines through it and lights it gold. */
export const mistClosed=(mist:number,height:number)=>smooth((mist-.6)/.3)*smooth((height-.12)/.2)
/** The folds of such a sky. Falling rain draws a veil over them. */
export const foldsOf=(cloud:number,fall:number)=>gathered(cloud)*(1-.65*fall)
/** Haze under a closed sky, by the metre: that of the whole city, whose square counts, and that of the street. Rain hides the houses at the end of a
 * long street by half, as in a photograph, and is no white wall. */
export const hazeUnder=(cloud:number,rain:number)=>({city:.0006+.0003*gathered(cloud)+.0004*rain,street:.00018+.0001*gathered(cloud)+.0004*rain})

/** Makes the sky as bright as the light `fill` that the street gets from it, and the air in front of it no brighter. */
export function closeSky(u:SkyUniforms,fill:Pick<HemisphereLight,'color'|'intensity'>,height:number,/** What a storm overhead leaves of it. */kept=1){
  const lid=u.lid.value,heavy=gathered(u.cloud.value),{value:vault}=u.vault
  fill.intensity*=1-HELD*heavy*lid
  whiteSky(fill,u,vault).multiplyScalar(kept/Math.PI)
  const rise=u.rise.value=between(...RISE,u.snow.value)
  u.pale.value=PALE*(1-Math.max(heavy,u.deck.value))*smooth(height/.2)
  for(const [{value},y] of [[u.horizon,0],[u.sunside,0],[u.airTint,.15],[u.airShade,.15],[u.skyMid,.35],[u.skyTop,.9]] as const)
    value.lerp(tint.copy(vault).multiplyScalar(1+(y-MIDDLE)*rise),lid)
  vault.multiplyScalar(lid)
}
/** The light of the closed sky from the direction `d`, already by the share that is closed. The sun is a wide pale place in it and a narrow one, which shines
 * through where the cloud is `thin`. */
export function vaultAt(u:Pick<SkyUniforms,'vault'|'rise'|'pale'|'sunDir'>,d:V3,thin:F|number=1){
  const beside=max(0,float(1).sub(dot(d,u.sunDir)))
  return u.vault.mul(max(d.y,0).sub(MIDDLE).mul(u.rise).add(1).add(u.pale.mul(exp(beside.mul(-4)).mul(.8).add(exp(beside.mul(-30)).mul(thin)))))
}

/** Slow long waves of thinner cloud: how fast each turns along x and z, by the metre, its share, and how fast it passes. */
const WAVES=[[.00098,.00041,.6,.09],[-.00037,.00125,.4,.061]] as const
const wave=({thin}:Pick<SkyUniforms,'thin'>,far:V2)=>{
  const [one,two]=WAVES.map(([x,z,share],i)=>sin(dot(far,vec2(x,z)).add(i?thin.y:thin.x)).mul(share))
  return one.add(two)
}
/** How many times as much light as the cloud above the eye the one `far` metres beside it lets through. The film opens with the one above the eye. */
export const thinnerAt=(u:Pick<SkyUniforms,'thin'>,far:V2,metres:F)=>exp2(wave(u,far).sub(wave(u,vec2(0))).mul(exp(metres.div(-9000))).mul(u.thin.z))
/** How far folds and thin places stand out in a closed sky: when it is dry, under rain and under snow. */
const FOLDED=[1.15,1,.75] as const
/** How the folds and thin places of a closed sky, `open` to the light from above by so much, change its light. */
export const foldedAt=({deck,snow}:Pick<SkyUniforms,'deck'|'snow'>,open:F)=>{
  const off=open.sub(.5).toVar()
  // Thin places before the sun would be white, so they gain less than folds lose.
  return off.min(0).add(off.max(0).mul(.55)).mul(mix(FOLDED[0],mix(FOLDED[1],FOLDED[2],snow),deck)).add(1)
}
/** The share of such a sky that a picture shows, at the edge and high up. A photograph of a grey day is taken for the sky as much as for the street: the
 * lid is never paper white, and its middle hangs darker than the pale edge. The light in the street stays that of the whole sky. */
export const SHOWN=[.84,.6] as const
export const shownAt=({pale,sunDir}:Pick<SkyUniforms,'pale'|'sunDir'>,d:V3)=>
  mix(...SHOWN,d.y.smoothstep(.03,.85)).mul(pale.mul(.8).mul(exp(max(0,float(1).sub(dot(d,sunDir))).mul(-4))).oneMinus())
/** How many times as much light as usual comes through the cloud above the eye, `passed` seconds into the clock of the clouds. That changes too slowly to
 * be seen, and not at all where hours pass in seconds. */
export function passThin({thin}:Pick<SkyUniforms,'thin'>,{x,z}:{x:number;z:number},passed:number,seconds:number){
  const phases=WAVES.map(([a,b,,pace])=>(a*x+b*z-passed*pace)%(2*Math.PI)),swing=thin.value.z+((seconds<HURRY?SWING:0)-thin.value.z)*.05
  thin.value.set(phases[0],phases[1],swing)
  return 2**(WAVES.reduce((sum,[,,share],i)=>sum+Math.sin(phases[i])*share,0)*swing)
}
