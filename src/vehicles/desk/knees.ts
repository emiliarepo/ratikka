import type {Bench} from './console.js'
import {GRAINED,type CabKit,type Point} from './kit.js'

/** How far the top of a console leans towards the driver. */
const SLOPE=.29
const height=(z:number)=>1.285-(z-.95)*Math.tan(SLOPE)
/** The inner wall of a console, its top and its outer wall, from the middle outwards: how far below the top, and the shade. */
const section=[[.245,Infinity,.3],[.245,.24,.55],[.2455,.02,.8],[.2475,.006,1,.7],[.253,0,1,.5],[.28,0],[.58,0],[.6,.012,.8],[.61,.05,.5],[.61,Infinity,.3]] as const

/** The consoles on both sides of the driver's knees, from the desk back to the seat. A phone held upright sees them, and not the wings. */
export function consoles(kit:CabKit,{aside}:Bench,colour:number,floor:number){
  const back=[[1.345,Infinity],[1.345,.05],[1.342,.016],[1.332,.004],[1.31,0],[1.1,0],[.9,0]] as const
  kit.on([aside,0,0],0,()=>kit.both(()=>{
    kit.use(colour,GRAINED)
    kit.sheet(section.length,back.length,(i,j)=>{
      const [x,down,shade=1,polish=0]=section[i],[z,low]=back[j]
      return [x,Math.max(floor,height(z)-down-low),z,shade*(j<2?.6:1),polish]
    })
  }))
  /** A place on top of them, `x` from the middle of the desk and `z` from the tip. */
  const place=(x:number,z:number):Point=>[aside+x,height(z),z]
  return {
    frame:(x:number,z:number,turn=0,lean=0)=>kit.frame(place(x,z),SLOPE-Math.PI/2+lean,turn),
    on:(x:number,z:number,draw:()=>void)=>kit.on(place(x,z),SLOPE-Math.PI/2,draw)
  }
}
