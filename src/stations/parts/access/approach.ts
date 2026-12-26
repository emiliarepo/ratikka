import type {Batch,Point} from '../platforms/frame.js'
import {footprint} from './footprint.js'

// Raised paving between a ticket hall and the street. All coordinates are
// station metres [along, height, across].
export interface Pad {
  l:number;r:number;back:number;front:number;y:number
  // Bottom of the retaining edge. Omit it where trains pass under the slab.
  skirt?:{north?:number;south?:number;west?:number;east?:number}
  // Low edges next to matching ground need no railing. Screens guard open track.
  rails?:false|'screen'
  color?:number
}
export interface Walkway {
  points:readonly Point[]
  half:number
  steps?:true
  // Bottom of the piers. Omit it for a deck that rests on its own supports.
  piers?:number
  roof?:'open'|'enclosed'
  rails?:false
  color?:number
}
export interface Approach {
  pads:readonly Pad[]
  ways:readonly Walkway[]
  // Rails stop here because another surface carries on.
  joins?:readonly Pick<Pad,'l'|'r'|'back'|'front'>[]
}

const steel=0x4b555d,rail=0x9aa3a8,edge=0x93948f,paving=0xa9a49b
const upLight=[1,1,1,1],sideLight=[.52,.52,.72,.72],underLight=[.36,.36,.36,.36]
const inside=(p:Pick<Pad,'l'|'r'|'back'|'front'>,x:number,z:number,pad=0)=>
  x>=p.l-pad&&x<=p.r+pad&&z>=p.back-pad&&z<=p.front+pad

function project({points}:Walkway,x:number,z:number,y:number|undefined){
  let found:{distance:number;y:number}|undefined
  for(let i=1;i<points.length;i++){
    const [a,b,c]=points[i-1],[d,e,f]=points[i],u=d-a,v=f-c,n=u*u+v*v
    const raw=((x-a)*u+(z-c)*v)/n,overlap=.25/Math.sqrt(n)
    // Bends are rounded. The two free ends stay square and lap the next slab.
    if(raw<-overlap&&i===1||raw>1+overlap&&i===points.length-1)continue
    const t=Math.max(0,Math.min(1,raw)),distance=Math.hypot(x-a-u*t,z-c-v*t),h=b+(e-b)*t
    if(!found||(y===undefined?distance<found.distance:Math.abs(h-y)<Math.abs(found.y-y)))found={distance,y:h}
  }
  return found
}

export function approachFloor({pads,ways}:Approach,x:number,y:number,z:number,reach=.3){
  let level:number|undefined
  const offer=(h:number)=>{
    if(Math.abs(h-y)<=reach&&(level===undefined||Math.abs(h-y)<Math.abs(level-y)))level=h
  }
  for(const p of pads)if(inside(p,x,z))offer(p.y)
  for(const w of ways){
    const at=project(w,x,z,undefined)
    if(at&&at.distance<=w.half-.3)offer(at.y)
  }
  return level
}

// Remove soil that would cross the paving, down to its underside.
export function approachCuts({pads,ways}:Approach,world:(p:Point)=>Point){
  const plan=(x:number,z:number):[number,number]=>{const p=world([x,0,z]);return [p[0],p[2]]}
  const base=world([0,0,0])[1]
  const rows=pads.map(({l,r,back,front,y})=>
    footprint([[plan(l,back),plan(r,back),plan(r,front),plan(l,front)]],base+y-.4,base+y+1.6))
  for(const {points,half} of ways)for(let i=1;i<points.length;i++){
    const [a,b,c]=points[i-1],[d,e,f]=points[i],n=Math.hypot(d-a,f-c),u=(c-f)/n*half,v=(d-a)/n*half
    // The underside rises with the steps. A cut at the foot height would
    // remove the pavement a player can see under the upper landing.
    const start=plan(a-u,c-v),end=plan(d-u,f-v)
    const dx=end[0]-start[0],dz=end[1]-start[1],slope=(e-b)/(dx*dx+dz*dz)
    const low=base+b-.3
    rows.push(footprint([[start,end,plan(d+u,f+v),plan(a+u,c+v)]],
      b===e?low:{height:low,grade:[dx*slope,dz*slope]},base+Math.max(b,e)+1.6))
  }
  return rows
}

function sections({points,half}:Walkway){
  return points.map((p,i)=>{
    const before=points[Math.max(0,i-1)],after=points[Math.min(points.length-1,i+1)]
    const normal=(a:Point,b:Point)=>{const n=Math.hypot(b[0]-a[0],b[2]-a[2])||1;return [(a[2]-b[2])/n,(b[0]-a[0])/n]}
    const first=i?normal(before,p):normal(p,after),last=i<points.length-1?normal(p,after):first
    const u=first[0]+last[0],v=first[1]+last[1],scale=2*half/Math.max(.8,u*u+v*v)
    const at=(side:number):Point=>[p[0]+side*u*scale,p[1],p[2]+side*v*scale]
    return [at(-1),at(1)] as const
  })
}
const mix=(a:Point,b:Point,t:number):Point=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t]
const lift=([x,y,z]:Point,h:number):Point=>[x,y+h,z]

function wall(batch:Batch,a:Point,b:Point,low:number,high:number,color:number){
  batch.quad(lift(a,low),lift(b,low),lift(b,high),lift(a,high),color,sideLight)
}
function balustrade(solid:Batch,glass:Batch,a:Point,b:Point,screen=false){
  const top=screen?2.1:1.1
  solid.box(a[0],a[1],a[2],.07,top,.07,steel)
  wall(solid,a,b,top-.07,top,rail)
  if(screen)wall(solid,a,b,1.02,1.09,rail)
  wall(solid,a,b,.09,.15,steel)
  wall(glass,a,b,.17,top-.09,0xa9c6cd)
}

export function drawApproach(approach:Approach,solid:Batch,glass:Batch,tracks:(z:number)=>boolean){
  const {pads,ways,joins=[]}=approach
  const carried=(self:Pad|Walkway,x:number,z:number,y:number)=>joins.some(j=>inside(j,x,z))||
    pads.some(p=>p!==self&&Math.abs(p.y-y)<.5&&inside(p,x,z,.05))||
    ways.some(w=>{
      if(w===self)return false
      const at=project(w,x,z,undefined)
      return !!at&&at.distance<w.half+.05&&Math.abs(at.y-y)<.5
    })
  for(const p of pads){
    const {l,r,back,front,y,skirt={},color=paving}=p
    // Alternate courses share edges, so the joints cannot flicker.
    const count=Math.ceil((r-l)/1.2),w=(r-l)/count
    for(let i=0;i<count;i++)solid.box(l+(i+.5)*w,y-.35,(back+front)/2,w,.35,front-back,i%2?color:color-0x050505)
    for(const [side,from,to] of [
      ['north',[l,back],[r,back]],['south',[l,front],[r,front]],['west',[l,back],[l,front]],['east',[r,back],[r,front]],
    ] as const){
      const dx=to[0]-from[0],dz=to[1]-from[1],n=Math.ceil((dx+dz)/1.5),bottom=skirt[side]
      if(bottom!==undefined){
        const x=(from[0]+to[0])/2,z=(from[1]+to[1])/2
        solid.box(x,bottom,z,dx||.3,y-.36-bottom,dz||.3,edge)
      }
      if(p.rails===false)continue
      for(let i=0;i<n;i++){
        const a:Point=[from[0]+dx*i/n,y,from[1]+dz*i/n],b:Point=[from[0]+dx*(i+1)/n,y,from[1]+dz*(i+1)/n]
        const out=side==='north'||side==='west'?-.35:.35
        if(!carried(p,(a[0]+b[0])/2+(dz?out:0),(a[2]+b[2])/2+(dx?out:0),y))balustrade(solid,glass,a,b,p.rails==='screen')
      }
    }
  }
  for(const way of ways){
    const rows=sections(way),{points,color=paving,half}=way
    let travelled=0
    for(let i=1;i<rows.length;i++){
      const [a,b]=rows[i-1],[c,d]=rows[i],p=points[i-1],q=points[i]
      const length=Math.hypot(q[0]-p[0],q[2]-p[2]),count=Math.ceil(length/(way.steps?.34:1.5))
      for(let j=0;j<count;j++){
        let west=mix(a,c,j/count),east=mix(b,d,j/count),west2=mix(a,c,(j+1)/count),east2=mix(b,d,(j+1)/count)
        const tone=j%2?color:color-0x050505
        if(way.steps){
          const high=Math.max(west[1],west2[1])
          wall(solid,west[1]<west2[1]?west:west2,east[1]<east2[1]?east:east2,0,Math.abs(west[1]-west2[1]),edge)
          for(const at of [west,east,west2,east2])at[1]=high
        }
        solid.quad(west,west2,east2,east,tone,upLight)
        solid.quad(lift(west,-.42),lift(west2,-.42),lift(east2,-.42),lift(east,-.42),edge,underLight)
        for(const [m,n,side] of [[west,west2,-1],[east,east2,1]] as const){
          wall(solid,m,n,-.42,-.001,edge)
          const x=(m[0]+n[0])/2,z=(m[2]+n[2])/2
          const u=(p[2]-q[2])/length*side,v=(q[0]-p[0])/length*side
          if(way.rails===false||carried(way,x+u*.35,z+v*.35,m[1]))continue
          if(way.roof==='enclosed'){
            if(j%2===0)solid.box(m[0],m[1],m[2],.12,3,.12,steel)
            wall(glass,m,n,.6,2.75,0x9dbfc9)
            wall(solid,m,n,0,.6,0xc9cac5)
          }else balustrade(solid,glass,m,n)
        }
        if(way.roof){
          const over=way.roof==='open'?.5:.2,w=(v:Point,o:Point):Point=>{
            const k=over/(2*half)
            return [v[0]+(v[0]-o[0])*k,v[1],v[2]+(v[2]-o[2])*k]
          }
          const e=w(west,east),f=w(west2,east2),g=w(east2,west2),h=w(east,west)
          solid.quad(lift(e,3.22),lift(f,3.22),lift(g,3.22),lift(h,3.22),0xaab0b1)
          solid.quad(lift(e,3),lift(f,3),lift(g,3),lift(h,3),0xc4c3bc,[.8,.8,.8,.8])
          wall(solid,e,f,3,3.22,0xd7d8d4);wall(solid,h,g,3,3.22,0xd7d8d4)
          if(way.roof==='open'&&j%3===0)for(const at of [west,east])solid.box(at[0],at[1],at[2],.16,3,.16,steel)
          if(j%2===0)solid.box((west[0]+east[0])/2,west[1]+2.95,(west[2]+east[2])/2,.5,.04,.5,0xfffbe8)
        }
      }
      if(way.piers!==undefined)for(let s=way.steps?4:8-travelled%14;s<length;s+=14){
        const at=mix(p,q,s/length)
        if(at[1]-way.piers<4||tracks(at[2]))continue
        solid.box(at[0],way.piers,at[2],.8,at[1]-.42-way.piers,.8,edge)
      }
      travelled+=length
    }
  }
}

// A flat canopy on slim posts. Baked cities draw mapped roofs as solid sheds.
export function drawCanopy(solid:Batch,{l,r,back,front,y,base,color=0xc9cbc8}:Pad&{base:number}){
  solid.box((l+r)/2,y,(back+front)/2,r-l,.2,front-back,color)
  const count=Math.max(1,Math.round((r-l)/5))
  for(let i=0;i<=count;i++)for(const z of [back+.25,front-.25])
    solid.box(l+.25+(r-l-.5)*i/count,base,z,.14,y-base,.14,steel)
}
