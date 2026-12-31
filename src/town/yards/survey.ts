import {SIZE,localSurface,surfaceId,type Building,type Tile} from '../ground/spatial.js'
import {streetsOf} from '../streets/roads/record.js'
import {list,numbers} from '../../core/rc.js'
import {readEnclosures} from '../streets/fences/record.js'
import {gateways} from '../buildings/solid/gateways.js'

/** Grounds by the numbers of the compiler. */
export const LAWN:ReadonlySet<number>=new Set([0,1]),SOFT:ReadonlySet<number>=new Set([0,1,3,14,15]),HARD:ReadonlySet<number>=new Set([6,7,9,19]),
  WALK:ReadonlySet<number>=new Set([6,8,9,10,11,19,23,24]),ASPHALT=7,SAND=5
/** Tracks, setts, crossings, cycle ways and the asphalt of public footways. */
const PUBLIC:ReadonlySet<number>=new Set([8,12,13,16,17,18,20,22,23,24,25])
/** Squares of half a metre say what is taken. */
const FINE=2,WIDE=192*FINE,FAR=60
export type YardTile=Pick<Tile,'x'|'z'|'h'|'ground'|'blocked'|'dim'|'factor'|'shift'|'key'|'props'|'plants'|'flights'>&{buildings:readonly Building[];streets?:unknown;roads?:unknown;retaining?:unknown;barriers?:unknown;enclosures?:unknown;crosswalks?:unknown}
/** A box on the ground: its middle, the way it runs, and half its size along that way and across it. */
export interface Plot {x:number;z:number;tx:number;tz:number;long:number;wide:number}

/** The gateways through the houses of a tile, each with the straight way through it and five metres before its ends. */
export function passages(tile:Pick<YardTile,'x'|'z'|'buildings'>):Plot[]{
  return tile.buildings.flatMap(b=>typeof b.base==='number'&&b.tri?.length?gateways(b.tri,b.base).flatMap(({mouths,length})=>mouths.map(m=>{
    // Out of the house is towards (-dz, dx).
    const out=5,deep=Math.min(length,12),d=(out-deep)/2
    return {x:tile.x+96+m.x-m.dz*d,z:tile.z+96+m.z+m.dx*d,tx:-m.dz,tz:m.dx,long:(out+deep)/2,wide:m.width/2}
  })):[])
}

/** What the map says about the ground of a tile, and what already stands there. All places are in metres of the world. */
export class Survey {
  private taken=new Uint8Array(WIDE*WIDE)
  /** Metres to the nearest house, street and path, up to a point. */
  readonly house:Float32Array
  readonly lane:Float32Array
  readonly walk:Float32Array
  readonly drive:Float32Array
  /** On asphalt, metres to where it ends. */
  readonly depth:Float32Array
  /** Streets that carry more than the traffic of their own houses. */
  private readonly busy=new Uint8Array(SIZE*SIZE)
  /** Asphalt that is broad both ways, such as a car park without marked aisles. */
  readonly lots:readonly Lot[]
  private readonly fences:[x:number,z:number][]=[]
  /** The ground in the middle of every square metre. */
  private readonly ids=new Uint8Array(SIZE*SIZE)
  constructor(readonly tile:YardTile){
    const n=SIZE,lane=new Uint8Array(n*n),house=new Uint8Array(n*n),walk=new Uint8Array(n*n),other=new Uint8Array(n*n),drive=new Uint8Array(n*n)
    for(let k=0;k<n;k++)for(let i=0;i<n;i++){
      const c=i+193*k,e=k*n+i,id=this.ids[e]=surfaceId(tile,tile.x+i+.5,tile.z+k+.5)
      if(tile.blocked[c>>3]&(1<<(c&7)))house[e]=1
      if(PUBLIC.has(id))lane[e]=1
      if(WALK.has(id))walk[e]=1
      if(id===ASPHALT)drive[e]=1
      else other[e]=1
    }
    for(const s of streetsOf(tile.streets))if(s.rank)for(let t=0;t<=s.length;t+=.7){
      const p=s.at(t)
      for(let d=-p.left-.4;d<=p.right+.4;d+=.5){
        mark(lane,p.x+p.nx*d,p.z+p.nz*d)
        if(s.rank>3)mark(this.busy,p.x+p.nx*d,p.z+p.nz*d)
      }
    }
    // Inner lists of lanes have no width. Cars drive two metres to either side.
    if(list(tile.roads))for(const row of tile.roads)if(list(row)&&list(row[1]))for(const [i,p] of row[1].entries()){
      const q:unknown=row[1][i+1]
      if(!numbers(p)||!numbers(q))continue
      const m=Math.ceil(Math.hypot(q[0]-p[0],q[2]-p[2]))
      for(let j=0;j<=m;j++)for(let a=-2;a<=2;a++)for(let b=-2;b<=2;b++)mark(lane,p[0]+(q[0]-p[0])*j/(m||1)-tile.x+a,p[2]+(q[2]-p[2])*j/(m||1)-tile.z+b)
    }
    // Many streets are on no list. Asphalt that is wide and long is one, and what is broad both ways is a car park.
    const depth=this.depth=distances(other,n)
    this.lots=broad(depth,lane,n)
    const parked=new Uint8Array(n*n)
    for(const lot of this.lots)for(const c of lot.cells)parked[c]=1
    const reach=distances(parked,n),wide=new Uint8Array(n*n)
    for(let c=0;c<wide.length;c++)if(depth[c]>=3.2&&reach[c]>14)wide[c]=1
    const street=distances(wide,n)
    for(let c=0;c<lane.length;c++)if(drive[c]&&street[c]<5&&reach[c]>11)lane[c]=1
    this.lane=distances(lane,n);this.house=distances(house,n);this.walk=distances(walk,n);this.drive=distances(drive,n)
    function mark(map:Uint8Array,x:number,z:number){if(x>=0&&z>=0&&x<n&&z<n)map[Math.floor(z)*n+Math.floor(x)]=1}
    for(const [kind,x,,z,,size] of tile.props)this.disc(x,z,kind==='parked_car'?2.7:kind==='zebra'?size/2+2.5:kind==='seat'||kind==='rack'?1.4:.5)
    for(const [x,,z,height] of tile.plants)if(height>1)this.disc(x,z,.6)
    for(const way of passages(tile))this.stamp(way,.3)
    for(const f of tile.flights??[])this.disc(f.x,f.z,f.count*f.run+f.width/2+1.5)
    // Beside a fence of the map one can still walk, and its gates stay open.
    for(const {points} of readEnclosures(tile))points.slice(1).forEach(([c,d],i)=>{
      const [a,b]=points[i],m=Math.ceil(Math.hypot(c-a,d-b))
      for(let j=0;j<=m;j++){
        const x=a+(c-a)*j/(m||1),z=b+(d-b)*j/(m||1)
        this.disc(x,z,1)
        this.fences.push([x,z])
      }
    })
    if(list(tile.retaining))for(const row of tile.retaining)if(list(row)&&numbers(row[1]))for(let i=0;i+7<row[1].length;i+=4){
      const [x,z,,,u,v]=row[1].slice(i,i+6),m=Math.ceil(Math.hypot(u-x,v-z))
      for(let j=0;j<=m;j++)this.disc(x+(u-x)*j/(m||1),z+(v-z)*j/(m||1),1)
    }
  }
  inside(x:number,z:number,margin=1){return x>this.tile.x+margin&&z>this.tile.z+margin&&x<this.tile.x+SIZE-margin&&z<this.tile.z+SIZE-margin}
  ground(x:number,z:number){return surfaceId(this.tile,x,z)}
  /** The same to the nearest metre, for the many places that are only looked at. */
  about(x:number,z:number){
    const i=Math.floor(x-this.tile.x),k=Math.floor(z-this.tile.z)
    return i>=0&&k>=0&&i<SIZE&&k<SIZE?this.ids[k*SIZE+i]:255
  }
  height(x:number,z:number){return localSurface(this.tile,x,z).y}
  to(map:Float32Array,x:number,z:number){return this.inside(x,z,0)?map[Math.floor(z-this.tile.z)*SIZE+Math.floor(x-this.tile.x)]:0}
  disc(x:number,z:number,r:number){this.stamp({x,z,tx:1,tz:0,long:r,wide:r},0,r)}
  /** Nobody else may use this ground, with `margin` metres around it. */
  stamp({x,z,tx,tz,long,wide}:Plot,margin=.35,round=0){
    const a=(x-this.tile.x)*FINE,b=(z-this.tile.z)*FINE,l=(long+margin)*FINE,w=(wide+margin)*FINE,reach=Math.hypot(l,w)
    for(let k=Math.max(0,Math.floor(b-reach));k<=Math.min(WIDE-1,b+reach);k++)for(let i=Math.max(0,Math.floor(a-reach));i<=Math.min(WIDE-1,a+reach);i++){
      const u=i+.5-a,v=k+.5-b
      if(round?u*u+v*v<=(round*FINE)**2:Math.abs(u*tx+v*tz)<=l&&Math.abs(v*tx-u*tz)<=w)this.taken[k*WIDE+i]=1
    }
  }
  /** Whether a box stands free on such ground, nearly level, and far enough from walls for a door to open and a wheelchair to pass. */
  fits({x,z,tx,tz,long,wide}:Plot,on:ReadonlySet<number>,{wall=2.3,rise=.3,road=2.2}:{wall?:number;rise?:number;road?:number}={}){
    if(!this.free(x,z)||this.to(this.house,x,z)<wall||this.to(this.lane,x,z)<road||!on.has(this.ground(x,z)))return false
    let low=Infinity,high=-Infinity
    const n=Math.max(1,Math.ceil(long/.45)),m=Math.max(1,Math.ceil(wide/.45))
    for(let i=-n;i<=n;i++)for(let j=-m;j<=m;j++){
      const u=long*i/n,v=wide*j/m,X=x+tx*u-tz*v,Z=z+tz*u+tx*v
      if(!this.inside(X,Z))return false
      if(this.taken[Math.floor((Z-this.tile.z)*FINE)*WIDE+Math.floor((X-this.tile.x)*FINE)]||this.to(this.house,X,Z)<wall||this.to(this.lane,X,Z)<road||!on.has(this.ground(X,Z)))return false
    }
    for(const i of [-1,0,1])for(const j of [-1,1]){
      const y=this.height(x+tx*long*i-tz*wide*j,z+tz*long*i+tx*wide*j)
      low=Math.min(low,y);high=Math.max(high,y)
    }
    return high-low<=rise
  }
  /** Whether a car that stands here would leave a driveway in two parts, with somebody shut in behind it. */
  cuts({x,z,tx,tz,long,wide}:Plot){
    const R=10,W=2*R+1,seen=new Uint8Array(W*W)
    let parts=0
    const way=(i:number,k:number)=>{
      const u=i-R,v=k-R
      return !(Math.abs(u*tx+v*tz)<long+.9&&Math.abs(v*tx-u*tz)<wide+.9)&&this.inside(x+u,z+v,0)&&this.ground(x+u,z+v)===ASPHALT
    }
    for(let start=0;start<W*W;start++){
      if(seen[start]||!way(start%W,Math.floor(start/W)))continue
      const cells=[start]
      let out=false
      seen[start]=1
      for(const c of cells){
        const i=c%W,k=Math.floor(c/W)
        if(Math.max(Math.abs(i-R),Math.abs(k-R))>=R-1)out=true
        for(const [a,b] of [[i-1,k],[i+1,k],[i,k-1],[i,k+1]])if(a>=0&&b>=0&&a<W&&b<W&&!seen[a+W*b]&&way(a,b)){seen[a+W*b]=1;cells.push(a+W*b)}
      }
      if(out&&++parts>1)return true
    }
    return false
  }
  /** Whether three or more ways of asphalt meet here, so that a parked car would stand in the mouth of one. */
  meets(x:number,z:number){
    const n=24,out=Array.from({length:n},(_,i)=>this.reach(x,z,Math.cos(i/n*Math.PI*2),Math.sin(i/n*Math.PI*2),8)>=7.9)
    return out.filter((far,i)=>far&&!out[(i+n-1)%n]).length>2
  }
  /** Metres from a place to where the asphalt ends that way, to ten centimetres. */
  private reach(x:number,z:number,nx:number,nz:number,most:number){
    let d=0
    while(d<most&&this.ground(x+nx*d,z+nz*d)===ASPHALT)d+=.1
    return d
  }
  /** A place at the kerb of a quiet street for a car near this square, if two others can still meet beside it. */
  kerb(i:number,k:number):Plot|undefined{
    const n=SIZE,c=k*n+i
    if(i<8||k<8||i>n-9||k>n-9||this.busy[c]||this.depth[c]<1||this.depth[c]>1.5||this.lane[c]>0)return
    const gx=this.depth[c+2]-this.depth[c-2],gz=this.depth[c+2*n]-this.depth[c-2*n],l=Math.hypot(gx,gz)
    // Everybody parks on the same side.
    if(l<2||gx*.6+gz*.8<=0)return
    let nx=-gx/l,nz=-gz/l
    const x=this.tile.x+i+.5,z=this.tile.z+k+.5,span=2.6
    const a=this.reach(x-nz*span,z+nx*span,nx,nz,4),b=this.reach(x+nz*span,z-nx*span,nx,nz,4),turn=Math.atan2(b-a,2*span)
    if(a>3||b>3||Math.abs(turn)>.3)return
    ;[nx,nz]=[nx*Math.cos(turn)-nz*Math.sin(turn),nz*Math.cos(turn)+nx*Math.sin(turn)]
    const d=[-span,-1.3,0,1.3,span].map(s=>this.reach(x-nz*s,z+nx*s,nx,nz,4)),mid=d[2]
    if(d.some(v=>Math.abs(v-mid)>.4))return
    const wide=mid+this.reach(x,z,-nx,-nz,14)
    if(wide<7.9||wide>12)return
    // Not by a crossing, and where the kerb is one.
    for(const s of [-9,-6,-3,0,3,6,9])for(const o of [-1.6,1.5,4])if([18,17,255].includes(this.ground(x-nz*s-nx*o,z+nx*s-nz*o)))return
    const off=mid-1.12
    return {x:x+nx*off,z:z+nz*off,tx:-nz,tz:nx,long:2.43,wide:.95}
  }
  /** Whether a mapped fence or garden wall is so near that nobody would set up another. */
  fenced(x:number,z:number){return this.fences.some(([a,b])=>Math.abs(a-x)<3&&Math.abs(b-z)<3)}
  free(x:number,z:number){return this.inside(x,z,0)&&!this.taken[Math.floor((z-this.tile.z)*FINE)*WIDE+Math.floor((x-this.tile.x)*FINE)]}
  /** Whether one gets from a house to a place without crossing a public way, or a driveway unless it is `shared`. */
  same(x:number,z:number,u:number,v:number,shared:boolean){
    const n=Math.ceil(Math.hypot(u-x,v-z)/.8)
    for(let i=0;i<=n;i++){
      const X=x+(u-x)*i/n,Z=z+(v-z)*i/n
      if(this.to(this.lane,X,Z)<.6||!shared&&this.to(this.drive,X,Z)<.6)return false
    }
    return true
  }
}
/** A car park: the squares in its middle. */
export interface Lot {cells:number[];x:number;z:number}
function broad(depth:Float32Array,lane:Uint8Array,n:number):Lot[]{
  const seen=new Uint8Array(n*n),out:Lot[]=[]
  for(let c=0;c<depth.length;c++){
    if(depth[c]<7.2||lane[c]||seen[c])continue
    const cells=[c]
    seen[c]=1
    let l=n,r=0,t=n,b=0,sx=0,sz=0,most=0
    for(let q=0;q<cells.length;q++){
      const e=cells[q],i=e%n,k=(e-i)/n
      l=Math.min(l,i);r=Math.max(r,i);t=Math.min(t,k);b=Math.max(b,k);sx+=i;sz+=k;most=Math.max(most,depth[e])
      for(const [f,ok] of [[e-1,i>0],[e+1,i<n-1],[e-n,k>0],[e+n,k<n-1]] as const)if(ok&&!seen[f]&&depth[f]>=7.2&&!lane[f]){seen[f]=1;cells.push(f)}
    }
    // The middle of a wide street is a thin line, and so is that of a bridge.
    if(cells.length>=40&&cells.length>Math.hypot(r-l,b-t)*3.2)out.push({cells,x:sx/cells.length+.5,z:sz/cells.length+.5})
  }
  return out
}
/** Metres to the nearest marked square, by two sweeps over the map. */
function distances(marked:Uint8Array,n:number){
  const d=new Float32Array(n*n)
  for(let i=0;i<d.length;i++)d[i]=marked[i]?0:FAR
  const D=Math.SQRT2
  for(let k=0;k<n;k++)for(let i=0;i<n;i++){
    const c=k*n+i
    if(i)d[c]=Math.min(d[c],d[c-1]+1)
    if(k){d[c]=Math.min(d[c],d[c-n]+1,i?d[c-n-1]+D:FAR,i<n-1?d[c-n+1]+D:FAR)}
  }
  for(let k=n-1;k>=0;k--)for(let i=n-1;i>=0;i--){
    const c=k*n+i
    if(i<n-1)d[c]=Math.min(d[c],d[c+1]+1)
    if(k<n-1){d[c]=Math.min(d[c],d[c+n]+1,i<n-1?d[c+n+1]+D:FAR,i?d[c+n-1]+D:FAR)}
  }
  return d
}
