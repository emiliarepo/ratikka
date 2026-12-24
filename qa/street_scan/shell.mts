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
/** The level that a way follows where decks lie over the ground. `beside` is its height at the nearest place where only one is possible. */
export function follow(bare:number,decks:readonly number[],bridge:boolean,beside:number|undefined):number|undefined{
  const levels=bridge&&decks.length?decks:[bare,...decks]
  // Without a neighbour a bridge has the lowest deck, for another bridge may cross above it, and any other way the ground.
  const y=beside===undefined?bridge&&decks.length?Math.min(...decks):bare:levels.reduce((a,b)=>Math.abs(b-beside)<Math.abs(a-beside)?b:a)
  if(y!==bare)return y
  const above=decks.filter(d=>d>bare),low=Math.min(...above)-bare
  // A thin slab on the ground is walked on. Nobody fits below one that is a little higher.
  return low<1?bare+low:low<2.2?undefined:bare
}
