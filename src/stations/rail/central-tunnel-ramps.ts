import type {Point} from '../../render/mesh.js'
import type {Cut} from './ground-cuts.js'
import {squares,Faces,type Corner} from './central-tunnel-shell.js'
import {SIZES,laneAt} from './central-tunnel-finish.js'
import {LOW,EAST,WEST,along,inCity,kerb,rampSteps,ramps,shafts,walls,yardPose,type Spot} from './central-tunnel-plan.js'
import type {StationBatch} from './station-batch.js'
import type {Work} from './ground-cuts.js'
import {accessDeck,slab,type Walk} from './access.js'

const white=[1,1,1] as const,full=[1,0] as const
const stone=0xbdb7aa,bar=0x5a6266,rail=0xa9adab
/** Where the paving of the square was still a building pit when the ground was measured. It lies between the west ramp and the hotel. */
const square={from:-172,to:-147.9,south:-229}
const southWall=(u:number)=>along([[-177,-243.9],[-162.1,-245.3],[-152.7,-247.3],[WEST,-248.3]],u)
const squareTop=(u:number)=>along([[square.from,3.47],[WEST-2,4.02]],u)
/** What opens in that paving, from the wall of the ramp southwards: the steps, and the lift. */
const holes=[{l:rampSteps.u-rampSteps.width/2-.1,r:rampSteps.u+rampSteps.width/2+.1,b:rampSteps.head},
  ...shafts.filter(s=>s.levels).map(({at:[u,v]})=>({l:u-1.06,r:u+1.06,b:v+1.33}))]
export const squareAt=(u:number,v:number)=>u>=square.from&&u<=square.to&&v<=square.south&&v>southWall(u)+.2&&!holes.some(h=>u>h.l&&u<h.r&&v<h.b)?squareTop(u):undefined

export interface Outside {lane:Faces,stone:Faces}
/** Both ramps under the open sky: their floors, walls and railings, and the ends of the tunnel over the mouths. */
export function* tunnelRamps(m:StationBatch,out:Outside):Work<{cuts:Cut[],steps:Walk}>{
  for(const ramp of ramps){
    for(const [i,piece] of (yield* squares(ramp.outline,4)).entries()){
      if(i%60===0)yield
      out.lane.face(piece.map(([u,v])=>[u,v,ramp.floor(u)]),[0,0,1],([u,v])=>laneAt(u,v,kerb(u)),white,full)
    }
    for(const {a,b,length,nu,nv,run,side} of walls(ramp)){
      if(side)continue
      yield
      const n=Math.max(1,Math.round(length/2)),at=(t:number,o=0):Spot=>[a[0]+(b[0]-a[0])*t-nu*o,a[1]+(b[1]-a[1])*t-nv*o]
      const top=(u:number)=>ramp.coping(u)
      for(let i=0;i<n;i++){
        const p=at(i/n),q=at((i+1)/n),face:Corner[]=[[...p,ramp.floor(p[0])-.05],[...q,ramp.floor(q[0])-.05],[...q,top(q[0])],[...p,top(p[0])]]
        out.stone.face(face,[nu,nv,0],([u,v,h])=>[(run+Math.hypot(u-a[0],v-a[1]))/SIZES.stone[0],(h-ramp.floor(u))/SIZES.stone[1]],white,full)
        const back=(t:number,h:number):Point=>{const s=at(t,.19);return inCity(...s,top(s[0])+h)},t=i/n,r=(i+1)/n
        // The coping, and over it a railing of upright bars.
        m.solid.beam(back(t,.04),back(r,.04),.46,.12,stone)
        for(const h of [.2,1.12])m.solid.beam(back(t,h),back(r,h),.045,.03,bar)
        const bars=Math.max(2,Math.round(length/n/.125))
        for(let k=0;k<bars;k++){const w=t+(r-t)*k/bars;m.beam(back(w,.2),back(w,1.12),k?.014:.045,k?.014:.045,bar)}
        // Two handrails on the inside, for tall and for small people.
        const hand=(t:number,h:number):Point=>{const s=at(t,-.08);return inCity(...s,ramp.floor(s[0])+h)}
        for(const h of [.68,.92])m.beam(hand(t,h),hand(r,h),.042,.042,rail)
        for(const w of [t,(t+r)/2])m.beam(hand(w,.62),hand(w,.92),.03,.03,bar)
      }
    }
  }
  yield
  // A deep beam of stone over each mouth holds the ground above.
  const beam=(u:number,from:number,to:number,low:number)=>{
    const wide=to-from,middle=(from+to)/2
    m.axis(yardPose,u,(low+4.2)/2,-middle,.34,4.2-low,wide,stone)
    m.solid.axis(yardPose,u,4.26,-middle,.46,.12,wide+.3,stone)
    for(const h of [4.45,5.3])m.solid.axis(yardPose,u,h,-middle,.03,.045,wide,bar)
    for(let v=from;v<=to;v+=.125)m.axis(yardPose,u,4.87,-v,.014,.86,.014,bar)
  }
  beam(EAST-.17,-257.2,-249.9,3.02)
  beam(EAST-.17,-249.9,-246.1,LOW)
  beam(WEST+.17,-257,-248.1,3.45)
  // The square beside the west ramp.
  const row=[square.from,-168,-160,-156,square.to,...holes.flatMap(h=>[h.l,h.r])].sort((a,b)=>a-b)
  for(let i=1;i<row.length;i++){
    const [a,b]=[row[i-1],row[i]],corner=(u:number,v:number)=>inCity(u,v,squareTop(u))
    const hole=holes.find(h=>a>=h.l-.01&&b<=h.r+.01)
    m.floor.quad(corner(a,hole?.b??southWall(a)+.3),corner(a,square.south),corner(b,square.south),corner(b,hole?.b??southWall(b)+.3),slab)
  }
  // Steps from the ramp up to it, between low walls with a railing.
  const {u,foot,head,width}=rampSteps,low=ramps[1].floor(u),high=squareTop(u)
  const steps=accessDeck({id:'w1270004819',points:[inCity(u,foot,low),inCity(u,head,high)],width,steps:10,covered:false},m)
  for(const s of [-1,1]){
    const side=u+s*(width/2+.05),middle=-(foot+head)/2,long=head-foot
    m.axis(yardPose,side,(low+high-.02)/2,middle,.1,high-low+.02,long,stone)
    for(const h of [.2,1.12])m.solid.axis(yardPose,side,high+h,middle,.03,.045,long,bar)
    for(let v=foot;v<=head;v+=.125)m.axis(yardPose,side,high+.66,-v,.014,.92,.014,bar)
  }
  m.axis(yardPose,u,(low+high)/2-.05,-head-.05,width+.2,high-low-.1,.1,stone)
  const cuts=ramps.map(({outline}):Cut=>{
    const u=outline.map(p=>p[0]),v=outline.map(p=>p[1])
    return {p:yardPose,s:[-Math.max(...v)-.35,-Math.min(...v)+.35],r:[Math.min(...u),Math.max(...u)]}
  })
  return {steps,cuts:[...cuts,{p:yardPose,s:[-head,-foot],r:[u-width/2-.1,u+width/2+.1]}]}
}
