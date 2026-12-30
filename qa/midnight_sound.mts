/** Renders the night of the rockets without a browser, as a phone would play it:
 * node qa/midnight_sound.mjs street|bridge|cab|open-cab FROM SECONDS FILE.f32 [bell second]
 * FROM counts from midnight. The file has 48 kHz stereo floats, and the output says how loud each second is. */
import {writeFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {Engine} from '../web/audio/engine/engine.js'
import {Packer} from '../web/audio/pack.js'
import {createMidnightEars} from '../web/scene/ears/midnight.js'
import {createRoofs,Survey} from '../web/scene/ears/survey.js'
import {Plan} from '../web/scene/midnight/plan.js'
import type {Placed,SoundFrame} from '../web/audio/index.js'
import type {Route} from '../web/core/route.js'
import type {MidnightMoment} from '../web/scene/ears/midnight.js'
import type {Put} from '../web/scene/ears/index.js'

const RATE=48000,HZ=30
export type Site='street'|'bridge'|'cab'|'open-cab'
/** One place in a made-up town: houses on both sides, or water all around. */
export function night(site:Site,plan:Pick<Plan,'launched'>=new Plan({water:(_,z)=>site==='bridge'&&Math.abs(z)<260,homes:()=>.7},3),more:Partial<Pick<MidnightMoment,'trams'>>&{routes?:Readonly<Record<string,Route>>}={},hz=HZ){
  const streets=site!=='bridge',skyline=new Float32Array(48*48)
  for(let k=0;k<48;k++)for(let i=0;i<48;i++)skyline[k*48+i]=streets&&i%12>2?20:-99
  const tiles=new Map(Array.from({length:25},(_,i)=>[`${i%5-2}_${Math.floor(i/5)-2}`,{tile:{x:0,z:0},house:{userData:{skyline}}}] as const))
  const roofs=createRoofs(tiles),survey=new Survey(roofs),eye={x:6,y:streets?1.7:8,z:4},placed:Placed[]=[],right={x:1,y:0,z:0},ahead={x:0,y:0,z:-1}
  survey.look(eye,undefined,.1)
  survey.turn(eye,eye,right,ahead)
  const put:Put=(kind,id,x,y,z)=>{
    const sound:Placed={id:id+1e7*kind.length,kind,x:x-eye.x,y:y-eye.y,z:eye.z-z,gain:1,cut:2e4,seed:0}
    placed.push(sound)
    return sound
  }
  const ears=createMidnightEars({put,roofs,survey,routes:more.routes??{}})
  return (t:number,rang?:number):SoundFrame=>{
    placed.length=0
    const rockets=ears.listen({plan,t,eye,ahead,dt:1/hz,trams:more.trams??[],rang})
    const cab=site==='cab'||site==='open-cab',doors=site==='open-cab'?1:0
    if(cab)for(const s of placed){s.gain*=.085+doors*.2;s.cut=640*(1+4*doors)}
    return {view:cab?'cab':'walk',doors,dt:1/hz,time:t,hour:0,city:.25,wind:.1,lying:.6,weather:'clear',placed,room:survey.room,rockets}
  }
}
export function render(seconds:number,at:(t:number)=>SoundFrame,ring:readonly number[]=[],hz=HZ){
  const engine=new Engine(RATE,true),packer=new Packer(10),n=Math.floor(seconds*RATE/128),out=new Float32Array(n*256),bells=[...ring]
  let steps=0
  for(let b=0;b<n;b++){
    const now=b*128/RATE
    if(now>=steps/hz)engine.take(packer.pack(at(steps++/hz)))
    if(now>=(bells[0]??Infinity)){bells.shift();engine.take(packer.ring(false))}
    engine.render()
    for(let i=0;i<128;i++){out[(b*128+i)*2]=engine.left[i];out[(b*128+i)*2+1]=engine.right[i]}
  }
  return out
}
if(import.meta.url===pathToFileURL(process.argv[1]).href){
  const [site,from,seconds,file]=process.argv.slice(2),began=performance.now(),at=night(site as Site),x=render(Number(seconds),t=>at(Number(from)+t))
  writeFileSync(file,x)
  const levels=Array.from({length:Math.floor(Number(seconds))},(_,s)=>x.subarray(s*RATE*2,(s+1)*RATE*2).reduce((sum,v)=>sum+v*v,0)/RATE/2).map(e=>Math.round(10*Math.log10(e+1e-12)))
  console.log(site,'peak',x.reduce((top,v)=>Math.max(top,Math.abs(v)),0).toFixed(3),'dB',levels.join(' '),`${((performance.now()-began)/Number(seconds)/10).toFixed(1)}% of one core`)
}
