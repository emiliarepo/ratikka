import {lengthOf,nearestOn,type RunPoint} from './runs.js'
import type {Line} from './lines.js'

/** Metres of the one radius to which a sharp corner of a kerb is cut. */
export const RADIUS=.6
/** Turns between these are corners of their own, in radians. A flatter one is a bend, and a sharper one the end of an island. */
const LEAST=.5,MOST_TURN=2.3
export type Spot=readonly [x:number,z:number]

const way=([a,b]:Spot,[c,d]:Spot):Spot=>{const long=Math.hypot(c-a,d-b)||1;return [(c-a)/long,(d-b)/long]}
/** How far one way turns to another, more than zero to the right. */
const turnOf=([a,b]:Spot,[c,d]:Spot)=>Math.atan2(a*d-b*c,a*c+b*d)

/** Where two straight kerbs meet: one goes through `p` along `a`, the other through `q` along `b`. */
function meet([px,pz]:Spot,[ax,az]:Spot,[qx,qz]:Spot,[bx,bz]:Spot):Spot|undefined {
  const cross=ax*bz-az*bx
  if(Math.abs(cross)<.3)return
  const t=((qx-px)*bz-(qz-pz)*bx)/cross
  return [px+ax*t,pz+az*t]
}
/** Metres before the corner where its arc begins, when so much `room` is there. */
const trim=(turn:number,room:number)=>Math.min(RADIUS*Math.tan(Math.abs(turn)/2),room)
/** The arc round a corner that begins `cut` metres before it and ends as far behind it. */
function arc([x,z]:Spot,a:Spot,turn:number,cut:number):Spot[]{
  const radius=cut/Math.tan(Math.abs(turn)/2),side=Math.sign(turn),steps=Math.max(3,Math.ceil(radius*Math.abs(turn)/.08))
  return Array.from({length:steps+1},(_,k)=>{
    const by=Math.abs(turn)*k/steps,ahead=radius*Math.sin(by)-cut,aside=radius*(1-Math.cos(by))*side
    return [x+a[0]*ahead-a[1]*aside,z+a[1]*ahead+a[0]*aside]
  })
}

/** The numbers of the points at which an evenly spaced line turns sharply, with a straight piece of 2 m or more on either side. None lies at the edge of a tile,
 * where the next tile knows only its own half. */
export function sharp({x,z,closed}:Line):number[]{
  const n=x.length,at=(i:number):Spot=>{const k=closed?(i+n-1)%(n-1):i;return [x[k],z[k]]},end=closed?n-1:n-2
  if(n<9)return []
  const turns=new Float64Array(n)
  for(let i=closed?0:2;i<end;i++)turns[i]=Math.abs(turnOf(way(at(i-2),at(i)),way(at(i),at(i+2))))
  const found:number[]=[]
  for(let i=0;i<n-1;i++)if(turns[i]>.9&&Math.min(x[i],z[i])>2&&Math.max(x[i],z[i])<190&&(!found.length||i-found[found.length-1]>1||turns[i]>turns[found[found.length-1]])){
    if(found.length&&i-found[found.length-1]<=2){if(turns[i]>turns[found[found.length-1]])found[found.length-1]=i}
    else found.push(i)
  }
  return found.filter((i,k)=>{
    const before=found[k-1]??(closed?found[found.length-1]-n+1:0),after=found[k+1]??(closed?found[0]+n-1:n-1)
    return closed&&found.length===1||i-before>=4&&after-i>=4
  })
}
/** How many points before and after the end of an island its own shape is not followed: the map draws it as a crooked tip. */
export const TIP=4
/** Metres that the end of an island may lie beside the nearest point of the map, of which there is one every half a metre. */
const ASTRAY=.65
/** The numbers of the points at which an evenly spaced line goes round the narrow end of an island and comes back: the middle of what lies foremost there. */
export function ends({x,z,closed}:Line):number[]{
  const n=x.length,size=closed?n-1:n,found:number[]=[]
  if(n<=17)return found
  const at=(i:number):Spot=>{const k=closed?(i%size+size)%size:i;return [x[k],z[k]]}
  /** How far out a point lies on the end of an island. */
  const out=(i:number)=>{
    if(!closed&&(i<8||i>=n-8)||Math.min(...at(i))<=3||Math.max(...at(i))>=189)return
    const p=at(i-TIP),q=at(i+TIP),a=way(at(i-8),p),b=way(q,at(i+8))
    // The paving lies to the right, so the line comes back on that side.
    if(Math.abs(turnOf(a,b))<=2.1||turnOf(a,way(p,q))<=.3||Math.hypot(q[0]-p[0],q[1]-p[1])>=2.8)return
    const u=way([0,0],[a[0]-b[0],a[1]-b[1]])
    return (at(i)[0]-(p[0]+q[0])/2)*u[0]+(at(i)[1]-(p[1]+q[1])/2)*u[1]
  }
  // A ring begins anywhere, also in the middle of an end.
  let first=0
  while(closed&&first<size&&out(first)!==undefined)first++
  let group:[number,number][]=[]
  for(let i=first;i<=first+size;i++){
    const far=i<first+size?out(i):undefined
    if(far!==undefined){group.push([i,far]);continue}
    if(!group.length)continue
    const most=Math.max(...group.map(([,far])=>far)),top=group.filter(([,far])=>far>most-.1)
    const middle=top[top.length>>1][0]%size
    if(found.every(other=>Math.min(Math.abs(middle-other),closed?size-Math.abs(middle-other):n)>=9))found.push(middle)
    group=[]
  }
  return found.sort((a,b)=>a-b)
}
/** The half circle round the end of an island, between the two sides that lead to it and away. It reaches as far as the `tip` of the map does. An end cut off askew
 * has none: its circle would lie far from its `own` edge. */
export function capped(first:readonly Spot[],second:readonly Spot[],tip:Spot,own:readonly Spot[]){
  const n=first.length
  if(n<TIP+3||second.length<TIP+3)return
  const p=first[n-1-TIP],q=second[TIP],a=way(p,first[n-2]),b=way(second[1],q)
  const u=way([0,0],[a[0]-b[0],a[1]-b[1]]),w:Spot=[-u[1],u[0]],on=([x,z]:Spot,[c,d]:Spot)=>x*c+z*d
  const lean=Math.atan2(on(a,w),on(a,u))
  if(Math.abs(lean)>.6)return
  // Across the island at a place along its axis: the two sides.
  const left=(t:number)=>on(p,w)+(t-on(p,u))*Math.tan(lean),right=(t:number)=>on(q,w)-(t-on(q,u))*Math.tan(lean),half=(t:number)=>(right(t)-left(t))/2
  const top=on(tip,u),radius=Math.max(.3,half(top)*Math.cos(lean)/(1-Math.sin(lean)))
  if(radius>1.4)return
  let along=top-radius
  if(half(along)*Math.cos(lean)<radius-.01){
    // Too pointed for its own circle: go back to where one fits.
    if(lean<.05)return
    along=top+(half(top)-radius/Math.cos(lean))/Math.tan(lean)
  }
  if(along<Math.max(on(p,u),on(q,u))-1)return
  const aside=(left(along)+right(along))/2,centre:Spot=[u[0]*along+w[0]*aside,u[1]*along+w[1]*aside],turn=Math.PI-2*lean,steps=Math.ceil(radius*turn/.08)
  const round=Array.from({length:steps+1},(_,k):Spot=>{
    const by=turn*k/steps,c=Math.cos(by)*radius,s=Math.sin(by)*radius
    return [centre[0]+a[1]*c+a[0]*s,centre[1]-a[0]*c+a[1]*s]
  })
  if(round.some(([x,z])=>own.every(([u,v])=>Math.hypot(x-u,z-v)>ASTRAY)))return
  const keeps=([c,d]:Spot)=>([x,z]:Spot)=>(x-centre[0])*c+(z-centre[1])*d>.02||Math.hypot(x-centre[0],z-centre[1])>4
  return {round,before:keeps([-a[0],-a[1]]),after:keeps(b)}
}
/** The arc between two smooth pieces that end and begin at a corner, and which points of either stay. Their last metre is not used, as the map cuts corners off there. */
export function joined(first:readonly Spot[],second:readonly Spot[],corner:Spot){
  const n=first.length,a=way(first[n-4],first[n-2]),b=way(second[1],second[3]),turn=turnOf(a,b)
  if(Math.abs(turn)<LEAST||Math.abs(turn)>MOST_TURN)return
  const at=meet(first[n-2],a,second[1],b)
  if(!at||Math.hypot(at[0]-corner[0],at[1]-corner[1])>.7)return
  // Farther away than 2 m a line may come back past the corner.
  const cut=trim(turn,.9),keeps=(u:number,v:number)=>([x,z]:Spot)=>(x-at[0])*u+(z-at[1])*v>cut+.02||Math.hypot(x-at[0],z-at[1])>2
  return {round:arc(at,a,turn,cut),before:keeps(-a[0],-a[1]),after:keeps(...b)}
}

/** The kerbs of the map that end at a corner of the street, with an arc round it, so that the painted stones go on from there in one line. `goesOn` says whether
 * stones follow at a point of a line, and `low` is how high those stand, in metres. */
export function rounded(runs:readonly (readonly RunPoint[])[],kerbs:readonly Line[],goesOn:(line:number,point:number)=>boolean,low:number):(readonly RunPoint[])[]{
  return runs.map(run=>[true,false].reduce<readonly RunPoint[]>((own,last)=>{
    // Always look outwards, over the end of the row.
    const row=last?own:own.slice().reverse(),total=lengthOf(row),tip=row[row.length-1],[x,z]=tip
    if(total<1.5)return own
    let s=0,from=row[0]
    for(let i=1;i<row.length;i++){
      const long=Math.hypot(row[i][0]-row[i-1][0],row[i][1]-row[i-1][1])
      if(s+long>total-1){const t=(total-1-s)/long;from=[row[i-1][0]+(row[i][0]-row[i-1][0])*t,row[i-1][1]+(row[i][1]-row[i-1][1])*t,0];break}
      s+=long
    }
    const a=way([from[0],from[1]],[x,z])
    let best=.75,line=-1,point=0
    kerbs.forEach((kerb,k)=>kerb.x.forEach((u,i)=>{
      const away=Math.hypot(u-x,kerb.z[i]-z)
      if(away<best){best=away;line=k;point=i}
    }))
    if(line<0)return own
    const kerb=kerbs[line],step=last?1:-1,n=kerb.x.length
    const beyond=(metres:number)=>{
      let i=point,gone=0
      // A ring can be shorter than this, and one of two points has no length at all.
      for(let left=n;gone<metres;left--){
        if(!left)return
        let j=i+step
        if(j<0||j>=n){if(!kerb.closed)return;j=j<0?n-2:1}
        gone+=Math.hypot(kerb.x[j]-kerb.x[i],kerb.z[j]-kerb.z[i])
        i=j
      }
      return i
    }
    const near=beyond(1.2),far=beyond(2.4)
    if(near===undefined||far===undefined||!goesOn(line,near))return own
    const p:Spot=[kerb.x[near],kerb.z[near]],b=way(p,[kerb.x[far],kerb.z[far]]),turn=turnOf(a,b)
    if(Math.abs(turn)<LEAST||Math.abs(turn)>MOST_TURN||runs.some(other=>other!==run&&nearestOn(other,...p).away<.5))return own
    const at=meet([x,z],a,p,b)
    if(!at||Math.hypot(at[0]-x,at[1]-z)>.7)return own
    const cut=trim(turn,.9),ahead=(q:RunPoint)=>(q[0]-at[0])*a[0]+(q[1]-at[1])*a[1]
    const kept=row.filter(q=>ahead(q)<-cut-.02||Math.hypot(q[0]-x,q[1]-z)>2)
    if(kept.length<1)return own
    const round=arc(at,a,turn,cut),start=nearestOn(row,round[0][0],round[0][1]).high
    const out=[...kept,...round.map(([u,v],k):RunPoint=>[u,v,start+(low-start)*k/(round.length-1)])]
    return last?out:out.reverse()
  },run))
}
