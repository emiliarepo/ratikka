import {laneLine,offset,type Course,type Line,type Site} from './lanes.js'
import type {Net} from './net.js'

const carriageway=new Set([7,22,25]),footway=new Set([6,10,12,23])

/** Check both flanks between the sampled vertices too. A short pinch point
 * can be hidden halfway between two otherwise generous cross-sections. */
export function keepsRoom(site:Site,old:Line,next:Line,radius:number){
  function room(line:Line,i:number,t:number,side:number){
    const dx=line.x[i]-line.x[i-1],dz=line.z[i]-line.z[i-1],length=Math.hypot(dx,dz)||1
    const x=line.x[i-1]+dx*t,z=line.z[i-1]+dz*t
    const steps=Math.ceil(radius/.25)
    for(let j=0;j<=steps;j++){
      const d=side*radius*j/steps
      const code=site.paving(x-dz/length*d,z+dx/length*d)
      if(code===undefined)return -1
      if(!carriageway.has(code)&&code!==18)return j
    }
    return steps+1
  }
  for(let i=1;i<next.x.length;i++){
    if(next.x[i]===old.x[i]&&next.z[i]===old.z[i]&&next.x[i-1]===old.x[i-1]&&next.z[i-1]===old.z[i-1])continue
    const n=Math.max(1,Math.ceil(Math.hypot(next.x[i]-next.x[i-1],next.z[i]-next.z[i-1])/.25))
    for(let j=0;j<=n;j++)for(const side of [-1,1]){
      const after=room(next,i,j/n,side)
      if(after<=0||after<room(old,i,j/n,side))return false
    }
  }
  return true
}

// Keep the same lateral rate as the approach to a parked car in lanes.ts.
function ease(values:Float64Array,step:number){
  const limit=(i:number,j:number)=>{
    const max=Math.abs(values[j])+step*.08
    if(Math.abs(values[i])>max)values[i]=Math.sign(values[i])*max
  }
  for(let i=1;i<values.length;i++)limit(i,i-1)
  for(let i=values.length-2;i>=0;i--)limit(i,i+1)
}

/** Refit the two directions together. Stop at the first break in the
 * carriageway, even where an island is narrow enough to see the next road. */
export function centreBays(net:Net,e:number,c:Course,cars:NonNullable<Course['bays']>,site:Site,
    head:number,tail:number,widest:(back:boolean,lane:number)=>number){
  const {x,z,nx,nz,step,width,shift}=c,n=x.length
  const delta=new Float64Array(n),narrow=new Float64Array(n)
  // Half a bus plus the uncertainty of the quarter-metre parking survey.
  const margin=1.46
  for(let i=1;i<n-1;i++){
    if(i*step<10||(n-1-i)*step<10||width[i]>12)continue
    const right=shift[i]+offset(net,e,false,0,width[i])
    const left=shift[i]+offset(net,e,!!net.back[e],net.back[e]?0:net.forward[e]-1,width[i])
    const l=cars[0][i]+left,r=cars[1][i]-right
    if(Math.min(l,r)>=margin)continue
    const centre=(left+right)/2,span=right-left
    const at=(d:number)=>site.paving(x[i]+nx[i]*d,z[i]+nz[i]*d)??-1
    if(!carriageway.has(at(centre)))continue
    let a=centre,b=centre
    const tick=.125
    while(a>centre-10&&carriageway.has(at(a-tick)))a-=tick
    while(b<centre+10&&carriageway.has(at(b+tick)))b+=tick
    // A wide opening gives no reliable opposite edge. Keep the existing
    // spacing on a street too narrow even for two lorries.
    if(b-a<(span?5-tick:2.5)||b-a>span+8.5||!footway.has(at(a-tick))||!footway.has(at(b+tick)))continue
    const move=(a+b)/2-centre,edge=move>0?a-.9:b+.9
    if(move>0?l>margin||b-right<1:r>margin||left-a<1)continue
    if(!site.parked?.(x[i]+nx[i]*edge,z[i]+nz[i]*edge))continue
    const pitch=span?Math.min(span,Math.max(3,(b-a)/2)):0
    const by=Math.max(-1.25,Math.min(1.25,move))
    if(Math.abs(by)<=.01||cars[0][i]+centre+by-pitch/2<margin||cars[1][i]-centre-by-pitch/2<margin)continue
    delta[i]=by
    narrow[i]=(span-pitch)/2
  }
  if(!delta.some(Boolean))return
  ease(delta,step)
  ease(narrow,step)
  const proposal={...c,shift:shift.map((d,i)=>d+delta[i]),
    width:width.map((w,i)=>narrow[i]?Math.min(7,w)-4*narrow[i]:w)}
  for(const back of [false,true])for(let k=0;k<(back?net.back[e]:net.forward[e]);k++){
    const path=(row:Course)=>laneLine(net,e,row,back,k,head,tail)
    if(!keepsRoom(site,path(c),path(proposal),widest(back,k)))return
  }
  c.shift=proposal.shift
  c.width=proposal.width
}
