import type {Line} from './lanes.js'
import {finite,list} from '../../../core/rc.js'
import {Cells,type Sealed} from '../../../core/cells.js'

/** One direction of a tram line at street level, with points a few metres apart. */
export interface Track {key:string;x:ArrayLike<number>;y:ArrayLike<number>;z:ArrayLike<number>;s:ArrayLike<number>}
/** A tram on a track, by the middle of its body, with the most it may drive from here on. */
export interface TrackTram {key:string;s:number;speed:number;top:number;half:number;doors?:boolean
  halt?:number                                    // where it stops next, if it is sure to
  depart?:number                                  // seconds until the scheduled departure at halt
  queuedBehind?:number                           // stopped against this vehicle in the road clearance check
  stop?:readonly [at:number,by:number]            // where somebody stands in front of it, and who
}
/** A stretch of a track that a car on a lane would be in the way of, where on the lane that is, and whether both go the same way. */
export interface Hit {key:string;from:number;to:number;same:boolean;in:number;out:number}
/** The part of a lane or turn that lies on tracks, by the front of a car. */
export interface Zone {id:number;from:number;to:number;hits:Hit[];along:boolean}     // along: cars share the track with the trams

const reach=1.35+.95+.3      // half a tram, half a car and some room
const cell=24
/** Up to 2^21 points on each track. */
const POINTS=2**21
const bin=(x:number,z:number)=>Math.floor(x/cell)+65536*Math.floor(z/cell)
// Reject a segment only when both ends lie beyond the same side of the search square.
function outside(t:Track,k:number,x:number,z:number,r:number){
  return t.x[k]<x-r&&t.x[k-1]<x-r||t.x[k]>x+r&&t.x[k-1]>x+r||
    t.z[k]<z-r&&t.z[k-1]<z-r||t.z[k]>z+r&&t.z[k-1]>z+r
}
const district=(x:number,z:number)=>Math.floor(x/300)+65536*Math.floor(z/300)
let last=0
type Path=Pick<Line,'x'|'y'|'z'|'length'>
/** Finds where lanes and tracks lie on each other. */
export class Tracks {
  /** The points of the tracks in each cell, as the number of the track times POINTS and that of the point. */
  private readonly cells:Sealed
  private readonly districts=new Set<number>()
  /** Side streets that can feed the neighbourhood of a tram line. */
  nearby(x:number,z:number){
    const at=district(x,z)
    for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)if(this.districts.has(at+i+65536*j))return true
    return false
  }
  constructor(private readonly tracks:readonly Track[]){
    const cells=new Cells
    for(const [n,t] of tracks.entries())for(let i=1;i<t.x.length;i++){
      this.districts.add(district(t.x[i],t.z[i]))
      const parts=Math.ceil(Math.hypot(t.x[i]-t.x[i-1],t.z[i]-t.z[i-1])/cell)+1,seen=new Set<number>()
      for(let k=0;k<=parts;k++)seen.add(bin(t.x[i-1]+(t.x[i]-t.x[i-1])*k/parts,t.z[i-1]+(t.z[i]-t.z[i-1])*k/parts))
      for(const k of seen)cells.add(k,n*POINTS+i)
    }
    this.cells=cells.seal()
  }
  /** Where a point lies on tracks, as the metres along each of them. A road without a height so far counts as level with them. */
  private at(x:number,y:number,z:number,tx:number,tz:number,out:Map<string,[number,boolean][]>,reach:number){
    // Several of the nine samples usually fall in the same cell. Reuse the
    // projections, replaying them in the original order even on a loop.
    const cells=new Map<number,[string,number,boolean][]>()
    for(let i=-1;i<2;i++)for(let j=-1;j<2;j++){
      const id=bin(x+i*(reach+.7),z+j*(reach+.7)),row=this.cells.row(id)
      if(row<0)continue
      let hits=cells.get(id)
      if(!hits){
        hits=[]
        cells.set(id,hits)
        for(let n=this.cells.from(row),end=this.cells.to(row);n<end;n++){
          const at=this.cells.list[n],t=this.tracks[Math.floor(at/POINTS)],k=at%POINTS
          if(outside(t,k,x,z,reach+.7))continue
          const dx=t.x[k]-t.x[k-1],dz=t.z[k]-t.z[k-1],u=Math.max(0,Math.min(1,((x-t.x[k-1])*dx+(z-t.z[k-1])*dz)/(dx*dx+dz*dz||1)))
          const far=Math.hypot(t.x[k-1]+dx*u-x,t.z[k-1]+dz*u-z)-reach
          if(far<.7&&(far<0||far<wider(t,k))&&!(Math.abs(t.y[k-1]+(t.y[k]-t.y[k-1])*u-y)>=3)){
            const at=t.s[k-1]+(t.s[k]-t.s[k-1])*u,same=dx*tx+dz*tz>.8*Math.hypot(dx,dz)*Math.hypot(tx,tz)
            hits.push([t.key,at,same])
          }
        }
      }
      for(const [key,at,same] of hits){
        const visits=out.get(key)
        if(!visits)out.set(key,[[at,same]])
        else{
          const near=visits.find(([s])=>Math.abs(s-at)<6)
          if(near){near[0]=at;near[1]=same}
          else visits.push([at,same])
        }
      }
    }
    return out
  }
  /** Moves a lane that scrapes the track of the other direction towards the track it shares,
   *  or a little to the right if it shares none. Tells whether it did. */
  settle(line:Path){
    const n=line.x.length,step=line.length/(n-1),need=reach+.15,by=new Float64Array(n),nx=new Float64Array(n),nz=new Float64Array(n)
    let any=false
    for(let i=0;i<n;i++){
      const a=Math.max(0,i-1),b=Math.min(n-1,i+1),x=line.x[i],z=line.z[i],d=Math.hypot(line.x[b]-line.x[a],line.z[b]-line.z[a])||1,tx=(line.x[b]-line.x[a])/d,tz=(line.z[b]-line.z[a])/d
      nx[i]=-tz;nz[i]=tx
      let own:number|undefined,other:number|undefined       // metres to the right of the lane
      for(let p=-1;p<2;p++)for(let q=-1;q<2;q++)for(let row=this.cells.row(bin(x+p*need,z+q*need)),m=this.cells.from(row),end=this.cells.to(row);m<end;m++){
        const at=this.cells.list[m],t=this.tracks[Math.floor(at/POINTS)],k=at%POINTS
        if(outside(t,k,x,z,need+.01))continue
        const dx=t.x[k]-t.x[k-1],dz=t.z[k]-t.z[k-1],along=(dx*tx+dz*tz)/(Math.hypot(dx,dz)||1),u=Math.max(0,Math.min(1,((x-t.x[k-1])*dx+(z-t.z[k-1])*dz)/(dx*dx+dz*dz||1)))
        const ox=t.x[k-1]+dx*u-x,oz=t.z[k-1]+dz*u-z,side=ox*-tz+oz*tx
        if(Math.abs(along)<.9||Math.hypot(ox,oz)>need||Math.abs(t.y[k-1]+(t.y[k]-t.y[k-1])*u-line.y[i])>3)continue
        if(along>0){if(own===undefined||Math.abs(side)<Math.abs(own))own=side}
        else{
          const near=Math.sign(side)*Math.max(.01,Math.abs(side)-wider(t,k))
          if(other===undefined||Math.abs(near)<Math.abs(other))other=near
        }
      }
      if(own===undefined&&other!==undefined&&other<0&&need+other<1.5){by[i]=Math.min(.9,need+other);any=true}
      if(own===undefined||other===undefined||own*other>=0)continue
      by[i]=Math.sign(own)*Math.min(Math.abs(own),need-Math.abs(other));any=true
    }
    if(!any)return false
    // A metre to the side takes some twelve metres.
    const ease=(i:number,j:number)=>{if(Math.abs(by[j])-step*.08>Math.abs(by[i]))by[i]=Math.sign(by[j])*(Math.abs(by[j])-step*.08)}
    for(let i=1;i<n;i++)ease(i,i-1)
    for(let i=n-2;i>=0;i--)ease(i,i+1)
    line.length=0
    for(let i=0;i<n;i++){
      line.x[i]+=nx[i]*by[i];line.z[i]+=nz[i]*by[i]
      if(i)line.length+=Math.hypot(line.x[i]-line.x[i-1],line.z[i]-line.z[i-1])
    }
    return true
  }
  /** The same as zones for the ends of a bus, along a lane, a turn and the next lane. Counts from the start of the turn. */
  swings(before:Path|undefined,turn:Path,after:Path|undefined):Zone[]{
    const x:number[]=[],y:number[]=[],z:number[]=[],s:number[]=[]
    for(const [line,at] of [[before,-(before?.length??0)],[turn,0],[after,turn.length]] as const){
      if(!line)continue
      const n=line.x.length-1
      for(let i=0;i<=n;i++){
        const u=at+i*line.length/n
        if(u<-20||u>turn.length+20||s.length&&u<=s[s.length-1])continue
        x.push(line.x[i]);y.push(line.y[i]);z.push(line.z[i]);s.push(u)
      }
    }
    if(s.length<2)return []
    // As close as trams dare to pass. In a bend their sections cut the corner.
    const h=6,w=1.28+1.35+.3,base=.62*h,zones:Zone[]=[]
    const f:number[]=[],r:number[]=[],found=new Map<string,[number,number,boolean]>()
    // Both ends only move forwards, so each looks on from where it was.
    const pick=(u:number,j:number,out:number[])=>{
      while(j<s.length-1&&s[j]<u)j++
      const t=(u-s[j-1])/(s[j]-s[j-1])
      out[0]=x[j-1]+(x[j]-x[j-1])*t
      out[1]=y[j-1]+(y[j]-y[j-1])*t
      out[2]=z[j-1]+(z[j]-z[j-1])*t
      return j
    }
    let ahead=1,behind=1
    let open:Zone|undefined
    for(let u=before?-h:0;u<=turn.length+(after?h:0);u++){
      ahead=pick(u+base,ahead,f);behind=pick(u-base,behind,r)
      if(found.size)found.clear()
      const d=Math.hypot(f[0]-r[0],f[2]-r[2])||1,tx=(f[0]-r[0])/d,tz=(f[2]-r[2])/d
      const cx=(f[0]+r[0])/2,cy=(f[1]+r[1])/2,cz=(f[2]+r[2])/2
      // The 18 m search fits within two cells on each axis. Visit each cell once, in order.
      const right=Math.floor((cx+9)/cell),bottom=Math.floor((cz+9)/cell)
      for(let i=Math.floor((cx-9)/cell);i<=right;i++)for(let j=Math.floor((cz-9)/cell);j<=bottom;j++)for(let row=this.cells.row(i+65536*j),m=this.cells.from(row),end=this.cells.to(row);m<end;m++){
        const id=this.cells.list[m],t=this.tracks[Math.floor(id/POINTS)],k=id%POINTS
        // Even the widest corner is within 8 m. A folded path can have no direction at all.
        if((tx||tz)&&outside(t,k,cx,cz,8))continue
        const n=Math.ceil(t.s[k]-t.s[k-1])||1
        let wide=w+widest,known=false
        for(let q=0;q<=n;q++){
          const a=q/n,dx=t.x[k-1]+(t.x[k]-t.x[k-1])*a-cx,dz=t.z[k-1]+(t.z[k]-t.z[k-1])*a-cz
          const aside=Math.abs(dx*tz-dz*tx)
          if(Math.abs(dx*tx+dz*tz)>h+.35||aside>wide||Math.abs(t.y[k-1]+(t.y[k]-t.y[k-1])*a-cy)>3)continue
          // How far the track bends takes long to tell and matters to few points.
          if(!known){
            wide=w+wider(t,k);known=true
            if(aside>wide)continue
          }
          const at=t.s[k-1]+(t.s[k]-t.s[k-1])*a,was=found.get(t.key)
          const same=(t.x[k]-t.x[k-1])*tx+(t.z[k]-t.z[k-1])*tz>.8*(t.s[k]-t.s[k-1])
          if(was){was[0]=Math.min(was[0],at);was[1]=Math.max(was[1],at);was[2]&&=same}
          else found.set(t.key,[at,at,same])
        }
      }
      if(!found.size){open=undefined;continue}
      if(!open)zones.push(open={id:++last,from:u-1+h,to:0,hits:[],along:false})
      open.to=u+1-h
      for(const [key,[from,to,same]] of found){
        const hit=open.hits.find(h=>h.key===key&&to>h.from-6&&from<h.to+6)
        if(hit){hit.from=Math.min(hit.from,from);hit.to=Math.max(hit.to,to);hit.same&&=same;hit.out=u+1-h}
        else open.hits.push({key,from,to,same,in:u-1+h,out:u+1-h})
      }
    }
    return shared(zones)
  }
  zones(line:Path):Zone[]{
    const n=line.x.length-1,m=Math.max(1,Math.ceil(line.length)),zones:Zone[]=[]
    let open:Zone|undefined
    for(let k=0;k<=m;k++){
      const f=k*n/m,j=Math.min(n-1,Math.floor(f)),t=f-j,mix=(a:readonly number[])=>a[j]+(a[j+1]-a[j])*t
      const found=this.at(mix(line.x),mix(line.y),mix(line.z),line.x[j+1]-line.x[j],line.z[j+1]-line.z[j],new Map(),reach+Math.min(.9,3.6*bend(line,j))),s=k*line.length/m
      if(!found.size){open=undefined;continue}
      if(!open)zones.push(open={id:++last,from:s,to:s,hits:[],along:false})
      open.to=s
      for(const [key,visits] of found)for(const [at,same] of visits){
        const hit=open.hits.find(h=>h.key===key&&at>h.from-6&&at<h.to+6)
        if(hit){hit.from=Math.min(hit.from,at);hit.to=Math.max(hit.to,at);hit.same&&=same;hit.out=s}
        else open.hits.push({key,from:at,to:at,same,in:s,out:s})
      }
    }
    return shared(zones)
  }
}
// How sharply a line bends, as one over its radius. The nose of a car swings out there.
function bend({x,z}:Path,j:number){
  const a=Math.max(0,j-1),b=Math.min(x.length-1,j+2),ux=x[j]-x[a],uz=z[j]-z[a],vx=x[b]-x[j],vz=z[b]-z[j],d=Math.hypot(ux,uz)+Math.hypot(vx,vz)
  return j===a||!d?0:Math.abs(Math.atan2(ux*vz-uz*vx,ux*vx+uz*vz))*2/d
}
// How much further to the side a tram reaches where its track bends.
// A section spans the bend even when the segment starts on the straight.
const widest=.7
const wider=(t:Track,k:number)=>Math.min(widest,12.5*Math.max(curve(t,k),curve(t,k+1)))
// The same for a track around one of its points, over some twelve metres.
function curve({x,z}:Track,k:number){
  const a=Math.max(0,k-2),b=Math.min(x.length-1,k+1),m=k-1,ux=x[m]-x[a],uz=z[m]-z[a],vx=x[b]-x[m],vz=z[b]-z[m],d=Math.hypot(ux,uz)+Math.hypot(vx,vz)
  return m<=a||m>=b?0:Math.abs(Math.atan2(ux*vz-uz*vx,ux*vx+uz*vz))*2/(d||1)
}
// A lane along one track can lie on the track of the other direction too. That part is a crossing of its own.
const shared=(zones:Zone[])=>zones.flatMap(z=>{
  if(!z.hits.some(h=>h.same&&h.to-h.from>15))return [z]
  const rows:Zone[]=[{...z,along:true,hits:z.hits.filter(h=>h.same)}]
  for(const h of z.hits.filter(h=>!h.same).sort((a,b)=>a.in-b.in)){
    const row=rows[rows.length-1]
    if(!row.along&&h.in<=row.to+1){row.hits.push(h);row.to=Math.max(row.to,h.out)}
    else rows.push({id:++last,from:h.in,to:h.out,hits:[h],along:false})
  }
  return rows
}).sort((a,b)=>a.from-b.from||Number(b.along)-Number(a.along))
/** A car already sharing a lane may start there. A car approaching the
 * merge needs the same stopping distance as at a crossing. */
export function canStart(zones:readonly Zone[],s:number,half:number,speed:number){
  const front=s+half
  return !zones.some(z=>(!z.along||z.from>front-1)&&z.to>s-half&&z.from<front+speed*speed/3+2)
}
/** The least time until a tram can be at a place this far ahead of its nose. */
export function arrival(d:number,v:number,limit:number,doors=false){
  const top=Math.max(v,limit),pull=1.3,run=(top*top-v*v)/2/pull
  return (doors?3:0)+(d<run?(Math.sqrt(v*v+2*pull*d)-v)/pull:(top-v)/pull+(d-run)/top)
}
/** The same for a place on its track. A tram that stops on the way there opens its doors first. */
export function reaches({s,speed,top,half,doors,halt,depart=0}:TrackTram,at:number){
  if(halt===undefined||halt+half>at||halt<s+.5&&!(halt===s&&speed===0))return arrival(Math.max(0,at-s-half),speed,top,doors)
  // A late tram can shorten its stop, but cannot leave ahead of its timetable.
  const ready=halt===s?(doors?3:0):arrival(halt-s,speed,top)+6
  return Math.max(ready,depart)+arrival(at-halt-half,0,top)
}
/** Where a following tram can wait for a driver already on its track to turn off.
 * A moving tram needs braking room. One already stopped short of the turn stays put. */
export function holdBehind(hit:Hit,trams:readonly TrackTram[]){
  const line=hit.from-1.5
  let at=line
  for(const tram of trams){
    if(tram.key!==hit.key||tram.s-tram.half>hit.to+1.5)continue
    const front=tram.s+tram.half
    if(line-front>tram.speed*tram.speed/1.6+.5)continue
    if(tram.speed>0||front>=hit.from)return undefined
    at=Math.max(at,front)
  }
  return at
}
/** Whether no tram can be at a stretch of its track within so many seconds, nor is on it now. With follow, a tram that is past the start may still be on it.
 * A tram behind somebody who stays where they are does not come either. */
export function clears(h:Hit,trams:readonly TrackTram[],seconds:number,follow=false,stays:(by:number)=>boolean=()=>false){
  return trams.every(t=>{
    if(h.key!==t.key||t.s-t.half>(follow?h.from+.5:h.to)+1.5)return true
    return h.from-1.5>t.s+t.half&&(reaches(t,h.from-1.5)>seconds||t.stop!==undefined&&h.from>t.stop[0]&&stays(t.stop[1]))
  })
}
/** Tells where the trams pass on tracks that a kerb keeps apart from the road, from the rows of a city. */
export function kerbed(rows:unknown){
  const near=1.8,size=8,squares=new Map<number,number[]>(),square=(x:number,z:number)=>Math.floor(x/size)+65536*Math.floor(z/size)
  if(list(rows))for(const row of rows){
    if(!list(row)||!row.every(finite))throw Error('Invalid row of a track with a kerb')
    let x=row[0]/10,z=row[1]/10
    for(let i=2;i<row.length;i+=2){
      const u=x+row[i]/10,v=z+row[i+1]/10,n=Math.ceil(Math.hypot(u-x,v-z)/2)
      let last=NaN
      for(let k=0;k<=n;k++)for(const a of [-near,near])for(const b of [-near,near]){
        const at=square(x+(u-x)*k/n+a,z+(v-z)*k/n+b)
        if(at===last)continue
        last=at
        const parts=squares.get(at)
        if(!parts)squares.set(at,[x,z,u,v])
        else if(parts[parts.length-4]!==x||parts[parts.length-3]!==z||parts[parts.length-2]!==u||parts[parts.length-1]!==v)parts.push(x,z,u,v)
      }
      x=u;z=v
    }
  }
  return (x:number,z:number)=>{
    const parts=squares.get(square(x,z))
    if(parts)for(let i=0;i<parts.length;i+=4){
      const a=parts[i],b=parts[i+1],dx=parts[i+2]-a,dz=parts[i+3]-b,t=Math.max(0,Math.min(1,((x-a)*dx+(z-b)*dz)/(dx*dx+dz*dz||1)))
      if((a+dx*t-x)**2+(b+dz*t-z)**2<near*near)return true
    }
    return false
  }
}

// How far down a lane the first tram on it stands with its rear, or will at its next stop.
export function rears(zones:readonly Zone[],trams:readonly TrackTram[],past=-Infinity){
  let least=Infinity
  for(const z of zones)if(z.along)for(const h of z.hits)for(const t of trams)if(t.key===h.key&&t.s+t.half>h.from){
    const rear=(t.doors||t.speed<3||t.halt===undefined?t.s:t.halt)-t.half
    if(rear<h.to&&h.in+t.s-h.from>past)least=Math.min(least,h.in+rear-h.from)
  }
  return least
}
