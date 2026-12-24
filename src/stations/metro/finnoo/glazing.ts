import type {Batch,Point} from '../../parts/platforms/frame.js'

type Plan=readonly [number,number]
/** The heights between which a hall lies behind the glass, and the mesh for the panes that show it. */
export interface Clear {panes:Batch;from:number;to:number}

export const smoke=0x343d43
/** How much a pane hides. A window has two, one on the façade and one in the hall. */
export const paneOpacity=.24

/**
 * Glass wall with the printed white reeds on every Finnoo façade. The reeds
 * lean and stop at random heights (Kari Palsila for ARK 1/2023, 036 and 048).
 * You see through the pane where it is `clear`. Elsewhere it covers rock, floors and earth.
 */
export function reedGlass(mesh:Batch,[x,z]:Plan,[u,v]:Plan,low:number,high:number,tint:number,frame=0x2c2f33,clear?:Clear){
  const length=Math.hypot(u-x,v-z)
  if(length<.05||high-low<.05)return
  const dx=(u-x)/length,dz=(v-z)/length
  const p=(d:number,h:number,off=0):Point=>[x+dx*d-dz*off,h,z+dz*d+dx*off]
  const pane=(to:Batch,from:number,top:number)=>{
    if(top-from>.01)to.quad(p(0,from),p(length,from),p(length,top),p(0,top),tint,[.72,.78,1.3,1.18])
  }
  const from=clear?Math.min(high,Math.max(low,clear.from)):high,to=clear?Math.max(from,Math.min(high,clear.to)):high
  pane(mesh,low,from)
  if(clear)pane(clear.panes,from,to)
  pane(mesh,to,high)
  let seed=Math.round(Math.abs(x*131+z*37+low*7))+1
  const random=()=>(seed=seed*16807%2147483647)/2147483647
  const reeds=Math.round(length*2.6)
  for(let i=0;i<reeds;i++){
    const at=.08+random()*(length-.16),lean=(random()-.5)*.36,width=.012+.022*random()
    const end=Math.max(.04,Math.min(length-.04,at+lean))
    const foot=random()<.7?low:low+(high-low)*.45*random(),tip=random()<.75?high:high-(high-low)*.4*random()
    const shade=random()<.6?0xd9dfe0:0x9fabb0
    for(const side of [-.018,.018])
      mesh.quad(p(at-width,foot,side),p(at+width,foot,side),p(end+width,tip,side),p(end-width,tip,side),shade)
  }
  const bays=Math.max(1,Math.round(length/1.6)),decks=Math.max(1,Math.round((high-low)/2.6))
  for(let i=0;i<=bays;i++){
    const d=length*i/bays
    for(const side of [-.045,.045])mesh.quad(p(d-.03,low,side),p(d+.03,low,side),p(d+.03,high,side),p(d-.03,high,side),frame)
  }
  for(let i=0;i<=decks;i++){
    const h=low+(high-low)*i/decks
    for(const side of [-.05,.05])mesh.quad(p(0,h-.035,side),p(length,h-.035,side),p(length,h+.035,side),p(0,h+.035,side),frame)
  }
}
