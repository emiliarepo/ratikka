import {ease,lerp,shade,type Clay,type Ink,type Skin,type XYZ} from './clay.js'

/** Hair as flat locks that are combed over the skull. The shader cuts each into strands, see `surface.ts`. */

/** Half width, front and back of the skull at a height above the chin. */
type Skull=(y:number)=>readonly number[]
/** The middle of the round part of the skull, and how high it rises over it. */
const MIDDLE=.125,RISE=.1155,ROUND=2.5,FLAT=2.15
export interface Lock {
  root:XYZ
  /** Where it sets out: to the side, up and back. */
  way:XYZ
  long:number
  /** Half its width. */
  wide:number
  /** Metres over the skin at the root, in the middle and at the tip. */
  lift:readonly [number,number,number]
  /** How soon it falls, from 0 for hair that keeps its way. */
  fall:number
  colour:Ink
  /** A number of its own, from -1 to 1. */
  lot:number
  /** Metres that waves swing to each side, and how many there are. */
  wave?:readonly [number,number]
  /** Hangs free, so that it is seen from both sides. */
  free?:boolean
  /** Share of the hair that is missing at the root. */
  bare?:number
  /** Share that is missing all the way, for a few loose hairs. */
  sparse?:number
  /** May hang over the face. */
  veil?:boolean
}

const length=(x:number,y:number,z:number)=>Math.hypot(x,y,z)||1
const unit=([x,y,z]:XYZ):XYZ=>{const l=length(x,y,z);return [x/l,y/l,z/l]}
const across=([a,b,c]:XYZ,[x,y,z]:XYZ):XYZ=>[b*z-c*y,c*x-a*z,a*y-b*x]

export function comber(clay:Clay,skull:Skull,width:number,put:(p:XYZ)=>XYZ,hold:(y:number)=>Skin,rows:number){
  /** The nearest place outside the head, and the way out there. */
  function out([x,y,z]:XYZ,lift:number,veil=false):[at:XYZ,normal:XYZ]{
    // It parts before the face and hangs beside it.
    const clear=veil||z>-.02?0:.066*width*ease((.178-y)/.05)
    if(Math.abs(x)<clear)x=x<0?-clear:clear
    if(y>=MIDDLE){
      const [w,f,b]=skull(MIDDLE),d=length(x,y-MIDDLE,z),u=x/d,v=(y-MIDDLE)/d,q=z/d,W=w*width,D=q<0?f:b
      const r=((Math.abs(u)/W)**ROUND+(v/RISE)**ROUND+(Math.abs(q)/D)**ROUND)**(-1/ROUND)+lift
      const normal=unit([u/W,v/RISE,q/D])
      return d<r?[[u*r,MIDDLE+v*r,q*r],normal]:[[x,y,z],normal]
    }
    // Hair that hangs lower than the jaw lies on the shoulders.
    const [w,f,b]=skull(Math.max(y,.055)),drop=Math.max(0,.07-y),low=ease(drop/.17)
    const W=(w*width+lift)*(1+drop*.35),D=z<0?f-.012+lift+low*.012:b+lift+low*.05
    const m=((Math.abs(x)/W)**FLAT+(Math.abs(z)/D)**FLAT)**(1/FLAT),normal=unit([x/W/W,0,z/D/D])
    return m<1?[[x/m,y,z/m],normal]:[[x,y,z],normal]
  }
  function lock({root,way,long,wide,lift,fall,colour,lot,wave,free=false,bare=0,sparse=0,veil=false}:Lock){
    const steps=3,ds=long/(rows-1)/steps
    let [at,normal]=out(root,lift[0],true),dir=unit(way)
    const start=.03+Math.abs(lot*997%.2),cards:number[][]=[]
    for(let j=0;j<rows;j++){
      const t=j/(rows-1)
      if(j)for(let k=0;k<steps;k++){
        const u=(j-1+(k+1)/steps)/(rows-1),high=u<.5?lerp(lift[0],lift[1],ease(u*2)):lerp(lift[1],lift[2],ease(u*2-1))
        const next:XYZ=[at[0]+dir[0]*ds,at[1]+dir[1]*ds,at[2]+dir[2]*ds],before=at
        ;[at,normal]=out(next,high,veil)
        dir=unit([at[0]-before[0],at[1]-before[1]-fall*ds,at[2]-before[2]])
      }
      const side=unit(across(dir,normal)),swing=wave?wave[0]*ease(t*2.5)*Math.sin(t*wave[1]*6.283+lot*9):0
      const half=wide*(t<.2?lerp(.72,1,t*5):lerp(1,.5,ease((t-.45)/.55)))
      // Missing hairs let the skin through at the root, and leave single strands at the tip.
      const gone=Math.max(sparse,bare*(1-ease(t*3.2)),ease((t-.5)/.5))
      cards.push([-1,0,1].map(u=>{
        const x=u*half+swing,n=-u*u*half*.34
        const p:XYZ=[at[0]+side[0]*x+normal[0]*n,at[1]+side[1]*x+normal[1]*n,at[2]+side[2]*x+normal[2]*n]
        const i=clay.vertex(put(p),shade(colour,(1+.09*lot)*lerp(.74,1.08,ease(t*2.2))),hold(p[1]),start+u*wide,u?lerp(.42,1,gone):gone*.96)
        return clay.comb(i,[normal[0]+side[0]*u*.42,normal[1]+side[1]*u*.42,normal[2]+side[2]*u*.42])
      }))
    }
    clay.sheet(cards,false)
    if(free)clay.sheet(cards.map(row=>[...row].reverse()),false)
  }
  return {lock}
}
