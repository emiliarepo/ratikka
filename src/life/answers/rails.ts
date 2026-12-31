import type {Points} from '../../core/survey.js'

/** Metres around the eye for which the rails are known, half the width that a track takes, and metres above or below the eye. */
const REACH=60,HALF=1.35,LEVELS=6
/** Points lie about a metre apart. One in so many tells whether a stretch comes near. */
const STRIDE=64
const cell=(x:number,z:number)=>Math.floor(x)*65536+Math.floor(z)

/** Where the tracks lie around the eye, to the metre. */
export function railsOf(routes:Readonly<Record<string,{points:Points}>>){
  const cells=new Set<number>(),lines=Object.values(routes)
  return {
    look(eye:{x:number;y:number;z:number}){
      cells.clear()
      for(const {points} of lines)for(let i=0;i<points.length;i+=STRIDE){
        if(Math.hypot(points.x(i)-eye.x,points.z(i)-eye.z)>REACH+STRIDE*1.2)continue
        for(let k=i,to=Math.min(points.length,i+STRIDE);k<to;k++){
          const x=points.x(k),z=points.z(k)
          if(Math.hypot(x-eye.x,z-eye.z)>REACH||Math.abs(points.y(k)-eye.y)>LEVELS)continue
          for(const a of [-HALF,0,HALF])for(const b of [-HALF,0,HALF])cells.add(cell(x+a,z+b))
        }
      }
    },
    at:(x:number,z:number)=>cells.has(cell(x,z))
  }
}
export type Rails=ReturnType<typeof railsOf>
