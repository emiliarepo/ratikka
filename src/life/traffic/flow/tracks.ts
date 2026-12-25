import type {Line} from './lanes.js'

/** One direction of a tram line at street level, with points a few metres apart. */
export interface Track {key:string;x:ArrayLike<number>;y:ArrayLike<number>;z:ArrayLike<number>;s:ArrayLike<number>}
/** A tram on a track, by the middle of its body, with the most it may drive from here on. */
export interface TrackTram {key:string;s:number;speed:number;top:number;half:number;doors?:boolean;stop?:readonly [at:number,by:number]}     // stop: where somebody stands in front of it, and who
/** A stretch of a track that a car on a lane would be in the way of, where on the lane that is, and whether both go the same way. */
export interface Hit {key:string;from:number;to:number;same:boolean;in:number;out:number}
/** The part of a lane or turn that lies on tracks, by the front of a car. */
export interface Zone {id:number;from:number;to:number;hits:Hit[];along:boolean}     // along: cars share the track with the trams

const reach=1.35+.95+.3      // half a tram, half a car and some room
const cell=24
const bin=(x:number,z:number)=>Math.floor(x/cell)+65536*Math.floor(z/cell)
let last=0
type Path=Pick<Line,'x'|'y'|'z'|'length'>
/** Finds where lanes and tracks lie on each other. */
export class Tracks {
  private readonly cells=new Map<number,[track:Track,i:number][]>()
  constructor(tracks:readonly Track[]){
    for(const t of tracks)for(let i=1;i<t.x.length;i++){
      const n=Math.ceil(Math.hypot(t.x[i]-t.x[i-1],t.z[i]-t.z[i-1])/cell)+1,seen=new Set<number>()
      for(let k=0;k<=n;k++)seen.add(bin(t.x[i-1]+(t.x[i]-t.x[i-1])*k/n,t.z[i-1]+(t.z[i]-t.z[i-1])*k/n))
      for(const k of seen){
        const row=this.cells.get(k)
        if(row)row.push([t,i])
        else this.cells.set(k,[[t,i]])
      }
    }
  }
  /** Where a point lies on tracks, as the metres along each of them. */
  private at(x:number,y:number,z:number,tx:number,tz:number,out:Map<string,[number,boolean]>,reach:number){
    for(let i=-1;i<2;i++)for(let j=-1;j<2;j++)for(const [t,k] of this.cells.get(bin(x+i*reach,z+j*reach))??[]){
      const dx=t.x[k]-t.x[k-1],dz=t.z[k]-t.z[k-1],u=Math.max(0,Math.min(1,((x-t.x[k-1])*dx+(z-t.z[k-1])*dz)/(dx*dx+dz*dz||1)))
      if((t.x[k-1]+dx*u-x)**2+(t.z[k-1]+dz*u-z)**2<reach**2&&Math.abs(t.y[k-1]+(t.y[k]-t.y[k-1])*u-y)<3)out.set(t.key,[t.s[k-1]+(t.s[k]-t.s[k-1])*u,dx*tx+dz*tz>.8*Math.hypot(dx,dz)*Math.hypot(tx,tz)])
    }
    return out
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
    const h=6,w=1.28+1.35+.35,base=.62*h,zones:Zone[]=[]
    const pick=(u:number)=>{
      let j=1
      while(j<s.length-1&&s[j]<u)j++
      const t=(u-s[j-1])/(s[j]-s[j-1])
      return [x[j-1]+(x[j]-x[j-1])*t,y[j-1]+(y[j]-y[j-1])*t,z[j-1]+(z[j]-z[j-1])*t]
    }
    let open:Zone|undefined
    for(let u=before?-h:0;u<=turn.length+(after?h:0);u++){
      const f=pick(u+base),r=pick(u-base),d=Math.hypot(f[0]-r[0],f[2]-r[2])||1,tx=(f[0]-r[0])/d,tz=(f[2]-r[2])/d
      const cx=(f[0]+r[0])/2,cy=(f[1]+r[1])/2,cz=(f[2]+r[2])/2,found=new Map<string,[number,number,boolean]>(),seen=new Set<object>()
      for(let i=-1;i<2;i++)for(let j=-1;j<2;j++)for(const row of this.cells.get(bin(cx+9*i,cz+9*j))??[]){
        if(seen.has(row))continue
        seen.add(row)
        const [t,k]=row,n=Math.ceil(t.s[k]-t.s[k-1])||1
        for(let q=0;q<=n;q++){
          const a=q/n,dx=t.x[k-1]+(t.x[k]-t.x[k-1])*a-cx,dz=t.z[k-1]+(t.z[k]-t.z[k-1])*a-cz
          if(Math.abs(dx*tx+dz*tz)>h+.35||Math.abs(dx*tz-dz*tx)>w||Math.abs(t.y[k-1]+(t.y[k]-t.y[k-1])*a-cy)>3)continue
          const at=t.s[k-1]+(t.s[k]-t.s[k-1])*a,was=found.get(t.key)
          const same=(t.x[k]-t.x[k-1])*tx+(t.z[k]-t.z[k-1])*tz>.8*(t.s[k]-t.s[k-1])
          found.set(t.key,was?[Math.min(was[0],at),Math.max(was[1],at),was[2]&&same]:[at,at,same])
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
      for(const [key,[at,same]] of found){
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
const shared=(zones:Zone[])=>{
  for(const z of zones)z.along=z.hits.some(h=>h.same&&h.to-h.from>15)
  return zones
}
/** The least time until a tram can be at a place this far ahead of its nose. */
export function arrival(d:number,v:number,limit:number,doors=false){
  const top=Math.max(v,limit),pull=1.3,run=(top*top-v*v)/2/pull
  return (doors?3:0)+(d<run?(Math.sqrt(v*v+2*pull*d)-v)/pull:(top-v)/pull+(d-run)/top)
}
/** Whether no tram can be at a stretch of its track within so many seconds, nor is on it now. With follow, a tram that is past the start may still be on it.
 * A tram behind somebody who stays where they are does not come either. */
export function clears(h:Hit,trams:readonly TrackTram[],seconds:number,follow=false,stays:(by:number)=>boolean=()=>false){
  return trams.every(t=>{
    if(h.key!==t.key||t.s-t.half>(follow?h.from+.5:h.to)+1.5)return true
    const d=h.from-1.5-t.s-t.half
    return d>0&&(arrival(d,t.speed,t.top,t.doors)>seconds||t.stop!==undefined&&h.from>t.stop[0]&&stays(t.stop[1]))
  })
}
