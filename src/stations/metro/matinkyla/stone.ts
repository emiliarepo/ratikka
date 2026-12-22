import type {Batch,Point} from '../../parts/platforms/frame.js'

type Plan=readonly [number,number]

/** Jointed stone sheets over one edge of a room outline. The backing wall
 * shows through as the joints, so the room stays closed behind them. */
export function stoneEdge(batch:Batch,plan:readonly Plan[],i:number,y:number,roof:number,tint:number){
  const area=plan.reduce((sum,[x,z],j)=>{
    const [u,v]=plan[(j+1)%plan.length]
    return sum+x*v-u*z
  },0)
  const [x,z]=plan[i],[u,v]=plan[(i+1)%plan.length],length=Math.hypot(u-x,v-z)
  const side=Math.sign(area)*.014/length
  const at=(t:number,h:number,out=1):Point=>[x+(u-x)*t-(v-z)*side*out,y+h,z+(v-z)*t+(u-x)*side*out]
  batch.quad(at(0,0),at(1,0),at(1,roof),at(0,roof),0x827b72,[.68,.68,1,1])
  const bays=Math.max(1,Math.round(length/1.2)),gap=.007/length
  for(let b=0;b<bays;b++){
    const l=b/bays+gap,r=(b+1)/bays-gap,shade=b*5%3*.03
    for(const [low,high] of [[.15,2.42],[2.434,roof-.09]] as const)
      batch.quad(at(l,low,2),at(r,low,2),at(r,high,2),at(l,high,2),tint,
        low<1?[.74+shade,.74+shade,.93+shade,.93+shade]:[.93+shade,.93+shade,1,1])
  }
  batch.quad(at(0,0,3),at(1,0,3),at(1,.14,3),at(0,.14,3),0x3f4448)
  batch.quad(at(0,.14,3),at(1,.14,3),at(1,.14),at(0,.14),0x5c6165)
}
