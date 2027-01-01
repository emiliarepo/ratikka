import {BufferAttribute,BufferGeometry,Color,InstancedMesh,Mesh,type Material,type Object3D} from 'three'
import {subtractVolume,type Boundary} from '../parts/access/shell-opening.js'
import {xyz,type LinePose} from '../../render/mesh.js'

type Point=readonly [number,number,number]
type Range=readonly [from:number,to:number]
/** A rectangle, along and across a pose, where the ground may give way to the station. */
export interface Cut {
  p:LinePose,s:Range,r:Range
  /** Ground above this height lies over a tunnel and stays. */
  below?:number
  /** Ground that dips under this height lies beneath a deck and stays. */
  above?:number
  /** Tracks run through here on a bed drawn elsewhere. Close the gaps at this height. */
  floor?:number
  /** A lined passage keeps adjacent retaining walls out even under intact ground. */
  lined?:boolean
}
export interface HeightTile {x:number,z:number,h:ArrayLike<number>}

export function cutAround(p:LinePose,r:number,s:number,w:number,l:number):Cut{
  return {p,s:[s-l/2,s+l/2],r:[r-w/2,r+w/2]}
}

/** Follow a section of track or paving, overlapping its neighbours at bends. */
export function cutAlong([x,y,z]:Point,b:Point,width:number,overlap:number):Cut{
  const dx=b[0]-x,dz=b[2]-z,length=Math.hypot(dx,dz)
  return {p:{x,y,z,tx:dx/length,tz:dz/length},s:[-overlap,length+overlap],r:[-width/2,width/2]}
}

const SIZE=192
// Coverage samples along each side of a cell.
const FINE=3
// Ground this close above a floor flickers through it.
const TOUCH=.04
/** A floor this much above the ground beside it still hides what is below. */
const STEEP=.1
// Stairs and posts leave smaller scraps than this many cells. The ground hides those.
const SCRAP=6
// A roof this far above a floor makes a passage that people can walk through.
const PASSAGE=1.9
// Faces this far outside a cut can still reach its outermost samples.
const MARGIN=2
const gravel=new Color(0x968c80),concrete=new Color(0xa39f97)
// A cut is fitted this many cells past the edge of a tile, more than the widest scrap.
const PAST=SCRAP+2

const s2=(p:LinePose,x:number,z:number)=>(x-p.x)*p.tx+(z-p.z)*p.tz
const r2=(p:LinePose,x:number,z:number)=>(z-p.z)*p.tx-(x-p.x)*p.tz

function bounds({p,s,r}:Cut){
  const corners=s.flatMap(u=>r.map(v=>xyz(p,v,0,u))),xs=corners.map(c=>c[0]),zs=corners.map(c=>c[2])
  return {x0:Math.min(...xs),x1:Math.max(...xs),z0:Math.min(...zs),z1:Math.max(...zs)}
}
export function reaches(cut:Cut,x:number,z:number,size:number){
  const b=bounds(cut)
  return b.x1>x&&b.x0<x+size&&b.z1>z&&b.z0<z+size
}

const n=(v:number)=>v.toFixed(4)
function code({p,s,r,below,above}:Cut,rows=0,cols=0,bits?:Uint32Array){
  const [x,,z]=xyz(p,r[0],0,s[0]),length=s[1]-s[0],width=r[1]-r[0]
  const mask=bits?`const uint gone[${bits.length}]=uint[${bits.length}](${[...bits].map(b=>b+'u').join()});
      int cell=int(q.x*${n(rows/length)})*${cols}+int(q.y*${n(cols/width)});
      if((gone[cell>>5]>>uint(cell&31)&1u)==1u)`:''
  const limit=(below===undefined?'':`if(worldPos.y<${n(below)})`)+(above===undefined?'':`if(worldPos.y>${n(above)})`)
  return `{vec2 d=worldPos.xz-vec2(${n(x)},${n(z)}),a=vec2(${p.tx.toFixed(7)},${p.tz.toFixed(7)});
    vec2 q=vec2(dot(d,a),dot(d,vec2(-a.y,a.x)));
    if(q.x>0.&&q.x<${n(length)}&&q.y>0.&&q.y<${n(width)}){${mask}${limit}discard;}}`
}
/** The whole rectangles, for distant ground with no detailed heights. */
export const plainCuts=(cuts:readonly Cut[],x?:number,z?:number,size=0)=>
  cuts.filter(cut=>x===undefined||z===undefined||reaches(cut,x,z,size)).map(cut=>code(cut)).join('')

/** A long job that pauses often, so that frames can be drawn in between. */
export type Work<T>=Generator<undefined,T,undefined>
export function finish<T>(work:Work<T>){
  for(;;){
    const step=work.next()
    if(step.done)return step.value
  }
}

/** Every face of a model that can cover the ground in one of these cuts. */
export function* levelFaces(root:Object3D,cuts:readonly Cut[]):Work<Float32Array>{
  const areas=cuts.map(bounds)
  let faces=new Float32Array(9*1024),n=0
  root.updateMatrixWorld(true)
  const parts:Object3D[]=[]
  root.traverse(o=>{parts.push(o)})
  for(const o of parts){
    if(!(o instanceof Mesh)||o instanceof InstancedMesh)continue
    const material:Material|Material[]=o.material
    if(!Array.isArray(material)&&material.transparent)continue
    const position:unknown=o.geometry.attributes.position,[a,b,c,,d,e,f,,g,h,k,,tx,ty,tz]=o.matrixWorld.elements
    if(!(position instanceof BufferAttribute)||position.normalized)continue
    const index:BufferAttribute|null=o.geometry.index,{array:p}=position,ix=index?.array
    const count=ix?.length??position.count
    for(let i=0;i<count;i+=3){
      if(i%1536===0)yield
      const u=3*(ix?ix[i]:i),v=3*(ix?ix[i+1]:i+1),w=3*(ix?ix[i+2]:i+2)
      const x0=a*p[u]+d*p[u+1]+g*p[u+2]+tx,x1=a*p[v]+d*p[v+1]+g*p[v+2]+tx,x2=a*p[w]+d*p[w+1]+g*p[w+2]+tx
      const z0=c*p[u]+f*p[u+1]+k*p[u+2]+tz,z1=c*p[v]+f*p[v+1]+k*p[v+2]+tz,z2=c*p[w]+f*p[w+1]+k*p[w+2]+tz
      if(Math.abs((x1-x0)*(z2-z0)-(z1-z0)*(x2-x0))<1e-4)continue
      const west=Math.min(x0,x1,x2)-MARGIN,east=Math.max(x0,x1,x2)+MARGIN
      const north=Math.min(z0,z1,z2)-MARGIN,south=Math.max(z0,z1,z2)+MARGIN
      let near=false
      for(const area of areas)if(west<area.x1&&east>area.x0&&north<area.z1&&south>area.z0){near=true;break}
      if(!near)continue
      if(n===faces.length){const more=new Float32Array(2*n);more.set(faces);faces=more}
      faces[n]=x0;faces[n+1]=b*p[u]+e*p[u+1]+h*p[u+2]+ty;faces[n+2]=z0
      faces[n+3]=x1;faces[n+4]=b*p[v]+e*p[v+1]+h*p[v+2]+ty;faces[n+5]=z1
      faces[n+6]=x2;faces[n+7]=b*p[w]+e*p[w+1]+h*p[w+2]+ty;faces[n+8]=z2
      n+=9
    }
  }
  return faces.slice(0,n)
}

/** Flat-shaded quads of gravel and concrete, written straight into the arrays the mesh draws. */
export class Sheet {
  private p=new Float32Array(12*256)
  private stone=new Uint8Array(256)
  count=0
  private readonly linings
  constructor(cuts:readonly Cut[]=[]){
    this.linings=cuts.map(c=>({...bounds(c),planes:lining(c)}))
  }
  quad(ax:number,ay:number,az:number,bx:number,by:number,bz:number,
    cx:number,cy:number,cz:number,dx:number,dy:number,dz:number,stone:boolean){
    let pieces:readonly (readonly Point[])[]|undefined
    for(const {x0,x1,z0,z1,planes} of this.linings){
      if(Math.max(ax,bx,cx,dx)<x0||Math.min(ax,bx,cx,dx)>x1||
        Math.max(az,bz,cz,dz)<z0||Math.min(az,bz,cz,dz)>z1)continue
      // The cap can slope differently on its two triangles. Keep its diagonal.
      pieces??=[[[ax,ay,az],[bx,by,bz],[cx,cy,cz]],[[ax,ay,az],[cx,cy,cz],[dx,dy,dz]]]
      pieces=pieces.flatMap(poly=>subtractVolume(poly,planes))
    }
    if(!pieces)return this.append(ax,ay,az,bx,by,bz,cx,cy,cz,dx,dy,dz,stone)
    for(const poly of pieces)for(let i=1;i+1<poly.length;i+=2)
      this.append(...poly[0],...poly[i],...poly[i+1],...(poly[i+2]??poly[i+1]),stone)
  }
  private append(ax:number,ay:number,az:number,bx:number,by:number,bz:number,cx:number,cy:number,cz:number,
    dx:number,dy:number,dz:number,stone:boolean){
    if(this.count===this.stone.length){
      const p=new Float32Array(2*this.p.length),kinds=new Uint8Array(2*this.count)
      p.set(this.p);kinds.set(this.stone)
      this.p=p;this.stone=kinds
    }
    const {p}=this,i=12*this.count
    p[i]=ax;p[i+1]=ay;p[i+2]=az;p[i+3]=bx;p[i+4]=by;p[i+5]=bz
    p[i+6]=cx;p[i+7]=cy;p[i+8]=cz;p[i+9]=dx;p[i+10]=dy;p[i+11]=dz
    this.stone[this.count++]=stone?1:0
  }
  geometry(){
    const n=this.count,p=this.p.slice(0,12*n),normal=new Float32Array(12*n),color=new Float32Array(12*n)
    const uv=new Float32Array(8*n),index=4*n>65535?new Uint32Array(6*n):new Uint16Array(6*n)
    for(let k=0;k<n;k++){
      const i=12*k,v=4*k,{r,g,b}=this.stone[k]?concrete:gravel
      const ux=p[i+6]-p[i],uy=p[i+7]-p[i+1],uz=p[i+8]-p[i+2]
      const ax=p[i+3]-p[i],ay=p[i+4]-p[i+1],az=p[i+5]-p[i+2],bx=p[i+9]-p[i],by=p[i+10]-p[i+1],bz=p[i+11]-p[i+2]
      // The two triangles share corners one and three.
      let x=ay*uz-az*uy+uy*bz-uz*by,y=az*ux-ax*uz+uz*bx-ux*bz,z=ax*uy-ay*ux+ux*by-uy*bx
      const length=Math.hypot(x,y,z)||1
      x/=length;y/=length;z/=length
      const flat=Math.abs(y)>.5
      for(let j=0;j<4;j++){
        const at=i+3*j
        normal[at]=x;normal[at+1]=y;normal[at+2]=z
        color[at]=r;color[at+1]=g;color[at+2]=b
        uv[8*k+2*j]=(flat?p[at]:p[at]*z-p[at+2]*x)/2
        uv[8*k+2*j+1]=(flat?p[at+2]:p[at+1])/2
      }
      index[6*k]=index[6*k+3]=v;index[6*k+1]=v+1;index[6*k+2]=index[6*k+4]=v+2;index[6*k+5]=v+3
    }
    const geometry=new BufferGeometry()
    for(const [name,array,size] of [['position',p,3],['normal',normal,3],['color',color,3],['uv',uv,2]] as const)
      geometry.setAttribute(name,new BufferAttribute(array,size))
    geometry.setIndex(new BufferAttribute(index,1))
    return geometry
  }
}

interface Grid {
  cut:Cut,rows:number,cols:number,ds:number,dr:number
  /** Lowest and highest station faces under the ground, for each cell with a margin of one. */
  low:Float32Array,high:Float32Array
  /** Cells whose ground gives way, and cells whose ground lies over a tunnel. */
  open:Uint8Array,over:Uint8Array
  /** Samples of each cell that have a station face under the ground. */
  share:Uint8Array
}

/** The whole cells of a cut that matter to one tile. */
function crop(whole:Cut,x:number,z:number){
  const {p,s,r}=whole,length=s[1]-s[0],width=r[1]-r[0],pitch=length*width<500?.5:1
  const rows=Math.ceil(length/pitch),cols=Math.ceil(width/pitch),ds=length/rows,dr=width/cols
  const corners=[[x,z],[x+SIZE,z],[x,z+SIZE],[x+SIZE,z+SIZE]] as const
  const a=corners.map(([u,v])=>(s2(p,u,v)-s[0])/ds),b=corners.map(([u,v])=>(r2(p,u,v)-r[0])/dr)
  const i0=Math.max(0,Math.floor(Math.min(...a))-PAST),i1=Math.min(rows,Math.ceil(Math.max(...a))+PAST)
  const j0=Math.max(0,Math.floor(Math.min(...b))-PAST),j1=Math.min(cols,Math.ceil(Math.max(...b))+PAST)
  if(i0>=i1||j0>=j1)return null
  const cut:Cut={...whole,s:[s[0]+i0*ds,s[0]+i1*ds],r:[r[0]+j0*dr,r[0]+j1*dr]}
  return {cut,rows:i1-i0,cols:j1-j0,ds,dr}
}

function* survey({cut,rows,cols,ds,dr}:NonNullable<ReturnType<typeof crop>>,models:readonly Float32Array[],
  ground:(x:number,z:number)=>number):Work<Grid|null>{
  const {p,s,r}=cut
  const R=rows+2,C=cols+2,across=C*FINE,down=R*FINE
  const top=new Float32Array(down*across),low=top.slice().fill(Infinity),high=top.slice().fill(-Infinity)
  let lowest=Infinity
  for(let i=0;i<down;i++)for(let j=0;j<across;j++){
    if(!j&&i%4===0)yield
    const a=s[0]+((i+.5)/FINE-1)*ds,b=r[0]+((j+.5)/FINE-1)*dr
    const h=top[i*across+j]=ground(p.x-p.tz*b+p.tx*a,p.z+p.tx*b+p.tz*a)
    if(h<lowest)lowest=h
  }
  // The whole of a deep tunnel leaves the ground above it alone.
  if(cut.below!==undefined&&lowest>=cut.below)return null
  // Work in sample units, so that sample (i,j) lies at whole numbers.
  const u=(x:number,z:number)=>((s2(p,x,z)-s[0])/ds+1)*FINE-.5,v=(x:number,z:number)=>((r2(p,x,z)-r[0])/dr+1)*FINE-.5
  const area=bounds(cut),west=area.x0-MARGIN,east=area.x1+MARGIN,north=area.z0-MARGIN,south=area.z1+MARGIN
  let effort=0
  for(const faces of models)for(let k=0;k<faces.length;k+=9){
    // A hall floor covers thousands of samples, a stair tread a handful.
    if(++effort>4000){effort=0;yield}
    const ax=faces[k],az=faces[k+2],bx=faces[k+3],bz=faces[k+5],cx=faces[k+6],cz=faces[k+8]
    if(ax<west&&bx<west&&cx<west||ax>east&&bx>east&&cx>east||az<north&&bz<north&&cz<north||az>south&&bz>south&&cz>south)continue
    const a=u(ax,az),b=u(bx,bz),c=u(cx,cz)
    const i0=Math.max(0,Math.ceil(Math.min(a,b,c))),i1=Math.min(down-1,Math.floor(Math.max(a,b,c)))
    if(i0>i1)continue
    const e=v(ax,az),f=v(bx,bz),g=v(cx,cz)
    const j0=Math.max(0,Math.ceil(Math.min(e,f,g))),j1=Math.min(across-1,Math.floor(Math.max(e,f,g)))
    if(j0>j1)continue
    const det=(b-a)*(g-e)-(c-a)*(f-e)
    if(Math.abs(det)<1e-6)continue
    for(let i=i0;i<=i1;i++)for(let j=j0;j<=j1;j++){
      if(j===j0&&(effort+=j1-j0+4)>4000){effort=0;yield}
      const m=((i-a)*(g-e)-(c-a)*(j-e))/det,w=((b-a)*(j-e)-(i-a)*(f-e))/det
      if(m<-1e-4||w<-1e-4||m+w>1.0001)continue
      const h=faces[k+1]+m*(faces[k+4]-faces[k+1])+w*(faces[k+7]-faces[k+1]),at=i*across+j
      if(h>top[at]+TOUCH)continue
      if(h<low[at])low[at]=h
      if(h>high[at])high[at]=h
    }
  }
  const grid:Grid={cut,rows,cols,ds,dr,low:new Float32Array(R*C).fill(Infinity),high:new Float32Array(R*C).fill(-Infinity),
    open:new Uint8Array(R*C),over:new Uint8Array(R*C),share:new Uint8Array(R*C)}
  const {share}=grid,bed=cut.floor
  for(let i=0;i<R;i++)for(let j=0;j<C;j++){
    if(!j&&i%4===0)yield
    const cell=i*C+j
    let peak=-Infinity,least=Infinity
    for(let y=0;y<FINE;y++)for(let x=0;x<FINE;x++){
      const at=(i*FINE+y)*across+j*FINE+x
      peak=Math.max(peak,top[at])
      least=Math.min(least,top[at])
      if(low[at]===Infinity)continue
      share[cell]++
      grid.low[cell]=Math.min(grid.low[cell],low[at])
      grid.high[cell]=Math.max(grid.high[cell],high[at])
    }
    // Very steep ground falls well below the samples at one corner of the cell.
    let dip=least
    for(const k of [i-1,i])for(const n of [j-1,j]){
      const a=s[0]+k*ds,b=r[0]+n*dr
      dip=Math.min(dip,ground(p.x-p.tz*b+p.tx*a,p.z+p.tx*b+p.tz*a))
    }
    grid.low[cell]=Math.min(grid.low[cell],(dip<least-STEEP?dip:least)-.06)
    if(cut.above!==undefined&&least<=cut.above){
      share[cell]=0
      continue
    }
    if(cut.below!==undefined&&least>=cut.below){
      share[cell]=0
      grid.over[cell]=1
      grid.low[cell]=Infinity;grid.high[cell]=-Infinity
      continue
    }
    if(bed!==undefined&&peak>bed+.3){
      grid.low[cell]=Math.min(grid.low[cell],bed)
      grid.high[cell]=Math.max(grid.high[cell],bed)
      share[cell]=FINE*FINE
    }
  }
  const {open}=grid,core=FINE*FINE/2
  for(let i=0;i<R;i++)for(let j=0;j<C;j++){
    if(!j&&i%4===0)yield
    const cell=i*C+j
    if(!share[cell])continue
    let found=share[cell]>=core
    for(let y=Math.max(0,i-1);!found&&y<=Math.min(R-1,i+1);y++)for(let x=Math.max(0,j-1);x<=Math.min(C-1,j+1);x++)
      if(share[y*C+x]>=core)found=true
    if(found)open[cell]=1
  }
  const seen=new Uint8Array(R*C)
  for(let from=0;from<open.length;from++){
    if(from%4096===0)yield
    if(!open[from]||seen[from])continue
    const area=[from]
    seen[from]=1
    for(let k=0;k<area.length;k++){
      const j=area[k]%C
      for(const next of [area[k]-C,area[k]+C,j?area[k]-1:-1,j<C-1?area[k]+1:-1]){
        if(next<0||next>=open.length||!open[next]||seen[next])continue
        seen[next]=1
        area.push(next)
      }
    }
    if(area.length<SCRAP)for(const cell of area)open[cell]=0
  }
  return grid
}

function cellAt({cut:{p,s,r},rows,cols,ds,dr}:Grid,x:number,z:number){
  const i=Math.floor((s2(p,x,z)-s[0])/ds),j=Math.floor((r2(p,x,z)-r[0])/dr)
  return i<0||j<0||i>=rows||j>=cols?-1:(i+1)*(cols+2)+j+1
}

function lining({p,s,r,above,below,floor}:Cut):Boundary[]{
  const along=p.x*p.tx+p.z*p.tz,across=p.z*p.tx-p.x*p.tz
  return [
    {normal:[p.tx,0,p.tz],offset:along+s[0]},{normal:[-p.tx,0,-p.tz],offset:-along-s[1]},
    {normal:[-p.tz,0,p.tx],offset:across+r[0]},{normal:[p.tz,0,-p.tx],offset:-across-r[1]},
    {normal:[0,1,0],offset:above??floor??-Infinity},{normal:[0,-1,0],offset:-(below??Infinity)}
  ]
}

export interface Fit {
  /** Removes the opened cells from the ground. */
  shader:string,removed(x:number,z:number):boolean,floor:Sheet,cuts:Cut[],faces:readonly Float32Array[]
}

/**
 * Fit the cuts to one tile of ground. The ground goes only where the station
 * has a floor of its own beneath it. Everywhere else it stays, and gravel and
 * concrete close what is left between the two.
 */
export function* fitCuts(cuts:readonly Cut[],faces:readonly Float32Array[],tile:HeightTile):Work<Fit>{
  function ground(x:number,z:number){
    const u=Math.max(0,Math.min(SIZE-1e-6,x-tile.x)),v=Math.max(0,Math.min(SIZE-1e-6,z-tile.z))
    const i=Math.floor(u),k=Math.floor(v),a=k*(SIZE+1)+i,du=u-i,dv=v-k,{h}=tile
    // Follow the two triangles the terrain draws in each square metre.
    return .01*(du+dv<=1?h[a]+du*(h[a+1]-h[a])+dv*(h[a+SIZE+1]-h[a]):
      h[a+SIZE+2]+(1-du)*(h[a+SIZE+1]-h[a+SIZE+2])+(1-dv)*(h[a+1]-h[a+SIZE+2]))
  }
  const grids:Grid[]=[]
  for(const cut of cuts){
    const part=reaches(cut,tile.x,tile.z,SIZE)&&crop(cut,tile.x,tile.z),grid=part&&(yield* survey(part,faces,ground))
    if(grid)grids.push(grid)
  }
  const removed=(x:number,z:number)=>grids.some(g=>{const cell=cellAt(g,x,z);return cell>=0&&g.open[cell]===1})
  // A buried flight can have no open cells at all. Its lining still
  // crosses the retaining sides of a gallery cut on a different axis.
  const m=new Sheet(cuts.filter(c=>c.lined))
  let shader=''
  const tops:{i:number,j:number,end:number,y:number}[]=[]
  for(const grid of grids){
    const {cut,rows,cols,ds,dr,low,high,open,over,share}=grid,{p,s,r}=cut,C=cols+2
    const bits=new Uint32Array(Math.ceil(rows*cols/32))
    let count=0,seen=0
    const cx=(i:number,j:number)=>p.x-p.tz*(r[0]+j*dr)+p.tx*(s[0]+i*ds),cz=(i:number,j:number)=>p.z+p.tx*(r[0]+j*dr)+p.tz*(s[0]+i*ds)
    // A lintel, or a roof that ends at the cut, leads nowhere.
    const roofed=(cell:number)=>open[cell]===1&&high[cell]-low[cell]>PASSAGE
    const whole=(cell:number)=>roofed(cell)&&share[cell]===FINE*FINE
    // Where sloping ground dips below the roof of a room, its floor still runs on.
    const floored=(cell:number)=>open[cell]===1&&share[cell]===FINE*FINE
    const wide=(cell:number,step:number)=>{
      let n=whole(cell)?1:0
      if(n)for(const d of [-step,step])for(let k=cell+d;floored(k);k+=d)n++
      return n*(step===1?dr:ds)>1.4
    }
    // Its walls may stand part of the way across the cells at its edges.
    const passage=(cell:number,step:number)=>roofed(cell)&&[cell,cell-step,cell+step].some(k=>wide(k,step))
    const gone=(i:number,j:number)=>{
      if(i>=0&&i<rows&&j>=0&&j<cols)return open[(i+1)*C+j+1]===1
      return removed(cx(i+.5,j+.5),cz(i+.5,j+.5))
    }
    for(let i=0;i<rows;i++)for(let j=0;j<cols;j++){
      if(!j)yield
      const cell=(i+1)*C+j+1,x=cx(i+.5,j+.5),z=cz(i+.5,j+.5)
      const own=x>=tile.x&&x<tile.x+SIZE&&z>=tile.z&&z<tile.z+SIZE
      // Steep ground over a tunnel can still hang into it.
      if(open[cell]||over[cell]){
        const k=i*cols+j
        bits[k>>5]|=1<<(k&31)
        count++
      }
      seen++
      if(!own||!open[cell])continue
      const base=low[cell]-TOUCH
      // Lie under the station's own floor too. Its parts can leave narrow slits.
      const before=j?tops[tops.length-1]:undefined
      if(before&&before.end===cell-1&&Math.abs(before.y-base)<.003)before.end=cell
      else tops.push({i,j,end:cell,y:base})
      for(let side=0;side<4;side++){
        const di=side===0?-1:side===1?1:0,dj=side===2?-1:side===3?1:0,e=di?0:1,f=1-e
        const next=cell+di*C+dj,inside=i+di>=0&&i+di<rows&&j+dj>=0&&j+dj<cols
        // The edge runs from a to b.
        const i0=side===1?i+1:i,j0=side===3?j+1:j
        const ax=cx(i0,j0),az=cz(i0,j0),bx=cx(i0+e,j0+f),bz=cz(i0+e,j0+f)
        if(inside&&open[next]){
          const other=low[next]-TOUCH
          if(other>base+.001)m.quad(ax,base,az,bx,base,bz,bx,other,bz,ax,other,az,true)
          continue
        }
        if(!inside&&removed(x+di*ds*p.tx-dj*dr*p.tz,z+di*ds*p.tz+dj*dr*p.tx))continue
        // A passage or a tunnel can run on under ground that stays.
        const step=e*C+f,runs=!inside&&passage(next,step)
        const sill=over[next]?cut.below??base:runs?high[next]:base
        // Stand back under the ground, behind any wall the station has here.
        const back=inside?.2:.35,x1=back*(di*p.tx-dj*p.tz),z1=back*(di*p.tz+dj*p.tx)
        // Meet the next side round an outer corner.
        const first=gone(i-e,j-f)?0:back,last=gone(i+e,j+f)?0:back,tx=e*p.tx-f*p.tz,tz=e*p.tz+f*p.tx
        // Beside a corner where a room runs on, the strip begins at the roof of that room.
        const roof=(corner:number,turn:number)=>turn&&!inside&&(passage(corner,step)||passage(corner,Math.abs(di*C+dj)))?high[corner]:sill
        const head=roof(next-step,first),tail=roof(next+step,last)
        const start=head>sill?0:first,stop=tail>sill?0:last
        const strips=[{foot:sill,ux:ax-start*tx,uz:az-start*tz,vx:bx+stop*tx,vz:bz+stop*tz}]
        if(head>sill)strips.push({foot:head,ux:ax-first*tx,uz:az-first*tz,vx:ax,vz:az})
        if(tail>sill)strips.push({foot:tail,ux:bx,uz:bz,vx:bx+last*tx,vz:bz+last*tz})
        for(let {foot,ux,uz,vx,vz} of strips){
          if(!inside){
            // Another cut can begin beside this edge. Nothing stands in the room there.
            const lx=vx-ux,lz=vz-uz,inRoom=(t:number)=>removed(ux+lx*t+x1,uz+lz*t+z1)
            let from=0,to=1
            while(from<1&&inRoom(from))from+=.05
            while(to>from&&inRoom(to))to-=.05
            if(to-from<.05)continue
            vx=ux+lx*to;vz=uz+lz*to;ux+=lx*from;uz+=lz*from
          }
          // Over a tunnel, stay above its roof however steeply the ground falls.
          const least=over[next]?foot:-Infinity
          const left=Math.max(least,ground(ux,uz)),right=Math.max(least,ground(vx,vz))
          if(Math.max(left,right)<=foot+.01)continue
          const above=Math.max(least,ground(ux+x1,uz+z1))-.02,beyond=Math.max(least,ground(vx+x1,vz+z1))-.02
          m.quad(ux+x1,Math.min(foot,above),uz+z1,vx+x1,Math.min(foot,beyond),vz+z1,vx+x1,beyond,vz+z1,ux+x1,above,uz+z1,true)
          m.quad(ux,left-.02,uz,vx,right-.02,vz,vx+x1,beyond,vz+z1,ux+x1,above,uz+z1,true)
          if(foot!==base)continue
          m.quad(ux,base,uz,vx,base,vz,vx+x1,base,vz+z1,ux+x1,base,uz+z1,false)
          // The floor climbs in steps. Close the end of this strip up to the next one.
          const before=low[cell-step]-TOUCH,after=low[cell+step]-TOUCH
          if(!first&&open[cell-step]&&before>base+.001)
            m.quad(ux,base,uz,ux+x1,base,uz+z1,ux+x1,before,uz+z1,ux,before,uz,true)
          if(!last&&open[cell+step]&&after>base+.001)
            m.quad(vx,base,vz,vx+x1,base,vz+z1,vx+x1,after,vz+z1,vx,after,vz,true)
        }
      }
    }
    for(const {i,j,end,y} of tops){
      const last=end-(i+1)*C
      m.quad(cx(i,j),y,cz(i,j),cx(i,last),y,cz(i,last),cx(i+1,last),y,cz(i+1,last),cx(i+1,j),y,cz(i+1,j),false)
    }
    tops.length=0
    if(count)shader+=count===seen?code(cut):code(cut,rows,cols,bits)
  }
  return {shader,removed,floor:m,cuts:grids.map(g=>g.cut),faces}
}
