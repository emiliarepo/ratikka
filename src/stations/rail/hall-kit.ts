import {BufferAttribute,Color,Mesh,MeshBasicMaterial,type BufferGeometry,type Group,type Material,type Texture} from 'three'
import {hallLocal,hallWorld,type Area} from '../../town/landmarks/asema/hall-plan.js'
import {Batch,xyz,type Ink,type LinePose,type Point} from '../../render/mesh.js'
import {drawnPicture} from '../../render/drawn.js'
import {initialLevel} from '../../render/levels.js'
import {LAMPLIGHT} from '../../render/room-light.js'
import type {Steps} from '../../core/works.js'
import {stationPrint} from './slabs.js'
import type {StationBatch} from './station-batch.js'

/** Tools that draw the rooms of Helsinki Central in the frame of `hall-plan.ts`. */
export const yard={x:-200,y:0,z:-100,tx:-Math.sin(.052),tz:-Math.cos(.052)}
export const at=(u:number,v:number,h:number):Point=>xyz(yard,u,h,-v)
export type Facing='north'|'south'|'east'|'west'
export type Box=readonly [x:number,y:number,width:number,height:number]

/** A batch whose corners carry places in a picture. */
export class Printed extends Batch {
  readonly uv:number[]=[]
  sheet(corners:readonly [Point,Point,Point,Point],uv:readonly number[],ink:Ink=0xffffff){
    this.quad(...corners,ink)
    this.uv.push(...uv)
  }
  hang(root:Group,material:Material,name:string){
    const mesh=this.add(root,material,name)
    mesh?.geometry.setAttribute('uv',new BufferAttribute(new Float32Array(this.uv),2))
    return mesh
  }
}

/** An opening in a wall, in metres from the end where the wall begins. */
export interface Hole {from:number;to:number;low:number;high:number}
/** Which edges of a surface meet another one. Dirt and shade gather there. */
interface Edges {foot?:boolean;head?:boolean;ends?:boolean}
const CORNER=.32,tint=new Color()
/** Walls, floors and ceilings in pieces small enough to carry the light of the lamps in their corners. */
export class Skin extends Printed {
  /** Metres that the picture on the surface repeats after. */
  constructor(private readonly repeat:number,private readonly step=initialLevel.compact?2.4:1.15){super()}
  private cuts(length:number,start:boolean,end:boolean){
    const from=start&&length>.9?CORNER:0,to=end&&length>.9?length-CORNER:length,n=Math.max(1,Math.round((to-from)/this.step))
    return [...from?[0]:[],...Array.from({length:n+1},(_,i)=>from+(to-from)*i/n),...to<length?[length]:[]]
  }
  /** `s` runs along the first side and `t` along the second. */
  panel(origin:Point,s:Point,t:Point,wide:number,tall:number,ink:Ink,{foot,head,ends}:Edges={},shift:readonly [number,number]=[0,0]){
    const a=this.cuts(wide,!!ends,!!ends),b=this.cuts(tall,!!foot,!!head)
    tint.set(ink as number)
    // Traced light finds the shade of a corner by itself.
    const dark=(x:number,y:number)=>initialLevel.passes===3?1:(foot&&y<.01?.62:1)*(head&&tall-y<.01?.7:1)*(ends&&(x<.01||wide-x<.01)?.74:1)
    const p=(x:number,y:number):Point=>[0,1,2].map(k=>origin[k]+s[k]*x+t[k]*y) as Point
    for(let i=1;i<a.length;i++)for(let j=1;j<b.length;j++){
      const corners=[[a[i-1],b[j-1]],[a[i],b[j-1]],[a[i],b[j]],[a[i-1],b[j]]] as const,k=this.p.length/3
      for(const [x,y] of corners){
        const d=dark(x,y)
        this.vertex(p(x,y),{r:tint.r*d,g:tint.g*d,b:tint.b*d})
        this.uv.push((shift[0]+x)/this.repeat,(shift[1]+y)/this.repeat)
      }
      this.i.push(k,k+1,k+2,k,k+2,k+3)
    }
  }
  /** An upright wall from one place to another. */
  wall(u0:number,v0:number,u1:number,v1:number,low:number,high:number,ink:Ink,holes:readonly Hole[]=[],edges:Edges={foot:true,head:true}){
    const length=Math.hypot(u1-u0,v1-v0),[ax,,az]=at(u0,v0,0),[bx,,bz]=at(u1,v1,0),along:Point=[(bx-ax)/length,0,(bz-az)/length]
    const cuts=[...new Set([0,length,...holes.flatMap(h=>[h.from,h.to])])].filter(x=>x>=0&&x<=length).sort((a,b)=>a-b)
    const strip=(from:number,to:number,a:number,b:number)=>{
      if(to-from<.005||b-a<.005)return
      this.panel([ax+along[0]*from,a,az+along[2]*from],along,[0,1,0],to-from,b-a,ink,
        {foot:edges.foot&&a===low,head:edges.head&&b===high,ends:edges.ends&&from===0&&to===length},[from+u0-v0,a])
    }
    for(let i=1;i<cuts.length;i++){
      const from=cuts[i-1],to=cuts[i],mid=(from+to)/2
      let base=low
      for(const h of holes.filter(h=>h.from<mid&&h.to>mid).sort((a,b)=>a.low-b.low)){strip(from,to,base,h.low);base=h.high}
      strip(from,to,base,high)
    }
  }
  /** A floor or a ceiling. `fall` gives its height where it is not level. */
  flat({u0,u1,v0,v1}:Area,h:number,ink:Ink,shade=true,fall?:(u:number,v:number)=>number){
    const first=this.p.length
    this.panel(at(u0,v0,h),[yard.tz*-1,0,yard.tx],[-yard.tx,0,-yard.tz],u1-u0,v1-v0,ink,shade?{foot:true,head:true,ends:true}:{},[u0,v0])
    if(fall)for(let i=first;i<this.p.length;i+=3){
      const {u,v}=hallLocal(this.p[i],this.p[i+2])
      this.p[i+1]=fall(u,v)
    }
  }
}

/** The rooms of shops hang in `root` from its child `first` on. By day the eye has closed for the street, and their lamps leave no white hole in the wall. */
export function shopsByDay(root:Group,first:number){
  const traced=initialLevel.passes===3,rooms=initialLevel.stations==='high'?root.children.slice(first).flatMap(o=>o instanceof Mesh&&o.material instanceof MeshBasicMaterial&&!o.material.transparent?[o.material]:[]):[]
  return (night:number)=>{for(const {color} of rooms)
    // The eye is open for the lamps of the hallway and takes their warmth out, so plain paint would be blue and nearly white beside it.
    if(traced)color.setRGB(.74,.67,.56).multiplyScalar(1-.2*(1-night))
    else color.setScalar(1-.38*(1-night))}
}
/** A lamp for `lightUp`: its place, its strength, and the room that it lights. */
export interface RoomLamp {u:number;v:number;h:number;power:number;room:Area;ink?:readonly [number,number,number];/** It stands for the light of a window, where nobody hung a lamp. */window?:true}
const WARM=[1,.9,.74] as const
/** Paint right beside a lamp keeps its colour: above `KNEE` more light counts for less and less. */
const KNEE=.72,REST=.42,eased=(light:number)=>light<KNEE?light:KNEE+REST*(1-Math.exp((KNEE-light)/REST))
/** Metres that light reaches through a doorway. */
const SPILL=.4
/**
 * Leaves the light of the lamps in the corners of what is drawn, so that it costs nothing to show, on phones either.
 * `one` are closed shapes, whose sides away from a lamp stay dark.
 */
export function* lightUp({p,c,i}:Batch,lamps:readonly RoomLamp[],ambient:number,one=false):Steps{
  // Traced light needs the plain paint. There `lampsOn` keeps the light beside it.
  if(initialLevel.passes===3)return
  const places=lamps.map(l=>({...l,...hallWorld(l.u,l.v),ink:l.ink??WARM}))
  // Every quad owns its four corners.
  for(let q=0;q<i.length;q+=6){
    if(q%3600===3594)yield
    const a=i[q]*3,b=i[q+1]*3,d=i[q+2]*3
    const ux=p[b]-p[a],uy=p[b+1]-p[a+1],uz=p[b+2]-p[a+2],vx=p[d]-p[a],vy=p[d+1]-p[a+1],vz=p[d+2]-p[a+2]
    let nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx
    const n=Math.hypot(nx,ny,nz)||1
    nx/=n;ny/=n;nz/=n
    for(let k=a;k<a+12;k+=3){
      const x=p[k],y=p[k+1],z=p[k+2],{u,v}=hallLocal(x,z)
      let r=ambient,g=ambient,w=ambient
      for(const l of places){
        const {room}=l
        if(u<room.u0-SPILL||u>room.u1+SPILL||v<room.v0-SPILL||v>room.v1+SPILL)continue
        const dx=l.x-x,dy=l.h-y,dz=l.z-z,far=dx*dx+dy*dy+dz*dz,cos=(dx*nx+dy*ny+dz*nz)/Math.sqrt(far+.01)
        const f=l.power*(one?Math.max(cos,-.25*cos)*.85+.15:Math.abs(cos)*.8+.2)/(far+2.2)
        r+=f*l.ink[0];g+=f*l.ink[1];w+=f*l.ink[2]
      }
      c[k]*=eased(r);c[k+1]*=eased(g);c[k+2]*=eased(w)
    }
  }
}

/** The same light beside the colour of a finished shape, for a level that paints with traced light once it is known. */
export function* lampsOn(geometry:BufferGeometry|undefined,lamps:readonly RoomLamp[],ambient:number,one=false):Steps{
  if(!geometry||initialLevel.passes<3)return
  const {position,normal}=geometry.attributes,out=new Float32Array(position.count*3),places=lamps.map(l=>({...l,...hallWorld(l.u,l.v),ink:l.ink??WARM}))
  for(let k=0;k<position.count;k++){
    if(k%2400===2399)yield
    const x=position.getX(k),y=position.getY(k),z=position.getZ(k),nx=normal.getX(k),ny=normal.getY(k),nz=normal.getZ(k),{u,v}=hallLocal(x,z),sum=[ambient,ambient,ambient]
    for(const l of places){
      const {room}=l
      if(u<room.u0-SPILL||u>room.u1+SPILL||v<room.v0-SPILL||v>room.v1+SPILL)continue
      const dx=l.x-x,dy=l.h-y,dz=l.z-z,far=dx*dx+dy*dy+dz*dz,cos=(dx*nx+dy*ny+dz*nz)/Math.sqrt(far+.01)
      const f=l.power*(one?Math.max(cos,-.25*cos)*.85+.15:Math.abs(cos)*.8+.2)/(far+2.2)
      l.ink.forEach((share,i)=>{sum[i]+=f*share})
    }
    out.set(sum.map(eased),k*3)
  }
  geometry.setAttribute(LAMPLIGHT,new BufferAttribute(out,3))
}

/** Drawing in metres round a thing: `x` to the right of somebody who stands behind it, `y` up, and `z` to its front. */
export function fit(m:StationBatch,u:number,v:number,h:number,yaw:number|Facing=0){
  const turn=typeof yaw==='number'?yaw:{south:0,east:Math.PI/2,north:Math.PI,west:-Math.PI/2}[yaw]
  const du=Math.sin(turn),dv=Math.cos(turn),{x,z}=hallWorld(u,v),c=-yard.tz,s=-yard.tx
  const pose:LinePose={x,y:h,z,tx:du*c+dv*s,tz:dv*c-du*s}
  const p=(a:number,y:number,b:number)=>xyz(pose,a,y,b)
  type Into=Pick<Batch,'axis'|'post'|'beam'>
  /** Posts are drawn from the inside out. Turn their sides round, so that `lightUp` knows where they face. */
  function turned(batch:Batch,from:number){
    const {i}=batch
    for(let q=from;q<i.length;q+=6)[i[q+1],i[q+2],i[q+4],i[q+5]]=[i[q+5],i[q+2],i[q+4],i[q+1]]
  }
  const draw=(into:Into,batch:Batch)=>({
    box:(a:number,y:number,b:number,w:number,t:number,d:number,ink:Ink)=>into.axis(pose,a,y+t/2,b,w,t,d,ink),
    post:(a:number,y:number,b:number,r:number,t:number,ink:Ink,top=r,n=8)=>{
      const from=batch.i.length
      into.post(p(a,y,b),r,t,ink,top,n)
      turned(batch,from)
    },
    beam:(a:readonly [number,number,number],b:readonly [number,number,number],w:number,t:number,ink:Ink)=>into.beam(p(...a),p(...b),w,t,ink)
  })
  return {p,soft:draw(m,m),hard:draw(m.solid,m),glow:draw(m.glow,m.glow),whole:(f:()=>void)=>m.solid.whole(f)}
}
export type Fit=ReturnType<typeof fit>

type Painter=(c:CanvasRenderingContext2D,box:Box)=>void
/** One picture for all signs of a place that never change. Cells stand in a grid of columns and rows. */
export function sheetOf(cells:readonly Painter[],columns:number,width:number,row:number){
  const rows=Math.ceil(cells.length/columns),height=rows*row,w=width/columns
  const box=(i:number):Box=>[i%columns*w,Math.floor(i/columns)*row,w,row]
  const map=stationPrint(drawnPicture(width,height,c=>{
    cells.forEach((paint,i)=>{
      const [x,y,a,b]=box(i)
      c.save();c.beginPath();c.rect(x,y,a,b);c.clip();c.translate(x,y)
      paint(c,[0,0,a,b])
      c.restore()
    })
  }))
  /** Hangs a cell on a wall, with its middle here and its front to one side. */
  function hang(into:Printed,i:number,u:number,v:number,h:number,wide:number,tall:number,facing:Facing,ink:Ink=0xffffff){
    const across=facing==='south'?1:facing==='north'?-1:0,along=facing==='west'?1:facing==='east'?-1:0
    const q=(s:number,k:number)=>at(u+across*s*wide/2,v+along*s*wide/2,h+k*tall/2),[x,y,a,b]=box(i)
    const l=(x+.5)/width,r=(x+a-.5)/width,top=1-(y+.5)/height,low=1-(y+b-.5)/height
    into.sheet([q(-1,-1),q(1,-1),q(1,1),q(-1,1)],[l,low,r,low,r,top,l,top],ink)
  }
  /** Lays a cell on any four corners: lower left, lower right, upper right, upper left. */
  function lay(into:Printed,i:number,corners:readonly [Point,Point,Point,Point],ink:Ink=0xffffff){
    const [x,y,a,b]=box(i),l=(x+.5)/width,r=(x+a-.5)/width,top=1-(y+.5)/height,low=1-(y+b-.5)/height
    into.sheet(corners,[l,low,r,low,r,top,l,top],ink)
  }
  return {map,hang,lay}
}

/** Small steps of a number that always gives the same row, for things that are alike and not equal. */
export function dice(seed:number){
  let n=seed*7919+13
  const next=()=>(n=Math.imul(n,1664525)+1013904223>>>0)/2**32
  return {next,pick:<T,>(from:readonly T[])=>from[Math.floor(next()*from.length)],between:(a:number,b:number)=>a+(b-a)*next()}
}
export type Dice=ReturnType<typeof dice>

/** The floor of the great halls: honed slabs of 60 cm with joints as thin as a pencil line, each of its own shade. One repeat is 9.6 m. */
export function hallStone():Texture{
  const size=initialLevel.compact?1024:2048,n=16,w=size/n
  return stationPrint(drawnPicture(size,size,c=>{
    const {next}=dice(19)
    for(let j=0;j<n;j++)for(let i=0;i<n;i++){
      const t=Math.round(122+22*next()+(next()<.12?-14:0)),x=i*w,y=j*w
      c.fillStyle=`rgb(${t},${Math.round(t*.965)},${Math.round(t*.91)})`
      c.fillRect(x,y,w,w)
      // Veins and clouds stay inside their slab.
      for(let k=0;k<5;k++){c.fillStyle=next()<.5?'rgba(255,248,235,.045)':'rgba(40,36,30,.05)';const a=w*(.2+.5*next()),b=w*(.1+.3*next());c.fillRect(x+(w-a)*next(),y+(w-b)*next(),a,b)}
    }
    for(let i=0;i<(initialLevel.compact?3000:9000);i++){const s=1+next()*1.6;c.fillStyle=next()<.5?'rgba(255,250,238,.17)':'rgba(30,27,24,.2)';c.fillRect(next()*size,next()*size,s,s)}
    c.fillStyle='rgba(38,34,30,.62)'
    for(let i=0;i<n;i++){c.fillRect(i*w,0,size/1024*.75,size);c.fillRect(0,i*w,size,size/1024*.75)}
  }),true)
}

/** Oak blocks laid herringbone, each of its own shade, with fine grain along it. One repeat is as wide as eight blocks are thick. */
function planks():Texture{
  // Blocks of 7 by 42 cm where the picture repeats after 1.68 m. Four times as large they looked like boards of a loft. Its smaller copies are their mean colour, so far away nothing shimmers.
  const size=initialLevel.compact?512:1024,rows=24,w=size/rows,long=w*6
  return stationPrint(drawnPicture(size,size,c=>{
    const {next}=dice(31)
    c.fillStyle='#8a8580';c.fillRect(0,0,size,size)
    const block=(x:number,y:number,a:number,b:number)=>{
      const t=Math.round(196+44*next()),lines=Array.from({length:9},()=>[next(),next()] as const),nick=next()
      for(const dx of [-size,0,size])for(const dy of [-size,0,size]){
        const u=x+dx,v=y+dy
        if(u+a<0||u>size||v+b<0||v>size)continue
        c.fillStyle=`rgb(${t},${Math.round(t*.975)},${Math.round(t*.94)})`;c.fillRect(u+.8,v+.8,a-1.6,b-1.6)
        for(const [k,dark] of lines){
          c.fillStyle='rgba(60,44,30,'+(.05+.12*dark)+')'
          if(a>b)c.fillRect(u+1,v+2+k*(b-5),a-2,1);else c.fillRect(u+2+k*(a-5),v+1,1,b-2)
        }
        if(nick<.25){c.fillStyle='rgba(40,30,22,.22)';c.fillRect(u+a*.4,v+b*.4,a>b?9:2,a>b?2:9)}
      }
    }
    for(let j=0;j<rows;j++)for(let i=0;i<rows;i+=12){const x=(j+i)*w%size,y=j*w;block(x,y,long,w);block((x+long)%size,(y-long+w+size)%size,w,long)}
  }),true)
}

/** Fine grain that tints a plain surface: plaster with trowel marks, or ground stone with chips. */
export function grain(kind:'plaster'|'terrazzo'|'planks'):Texture{
  if(kind==='planks')return planks()
  return stationPrint(drawnPicture(512,512,c=>{
    const {next}=dice(kind==='plaster'?3:5),stone=kind==='terrazzo'
    c.fillStyle=stone?'#dcdad6':'#f1efea'
    c.fillRect(0,0,512,512)
    // Every mark is drawn again across the edge, so that the picture repeats without a seam.
    const mark=(x:number,y:number,w:number,h:number,ink:string)=>{
      c.fillStyle=ink
      for(const a of [x,x-512])for(const b of [y,y-512])if(a+w>0&&b+h>0)c.fillRect(a,b,w,h)
    }
    if(stone){
      for(let i=0;i<5200;i++){
        const s=1+next()*3.2,l=next()
        mark(next()*512,next()*512,s,s*(.6+next()*.8),l<.45?'rgba(255,253,246,'+(.25+next()*.5)+')':l<.85?'rgba(40,38,36,'+(.12+next()*.4)+')':'rgba(150,96,74,.45)')
      }
    }else{
      // Soft clouds of an old coat of paint. Marks with corners looked like cloth on the wall.
      for(let i=0;i<70;i++){
        const x=next()*512,y=next()*512,r=40+next()*110,ink=next()<.5?'120,106,84':'255,255,255',most=ink==='255,255,255'?.05:.025
        for(const a of [x-512,x,x+512])for(const b of [y-512,y,y+512]){
          if(a+r<0||a-r>512||b+r<0||b-r>512)continue
          const cloud=c.createRadialGradient(a,b,0,a,b,r)
          cloud.addColorStop(0,'rgba('+ink+','+most+')');cloud.addColorStop(1,'rgba('+ink+',0)')
          c.fillStyle=cloud;c.fillRect(a-r,b-r,r*2,r*2)
        }
      }
      for(let i=0;i<1500;i++)mark(next()*512,next()*512,.6+next()*1.1,.6+next()*1.1,'rgba(90,80,64,'+next()*.1+')')
    }
  }),true)
}
