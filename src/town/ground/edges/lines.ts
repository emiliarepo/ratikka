import {list,numbers,record} from '../../../core/rc.js'
import {decodeBase64} from './index.js'
import {TIP,capped,ends,joined,rounded,sharp,type Spot} from './corners.js'
import {between,cornered,lengthOf,nearestOn,standing,type RunPoint} from './runs.js'

/** Texels in a metre of the picture of lines, and metres to either side of a line within which they know it. */
export const LINE_SCALE=2,LINE_REACH=.9
/** Texels along one side of a tile's picture, with one beyond each edge as in the map of materials. */
export const LINE_SIDE=192*LINE_SCALE+2
/** What stands on a line. Along a `MAPPED` one the map brings the stone itself, see streets/roads/stone.ts, and the ground paints none. */
export const NOTHING=0,LOWERED=1,RAISED=2,LEVEL=3,MAPPED=4
/** Metres after which the stones of a kerb repeat. */
export const RUN=32
/** Metres that a kerb stands above the street, at most. */
export const MOST=.11
/** Metres behind the front of a stone of the map where the paving below it begins. The traced line may lie a little off, and no paving may show at the foot. */
export const BELOW=.06
/** How high a lowered stone stands, as a share of a full one, and how much of that share a row gains in a metre on its way up. */
export const LOW=.18
const RISE=(1-LOW)/1.2
/** Metres of a raised stretch between two low ones that is too short to come up: beside a kerb of the map that ends low, and elsewhere. */
const HUMP=8,SHORT=4

const ROADS=new Set([7,22,25]),WALKS=new Set([6,10,11,12,23])
const TRAMWAY=13,KERBSTONE=12,POND=31
/** Metres between two points of a line, and how stiff it is. Bends shorter than about 4 m go. */
const PITCH=.5,STIFF=3
/** Metres that a line may leave the surveyed edge. */
const SLACK=.3
/** The same for the border of two materials beside the road. */
const SEAM_SLACK=.5
/** Metres from a kerb of the map within which a traced line is the same kerb. */
const SAME=.75
/** Metres of the widest way in for cars whose stones all lie low. */
const WAY_IN=8

export interface LineTile {
  factor:number;ground:Uint8Array;edges?:string|Uint8Array
  /** The corner in metres, and what the tile says of its crossings. */
  x?:number;z?:number;crosswalks?:unknown;props?:readonly unknown[]
  /** Tracks of the trams, as rows of x, z and the way they run there. */
  tracks?:Float32Array
  /** The kerbs that the map brings itself. */
  kerbRuns?:unknown
}
/** A line in metres from the corner of the tile. The higher class lies to its right as one walks along it. */
export interface Line {x:Float64Array;z:Float64Array;closed:boolean;/** The foremost points of islands that end in a half circle. */tips?:readonly Spot[]}
type Cuts={across:Uint8Array;down:Uint8Array;near:Uint8Array}

function unpack({factor,ground,edges}:LineTile):Cuts {
  const n=factor*192+2,count=n*n,src=typeof edges==='string'?decodeBase64(edges):edges!
  const across=new Uint8Array(count),down=new Uint8Array(count),near=new Uint8Array(count)
  let pos=0
  for(let i=0;i<count;i++)if((i+1)%n&&ground[i]!==ground[i+1])across[i]=src[pos++]
  for(let i=0;i<count-n;i++)if(ground[i]!==ground[i+n])down[i]=src[pos++]
  for(const to of [null,near])for(let i=0;i<count;){
    const value=src[pos++],end=i+src[pos++]+1
    if(to&&value)to.fill(value,i,end)
    i=end
  }
  return {across,down,near}
}

/** Where between two samples the material changes from one class to the other. A strip between them has two edges. */
function crossing(code:number,a:number,b:number,classOf:(id:number)=>number){
  if(!code)return .5
  if(code<34)return (code-.5)/33
  const strip=code>=134?TRAMWAY:KERBSTONE,pair=(code-34)%100
  return ((classOf(a)===classOf(strip)?pair%10:Math.floor(pair/10))+.5)/10
}

/** Follow every border between two classes of material. Where three meet, all of them end. */
export function follow(classes:Uint8Array,n:number,factor:number,at:(cell:number,down:boolean)=>number):Line[]{
  // A border crosses the links between neighbouring samples: 2i to the right of sample i and 2i+1 below it.
  const next=new Map<number,number>(),last=new Set<number>(),ends:[number,number][]=[]
  const join=(from:number,to:number)=>{next.set(from,to);last.add(to)}
  for(let z=0;z<n-1;z++)for(let x=0;x<n-1;x++){
    const i=z*n+x,a=classes[i],b=classes[i+1],c=classes[i+n+1],d=classes[i+n]
    if(a===b&&b===c&&c===d)continue
    const link=[2*i,2*(i+1)+1,2*(i+n),2*i+1],corner=[a,b,c,d]
    const on=[a!==b,b!==c,d!==c,a!==d],cut=[0,1,2,3].filter(k=>on[k])
    // Walking round the square, side k leads from corner k to corner k+1.
    const lead=(p:number,q:number)=>{
      // The higher class on the right: enter where the way round goes from high to low.
      if(corner[p]>corner[(p+1)%4])join(link[p],link[q])
      else join(link[q],link[p])
    }
    if(cut.length===2)lead(cut[0],cut[1])
    else if(cut.length===4&&a===c&&b===d){
      // Two corners touch. Let the higher class run through.
      if(a>b){lead(0,1);lead(2,3)}else{lead(3,0);lead(1,2)}
    }else for(const k of cut)ends.push([link[k],i])
  }
  const point=(key:number):[number,number]=>{
    const i=key>>1,x=i%n,z=(i-x)/n,t=at(i,!!(key&1))
    return [(x-.5+(key&1?0:t))/factor,(z-.5+(key&1?t:0))/factor]
  }
  const middle=new Map<number,number>()
  for(const [link,cell] of ends)middle.set(link,cell)
  const lines:Line[]=[]
  const walk=(start:number)=>{
    const keys=[start]
    let key=start
    for(;;){
      const to=next.get(key)
      next.delete(key)
      if(to===undefined)break
      keys.push(key=to)
      if(to===start)break
    }
    const closed=keys.length>3&&keys[0]===keys[keys.length-1],points=keys.map(point)
    // Lines that end at a junction meet in the middle of its square.
    const heart=(link:number):[number,number]|undefined=>{
      const cell=middle.get(link)
      return cell===undefined?undefined:[(cell%n)/factor,Math.floor(cell/n)/factor]
    }
    if(!closed){
      const head=heart(keys[0]),tail=heart(keys[keys.length-1])
      if(head)points.unshift(head)
      if(tail)points.push(tail)
    }
    lines.push({x:Float64Array.from(points,p=>p[0]),z:Float64Array.from(points,p=>p[1]),closed})
  }
  for(const start of [...next.keys()])if(next.has(start)&&!last.has(start))walk(start)
  for(const start of [...next.keys()])if(next.has(start))walk(start)
  return lines
}

/** Points at even steps along a line. */
function even({x,z,closed}:Line):Line {
  let length=0
  for(let i=1;i<x.length;i++)length+=Math.hypot(x[i]-x[i-1],z[i]-z[i-1])
  const count=Math.max(1,Math.round(length/PITCH)),step=length/count
  const u=new Float64Array(count+1),v=new Float64Array(count+1)
  let k=1,from=0
  for(let i=0;i<=count;i++){
    const s=i*step
    let part=Math.hypot(x[k]-x[k-1],z[k]-z[k-1])
    while(k<x.length-1&&from+part<s){from+=part;k++;part=Math.hypot(x[k]-x[k-1],z[k]-z[k-1])}
    const t=part?Math.min(1,(s-from)/part):0
    u[i]=x[k-1]+(x[k]-x[k-1])*t
    v[i]=z[k-1]+(z[k]-z[k-1])*t
  }
  return {x:u,z:v,closed}
}

/** The stiff rod nearest to these values: the least sum of squares of the way to them and of its own second differences. */
function rod(values:Float64Array,weight:Float64Array){
  const n=values.length
  if(n<3)return values
  // Five diagonals, eliminated downwards and filled in upwards.
  const d=new Float64Array(n),e=new Float64Array(n),f=new Float64Array(n),y=new Float64Array(n)
  for(let i=0;i<n;i++){d[i]=weight[i];y[i]=weight[i]*values[i]}
  for(let i=1;i<n-1;i++){
    d[i-1]+=STIFF;d[i]+=4*STIFF;d[i+1]+=STIFF
    e[i-1]-=2*STIFF;e[i]-=2*STIFF;f[i-1]+=STIFF
  }
  for(let i=0;i<n;i++){
    if(i+1<n){
      const m=e[i]/d[i]
      d[i+1]-=m*e[i]
      if(i+2<n)e[i+1]-=m*f[i]
      y[i+1]-=m*y[i]
    }
    if(i+2<n){
      const m=f[i]/d[i]
      d[i+2]-=m*f[i]
      y[i+2]-=m*y[i]
    }
  }
  const out=new Float64Array(n)
  for(let i=n-1;i>=0;i--)out[i]=(y[i]-(i+1<n?e[i]*out[i+1]:0)-(i+2<n?f[i]*out[i+2]:0))/d[i]
  return out
}

/** The weight of a point beside a corner, where the map cuts off what the two sides would make. */
const LOOSE=.002
/** Lets the rod follow the points `u` and `v`. Those with a weight of 1 pull less the farther it leaves them. */
function fit(u:Float64Array,v:Float64Array,weight:Float64Array,slack:number){
  const m=u.length
  let p=rod(u,weight),q=rod(v,weight)
  // A lone tooth pulls less than all the points of a straight edge.
  for(let i=0;i<m;i++)if(weight[i]===1)weight[i]=1/(1+(Math.hypot(p[i]-u[i],q[i]-v[i])/.12)**2)
  p=rod(u,weight);q=rod(v,weight)
  for(let i=0;i<m;i++){
    const away=Math.hypot(p[i]-u[i],q[i]-v[i])
    if(weight[i]!==LOOSE&&away>slack){p[i]=u[i]+(p[i]-u[i])*slack/away;q[i]=v[i]+(q[i]-v[i])*slack/away}
  }
  return {p,q}
}
const atEdge=(x:number,z:number)=>Math.min(x,z)<.6||Math.max(x,z)>191.4

/** Draw a line as a mason would lay it. It keeps its place at the edge of the tile, where the next tile goes on with it. */
export function smooth(line:Line,slack=SLACK):Line {
  const {x,z,closed}=even(line),n=x.length
  // A ring goes round with some of its own points before and after.
  const more=closed?Math.min(n-1,24):0,m=n+2*more
  const u=new Float64Array(m),v=new Float64Array(m),weight=new Float64Array(m).fill(1)
  for(let i=0;i<m;i++){
    const j=closed?((i-more)%(n-1)+n-1)%(n-1):i
    u[i]=x[j];v[i]=z[j]
    if(atEdge(u[i],v[i]))weight[i]=400
  }
  if(!closed)weight[0]=weight[m-1]=400
  const {p,q}=fit(u,v,weight,slack)
  const out={x:p.slice(more,more+n),z:q.slice(more,more+n),closed}
  if(closed){out.x[n-1]=out.x[0];out.z[n-1]=out.z[0]}
  return out
}
/** A kerb: smooth like any line, but a sharp corner is an arc of one radius between two sides that each keep their own way. The rod alone swings out before and after it. */
export function course(line:Line):Line {
  const own=even(line),n=own.x.length,{closed}=own,spot=(i:number):Spot=>{const k=closed?i%(n-1):i;return [own.x[k],own.z[k]]}
  // Two sides that make no clean corner stay one line, and the others are tried again without it.
  const caps=new Set(ends(own)),clear=(i:number)=>[...caps].every(cap=>Math.min(Math.abs(i-cap),closed?n-1-Math.abs(i-cap):n)>TIP+3)
  for(let corners=[...sharp(own).filter(clear),...caps].sort((a,b)=>a-b);corners.length;){
    const stops=closed?[...corners,corners[0]+n-1]:[0,...corners,n-1],last=stops.length-2
    const pieces=stops.slice(1).map((to,k)=>{
      const from=stops[k],points=Array.from({length:to-from+1},(_,i)=>spot(from+i)),m=points.length
      const u=Float64Array.from(points,p=>p[0]),v=Float64Array.from(points,p=>p[1]),weight=Float64Array.from(points,p=>atEdge(...p)?400:1)
      const loose=(corner:number)=>caps.has(closed?corner%(n-1):corner)?TIP:2
      if(closed||k)weight.fill(LOOSE,0,loose(from));else weight[0]=400
      if(closed||k<last)weight.fill(LOOSE,Math.max(0,m-loose(to)));else weight[m-1]=400
      const {p,q}=fit(u,v,weight,SLACK)
      return Array.from(p,(x,i):Spot=>[x,q[i]])
    })
    const cuts=corners.map((corner,k)=>{
      const first=pieces[closed?(k+last)%(last+1):k],second=pieces[closed?k:k+1]
      if(!caps.has(corner))return joined(first,second,spot(corner))
      return capped(first,second,spot(corner),Array.from({length:13},(_,i)=>spot(corner+i-6+(closed?n-1:0))))
    })
    if(cuts.every(cut=>cut!==undefined)){
      const points=pieces.flatMap((piece,k)=>{
        const first=closed?cuts[k]:cuts[k-1],next=closed?cuts[(k+1)%cuts.length]:cuts[k]
        return [...first?.round??[],...piece.filter((p,i)=>(!first||i>0&&first.after(p))&&(!next||i<piece.length-1&&next.before(p)))]
      })
      if(closed)points.push(points[0])
      return {x:Float64Array.from(points,p=>p[0]),z:Float64Array.from(points,p=>p[1]),closed,tips:cuts.flatMap((cut,k)=>caps.has(corners[k])&&cut?[cut.round[cut.round.length>>1]]:[])}
    }
    corners=corners.filter((_,k)=>cuts[k])
  }
  return smooth(line)
}

/** Every sample of `ground` that is a road gets the nearest other material. */
function withoutRoads(ground:Uint8Array,n:number){
  const out=ground.slice(),open:number[]=[]
  for(let i=0;i<out.length;i++)if(ROADS.has(out[i]))out[i]=254;else open.push(i)
  // Only the first metres beside a road matter.
  for(let k=0,end=open.length,ring=0;ring<(n>200?7:3);ring++){
    for(;k<end;k++){
      const i=open[k],x=i%n
      for(const j of [x?i-1:-1,x<n-1?i+1:-1,i-n,i+n])if(j>=0&&j<out.length&&out[j]===254){out[j]=out[i];open.push(j)}
    }
    end=open.length
  }
  return out
}

/** Where a thin strip runs askew to the samples, only crumbs of it are left. They go to what lies beside them most. A bed in the middle of one material stays. */
function withoutCrumbs(ground:Uint8Array,n:number){
  const out=ground.slice()
  for(let z=1;z<n-1;z++)for(let x=1;x<n-1;x++){
    const i=z*n+x,id=ground[i]
    if(id===TRAMWAY||id>=254)continue
    const l=ground[i-1]===id,r=ground[i+1]===id,u=ground[i-n]===id,d=ground[i+n]===id
    if(u&&(l&&ground[i-n-1]===id||r&&ground[i-n+1]===id)||d&&(l&&ground[i+n-1]===id||r&&ground[i+n+1]===id))continue
    let best=id,most=0,kinds=0
    const around=[-n-1,-n,-n+1,-1,1,n-1,n,n+1].map(by=>ground[i+by]).filter(b=>b!==id&&b!==TRAMWAY&&b<254)
    for(const b of new Set(around)){
      const count=around.filter(a=>a===b).length
      kinds++
      if(count>most){most=count;best=b}
    }
    if(kinds>1)out[i]=best
  }
  return out
}

/** Metres from the bars of a crossing within which the kerb is lowered, and around its middle where the survey left the kerb out. */
const DROP=1.6,LEFT_OUT=3.6
/** Whether a kerb is lowered at a place, and whether it goes on there although the survey does not say so. */
function crossings({x:left=0,z:top=0,crosswalks,props=[]}:LineTile){
  const bars:[number,number,number,number][]=[],round:[number,number,number][]=[]
  if(record(crosswalks))for(const row of Object.values(crosswalks))if(list(row)&&list(row[3]))for(const bar of row[3])if(numbers(bar)&&bar.length>=8)
    bars.push([(bar[0]+bar[2])/200,(bar[1]+bar[3])/200,(bar[4]+bar[6])/200,(bar[5]+bar[7])/200])
  for(const prop of props)if(list(prop)&&prop[0]==='zebra'&&typeof prop[1]==='number'&&typeof prop[3]==='number'&&typeof prop[5]==='number')
    round.push([prop[1]-left,prop[3]-top,prop[5]/2+LEFT_OUT])
  return {
    lowered:(x:number,z:number,reach=DROP)=>bars.some(([a,b,c,d])=>{
      const u=c-a,v=d-b,t=Math.min(1,Math.max(0,((x-a)*u+(z-b)*v)/(u*u+v*v||1)))
      return Math.hypot(x-a-u*t,z-b-v*t)<reach
    }),
    beside:(x:number,z:number)=>round.some(([a,b,r])=>Math.hypot(x-a,z-b)<r),
  }
}

/** Lays a traced line on the kerbs of the map where it is the same kerb, corners and all, so that street and pavement meet below the front of the stone. */
function onRuns(line:Line,kinds:Uint8Array<ArrayBuffer>,runs:readonly (readonly RunPoint[])[]):{line:Line;kinds:Uint8Array<ArrayBuffer>;highs?:Float32Array}{
  type Hit={run:readonly RunPoint[];s:number;x:number;z:number;high:number}
  const {x,z}=line,n=x.length,hits:(Hit|undefined)[]=[]
  for(let i=0;i<n;i++){
    const a=Math.max(0,i-1),b=Math.min(n-1,i+1),ox=-(z[b]-z[a]),oz=x[b]-x[a],long=Math.hypot(ox,oz)||1
    let best=Infinity,hit:Hit|undefined
    for(const run of runs){
      const at=nearestOn(run,x[i],z[i])
      // The other side of a narrow island is another kerb, and of two in a corner it is the one that goes the way of the line.
      const same=(at.nx*ox+at.nz*oz)/long,cost=at.away+.5*(1-same)
      if(at.away<SAME&&cost<best&&at.inside&&same>-.2){best=cost;hit={run,s:at.s,x:at.x,z:at.z,high:at.high}}
    }
    hits.push(hit)
  }
  if(!hits.some(Boolean))return {line,kinds}
  const px:number[]=[],pz:number[]=[],pk:number[]=[],ph:number[]=[]
  const put=(u:number,v:number,kind:number,high=0)=>{px.push(u);pz.push(v);pk.push(kind);ph.push(high)}
  const walk=(run:readonly RunPoint[],from:number,to:number)=>{for(const [u,v,high] of between(run,from,to))put(u,v,MAPPED,high)}
  const last=(run:readonly RunPoint[],s:number)=>s<lengthOf(run)/2?{at:run[0],s:0}:{at:run[run.length-1],s:lengthOf(run)}
  const ended=([u,v,high]:RunPoint)=>[u,v,MAPPED,high] as const
  /** Goes from a place on a run to its end, if that is where the traced line leaves it. */
  const leave=({run,s}:Hit,u:number,v:number)=>{
    const end=last(run,s)
    return Math.hypot(end.at[0]-u,end.at[1]-v)<1.1?end:undefined
  }
  for(let i=0;i<n;i++){
    const hit=hits[i],before=i?hits[i-1]:undefined
    if(hit){
      if(!before&&i){
        const end=leave(hit,x[i-1],z[i-1])
        // Two points in one place: what stands there changes at once.
        if(end){put(end.at[0],end.at[1],kinds[i-1]);put(...ended(end.at));walk(hit.run,end.s,hit.s)}
      }else if(before&&before.run===hit.run)walk(hit.run,before.s,hit.s)
      else if(before){
        // Two runs meet in a corner. One of them may go on a little past it, below the other.
        const ends=[[before.run,hit.run],[hit.run,before.run]].flatMap(([own,other])=>[own[0],own[own.length-1]].map(p=>({p,away:nearestOn(other,p[0],p[1]).away})))
        const {p:[cx,cz,high],away}=ends.reduce((a,b)=>b.away<a.away?b:a)
        if(away<SAME){
          walk(before.run,before.s,nearestOn(before.run,cx,cz).s)
          put(cx,cz,MAPPED,high)
          walk(hit.run,nearestOn(hit.run,cx,cz).s,hit.s)
        }
      }
      put(hit.x,hit.z,MAPPED,hit.high)
    }else{
      if(before){
        const end=leave(before,x[i],z[i])
        if(end){walk(before.run,before.s,end.s);put(...ended(end.at));put(end.at[0],end.at[1],kinds[i])}
      }
      put(x[i],z[i],kinds[i])
    }
  }
  // Where the line goes past a corner and comes back the same way, nothing lies between there and back.
  for(let i=1;i<px.length-1;){
    const ux=px[i]-px[i-1],uz=pz[i]-pz[i-1],vx=px[i+1]-px[i],vz=pz[i+1]-pz[i],a=Math.hypot(ux,uz),b=Math.hypot(vx,vz)
    if(pk[i]===MAPPED&&a>1e-6&&b>1e-6&&(ux*vx+uz*vz)/(a*b)<-.5&&Math.abs(ux*vz-uz*vx)/Math.max(a,b)<.12){
      for(const part of [px,pz,pk,ph])part.splice(i,1)
      i=Math.max(1,i-1)
    }else i++
  }
  // A run that comes down to the street leaves a way in for cars. The stones that follow lie low there too, or up to there when the way in is wide.
  const comesDown=(i:number)=>runs.some(run=>[run[0],run[run.length-1]].some(([u,v,high])=>high<.03&&Math.hypot(u-px[i],v-pz[i])<.02))
  for(let i=0;i<px.length;i++){
    if(pk[i]===MAPPED)continue
    let end=i,long=0
    while(end+1<px.length&&pk[end+1]!==MAPPED){end++;long+=Math.hypot(px[end]-px[end-1],pz[end]-pz[end-1])}
    const from=i>0&&comesDown(i),to=end<px.length-1&&comesDown(end),whole=from&&to&&long<WAY_IN
    for(let j=i,s=0;j<=end;j++){
      if(j>i)s+=Math.hypot(px[j]-px[j-1],pz[j]-pz[j-1])
      if(pk[j]===RAISED&&(whole||from&&s<1.5||to&&long-s<1.5))pk[j]=LOWERED
    }
    i=end
  }
  return {line:{x:Float64Array.from(px),z:Float64Array.from(pz),closed:line.closed},kinds:Uint8Array.from(pk),highs:Float32Array.from(ph)}
}

/** A row does not come up for a few metres between two low places. */
function withoutHumps({x,z}:Line,kinds:Uint8Array){
  for(let i=1;i<kinds.length;i++){
    if(kinds[i]!==RAISED||kinds[i-1]!==LOWERED)continue
    let end=i,long=Math.hypot(x[i]-x[i-1],z[i]-z[i-1])
    while(end<kinds.length&&kinds[end]===RAISED){end++;if(end<kinds.length)long+=Math.hypot(x[end]-x[end-1],z[end]-z[end-1])}
    if(end<kinds.length&&kinds[end]===LOWERED){
      // The low stones before or after may lead to a kerb of the map.
      let a=i-1,b=end
      while(a>0&&kinds[a]===LOWERED)a--
      while(b<kinds.length-1&&kinds[b]===LOWERED)b++
      if(long<(kinds[a]===MAPPED||kinds[b]===MAPPED?HUMP:SHORT))kinds.fill(LOWERED,i,end)
    }
    i=end
  }
}
/** How high the stones of a row stand at each point, as a share of a full one. A row climbs steadily, and has no step where a kerb of the map goes on.
 * Where no stone stands, nothing lifts the low ones beside it. */
export function rowHeights({x,z}:Line,kinds:Uint8Array,highs?:Float32Array){
  const out=Float32Array.from(kinds,(kind,i)=>kind===LOWERED?LOW:kind===MAPPED&&highs?highs[i]/MOST:1),n=out.length
  for(const step of [1,-1])for(let i=step>0?1:n-2,lift=0;i>=0&&i<n;i+=step){
    const from=i-step,rise=Math.hypot(x[i]-x[from],z[i]-z[from])*RISE
    lift=(kinds[from]===MAPPED?out[from]:lift)-rise
    if(kinds[i]===LOWERED)out[i]=Math.max(out[i],lift)
    else{
      if(kinds[i]!==RAISED)lift=0
      if(kinds[i]!==MAPPED)out[i]=Math.min(out[i],out[from]+rise)
    }
  }
  return out
}

/** Metres from the bars of a crossing up to which an island is flush, how far from its end that may be, and how much must lie between for it to be raised. */
const PASSAGE=.4,NOSE=6,ROOM=1.5
/** The round end of an island lies a little outside the paving of the map in places, so that no stone was found there. Closes those gaps when most of the end has stones. */
function closeGaps(x:Float64Array,z:Float64Array,kinds:Uint8Array,tip:number){
  const reach=(step:number)=>{
    let i=tip,gone=0
    while(i+step>=0&&i+step<x.length&&gone<3){gone+=Math.hypot(x[i+step]-x[i],z[i+step]-z[i]);i+=step}
    // From one stone to another.
    while(i!==tip&&kinds[i]===NOTHING)i-=step
    return i
  }
  const from=reach(-1),to=reach(1)
  let all=0,stones=0
  for(let i=from+1;i<=to;i++){const long=Math.hypot(x[i]-x[i-1],z[i]-z[i-1]);all+=long;if(kinds[i])stones+=long}
  if(from===tip||to===tip||all<2||stones<all*.4)return false
  for(let i=from+1;i<to;i++)if(kinds[i]===NOTHING)kinds[i]=kinds[i-1]===MAPPED?LOWERED:kinds[i-1]
  // A tip is so narrow that the road beyond it is near, as beside a flush strip. It has stones where the sides that lead to it have them.
  const past=(i:number,step:number)=>{for(let gone=0;kinds[i]===LEVEL&&gone<3;i+=step)gone+=Math.hypot(x[i+step]-x[i],z[i+step]-z[i]);return i}
  const first=past(from,-1),last=past(to,1),stone=(i:number)=>kinds[i]===LOWERED||kinds[i]===RAISED||kinds[i]===MAPPED
  if(stone(first)&&stone(last))for(let i=first+1;i<last;i++)if(kinds[i]===LEVEL)kinds[i]=RAISED
  return true
}
/** An island keeps cars away with a raised end, and is low only where people walk through it. One with too little room before the crossing stays flat. */
function withNoses({x,z}:Line,kinds:Uint8Array,tips:readonly Spot[],passed:(x:number,z:number)=>boolean){
  for(const [u,v] of tips){
    let tip=-1,near=.3
    for(let i=0;i<x.length;i++){const away=Math.hypot(x[i]-u,z[i]-v);if(away<near){near=away;tip=i}}
    if(tip<0||!closeGaps(x,z,kinds,tip)||kinds[tip]===MAPPED)continue
    const sides=[-1,1].map(step=>{
      let i=tip,gone=0
      while(i+step>=0&&i+step<x.length&&gone<NOSE){
        const next=i+step
        gone+=Math.hypot(x[next]-x[i],z[next]-z[i])
        if(kinds[next]===MAPPED)return {end:i,gone:Infinity}
        // Where people walk through, the stones may be left out.
        if(kinds[next]===NOTHING)return {end:i,gone}
        i=next
        if(passed(x[i],z[i]))return {end:i,gone}
      }
      return {end:i,gone:Infinity}
    })
    const room=Math.min(...sides.map(side=>side.gone))
    if(room===Infinity)continue
    const [from,to]=sides.map(side=>side.end)
    kinds.fill(room<ROOM?LOWERED:RAISED,from,to+1)
    for(const {end,gone} of sides)if(gone<Infinity)kinds[end]=LOWERED
  }
}
/** Metres from the middle of a track in which no kerb stands. The nearest ones run along the cars at 1.2 m or more. */
const RAILS=1
/** Takes out the stones that would lie across rails, and lets those beside them come down. */
function withoutTracks({x,z}:Line,kinds:Uint8Array,onTrack:(x:number,z:number)=>boolean){
  const cut:number[]=[]
  for(let i=0;i<kinds.length;i++)if(kinds[i]!==NOTHING&&kinds[i]!==MAPPED&&onTrack(x[i],z[i])){kinds[i]=NOTHING;cut.push(i)}
  for(const i of cut)for(const step of [-1,1]){
    let end=i+step,long=0
    if(!kinds[end]||kinds[end]===MAPPED)continue
    if(kinds[end]===RAISED)kinds[end]=LOWERED
    // A stone or two on their own between two tracks are no kerb.
    while(kinds[end+step]&&long<2){long+=Math.hypot(x[end+step]-x[end],z[end+step]-z[end]);end+=step}
    if(long<1&&!kinds[end+step])kinds.fill(NOTHING,Math.min(i,end),Math.max(i,end)+1)
  }
}
function trackMap({tracks,x:left=0,z:top=0}:LineTile){
  const cells=new Map<number,number[]>(),key=(x:number,z:number)=>Math.floor(x/4)+4096*Math.floor(z/4)
  if(tracks)for(let i=0;i<tracks.length;i+=4){
    const x=tracks[i]-left,z=tracks[i+1]-top
    if(Math.min(x,z)<-3||Math.max(x,z)>195)continue
    for(const u of new Set([Math.floor((x-2)/4),Math.floor((x+2)/4)]))for(const v of new Set([Math.floor((z-2)/4),Math.floor((z+2)/4)])){
      const cell=cells.get(u+4096*v)
      if(cell)cell.push(i);else cells.set(u+4096*v,[i])
    }
  }
  return (x:number,z:number)=>(cells.get(key(x,z))??[]).some(i=>{
    const a=x+left-tracks![i],b=z+top-tracks![i+1],dx=tracks![i+2],dz=tracks![i+3]
    return Math.abs(a*dx+b*dz)<=1&&Math.abs(a*dz-b*dx)<RAILS
  })
}

export interface Traced {
  kerbs:Line[];kinds:Uint8Array[];seams:Line[]
  /** For each line with a stone from the map, how many metres high that is. */
  highs:(Float32Array|undefined)[]
  /** The materials as if there were no road, and no crumbs of a single sample. */
  rest:Uint8Array
  /** The kerbs of the map, with an arc where one ends at a corner. */
  runs:(readonly RunPoint[])[]
}
/** The borders of the road and of everything beside it, as smooth lines. */
export function trace(tile:LineTile):Traced {
  const {ground,factor}=tile,n=factor*192+2,{across,down,near}=unpack(tile)
  const material=(x:number,z:number)=>ground[Math.min(n-1,Math.max(0,Math.floor(x*factor)+1))+n*Math.min(n-1,Math.max(0,Math.floor(z*factor)+1))]
  const isRoad=(id:number)=>ROADS.has(id)?0:1
  const roads=Uint8Array.from(ground,isRoad)
  const kerbs=follow(roads,n,factor,(i,below)=>crossing((below?down:across)[i],ground[i],ground[below?i+n:i+1],isRoad)).filter(line=>line.x.length>1).map(course)
  const {lowered,beside:left}=crossings(tile)
  const kinds=kerbs.map(({x,z})=>{
    const kind=new Uint8Array(x.length)
    for(let i=0;i<x.length;i++){
      const a=Math.max(0,i-1),b=Math.min(x.length-1,i+1),tx=x[b]-x[a],tz=z[b]-z[a],long=Math.hypot(tx,tz)||1
      const ox=-tz/long,oz=tx/long,beside=(ahead:number,aside=0)=>material(x[i]+ox*ahead+tx/long*aside,z[i]+oz*ahead+tz/long*aside)
      const own=beside(.72/factor+.02)
      if(!WALKS.has(own)||!ROADS.has(beside(-.72/factor-.02)))continue
      if(ROADS.has(beside(.95))||ROADS.has(beside(.45,.65))&&ROADS.has(beside(.45,-.65))){kind[i]=LEVEL;continue}
      // The compiler measured the distance only where a kerb may stand: not at tracks, platforms, bridges and crossings. Only at crossings does the stone go on.
      const u=Math.floor(x[i]*factor+.5),v=Math.floor(z[i]*factor+.5)
      let known=false
      for(const j of [v*n+u,v*n+u+1,v*n+n+u,v*n+n+u+1])if(near[j])known=true
      kind[i]=lowered(x[i],z[i])?LOWERED:known||left(x[i],z[i])?RAISED:NOTHING
    }
    // A gap of one or two metres in the survey is no reason to break a row of stones.
    for(let i=1,from=0;i<kind.length;i++)if(kind[i]===RAISED){
      if(i-from>1&&i-from<=4&&kind[from]===RAISED)kind.fill(RAISED,from,i)
      from=i
    }
    return kind
  })
  const surveyed=rounded(standing(tile),kerbs,(line,i)=>kinds[line][i]===LOWERED||kinds[line][i]===RAISED,LOW*MOST),runs=surveyed.map(run=>cornered(run,surveyed,0))
  const highs:(Float32Array|undefined)[]=[],tips=kerbs.map(line=>line.tips??[])
  if(runs.length)for(const [i,line] of kerbs.entries()){
    const laid=onRuns(line,kinds[i],runs)
    kerbs[i]=laid.line
    kinds[i]=laid.kinds
    highs[i]=laid.highs
  }
  const onTrack=trackMap(tile)
  kerbs.forEach((line,i)=>{
    withoutHumps(line,kinds[i])
    withNoses(line,kinds[i],tips[i],(x,z)=>lowered(x,z,PASSAGE))
    withoutTracks(line,kinds[i],onTrack)
  })
  const rest=withoutCrumbs(withoutRoads(ground,n),n)
  const seams=follow(rest,n,factor,(i,below)=>{
    const j=below?i+n:i+1
    return rest[i]===ground[i]&&rest[j]===ground[j]?crossing((below?down:across)[i],ground[i],ground[j],id=>id):.5
  }).filter(line=>line.x.length>1).map(line=>smooth(line,SEAM_SLACK))
  return {kerbs,kinds,highs,seams,rest,runs:surveyed}
}

/** Two numbers of 32 bits for each texel near a line, from the lowest bit:
 * the distance (10 bits over twice the reach), the way across it (10 bits of a turn), then for a kerb what stands there (2 bits), the kind of road (2 bits)
 * and the metres along it (8 bits of a run of stones), and for a seam the materials before and behind it (6 bits each, one more than their number).
 * Between a lowered and a raised stone lie four more heights. They have the lowest bit of the distance set, which no other does, and their number for what stands there.
 * No kind of road means that the map brings the stone. Then the first 2 bits hold the road, and the last 8 how high the stone is, as a share of `MOST`. */
export function linePicture(tile:LineTile){
  const {kerbs,kinds,highs,seams,rest,runs}=trace(tile),{factor,ground}=tile,n=factor*192+2,side=LINE_SIDE
  const data=new Uint32Array(side*side*2),nearest=new Float32Array(side*side)
  const sample=(x:number,z:number)=>Math.min(n-1,Math.max(0,Math.floor(x*factor)+1))+n*Math.min(n-1,Math.max(0,Math.floor(z*factor)+1))
  const code=(id:number)=>id===255?POND+1:id===254?0:id+1
  const lay=(layer:number,line:Line,along:boolean,tag:(i:number,t:number,s:number,texel:number,x:number,z:number,wx:number,wz:number)=>number|undefined)=>{
    let length=0
    const {x,z}=line
    for(let i=0;i<x.length-1;i++){
      const dx=x[i+1]-x[i],dz=z[i+1]-z[i],long=Math.hypot(dx,dz)
      if(long<1e-6)continue
      const from=(a:number,b:number)=>Math.max(0,Math.ceil((Math.min(a,b)-LINE_REACH)*LINE_SCALE+.5)),to=(a:number,b:number)=>Math.min(side-1,Math.floor((Math.max(a,b)+LINE_REACH)*LINE_SCALE+.5))
      const x1=to(x[i],x[i+1]),z0=from(z[i],z[i+1]),z1=to(z[i],z[i+1])
      for(let v=z0;v<=z1;v++)for(let u=from(x[i],x[i+1]);u<=x1;u++){
        const px=(u-.5)/LINE_SCALE-x[i],pz=(v-.5)/LINE_SCALE-z[i],t=Math.min(1,Math.max(0,(px*dx+pz*dz)/(long*long)))
        const ax=px-dx*t,az=pz-dz*t,away=Math.hypot(ax,az),texel=v*side+u
        if(away>=LINE_REACH||away>=nearest[texel])continue
        const own=tag(i,t,length+t*long,texel,x[i]+dx*t,z[i]+dz*t,-dz/long,dx/long)
        if(own===undefined)continue
        nearest[texel]=away
        // Across, towards the right of the line. Past the end of a piece it points from that end, so round corners stay round.
        const right=(px*-dz+pz*dx)/long,sign=right<0?-1:1
        let wx=-dz/long,wz=dx/long
        if(away>.02&&(t>0&&t<1||(i>0||t>0)&&(i<x.length-2||t<1))){wx=ax/away*sign;wz=az/away*sign}
        const d=Math.round((away*sign/LINE_REACH*.5+.5)*1023)&1022,turn=Math.round(Math.atan2(wz,wx)/(2*Math.PI)*1024)&1023
        data[2*texel+layer]=(d|own>>12|turn<<10|(own&4095)<<20)>>>0
      }
      if(along)length+=long
    }
  }
  nearest.fill(9)
  const rows=kerbs.map((line,k)=>rowHeights(line,kinds[k],highs[k]))
  kerbs.forEach((line,k)=>lay(0,line,true,(i,t,s,_,x,z,wx,wz)=>{
    let road=1
    for(const step of [.72/factor,.4/factor,1.1/factor]){
      const at=[7,22,25].indexOf(ground[sample(x-wx*step,z-wz*step)])
      if(at>=0){road=at+1;break}
    }
    // Where the map brings the stone, the kind of road takes the place of what stands there, and its own place is empty.
    const kind=kinds[k][t<.5?i:i+1],high=highs[k]
    if(kind!==MAPPED||!high){
      const stone=(j:number)=>kinds[k][j]!==NOTHING&&kinds[k][j]!==LEVEL,row=rows[k]
      const tall=stone(i)&&stone(i+1)?row[i]+(row[i+1]-row[i])*t:row[t<.5?i:i+1],step=kind===LOWERED||kind===RAISED?Math.round((tall-LOW)/(1-LOW)*5):0
      const stands=kind!==LOWERED&&kind!==RAISED?kind:step<=0?LOWERED:step>=5?RAISED:step-1|1<<12
      return stands|road<<2|(Math.floor(s/RUN*256)&255)<<4
    }
    const both=kinds[k][i]===MAPPED&&kinds[k][i+1]===MAPPED
    return road|Math.round((both?high[i]+(high[i+1]-high[i])*t:high[t<.5?i:i+1])/MOST*255)<<4
  }))
  const kerbed=nearest.map(away=>away<LINE_REACH?1:0)
  nearest.fill(9)
  for(const line of seams)lay(1,line,false,(i,t,s,texel,x,z,wx,wz)=>{
    // A line lies no further off than that. Where the map has something else beyond, as past the end of a strip as narrow as a wall, the line is
    // wrong. It painted the strip 90 cm wide.
    const px=(texel%side-.5)/LINE_SCALE,pz=(Math.floor(texel/side)-.5)/LINE_SCALE,far=Math.hypot(px-x,pz-z)>SEAM_SLACK,behind=(px-x)*wx+(pz-z)*wz>=0
    // Smoothing cuts a corner by up to half a metre, and both sides of the line lie in one material there. Look further out until they differ,
    // with the higher one on the right as in the trace. Else a lawn or a bed was painted 90 cm out over the paving, in squares.
    for(const step of [.72/factor,.4,.6,.8]){
      const before=code(rest[sample(x-wx*step,z-wz*step)]),after=code(rest[sample(x+wx*step,z+wz*step)])
      // Far out on a road a side has no name, and the line says nothing.
      if(step===.72/factor?before!==after||!before:after>before)
        return far&&before&&after&&(behind?after:before)!==code(rest[sample(px,pz)])?undefined:before|after<<6
    }
    // The map alone knows better.
    return undefined
  })
  // Beside a kerb the material of the pavement has to be known even where no seam is near.
  for(let v=0,texel=0;v<side;v++)for(let u=0;u<side;u++,texel++)if(kerbed[texel]&&!data[2*texel+1]){
    const own=code(rest[sample((u-.5)/LINE_SCALE,(v-.5)/LINE_SCALE)])
    data[2*texel+1]=(1023|(own|own<<6)<<20)>>>0
  }
  return {data,side,runs}
}

/** The same without its empty stretches: how many numbers to skip, how many follow, and those. */
export function packLines({data}:{data:Uint32Array}){
  const out:number[]=[]
  for(let i=0;i<data.length;){
    const from=i
    while(i<data.length&&!data[i])i++
    const start=i
    while(i<data.length&&(data[i]||data[i+1]))i++
    out.push(start-from,i-start)
    for(let k=start;k<i;k++)out.push(data[k])
  }
  return Uint32Array.from(out)
}
/** The map of edges with the lines below it, as one picture as wide as the map. */
export function withLines(map:{data:Uint8Array;width:number},packed:Uint32Array){
  const width=map.width,height=width+Math.ceil(LINE_SIDE*LINE_SIDE*2/width),data=new Uint8Array(width*height*4)
  data.set(map.data)
  const words=new Uint32Array(data.buffer,width*width*4)
  for(let k=0,at=0;k<packed.length;){
    at+=packed[k]
    const count=packed[k+1]
    words.set(packed.subarray(k+2,k+2+count),at)
    at+=count
    k+=2+count
  }
  return {data,width,height}
}
