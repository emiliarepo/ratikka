import {SEAM,type P,type Press,type Spot} from './coachwork.js'

// What is pressed into the skin of a van, a bus or a lorry, or let into it: gaps round the doors, sunken panels, beads and lamps.

/** One height of a body: half its width, and where its nose and its tail are. */
export type Ring=readonly [y:number,half:number,nose:number,tail:number]
/** A point of a drawing on one face of the body, in metres. */
export type Flat=readonly [u:number,v:number]
/** One face of a body. `lift` is how far a point lies off it. */
export interface Face {at(u:number,v:number,lift:number):Spot;/** Heights, and places across, where the pressing turns. */folds:readonly number[];turns:readonly number[]}

const white=0xffffff
/** How far the ends of a body stand out before its corners: in the middle, and at `BEND` of the way to a corner. */
export const BEND=.6,BOW={'-1':[.05,.03],'1':[.015,.01]} as const
const bow=(e:-1|1,share:number)=>{
  const [middle,side]=BOW[e]
  return share<BEND?middle+(side-middle)*share/BEND:side*(1-share)/(1-BEND)
}

/** The faces of a body of rings, from the roof down, with corners of radius `a` in front and `b` behind. */
export function faces(rings:readonly Ring[],[a,b]:readonly [number,number]){
  // A sheet shades each ring by the areas above and below it, and what lies on the sheet has to do the same.
  const slopes=[1,2,3].map(c=>rings.map((ring,i)=>{
    let rise=0,run=0
    for(const [p,q] of [[rings[i-1],ring],[ring,rings[i+1]]])if(p&&q){rise+=p[0]-q[0];run+=p[c]-q[c]}
    return Math.abs(rise)<1e-6?0:run/rise
  }))
  /** One measure of the body at a height, and how it changes upwards. */
  const read=(c:1|2|3,y:number)=>{
    let i=rings.findIndex(ring=>ring[0]<=y)
    i=i<0?rings.length-1:Math.max(1,i)
    const p=rings[i-1],q=rings[i],t=Math.max(0,Math.min(1,(p[0]-y)/(p[0]-q[0])))
    return [p[c]+(q[c]-p[c])*t,slopes[c-1][i-1]+(slopes[c-1][i]-slopes[c-1][i-1])*t] as const
  }
  const folds=rings.map(ring=>ring[0])
  const unit=([x,y,z]:P):P=>{const l=Math.hypot(x,y,z);return [x/l,y/l,z/l]}
  const off=([x,y,z]:P,n:P,lift:number):Spot=>[[x+n[0]*lift,y+n[1]*lift,z+n[2]*lift],n]
  /** The side to the right for 1, or to the left for -1, by metres along the body and height. */
  const side=(s:number):Face=>({folds,turns:[],at(z,y,lift){
    const [x,slope]=read(1,y),n=unit([s,-slope,0])
    return off([s*x,y,z],n,lift)
  }})
  /** Round the nose for -1 or the tail for 1, by metres along the paint from the middle and height. */
  const widest=Math.max(...rings.map(ring=>ring[1]))
  const end=(e:-1|1):Face=>({folds,turns:[-1,-BEND,0,BEND,1].map(u=>u*(widest-(e<0?a:b))),at(t,y,lift){
    const [w]=read(1,y),[z,slope]=read(e<0?2:3,y),r=e<0?a:b,flat=w-r,far=Math.abs(t),s=Math.sign(t)||1
    if(far<flat){
      const share=far/flat,step=.02,lean=(bow(e,Math.max(0,share-step))-bow(e,Math.min(1,share+step)))/(2*step*flat)
      return off([s*far,y,z+e*bow(e,share)],unit([s*lean,-e*slope,e]),lift)
    }
    const turn=Math.min(Math.PI/2,(far-flat)/r),left=Math.max(0,far-flat-r*Math.PI/2)
    return off([s*(flat+r*Math.sin(turn)),y,z+e*(r*Math.cos(turn)-r-left)],unit([s*Math.sin(turn),-e*slope*Math.cos(turn),e*Math.cos(turn)]),lift)
  }})
  const top=rings[0][0]
  /** The roof, by metres to the right and along the body. */
  const roof:Face={folds:[],turns:[],at:(x,z,lift)=>[[x,top+lift,z],[0,1,0]]}
  return {side,end,roof,read}
}

/** A drawing with round corners. */
export function rounded(points:readonly Flat[],radius:number,closed=true,steps=2):Flat[]{
  const n=points.length
  return points.flatMap((p,i)=>{
    if(!closed&&(!i||i===n-1))return [p]
    const a=points[(i+n-1)%n],b=points[(i+1)%n],da=Math.hypot(a[0]-p[0],a[1]-p[1]),db=Math.hypot(b[0]-p[0],b[1]-p[1]),r=Math.min(radius,da/2,db/2)
    const from:Flat=[p[0]+(a[0]-p[0])/da*r,p[1]+(a[1]-p[1])/da*r],to:Flat=[p[0]+(b[0]-p[0])/db*r,p[1]+(b[1]-p[1])/db*r]
    return Array.from({length:steps+1},(_,k):Flat=>{
      const t=k/steps,u=1-t
      return [u*u*from[0]+2*u*t*p[0]+t*t*to[0],u*u*from[1]+2*u*t*p[1]+t*t*to[1]]
    })
  })
}
export const box=(u0:number,u1:number,v0:number,v1:number,radius=.05)=>rounded([[u0,v0],[u1,v0],[u1,v1],[u0,v1]],radius)

/** Points of a line with one more wherever the pressing turns below it, and the way to its left at each. */
function traced(face:Face,line:readonly Flat[],closed:boolean){
  const points:Flat[]=[],all=closed?[...line,line[0]]:line
  all.forEach((q,i)=>{
    const p=all[i-1]
    if(p){
      const cuts=[...face.folds.map(y=>(y-p[1])/(q[1]-p[1])),...face.turns.map(u=>(u-p[0])/(q[0]-p[0]))].filter(t=>t>.02&&t<.98).sort((a,b)=>a-b)
      for(const t of cuts)points.push([p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t])
    }
    points.push(q)
  })
  return points.map((p,i)=>{
    const last=points.length-1,a=points[i?i-1:closed?last-1:0],b=points[i<last?i+1:closed?1:last]
    const du=b[0]-a[0],dv=b[1]-a[1],l=Math.hypot(du,dv)||1
    return {p,left:[-dv/l,du/l] as Flat}
  })
}
type Row=readonly [off:number,lean:number]
function band(m:Press,face:Face,line:readonly Flat[],closed:boolean,rows:readonly Row[],color:number|((v:number)=>number),lift:number,across?:readonly number[]){
  const all=traced(face,line,closed),e=.002,ink=(i:number)=>typeof color==='number'?color:color((all[i].p[1]+all[i+1].p[1])/2)
  for(let from=0,to=1;to<all.length;from=to++){
    while(to<all.length-1&&ink(to)===ink(from))to++
    const points=all.slice(from,to+1)
    m.laid(rows.map(([off,lean])=>points.map(({p,left}):Spot=>{
      const u=p[0]+left[0]*off,v=p[1]+left[1]*off,[at,n]=face.at(u,v,lift)
      if(!lean)return [at,n]
      const [to]=face.at(u+left[0]*e,v+left[1]*e,lift),k=lean/e
      return [at,[n[0]+(to[0]-at[0])*k,n[1]+(to[1]-at[1])*k,n[2]+(to[2]-at[2])*k]]
    })),ink(from),across)
  }
}
/** The gap between two panels. */
export const seam=(m:Press,face:Face,line:readonly Flat[],closed=false,color:number|((v:number)=>number)=white)=>
  band(m,face,line,closed,[[-SEAM,0],[SEAM,0]],color,.0025,[-1,1])
/** The bent edge of a panel that lies deeper than the skin around it. The line runs anticlockwise. A negative depth stands out. */
export const sunk=(m:Press,face:Face,line:readonly Flat[],lean=.7,wide=.034)=>
  band(m,face,line,true,[[0,0],[wide/2,lean],[wide,0]],white,.002)
/** A long bead that stiffens a roof. */
export const bead=(m:Press,face:Face,line:readonly Flat[],wide=.05)=>
  band(m,face,line,false,[[-wide/2,0],[-wide/4,-.4],[wide/4,.4],[wide/2,0]],white,.0012)
/** A flat strip of rubber or plastic along a line. */
export const trim=(m:Press,face:Face,line:readonly Flat[],wide:number,color:number,closed=false,lift=.003)=>
  band(m,face,line,closed,[[-wide/2,0],[wide/2,0]],color,lift)
/** A patch between two heights, bent with the body. */
export function patch(m:Press,face:Face,from:number,to:number,low:(t:number)=>number,high:(t:number)=>number,color:number,lift=.005,n=1,rows=1){
  m.laid(Array.from({length:rows+1},(_,r)=>Array.from({length:n+1},(_,i)=>{
    const t=from+(to-from)*i/n
    return face.at(t,low(t)+(high(t)-low(t))*r/rows,lift)
  })),color)
}
/** A flat outline on a face, such as a window or the bowl of a lamp. */
export function plaque(m:Press,face:Face,line:readonly Flat[],color:number,lift=.004){
  const middle=line.reduce(([a,b],[u,v]):Flat=>[a+u/line.length,b+v/line.length],[0,0] as Flat)
  m.laid([[...line,line[0]].map(([u,v])=>face.at(u,v,lift)),[...line,line[0]].map(()=>face.at(...middle,lift))],color)
}
export const disc=(u:number,v:number,r:number,n=8)=>Array.from({length:n},(_,i):Flat=>[u+r*Math.sin(i*2*Math.PI/n),v-r*Math.cos(i*2*Math.PI/n)])
