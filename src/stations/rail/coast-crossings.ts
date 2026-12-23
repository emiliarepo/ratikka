import {stationPlans,type CoastStation} from './coast-plan.js'

type Vertex=readonly number[]
interface Crossing {way:string,rim:number[][],flanks?:number[][][]}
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

/** The top of Tapanila's stair, where its hall joins the street on a bridge. */
const halls:readonly Strip[]=[[4551.6,-10267.4,4549.1,-10263.1,2.4,27.4]]

/** The bridges of the city beside the stations. The coast stations have some of them themselves, and the railings
 * of the others open where a walk of a station joins them. */
export function coastCrossings<T extends Crossing>(crossings:readonly T[],stations:readonly CoastStation[]=stationPlans):T[]{
  const walks=stations.flatMap(s=>s.walks??[]),own=new Set(walks.map(w=>w.id))
  const strips=[...halls,...walks.filter(w=>!w.steps).flatMap(({line,width})=>line.slice(1).flatMap((b,i):Strip[]=>{
    const a=line[i]
    return a[2]===undefined||b[2]===undefined?[]:[[a[0],a[1],b[0],b[1],width/2,(a[2]+b[2])/2]]
  }))]
  const boxes=strips.map(([a,b,c,d])=>[Math.min(a,c)-9,Math.max(a,c)+9,Math.min(b,d)-9,Math.max(b,d)+9])
  return crossings.filter(({way})=>!own.has(way.split('/')[0])).map(deck=>{
    const {rim,flanks}=deck,xs=rim.map(p=>p[0]),zs=rim.map(p=>p[2])
    const x0=Math.min(...xs),x1=Math.max(...xs),z0=Math.min(...zs),z1=Math.max(...zs)
    const near=strips.filter((_,i)=>boxes[i][0]<x1&&boxes[i][1]>x0&&boxes[i][2]<z1&&boxes[i][3]>z0)
    return near.length?{...deck,rim:openRailing(rim,near),...flanks&&{flanks:flanks.map(f=>openRailing(f,near))}}:deck
  })
}
