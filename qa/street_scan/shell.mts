// Steep, so that it does not matter that a plain block has no floor.
const RAYS=[[.1,1,.2],[.5,.8,-.3],[-.6,.7,.4],[.8,.5,.6],[-.3,.9,-.7],[-.9,.4,-.2],[.2,.6,.9]]
/** Whether a point is within a house, whichever way its walls face and even when one is missing. */
export function encloses(triangles:ArrayLike<number>,at:number[]){
  return within(triangles,at)&&RAYS.filter(ray=>crossings(triangles,at,ray)&1).length>RAYS.length/2
}
function within(t:ArrayLike<number>,at:number[]){
  for(let c=0;c<3;c++){
    let low=Infinity,high=-Infinity
    for(let i=c;i<t.length;i+=3){low=Math.min(low,t[i]);high=Math.max(high,t[i])}
    if(at[c]<low||at[c]>high)return false
  }
  return true
}
function crossings(t:ArrayLike<number>,[x,y,z]:number[],[u,v,w]:number[]){
  let n=0
  for(let i=0;i<t.length;i+=9){
    const ax=t[i+3]-t[i],ay=t[i+4]-t[i+1],az=t[i+5]-t[i+2],bx=t[i+6]-t[i],by=t[i+7]-t[i+1],bz=t[i+8]-t[i+2]
    const px=v*bz-w*by,py=w*bx-u*bz,pz=u*by-v*bx,det=ax*px+ay*py+az*pz
    if(!det)continue
    const sx=x-t[i],sy=y-t[i+1],sz=z-t[i+2],a=(sx*px+sy*py+sz*pz)/det
    const qx=sy*az-sz*ay,qy=sz*ax-sx*az,qz=sx*ay-sy*ax,b=(u*qx+v*qy+w*qz)/det
    if(a>=0&&b>=0&&a+b<=1&&(bx*qx+by*qy+bz*qz)/det>0)n++
  }
  return n
}
type Point=readonly [number,number,number]
const minus=(a:Point,b:Point):Point=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]]
const cross=(a:Point,b:Point):Point=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
const dot=(a:Point,b:Point)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
/** How far `p` lies outside a triangle: beyond an edge or off its plane. */
function outside(p:Point,corners:readonly Point[],normal:Point){
  let far=Math.abs(dot(minus(p,corners[0]),normal))
  for(let n=0;n<3;n++){
    const edge=minus(corners[(n+1)%3],corners[n]),inward=cross(normal,edge)
    far=Math.max(far,-dot(minus(p,corners[n]),inward)/(Math.hypot(...inward)||1))
  }
  return far
}
export interface Stray {triangle:number;area:number;middle:Point;normal:Point}
/** Triangles of a house that something else is drawn for. `source` names for each drawn triangle the one it is a part of. */
export function strays(tri:ArrayLike<number>,drawn:ArrayLike<number>,source:ArrayLike<number>,slack=5):Stray[]{
  const out=new Map<number,Stray>(),at=(t:ArrayLike<number>,i:number):Point=>[t[i],t[i+1],t[i+2]]
  for(let n=0;n<source.length;n++){
    const s=source[n],i=9*n,j=9*s
    let same=!out.has(s)
    for(let k=0;same&&k<9;k++)same=drawn[i+k]===tri[j+k]
    if(same||out.has(s))continue
    const corners=[at(tri,j),at(tri,j+3),at(tri,j+6)],up=cross(minus(corners[1],corners[0]),minus(corners[2],corners[0])),long=Math.hypot(...up)
    if(!long)continue
    const normal:Point=[up[0]/long,up[1]/long,up[2]/long]
    if([0,3,6].every(k=>outside(at(drawn,i+k),corners,normal)<=slack))continue
    const mean=(k:number)=>(corners[0][k]+corners[1][k]+corners[2][k])/3
    out.set(s,{triangle:s,area:long/2,middle:[mean(0),mean(1),mean(2)],normal})
  }
  return [...out.values()]
}
/** Heights that somebody on a way can stand on, the likely one first: the deck of a bridge, otherwise the ground. */
export function levels(bare:number,decks:readonly number[],bridge:boolean):number[]{
  if(bridge&&decks.length)return [...decks].sort((a,b)=>a-b)
  // A thin slab on the ground is walked on.
  return decks.some(d=>d>bare&&d<bare+1)?decks.filter(d=>d>bare).sort((a,b)=>a-b):[bare,...decks]
}
/** Missing clearance above the ground chosen for a walk. A deck walked on is a floor. */
export function headroomShortfall(y:number|undefined,bare:number,decks:readonly number[]){
  if(y!==bare)return 0
  let missing=0
  for(const deck of decks)if(deck>bare)missing=Math.max(missing,2.2-(deck-bare))
  return missing
}
const EASY=.5,OTHER=1
/** One height for each metre of a way, so that the whole way climbs least. A slope costs nothing, and starting on a less likely level costs a little. */
export function walk(places:readonly (readonly number[])[]):(number|undefined)[]{
  const from:number[][]=[],back:number[]=[]
  let last:readonly number[]=[],cost:number[]=[],row=-1
  for(const [n,now] of places.entries()){
    back.push(row)
    if(!now.length){from.push([]);continue}
    const pick=now.map((y,k)=>{
      if(row<0)return {k:-1,sum:k?OTHER:0}
      return last.map((was,j)=>({k:j,sum:cost[j]+Math.max(0,Math.abs(y-was)-EASY)})).reduce((a,b)=>b.sum<a.sum?b:a)
    })
    from.push(pick.map(p=>p.k))
    cost=pick.map(p=>p.sum)
    last=now
    row=n
  }
  const out:(number|undefined)[]=places.map(()=>undefined)
  for(let n=row,k=cost.indexOf(Math.min(...cost));n>=0;){
    out[n]=places[n][k]
    k=from[n][k]
    n=back[n]
  }
  return out
}
