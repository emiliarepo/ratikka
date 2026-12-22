import {BufferAttribute,InstancedMesh,Mesh,type Material,type Object3D} from 'three'
import {Batch,xyz,type LinePose,type Point} from '../view/mesh.js'

type Range=readonly [from:number,to:number]
/** A rectangle, along and across a pose, where the ground may give way to the station. */
export interface Cut {
  p:LinePose,s:Range,r:Range
  /** Ground above this height lies over a tunnel and stays. */
  below?:number
  /** Tracks run through here on a bed drawn elsewhere. Close the gaps at this height. */
  floor?:number
}
export interface HeightTile {x:number,z:number,h:ArrayLike<number>}

export function cutAround(p:LinePose,r:number,s:number,w:number,l:number):Cut{
  return {p,s:[s-l/2,s+l/2],r:[r-w/2,r+w/2]}
}

const SIZE=192
// Coverage samples along each side of a cell.
const FINE=3
// Ground this close above a floor flickers through it.
const TOUCH=.04
// Stairs and posts leave smaller scraps than this many cells. The ground hides those.
const SCRAP=6
// A roof this far above a floor makes a passage that people can walk through.
const PASSAGE=1.9
const gravel=0x968c80,concrete=0xa39f97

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
function code({p,s,r,below}:Cut,rows=0,cols=0,bits?:Uint32Array){
  const [x,,z]=xyz(p,r[0],0,s[0]),length=s[1]-s[0],width=r[1]-r[0]
  const mask=bits?`const uint gone[${bits.length}]=uint[${bits.length}](${[...bits].map(b=>b+'u').join()});
      int cell=int(q.x*${n(rows/length)})*${cols}+int(q.y*${n(cols/width)});
      if((gone[cell>>5]>>uint(cell&31)&1u)==1u)`:''
  const limit=below===undefined?'':`if(worldPos.y<${n(below)})`
  return `{vec2 d=worldPos.xz-vec2(${n(x)},${n(z)}),a=vec2(${p.tx.toFixed(7)},${p.tz.toFixed(7)});
    vec2 q=vec2(dot(d,a),dot(d,vec2(-a.y,a.x)));
    if(q.x>0.&&q.x<${n(length)}&&q.y>0.&&q.y<${n(width)}){${mask}${limit}discard;}}`
}
/** The whole rectangles, for distant ground with no detailed heights. */
export const plainCuts=(cuts:readonly Cut[],x?:number,z?:number,size=0)=>
  cuts.filter(cut=>x===undefined||z===undefined||reaches(cut,x,z,size)).map(cut=>code(cut)).join('')

/** Every face of a model that can cover the ground below or above it. */
export function levelFaces(root:Object3D){
  const faces:number[]=[]
  root.updateMatrixWorld(true)
  root.traverse(o=>{
    if(!(o instanceof Mesh)||o instanceof InstancedMesh)return
    const material:Material|Material[]=o.material
    if(!Array.isArray(material)&&material.transparent)return
    const position:unknown=o.geometry.attributes.position,e=o.matrixWorld.elements
    if(!(position instanceof BufferAttribute))return
    const index:BufferAttribute|null=o.geometry.index
    const count=index?.count??position.count,at=(i:number,row:number)=>{
      const j=index?index.getX(i):i
      return e[row]*position.getX(j)+e[row+4]*position.getY(j)+e[row+8]*position.getZ(j)+e[row+12]
    }
    for(let i=0;i<count;i+=3){
      const x=at(i,0),z=at(i,2),u=at(i+1,0)-x,v=at(i+1,2)-z,a=at(i+2,0)-x,b=at(i+2,2)-z
      if(Math.abs(u*b-v*a)<1e-4)continue
      faces.push(x,at(i,1),z,x+u,at(i+1,1),z+v,x+a,at(i+2,1),z+b)
    }
  })
  return new Float32Array(faces)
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

function survey(cut:Cut,models:readonly Float32Array[],ground:(x:number,z:number)=>number):Grid|null{
  const {p,s,r}=cut,length=s[1]-s[0],width=r[1]-r[0],pitch=length*width<500?.5:1
  const rows=Math.ceil(length/pitch),cols=Math.ceil(width/pitch),ds=length/rows,dr=width/cols
  const R=rows+2,C=cols+2,across=C*FINE,down=R*FINE
  const top=new Float32Array(down*across),low=top.slice().fill(Infinity),high=top.slice().fill(-Infinity)
  let lowest=Infinity
  for(let i=0;i<down;i++)for(let j=0;j<across;j++){
    const a=s[0]+((i+.5)/FINE-1)*ds,b=r[0]+((j+.5)/FINE-1)*dr
    const h=top[i*across+j]=ground(p.x-p.tz*b+p.tx*a,p.z+p.tx*b+p.tz*a)
    if(h<lowest)lowest=h
  }
  // The whole of a deep tunnel leaves the ground above it alone.
  if(cut.below!==undefined&&lowest>=cut.below)return null
  // Work in sample units, so that sample (i,j) lies at whole numbers.
  const u=(x:number,z:number)=>((s2(p,x,z)-s[0])/ds+1)*FINE-.5,v=(x:number,z:number)=>((r2(p,x,z)-r[0])/dr+1)*FINE-.5
  for(const faces of models)for(let k=0;k<faces.length;k+=9){
    const ax=faces[k],az=faces[k+2],bx=faces[k+3],bz=faces[k+5],cx=faces[k+6],cz=faces[k+8]
    const a=u(ax,az),b=u(bx,bz),c=u(cx,cz)
    const i0=Math.max(0,Math.ceil(Math.min(a,b,c))),i1=Math.min(down-1,Math.floor(Math.max(a,b,c)))
    if(i0>i1)continue
    const e=v(ax,az),f=v(bx,bz),g=v(cx,cz)
    const j0=Math.max(0,Math.ceil(Math.min(e,f,g))),j1=Math.min(across-1,Math.floor(Math.max(e,f,g)))
    if(j0>j1)continue
    const det=(b-a)*(g-e)-(c-a)*(f-e)
    if(Math.abs(det)<1e-6)continue
    for(let i=i0;i<=i1;i++)for(let j=j0;j<=j1;j++){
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
    grid.low[cell]=Math.min(grid.low[cell],least-.06)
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
    const cell=i*C+j
    if(!share[cell])continue
    let found=share[cell]>=core
    for(let y=Math.max(0,i-1);!found&&y<=Math.min(R-1,i+1);y++)for(let x=Math.max(0,j-1);x<=Math.min(C-1,j+1);x++)
      if(share[y*C+x]>=core)found=true
    if(found)open[cell]=1
  }
  const seen=new Uint8Array(R*C)
  for(let from=0;from<open.length;from++){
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

/**
 * Fit the cuts to one tile of ground. The ground goes only where the station
 * has a floor of its own beneath it. Everywhere else it stays, and gravel and
 * concrete close what is left between the two.
 */
export function fitCuts(cuts:readonly Cut[],faces:readonly Float32Array[],tile:HeightTile){
  function ground(x:number,z:number){
    const u=Math.max(0,Math.min(SIZE-1e-6,x-tile.x)),v=Math.max(0,Math.min(SIZE-1e-6,z-tile.z))
    const i=Math.floor(u),k=Math.floor(v),a=k*(SIZE+1)+i,du=u-i,dv=v-k,{h}=tile
    // Follow the two triangles the terrain draws in each square metre.
    return .01*(du+dv<=1?h[a]+du*(h[a+1]-h[a])+dv*(h[a+SIZE+1]-h[a]):
      h[a+SIZE+2]+(1-du)*(h[a+SIZE+1]-h[a+SIZE+2])+(1-dv)*(h[a+1]-h[a+SIZE+2]))
  }
  const grids=cuts.filter(cut=>reaches(cut,tile.x,tile.z,SIZE)).map(cut=>survey(cut,faces,ground)).filter(g=>g!==null)
  const removed=(x:number,z:number)=>grids.some(g=>{const cell=cellAt(g,x,z);return cell>=0&&g.open[cell]===1})
  const m=new Batch()
  let shader=''
  const tops:{i:number,j:number,end:number,y:number}[]=[]
  for(const grid of grids){
    const {cut,rows,cols,ds,dr,low,high,open,over,share}=grid,{p,s,r}=cut,C=cols+2
    const bits=new Uint32Array(Math.ceil(rows*cols/32))
    let count=0,seen=0
    const corner=(i:number,j:number)=>xyz(p,r[0]+j*dr,0,s[0]+i*ds)
    const at=([x,,z]:Point,h:number):Point=>[x,h,z]
    // A lintel, or a roof that ends at the cut, leads nowhere.
    const roofed=(cell:number)=>open[cell]===1&&high[cell]-low[cell]>PASSAGE
    const whole=(cell:number)=>roofed(cell)&&share[cell]===FINE*FINE
    const wide=(cell:number,step:number)=>{
      let n=whole(cell)?1:0
      if(n)for(const d of [-step,step])for(let k=cell+d;whole(k);k+=d)n++
      return n*(step===1?dr:ds)>1.4
    }
    // Its walls may stand part of the way across the cells at its edges.
    const passage=(cell:number,step:number)=>roofed(cell)&&[cell,cell-step,cell+step].some(k=>wide(k,step))
    const gone=(i:number,j:number)=>{
      if(i>=0&&i<rows&&j>=0&&j<cols)return open[(i+1)*C+j+1]===1
      const [x,,z]=xyz(p,r[0]+(j+.5)*dr,0,s[0]+(i+.5)*ds)
      return removed(x,z)
    }
    for(let i=0;i<rows;i++)for(let j=0;j<cols;j++){
      const cell=(i+1)*C+j+1,[x,,z]=xyz(p,r[0]+(j+.5)*dr,0,s[0]+(i+.5)*ds)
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
      for(const [di,dj,a,b] of [[-1,0,corner(i,j),corner(i,j+1)],[1,0,corner(i+1,j),corner(i+1,j+1)],
        [0,-1,corner(i,j),corner(i+1,j)],[0,1,corner(i,j+1),corner(i+1,j+1)]] as const){
        const next=cell+di*C+dj,inside=i+di>=0&&i+di<rows&&j+dj>=0&&j+dj<cols
        if(inside&&open[next]){
          const other=low[next]-TOUCH
          if(other>base+.001)m.quad(at(a,base),at(b,base),at(b,other),at(a,other),concrete)
          continue
        }
        if(!inside&&removed(x+di*ds*p.tx-dj*dr*p.tz,z+di*ds*p.tz+dj*dr*p.tx))continue
        // A passage or a tunnel can run on under ground that stays.
        const runs=!inside&&passage(next,di?1:C)
        const foot=over[next]?cut.below??base:runs?high[next]:base
        // Stand back under the ground, behind any wall the station has here.
        const back=inside?.2:.35,x1=back*(di*p.tx-dj*p.tz),z1=back*(di*p.tz+dj*p.tx)
        const length=Math.hypot(b[0]-a[0],b[2]-a[2]),ux=(b[0]-a[0])/length*back,uz=(b[2]-a[2])/length*back
        // Meet the next side round an outer corner.
        const e=di?0:1,f=1-e,step=e*C+f,first=gone(i-e,j-f)?0:1,last=gone(i+e,j+f)?0:1
        const u:Point=[a[0]-first*ux,0,a[2]-first*uz],v:Point=[b[0]+last*ux,0,b[2]+last*uz]
        // Over a tunnel, stay above its roof however steeply the ground falls.
        const land=([x,,z]:Point)=>over[next]?Math.max(foot,ground(x,z)):ground(x,z)
        const left=land(u),right=land(v)
        if(Math.max(left,right)<=foot+.01)continue
        const c:Point=[u[0]+x1,0,u[2]+z1],d:Point=[v[0]+x1,0,v[2]+z1]
        const above=land(c)-.02,beyond=land(d)-.02
        m.quad(at(c,Math.min(foot,above)),at(d,Math.min(foot,beyond)),at(d,beyond),at(c,above),concrete)
        m.quad(at(u,left-.02),at(v,right-.02),at(d,beyond),at(c,above),concrete)
        if(foot!==base)continue
        m.quad(at(u,base),at(v,base),at(d,base),at(c,base),gravel)
        // The floor climbs in steps. Close the end of this strip up to the next one.
        for(const [near,far,beside,edge] of [[u,c,cell-step,first],[v,d,cell+step,last]] as const){
          const rise=low[beside]-TOUCH
          if(!edge&&open[beside]&&rise>base+.001)m.quad(at(near,base),at(far,base),at(far,rise),at(near,rise),concrete)
        }
      }
    }
    for(const {i,j,end,y} of tops){
      const last=end-(i+1)*C
      m.quad(at(corner(i,j),y),at(corner(i,last),y),at(corner(i+1,last),y),at(corner(i+1,j),y),gravel)
    }
    tops.length=0
    if(count)shader+=count===seen?code(cut):code(cut,rows,cols,bits)
  }
  return {shader,removed,floor:m,cuts:grids.map(g=>g.cut),faces}
}
