import type {Passer} from '../../render/stir/air.js'
import {shakenAt} from '../../render/stir/tremor.js'
import type {Piece,Site} from '../../town/buildings/shopfronts/pavement.js'

/** Metres from the ear within which anything loose is heard to rattle. */
export const NEAR=13
/** What stands loose on a pavement: the sound it makes, metres above the ground, and how often it does as a tram passes. Most of the time a thing stands firm. */
const LOOSE:Partial<Record<Piece,{sound:'sign'|'bell'|'glass';high:number;often:number}>>={
  board:{sound:'sign',high:.5,often:.5},bike:{sound:'bell',high:1,often:.1},table:{sound:'glass',high:.74,often:.4},crate:{sound:'glass',high:.4,often:.12}}
export type Rattle=(type:'sign'|'bell'|'glass',at:{x:number;y:number;z:number},strong:number)=>void
/** How hard the ground has to shake for that, from 0 to 1. A car never does it. And seconds of silence after each, at least. */
const HARD=.34,HUSH=9

/** A sign that chatters, the bell of a bicycle, glasses that touch: quietly, one at a time, and seldom, or a street would sound like a kitchen. */
export function createRattles(happen:Rattle,random:()=>number=Math.random){
  const asked=new Set<Site>()
  let hush=0
  return {
    /** Once a picture. Each thing gets one chance with each vehicle, however many pictures that takes. */
    update(step:number,eye:{x:number;y:number;z:number},passers:readonly Passer[],standing:Iterable<Site>){
      if(!(step>0))return
      hush-=step
      const seen=new Set<Site>()
      for(const site of standing){
        const loose=LOOSE[site.kind],far=Math.hypot(site.x-eye.x,site.z-eye.z)
        if(!loose||far>NEAR||Math.abs(site.y-eye.y)>4)continue
        const hard=shakenAt(site,passers)
        if(hard<HARD*.5||asked.has(site)&&hard<HARD){continue}
        seen.add(site)
        if(hard<HARD||asked.has(site))continue
        asked.add(site)
        if(random()>=loose.often||hush>0)continue
        hush=HUSH*(1+random())
        happen(loose.sound,{x:site.x,y:site.y+loose.high,z:site.z},Math.min(1,.35+.65*hard))
      }
      for(const site of asked)if(!seen.has(site))asked.delete(site)
    },
    clear(){asked.clear();hush=0}
  }
}
