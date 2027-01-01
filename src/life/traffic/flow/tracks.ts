import type {Line} from './lanes.js'
import {finite,list} from '../../../core/rc.js'
import {Cells,type Sealed} from '../../../core/cells.js'

/** One direction of a tram line at street level, with points a few metres apart. */
export interface Track {key:string;x:ArrayLike<number>;y:ArrayLike<number>;z:ArrayLike<number>;s:ArrayLike<number>}
/** A tram on a track, by the middle of its body, with the most it may drive from here on. */
export interface TrackTram {key:string;s:number;speed:number;top:number;half:number;doors?:boolean
  halt?:number                                    // where it stops next, if it is sure to
  depart?:number                                  // seconds until the scheduled departure at halt
  pace?:(from:number,to:number)=>number            // the least seconds that the track itself allows between two places
  queuedBehind?:number                           // stopped against this vehicle in the road clearance check
  stop?:readonly [at:number,by:number]            // where somebody stands in front of it, and who
}
/** A stretch of a track that a car on a lane would be in the way of, where on the lane that is, and whether both go the same way. */
export interface Hit {key:string;from:number;to:number;same:boolean;in:number;out:number}
/** The part of a lane or turn that lies on tracks, by the front of a car. */
export interface Zone {id:number;from:number;to:number;hits:Hit[];along:boolean}     // along: cars share the track with the trams

const reach=1.35+.95+.3      // half a tram, half a car and some room
const cell=24
const bin=(x:number,z:number)=>Math.floor(x/cell)+65536*Math.floor(z/cell)
const district=(x:number,z:number)=>Math.floor(x/300)+65536*Math.floor(z/300)
let last=0
type Path=Pick<Line,'x'|'y'|'z'|'length'>
type AtHits=[string,number,boolean][]
/** Finds where lanes and tracks lie on each other. */
export class Tracks {
  /** Segment indices in each cell, indexing the precomputed flat arrays below. */
  private readonly cells:Sealed
  private readonly districts=new Set<number>()
  private readonly keys:readonly string[]
  private readonly tIdx:Int32Array
  private readonly subN:Int32Array
  private readonly x0:Float64Array
  private readonly z0:Float64Array
  private readonly dx:Float64Array
  private readonly dz:Float64Array
  private readonly d2:Float64Array
  private readonly len:Float64Array
  private readonly y0:Float64Array
  private readonly dy:Float64Array
  private readonly s0:Float64Array
  private readonly ds:Float64Array
  private readonly minX:Float64Array
  private readonly maxX:Float64Array
  private readonly minZ:Float64Array
  private readonly maxZ:Float64Array
  private readonly minY:Float64Array
  private readonly maxY:Float64Array
  private readonly wide:Float64Array
  private readonly gMinX:number
  private readonly gMaxX:number
  private readonly gMinZ:number
  private readonly gMaxZ:number
  private readonly atOut=new Map<string,[number,boolean][]>()
  private readonly atCells=new Map<number,AtHits>()
  private readonly atSingle:AtHits=[]
  private readonly swingFound=new Map<string,[number,number,boolean]>()
  /** Side streets that can feed the neighbourhood of a tram line. */
  nearby(x:number,z:number){
    const at=district(x,z)
    for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)if(this.districts.has(at+i+65536*j))return true
    return false
  }
  /** Whether a tram drives along most of a street, on it or within some metres, as across a platform. */
  beside(path:{x:ArrayLike<number>;z:ArrayLike<number>},first:number,count:number,far=15){
    let near=0
    for(let p=first;p<=first+count;p++)if(this.within(path.x[p],path.z[p],far))near++
    return near*2>count
  }
  private within(x:number,z:number,far:number){
    if(!this.hasCells(x,x,z,z,far))return false
    const {cells,x0,z0,dx,dz,d2}=this
    for(let i=Math.floor((x-far)/cell);i<=Math.floor((x+far)/cell);i++)for(let j=Math.floor((z-far)/cell);j<=Math.floor((z+far)/cell);j++){
      const row=cells.row(i+65536*j)
      if(row>=0)for(let n=cells.from(row),end=cells.to(row);n<end;n++){
        const seg=cells.list[n],u=Math.max(0,Math.min(1,((x-x0[seg])*dx[seg]+(z-z0[seg])*dz[seg])/d2[seg]))
        if((x0[seg]+dx[seg]*u-x)**2+(z0[seg]+dz[seg]*u-z)**2<far*far)return true
      }
    }
    return false
  }
  constructor(tracks:readonly Track[]){
    const cells=new Cells
    this.keys=tracks.map(t=>t.key)
    let total=0
    for(const t of tracks)total+=Math.max(0,t.x.length-1)
    const tIdx=this.tIdx=new Int32Array(total),subN=this.subN=new Int32Array(total)
    const x0=this.x0=new Float64Array(total),z0=this.z0=new Float64Array(total)
    const dx=this.dx=new Float64Array(total),dz=this.dz=new Float64Array(total)
    const d2=this.d2=new Float64Array(total),len=this.len=new Float64Array(total)
    const y0=this.y0=new Float64Array(total),dy=this.dy=new Float64Array(total)
    const s0=this.s0=new Float64Array(total),ds=this.ds=new Float64Array(total)
    const minX=this.minX=new Float64Array(total),maxX=this.maxX=new Float64Array(total)
    const minZ=this.minZ=new Float64Array(total),maxZ=this.maxZ=new Float64Array(total)
    const minY=this.minY=new Float64Array(total),maxY=this.maxY=new Float64Array(total)
    const wide=this.wide=new Float64Array(total)
    let gMinX=Infinity,gMaxX=-Infinity,gMinZ=Infinity,gMaxZ=-Infinity,seg=0
    const seen=new Set<number>()
    for(const [n,t] of tracks.entries())for(let i=1;i<t.x.length;i++,seg++){
      const ax=t.x[i-1],az=t.z[i-1],bx=t.x[i],bz=t.z[i],ay=t.y[i-1],by=t.y[i],as=t.s[i-1],bs=t.s[i]
      const sdx=bx-ax,sdz=bz-az,sd2=sdx*sdx+sdz*sdz||1,slen=Math.hypot(sdx,sdz),sds=bs-as
      tIdx[seg]=n;subN[seg]=Math.ceil(sds)||1
      x0[seg]=ax;z0[seg]=az;dx[seg]=sdx;dz[seg]=sdz;d2[seg]=sd2;len[seg]=slen
      y0[seg]=ay;dy[seg]=by-ay;s0[seg]=as;ds[seg]=sds
      const lx=ax<bx?ax:bx,hx=ax>bx?ax:bx,lz=az<bz?az:bz,hz=az>bz?az:bz
      minX[seg]=lx;maxX[seg]=hx;minZ[seg]=lz;maxZ[seg]=hz
      minY[seg]=ay<by?ay:by;maxY[seg]=ay>by?ay:by
      wide[seg]=swing(t,i)
      if(lx<gMinX)gMinX=lx;if(hx>gMaxX)gMaxX=hx
      if(lz<gMinZ)gMinZ=lz;if(hz>gMaxZ)gMaxZ=hz
      this.districts.add(district(bx,bz))
      const parts=Math.ceil(slen/cell)+1
      seen.clear()
      for(let k=0;k<=parts;k++)seen.add(bin(ax+sdx*k/parts,az+sdz*k/parts))
      for(const k of seen)cells.add(k,seg)
    }
    this.gMinX=gMinX;this.gMaxX=gMaxX;this.gMinZ=gMinZ;this.gMaxZ=gMaxZ
    this.cells=cells.seal()
  }
  private hasCells(minX:number,maxX:number,minZ:number,maxZ:number,pad:number){
    if(maxX+pad<this.gMinX||minX-pad>this.gMaxX||maxZ+pad<this.gMinZ||minZ-pad>this.gMaxZ)return false
    const x1=Math.floor((maxX+pad)/cell),z1=Math.floor((maxZ+pad)/cell)
    for(let i=Math.floor((minX-pad)/cell);i<=x1;i++)for(let j=Math.floor((minZ-pad)/cell);j<=z1;j++)
      if(this.cells.row(i+65536*j)>=0)return true
    return false
  }
  private scanCell(row:number,x:number,y:number,z:number,tx:number,tz:number,tlen:number,reach:number,r:number,hits:AtHits){
    const {list}=this.cells,{minX,maxX,minZ,maxZ,x0,z0,dx,dz,d2,len,y0,dy,s0,ds,wide,tIdx,keys}=this
    const rx0=x-r,rx1=x+r,rz0=z-r,rz1=z+r
    for(let n=this.cells.from(row),end=this.cells.to(row);n<end;n++){
      const seg=list[n]
      if(maxX[seg]<rx0||minX[seg]>rx1||maxZ[seg]<rz0||minZ[seg]>rz1)continue
      const ax=x0[seg],az=z0[seg],sdx=dx[seg],sdz=dz[seg]
      const u=Math.max(0,Math.min(1,((x-ax)*sdx+(z-az)*sdz)/d2[seg]))
      const far=Math.hypot(ax+sdx*u-x,az+sdz*u-z)-reach
      if(far<.7&&(far<0||far<wide[seg])&&!(Math.abs(y0[seg]+dy[seg]*u-y)>=3)){
        const at=s0[seg]+ds[seg]*u,same=sdx*tx+sdz*tz>.8*len[seg]*tlen
        hits.push([keys[tIdx[seg]],at,same])
      }
    }
  }
  private applyHits(hits:AtHits,out:Map<string,[number,boolean][]>){
    for(let h=0;h<hits.length;h++){
      const [key,at,same]=hits[h],visits=out.get(key)
      if(!visits)out.set(key,[[at,same]])
      else{
        const near=visits.find(([s])=>Math.abs(s-at)<6)
        if(near){near[0]=at;near[1]=same}
        else visits.push([at,same])
      }
    }
  }
  /** Where a point lies on tracks, as the metres along each of them. A road without a height so far counts as level with them. */
  private at(x:number,y:number,z:number,tx:number,tz:number,out:Map<string,[number,boolean][]>,reach:number){
    const r=reach+.7
    const ix0=Math.floor((x-r)/cell),ix1=Math.floor((x+r)/cell)
    const iz0=Math.floor((z-r)/cell),iz1=Math.floor((z+r)/cell)
    if(ix0===ix1&&iz0===iz1){
      const row=this.cells.row(ix0+65536*iz0)
      if(row<0)return out
      const hits=this.atSingle
      hits.length=0
      this.scanCell(row,x,y,z,tx,tz,Math.hypot(tx,tz),reach,r,hits)
      if(!hits.length)return out
      this.applyHits(hits,out)
      // Replaying a single hit (or distinct keys) 9 times is idempotent; only repeat when a key hit multiple times.
      if(hits.length>out.size)for(let rep=1;rep<9;rep++)this.applyHits(hits,out)
      return out
    }
    // Several of the nine samples usually fall in the same cell. Reuse the
    // projections, replaying them in the original order even on a loop.
    const cells=this.atCells,tlen=Math.hypot(tx,tz)
    cells.clear()
    for(let i=-1;i<2;i++)for(let j=-1;j<2;j++){
      const id=bin(x+i*r,z+j*r),row=this.cells.row(id)
      if(row<0)continue
      let hits=cells.get(id)
      if(!hits){
        hits=[]
        cells.set(id,hits)
        this.scanCell(row,x,y,z,tx,tz,tlen,reach,r,hits)
      }
      if(hits.length)this.applyHits(hits,out)
    }
    return out
  }
  /** Moves a lane that scrapes the track of the other direction towards the track it shares,
   *  or a little to the right if it shares none. Tells whether it did. */
  settle(line:Path){
    const n=line.x.length,need=reach+.15
    let pMinX=Infinity,pMaxX=-Infinity,pMinZ=Infinity,pMaxZ=-Infinity
    for(let i=0;i<n;i++){
      const lx=line.x[i],lz=line.z[i]
      if(lx<pMinX)pMinX=lx;if(lx>pMaxX)pMaxX=lx
      if(lz<pMinZ)pMinZ=lz;if(lz>pMaxZ)pMaxZ=lz
    }
    if(!this.hasCells(pMinX,pMaxX,pMinZ,pMaxZ,need))return false
    const step=line.length/(n-1),by=new Float64Array(n),nx=new Float64Array(n),nz=new Float64Array(n)
    const {list}=this.cells,{minX,maxX,minZ,maxZ,x0,z0,dx,dz,d2,len,y0,dy,wide}=this
    let any=false
    for(let i=0;i<n;i++){
      const a=Math.max(0,i-1),b=Math.min(n-1,i+1),x=line.x[i],z=line.z[i],d=Math.hypot(line.x[b]-line.x[a],line.z[b]-line.z[a])||1,tx=(line.x[b]-line.x[a])/d,tz=(line.z[b]-line.z[a])/d
      nx[i]=-tz;nz[i]=tx
      const r=need+.01,rx0=x-r,rx1=x+r,rz0=z-r,rz1=z+r
      const ix0=Math.floor((x-need)/cell),ix1=Math.floor((x+need)/cell)
      const iz0=Math.floor((z-need)/cell),iz1=Math.floor((z+need)/cell)
      let own:number|undefined,other:number|undefined       // metres to the right of the lane
      for(let ci=ix0;ci<=ix1;ci++)for(let cj=iz0;cj<=iz1;cj++)for(let row=this.cells.row(ci+65536*cj),m=this.cells.from(row),end=this.cells.to(row);m<end;m++){
        const seg=list[m]
        if(maxX[seg]<rx0||minX[seg]>rx1||maxZ[seg]<rz0||minZ[seg]>rz1)continue
        const sdx=dx[seg],sdz=dz[seg],along=(sdx*tx+sdz*tz)/(len[seg]||1)
        if(Math.abs(along)<.9)continue
        const ax=x0[seg],az=z0[seg],u=Math.max(0,Math.min(1,((x-ax)*sdx+(z-az)*sdz)/d2[seg]))
        const ox=ax+sdx*u-x,oz=az+sdz*u-z
        if(Math.hypot(ox,oz)>need||Math.abs(y0[seg]+dy[seg]*u-line.y[i])>3)continue
        const side=ox*-tz+oz*tx
        if(along>0){if(own===undefined||Math.abs(side)<Math.abs(own))own=side}
        else{
          const near=Math.sign(side)*Math.max(.01,Math.abs(side)-wide[seg])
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
    let pMinX=Infinity,pMaxX=-Infinity,pMinZ=Infinity,pMaxZ=-Infinity
    for(const [line,at] of [[before,-(before?.length??0)],[turn,0],[after,turn.length]] as const){
      if(!line)continue
      const n=line.x.length-1
      for(let i=0;i<=n;i++){
        const u=at+i*line.length/n
        if(u<-20||u>turn.length+20||s.length&&u<=s[s.length-1])continue
        const lx=line.x[i],lz=line.z[i]
        if(lx<pMinX)pMinX=lx;if(lx>pMaxX)pMaxX=lx
        if(lz<pMinZ)pMinZ=lz;if(lz>pMaxZ)pMaxZ=lz
        x.push(lx);y.push(line.y[i]);z.push(lz);s.push(u)
      }
    }
    if(s.length<2||!this.hasCells(pMinX,pMaxX,pMinZ,pMaxZ,9))return []
    // As close as trams dare to pass. In a bend their sections cut the corner.
    const h=6,w=1.28+1.35+.3,base=.62*h,zones:Zone[]=[],maxAlong=h+.35+1e-6
    const f:number[]=[0,0,0],r:number[]=[0,0,0],found=this.swingFound
    const {list}=this.cells,{minX,maxX,minZ,maxZ,minY,maxY,x0,z0,dx,dz,y0,dy,s0,ds,subN,wide,tIdx,keys}=this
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
      const hasDir=!!(tx||tz),rx0=cx-8,rx1=cx+8,rz0=cz-8,rz1=cz+8,ry0=cy-3,ry1=cy+3
      // The 18 m search fits within two cells on each axis. Visit each cell once, in order.
      const right=Math.floor((cx+9)/cell),bottom=Math.floor((cz+9)/cell)
      for(let i=Math.floor((cx-9)/cell);i<=right;i++)for(let j=Math.floor((cz-9)/cell);j<=bottom;j++)for(let row=this.cells.row(i+65536*j),m=this.cells.from(row),end=this.cells.to(row);m<end;m++){
        const seg=list[m]
        // Even the widest corner is within 8 m. A folded path can have no direction at all.
        if(hasDir&&(maxX[seg]<rx0||minX[seg]>rx1||maxZ[seg]<rz0||minZ[seg]>rz1))continue
        if(maxY[seg]<ry0||minY[seg]>ry1)continue
        const ax=x0[seg],az=z0[seg],sdx=dx[seg],sdz=dz[seg],segWide=w+wide[seg]
        if(hasDir){
          const ox0=ax-cx,oz0=az-cz,ox1=ox0+sdx,oz1=oz0+sdz
          const al0=ox0*tx+oz0*tz,al1=ox1*tx+oz1*tz
          if(al0>maxAlong&&al1>maxAlong||al0<-maxAlong&&al1<-maxAlong)continue
          const maxSide=segWide+1e-6,as0=ox0*tz-oz0*tx,as1=ox1*tz-oz1*tx
          if(as0>maxSide&&as1>maxSide||as0<-maxSide&&as1<-maxSide)continue
        }
        const n=subN[seg],ay=y0[seg],sdy=dy[seg],as=s0[seg],sds=ds[seg],key=keys[tIdx[seg]]
        let sameKnown=false,same=false
        for(let q=0;q<=n;q++){
          const a=q/n,pdx=ax+sdx*a-cx,pdz=az+sdz*a-cz
          const aside=Math.abs(pdx*tz-pdz*tx)
          if(Math.abs(pdx*tx+pdz*tz)>h+.35||aside>segWide||Math.abs(ay+sdy*a-cy)>3)continue
          if(!sameKnown){same=sdx*tx+sdz*tz>.8*sds;sameKnown=true}
          const at=as+sds*a,was=found.get(key)
          if(was){was[0]=Math.min(was[0],at);was[1]=Math.max(was[1],at);was[2]&&=same}
          else found.set(key,[at,at,same])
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
    const n=line.x.length-1
    let pMinX=Infinity,pMaxX=-Infinity,pMinZ=Infinity,pMaxZ=-Infinity
    for(let i=0;i<=n;i++){
      const lx=line.x[i],lz=line.z[i]
      if(lx<pMinX)pMinX=lx;if(lx>pMaxX)pMaxX=lx
      if(lz<pMinZ)pMinZ=lz;if(lz>pMaxZ)pMaxZ=lz
    }
    if(!this.hasCells(pMinX,pMaxX,pMinZ,pMaxZ,reach+.9+.7))return []
    const m=Math.max(1,Math.ceil(line.length)),zones:Zone[]=[],out=this.atOut
    let open:Zone|undefined,prevJ=-1,curReach=reach
    for(let k=0;k<=m;k++){
      const f=k*n/m,j=Math.min(n-1,Math.floor(f)),t=f-j
      if(j!==prevJ){prevJ=j;curReach=reach+Math.min(.9,3.6*bend(line,j))}
      if(out.size)out.clear()
      const found=this.at(line.x[j]+(line.x[j+1]-line.x[j])*t,line.y[j]+(line.y[j+1]-line.y[j])*t,line.z[j]+(line.z[j+1]-line.z[j])*t,line.x[j+1]-line.x[j],line.z[j+1]-line.z[j],out,curReach),s=k*line.length/m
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
// A nose still swings out, and a tail already does, while the middle of the tram is in the bend.
const overhang=12
function swing(t:Track,i:number){
  let most=wider(t,i)
  for(let k=i-1;k>0&&most<widest&&t.s[i-1]-t.s[k]<overhang;k--)most=Math.max(most,wider(t,k))
  for(let k=i+1;k<t.x.length&&most<widest&&t.s[k-1]-t.s[i]<overhang;k++)most=Math.max(most,wider(t,k))
  return most
}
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
export function reaches({s,speed,top,half,doors,halt,depart=0,pace}:TrackTram,at:number){
  const run=(from:number,to:number,v:number,open=false)=>Math.max(arrival(Math.max(0,to-from),v,top,open),pace&&to>from?pace(from,to):0)
  if(halt===undefined||halt+half>at||halt<s+.5&&!(halt===s&&speed===0))return run(s,at-half,speed,doors)
  // A late tram can shorten its stop, but cannot leave ahead of its timetable.
  const ready=halt===s?(doors?3:0):run(s,halt,speed)+6
  return Math.max(ready,depart)+run(halt,at-half,0)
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
  const near=1.8,near2=near*near,size=8,squares=new Map<number,number[]>(),square=(x:number,z:number)=>Math.floor(x/size)+65536*Math.floor(z/size)
  let minX=Infinity,maxX=-Infinity,minZ=Infinity,maxZ=-Infinity
  if(list(rows))for(const row of rows){
    if(!list(row)||!row.every(finite))throw Error('Invalid row of a track with a kerb')
    let x=row[0]/10,z=row[1]/10
    for(let i=2;i<row.length;i+=2){
      const u=x+row[i]/10,v=z+row[i+1]/10,n=Math.ceil(Math.hypot(u-x,v-z)/2)
      if(x<minX)minX=x;if(x>maxX)maxX=x;if(u<minX)minX=u;if(u>maxX)maxX=u
      if(z<minZ)minZ=z;if(z>maxZ)maxZ=z;if(v<minZ)minZ=v;if(v>maxZ)maxZ=v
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
  if(!squares.size)return (_x:number,_z:number)=>false
  minX-=near;maxX+=near;minZ-=near;maxZ+=near
  const packed=new Map<number,Float64Array>()
  for(const [at,parts] of squares){
    const count=parts.length/4,out=new Float64Array(count*5)
    for(let i=0,o=0;i<parts.length;i+=4,o+=5){
      const a=parts[i],b=parts[i+1],dx=parts[i+2]-a,dz=parts[i+3]-b
      out[o]=a;out[o+1]=b;out[o+2]=dx;out[o+3]=dz;out[o+4]=dx*dx+dz*dz||1
    }
    packed.set(at,out)
  }
  let lastKey=NaN,lastParts:Float64Array|undefined
  return (x:number,z:number)=>{
    if(x<minX||x>maxX||z<minZ||z>maxZ)return false
    const key=square(x,z)
    if(key!==lastKey){lastKey=key;lastParts=packed.get(key)}
    const parts=lastParts
    if(parts)for(let i=0;i<parts.length;i+=5){
      const a=parts[i],b=parts[i+1],dx=parts[i+2],dz=parts[i+3]
      const t=Math.max(0,Math.min(1,((x-a)*dx+(z-b)*dz)/parts[i+4]))
      const ox=a+dx*t-x,oz=b+dz*t-z
      if(ox*ox+oz*oz<near2)return true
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
