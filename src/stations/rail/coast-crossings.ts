import {stationPlans,type CoastStation} from './coast-plan.js'

type Vertex=readonly number[]
type Wall=[from:number[],to:number[],foot:number]
type Face=[kind:number,id:unknown,positions:number[]]
interface Crossing {way:string,rim:number[][],flanks?:number[][][],walls?:Wall[],outline?:number[][],faces?:Face[]}
type Strip=readonly [ax:number,az:number,bx:number,bz:number,half:number,y:number]

/** Metres that a walk may end before or behind a railing, and how far above or below its floor. */
const REACH=.6,KERB=.6

/** Break the railing along a rim where one of these walks goes through it. A vertex with a fourth number carries the
 * railing to the next vertex. */
export function openRailing(rim:readonly Vertex[],strips:readonly Strip[]):number[][]{
  return rim.flatMap((a,i)=>{
    const b=rim[i+1]
    if(!b||!a[3])return [[...a]]
    // The parts of this piece that lie on a walk, from 0 to 1.
    const gaps=strips.flatMap(([ax,az,bx,bz,half,y]):[number,number][]=>{
      const l=Math.hypot(bx-ax,bz-az),u=(bx-ax)/l,v=(bz-az)/l
      const along=(p:Vertex)=>(p[0]-ax)*u+(p[2]-az)*v,across=(p:Vertex)=>(p[2]-az)*u-(p[0]-ax)*v
      let from=0,to=1
      for(const [p,q,low,high] of [[along(a),along(b),-REACH,l+REACH],[across(a),across(b),-half,half],[a[1]-y,b[1]-y,-KERB,KERB]]){
        if(Math.abs(q-p)<1e-9){
          if(p<low||p>high)return []
          continue
        }
        const s=(low-p)/(q-p),t=(high-p)/(q-p)
        from=Math.max(from,Math.min(s,t));to=Math.min(to,Math.max(s,t))
      }
      return to-from>1e-6?[[from,to]]:[]
    }).sort((p,q)=>p[0]-q[0])
    const at=(t:number,rail:number)=>[...[0,1,2].map(k=>a[k]+(b[k]-a[k])*t),rail,...a.slice(4)]
    const out:number[][]=[]
    let done=0
    for(const [from,to] of gaps){
      if(to<=done)continue
      if(from>done)out.push(at(done,a[3]))
      out.push(at(Math.max(from,done),0))
      done=to
    }
    if(done<1)out.push(at(done,a[3]))
    return out
  })
}

/** Where a passage of a station joins a tunnel of the city: the middle of the opening and half its width. */
const joins:readonly {tunnel:string,x:number,z:number,half:number}[]=[{tunnel:'w21056011',x:-2839.4,z:-5358.6,half:4.35}]

/** These passages have two walls of their own, with openings for the stairs and ramps.
 * The city still draws the deck over them. */
export const stationUnderpasses={oulunkyla:'w19835389',savelanpolku:'w30707616',eskolantie:'w286249362'}
const lined=new Set(Object.values(stationUnderpasses))

/** The walls of a tunnel without the part that one of the openings takes. */
export function openWalls(walls:readonly Wall[],x:number,z:number,half:number):Wall[]{
  return walls.flatMap(([a,b,foot]):Wall[]=>{
    const u=b[0]-a[0],w=b[2]-a[2],l=Math.hypot(u,w)
    if(l<1e-6)return [[a,b,foot]]
    const along=((x-a[0])*u+(z-a[2])*w)/l,off=Math.abs((z-a[2])*u-(x-a[0])*w)/l
    const from=along-half,to=along+half
    if(off>.6||from>=l||to<=0)return [[a,b,foot]]
    const at=(s:number)=>a.map((v,k)=>v+(b[k]-v)*s/l)
    return [...from>.01?[[a,at(from),foot] satisfies Wall]:[],...to<l-.01?[[at(to),b,foot] satisfies Wall]:[]]
  })
}

type Trim=NonNullable<CoastStation['trims']>[number]
/** The part of a ring to the right of a line, seen on a map with north up. The new side gets a railing. */
function trimRing(ring:readonly Vertex[],{line:[[ax,az],[bx,bz]]}:Trim,z=2):number[][]{
  const right=(p:Vertex)=>(p[z]-az)*(bx-ax)-(p[0]-ax)*(bz-az)
  const out:number[][]=[]
  // A ring ends with its first corner again.
  for(const [i,a] of ring.entries()){
    const b=ring[i+1],r=right(a)
    if(r>=0)out.push([...a])
    if(!b)continue
    const t=right(b)
    if(r>=0!==t>=0)out.push(a.map((v,k)=>k<3?v+(b[k]-v)*r/(r-t):k===3&&r>=0?1:v))
  }
  const [first]=out,last=out[out.length-1]
  if(first&&(first[0]!==last[0]||first[z]!==last[z]))out.push([...first])
  return out
}
function trimFace([kind,id,positions]:Face,trim:Trim):Face{
  const kept:number[]=[]
  for(let i=0;i<positions.length;i+=9){
    const corner=(k:number)=>positions.slice(i+k,i+k+3),ring=trimRing([corner(0),corner(3),corner(6),corner(0)],trim)
    for(let k=2;k<ring.length-1;k++)kept.push(...ring[0],...ring[k-1],...ring[k])
  }
  return [kind,id,kept]
}
function trimmed<T extends Crossing>(deck:T,trims:readonly Trim[]):T{
  return trims.filter(t=>t.way===deck.way.split('/')[0]).reduce((d,t)=>({...d,rim:trimRing(d.rim,t),
    ...d.outline&&{outline:trimRing([...d.outline,d.outline[0]],t,1).slice(0,-1)},...d.faces&&{faces:d.faces.map(f=>trimFace(f,t)).filter(f=>f[2].length)}}),deck)
}

/** Station landings that meet a bridge at the edge of its footway. */
const halls:readonly Strip[]=[
  [4551.6,-10267.4,4549.1,-10263.1,2.4,27.4], // Tapanila stair
  [3499.495,-8932.803,3502.6,-8936.197,1.2,26.03] // Malmin asematie lift
]

/** The bridges of the city beside the stations. The coast stations have some of them themselves, and the railings
 * of the others open where a walk of a station joins them. */
export function coastCrossings<T extends Crossing>(crossings:readonly T[],stations:readonly CoastStation[]=stationPlans):T[]{
  const walks=stations.flatMap(s=>s.walks??[]),own=new Set(walks.map(w=>w.id))
  const strips=[...halls,...walks.filter(w=>!w.steps).flatMap(({line,width})=>line.slice(1).flatMap((b,i):Strip[]=>{
    const a=line[i]
    return a[2]===undefined||b[2]===undefined?[]:[[a[0],a[1],b[0],b[1],width/2,(a[2]+b[2])/2]]
  }))]
  const boxes=strips.map(([a,b,c,d])=>[Math.min(a,c)-9,Math.max(a,c)+9,Math.min(b,d)-9,Math.max(b,d)+9])
  const trims=stations.flatMap(s=>s.trims??[])
  return crossings.filter(({way})=>!own.has(way.split('/')[0])).map(found=>{
    const tunnel=found.way.split('-mouth-')[0]
    const whole=found.walls&&lined.has(found.way)?{...found,walls:[]}:
      joins.reduce((d,j)=>j.tunnel===tunnel&&d.walls?{...d,walls:openWalls(d.walls,j.x,j.z,j.half)}:d,found)
    const deck=trimmed(whole,trims)
    const {rim,flanks}=deck,xs=rim.map(p=>p[0]),zs=rim.map(p=>p[2])
    const x0=Math.min(...xs),x1=Math.max(...xs),z0=Math.min(...zs),z1=Math.max(...zs)
    const near=strips.filter((_,i)=>boxes[i][0]<x1&&boxes[i][1]>x0&&boxes[i][2]<z1&&boxes[i][3]>z0)
    return near.length?{...deck,rim:openRailing(rim,near),...flanks&&{flanks:flanks.map(f=>openRailing(f,near))}}:deck
  })
}
