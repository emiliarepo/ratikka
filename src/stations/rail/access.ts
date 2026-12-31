import {finite,list,numbers,record} from '../../core/rc.js'
import {subtractVolume,type Boundary} from '../parts/access/shell-opening.js'
import type {Lift} from './lift.js'
import {clamp} from '../../core/route.js'
import {xyz,type Batch,type LinePose,type Point} from '../../render/mesh.js'
import {glowing,StationBatch} from './station-batch.js'

/** The stone of the platforms. */
export const slab=0xb4afa4

export interface Access {id:string,points:Point[],width:number,steps:number,covered:boolean,fullRails?:boolean}

export function accessData(v:unknown):v is Access{
  if(!record(v)||typeof v.id!=='string'||!finite(v.width)||v.width<=0||
    !finite(v.steps)||!Number.isInteger(v.steps)||v.steps<0||v.steps>200||
    typeof v.covered!=='boolean'||v.fullRails!==undefined&&typeof v.fullRails!=='boolean'||
    !list(v.points)||v.points.length<2)return false
  let last:Point|undefined
  for(const p of v.points){
    if(!numbers(p)||p.length!==3||last&&Math.hypot(last[0]-p[0],last[2]-p[2])<.01)return false
    last=[p[0],p[1],p[2]]
  }
  return !v.steps||v.points.length===2
}

export function accessDeck({points,width,steps,id,covered,fullRails}:Access,m:Batch,lift?:Lift){
  const runs=points.slice(1).map((b,i)=>{
    const a=points[i],dx=b[0]-a[0],dz=b[2]-a[2],len=Math.hypot(dx,dz),rise=b[1]-a[1]
    const p={x:a[0],y:a[1],z:a[2],tx:dx/len,tz:dz/len}
    const at=(s:number)=>steps?Math.ceil(s*steps/len)/steps*rise:s/len*rise
    const steel=0x434a4f,stone=0xb2aaa0
    if(steps){
      const run=len/steps
      for(let j=1;j<=steps;j++){
        m.axis(p,0,j*rise/steps-.22,(j-.5)*run,width,.44,run+.002,stone)
        m.axis(p,0,j*rise/steps+.003,(j-1)*run+.022,width,.01,.044,0xf1dfae)
      }
      // The way down starts with a riser below the edge of the floor.
      if(rise<0)m.axis(p,0,rise/steps/2-.01,-.02,width,-rise/steps,.04,stone)
      // A flight between landings can keep both handrails to the ends. Elsewhere,
      // leave room to turn across the bottom and the level tread at the head.
      const foot=fullRails?0:Math.min(.35,len/4),head=fullRails?0:Math.min(.35+run,len/4)
      const start=rise<0?head:foot,end=len-(rise<0?foot:head)
      const rails=m instanceof StationBatch?m.solid:m,count=Math.ceil((end-start)/1.6)
      for(const side of [-1,1]){
        const r=side*width/2,rail=(s:number,h:number)=>xyz(p,r,h+s*rise/len,s)
        for(let j=0;j<=count;j++){
          const s=start+(end-start)*j/count,base=at(s)-.03
          m.post(xyz(p,r,base,s),.034,1.01+s*rise/len-base,steel)
        }
        for(const h of [.59,1])rails.beam(rail(start,h),rail(end,h),.057,.057,steel)
      }
    }else{
      const paved=m instanceof StationBatch
      if(paved)m.floor.quad(xyz(p,-width/2,0,-.12),xyz(p,width/2,0,-.12),xyz(p,width/2,rise,len+.12),xyz(p,-width/2,rise,len+.12),slab)
      // The concrete ends just below the paving.
      const thick=paved?.33:.34
      m.beam(xyz(p,0,thick/2-.34,-.12),xyz(p,0,rise+thick/2-.34,len+.12),width,thick,stone)
    }
    if(id==='w464957442'){
      for(const side of [-1,1]){
        const r=side*(width/2-.045)
        for(const h of [.48,1.04])m.beam(xyz(p,r,h),xyz(p,r,h,len),.048,.048,steel)
        for(const s of [.03,len/2,len-.03])m.post(xyz(p,r,0,s),.034,1.05,steel)
      }
    }
    if(covered){
      // Leave the platform stair and lift junction open on the island side.
      const ceiling=(a:number,b:number,left:number,right:number)=>{
        if(b<=a)return
        const r=(left+right)/2
        m.beam(xyz(p,r,3.54+at(a),a),xyz(p,r,3.54+at(b),b),right-left,.43,0x939594)
      }
      const edge=width/2+.25
      const shaft=lift?(lift.center[0]-p.x)*p.tx+(lift.center[1]-p.z)*p.tz:Infinity
      const start=Math.max(-.06,shaft-.89),end=Math.min(len+.06,shaft+.89)
      if(start<end){
        ceiling(-.06,start,-edge,edge)
        ceiling(start,end,-edge,.92)
        ceiling(end,len+.06,-edge,edge)
      }else ceiling(-.06,len+.06,-edge,edge)
      for(const side of [-1,1]){
        const r=side*(width/2+.1)
        const start=side===1&&i===0&&id==='w911332947'?3:0
        const end=side===1&&id==='w28867947'?len-2:len
        if(end>start)m.beam(xyz(p,r,1.64+at(start),start),xyz(p,r,1.64+at(end),end),.2,3.45,0xc0c3c0)
      }
      for(let s=1;s<len;s+=4)m.axis(p,0,3.29+at(s),s,.22,.07,1.65,glowing)
    }
    return {p,len,at}
  })
  return (x:number,z:number,y:number)=>{
    if(!Number.isFinite(y))return null
    for(const {p,len,at} of runs){
      const s=(x-p.x)*p.tx+(z-p.z)*p.tz,r=(z-p.z)*p.tx-(x-p.x)*p.tz
      if(s<-.12||s>len+.12||Math.abs(r)>width/2)continue
      const h=p.y+at(clamp(s,0,len))
      if(Math.abs(h-y)>.62)continue
      return {x,z,y:h,blocked:false,kind:steps?'steps':'passage',id,object:p}
    }
    return null
  }
}

export type Walk=ReturnType<typeof accessDeck>

/** Overlapping stairs and landings prefer the first surface in the station plan. */
export function deckAt(walks:readonly Walk[],x:number,z:number,y:number){
  for(const walk of walks){
    const hit=walk(x,z,y)
    if(hit)return hit
  }
  return null
}

/** The main line draws routes in plan order but tests the newest stair first. */
export function platformRoutes(m:StationBatch){
  const paths:Walk[]=[]
  function route(p:LinePose,id:string,width:number,steps:number,...line:Point[]){
    const points=line.map(([r,y,s])=>xyz(p,r,y,s))
    const deck=accessDeck({id,width,steps,points,covered:false},m)
    if(steps)paths.unshift(deck)
    else paths.push(deck)
  }
  return {paths,route}
}

/** Space for a walker and the rails of a flight through the end wall of a railway bridge.
 * Follow the slope from either end. Allow one riser above the line between landings. */
export function stairOpenings(paths:readonly Access[]){
  return paths.filter(path=>path.steps>0).map(({points:[a,b],width,steps}):Boundary[]=>{
    const dx=b[0]-a[0],dz=b[2]-a[2],len=Math.hypot(dx,dz),tx=dx/len,tz=dz/len
    const rise=b[1]-a[1],grade=rise/len,half=width/2+.1
    const along=tx*a[0]+tz*a[2],across=tx*a[2]-tz*a[0],base=a[1]-grade*along
    return [
      {normal:[tx,0,tz],offset:along},{normal:[-tx,0,-tz],offset:-along-len},
      {normal:[-tz,0,tx],offset:across-half},{normal:[tz,0,-tx],offset:-across-half},
      {normal:[-tx*grade,1,-tz*grade],offset:base-.25},
      {normal:[tx*grade,-1,tz*grade],offset:-base-2.4-Math.abs(rise)/steps}
    ]
  })
}

export function bridgeEnd(m:Batch,u:Point,v:Point,foot:number,openings:ReturnType<typeof stairOpenings>){
  const wall:Point[]=[u,v,[v[0],foot,v[2]],[u[0],foot,u[2]]],stone=0x78766e
  let pieces:ReturnType<typeof subtractVolume>=[wall]
  for(const opening of openings)pieces=pieces.flatMap(piece=>subtractVolume(piece,opening))
  for(const face of pieces){
    if(face.length===4){m.quad(face[0],face[1],face[2],face[3],stone);continue}
    const start=m.p.length/3
    for(const point of face)m.vertex(point,stone)
    for(let i=2;i<face.length;i++)m.i.push(start,start+i-1,start+i)
  }
}
