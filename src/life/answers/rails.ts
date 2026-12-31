import type {Points} from '../../core/survey.js'

/** Metres around the eye for which the rails are known, half the width that a track takes, and metres above or below the eye. */
const REACH=60,HALF=1.35,LEVELS=6
/** Points lie about a metre apart. One in so many tells whether a stretch comes near. */
const STRIDE=64
/** Metres to a side of a block. The rails in one are looked up when somebody first asks, and `MOST` blocks are kept. */
const BLOCK=32,MOST=64
/** The eye may climb this far before its blocks are looked up again. */
const CLIMB=2
const cell=(x:number,z:number)=>Math.floor(x)*65536+Math.floor(z)

/** Where the tracks lie around the eye, to the metre. */
export function railsOf(routes:Readonly<Record<string,{points:Points}>>){
  const blocks=new Map<number,ReadonlySet<number>>(),lines=Object.values(routes),at={x:NaN,z:NaN}
  let level=NaN
  function lay(x0:number,z0:number){
    const cells=new Set<number>(),half=BLOCK/2,x1=x0+BLOCK+HALF,z1=z0+BLOCK+HALF,far=(half*Math.SQRT2+HALF+STRIDE*1.2)**2
    for(const {points} of lines)for(let i=0;i<points.length;i+=STRIDE){
      const dx=points.x(i)-x0-half,dz=points.z(i)-z0-half
      if(dx*dx+dz*dz>far)continue
      for(let k=i,to=Math.min(points.length,i+STRIDE);k<to;k++){
        const x=points.x(k),z=points.z(k)
        if(x<x0-HALF||z<z0-HALF||x>x1||z>z1||Math.abs(points.y(k)-level)>LEVELS)continue
        for(const a of [-HALF,0,HALF])for(const b of [-HALF,0,HALF])cells.add(cell(x+a,z+b))
      }
    }
    return cells
  }
  return {
    look(eye:{x:number;y:number;z:number}){
      at.x=eye.x;at.z=eye.z
      if(Math.abs(eye.y-level)<=CLIMB)return
      level=eye.y
      blocks.clear()
    },
    at(x:number,z:number){
      if(!(Math.hypot(x-at.x,z-at.z)<=REACH))return false
      const i=Math.floor(x/BLOCK),k=Math.floor(z/BLOCK),key=cell(i,k)
      let known=blocks.get(key)
      if(!known){
        if(blocks.size>=MOST)blocks.delete(blocks.keys().next().value!)
        blocks.set(key,known=lay(i*BLOCK,k*BLOCK))
      }
      return known.has(cell(x,z))
    }
  }
}
export type Rails=ReturnType<typeof railsOf>
