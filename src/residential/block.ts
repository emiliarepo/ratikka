import * as T from 'three'
import {fitsWallSpan,layout,type Plane} from './layout.js'
import {blankGable} from './typology.js'
import type {Extrusion,Finish} from './dress.js'
import {clearance,frame,type Instance} from './place.js'
import type {Building,Tile} from '../core/spatial.js'

type Block=Extrusion & Finish & Pick<Building,'rings'>

const concrete=0xcfccc4,metal=0x4a4f51,glass=0x26333a
// Fronts follow the panel colours that the facade shader paints on the same
// building, so a balcony keeps its colour as the geometry appears.
const enamel=[0x3f7474,0x3f7474,0x3f7474,0x97563f,0x97563f,0x78899a,0x78899a]
const fronts=[0xe2dfd6,0xe2dfd6,0xb9bfbf,0x8f9a9b,0xd8c9a8,0x5d676b,0xb06a50]

// Balcony stacks, glazed stairs, canopies and roof edges for a dressed block.
// Bays come from the same layout as its windows.
export function decorateBlock(b:Block,tile:Tile,near:boolean,solids:Instance[],panes:Instance[],pitched:boolean){
  if(b.kind!=='apartment'&&b.kind!=='modern')return
  const {planes,edges,levels,step}=layout({...b,kind:b.kind,mesh:false})
  if(levels<3)return
  const cx=tile.x+96,cz=tile.z+96,seed=b.seed%251,edge=b.tint?.fascia??metal
  let longest=0
  for(const p of planes.values())if(p.top>b.base+step*levels*.63)longest=Math.max(longest,p.hi-p.lo)
  for(const p of planes.values()){
    if(!pitched)coping(p,edges,cx,cz,solids,edge)
    const width=p.hi-p.lo
    if(p.count<3||p.pitch<2.35||p.pitch>4.2||width<longest*.45||blankGable(b,width,longest))continue
    const middle=fitsWallSpan(b,p,cx,cz,(p.lo+p.hi)/2,.5,b.base+step*1.2,b.base+step*2)
    if(!middle)continue
    // The wall faces (-dz,dx), and z grows southwards.
    // Homes face the sun. Stairs and front doors take the shaded side.
    const outward=middle.dx
    if(Math.abs(outward)>.15?outward<0:middle.dz<0)stairs(b,p,tile,near,solids,panes,levels,step)
    else if(b.seed%5)balconies(b,p,tile,near,solids,panes,levels,step,seed)
  }
}

function coping(p:Plane,edges:ReadonlySet<string>,cx:number,cz:number,solids:Instance[],tone:number){
  for(const face of p.faces)for(let i=0;i<3;i++){
    const a=face[i],c=face[(i+1)%3]
    if(!edges.has(a.id+'|'+c.id))continue
    const w=Math.hypot(c.x-a.x,c.z-a.z)
    if(w<.8||Math.abs(c.y-a.y)>.05)continue
    frame(solids,cx+(a.x+c.x)/2,cz+(a.z+c.z)/2,(c.x-a.x)/w,(c.z-a.z)/w)(0,a.y+.06,0,w+.12,.34,.2,tone)
  }
}

function balconies(b:Block,p:Plane,tile:Tile,near:boolean,solids:Instance[],panes:Instance[],levels:number,step:number,seed:number){
  const cx=tile.x+96,cz=tile.z+96,style=Math.floor(b.seed/5)%4
  const front=(b.postwar?enamel:fronts)[seed%7],depth=style===3?1.05:1.45
  for(let i=(3-seed%3)%3;i<p.count;i+=3){
    const u=p.lo+(i+.5)*p.pitch,half=p.pitch*.45
    const wall=fitsWallSpan(b,p,cx,cz,u,half,b.base+step,b.base+step*2)
    if(!wall)continue
    const {x,z,dx,dz,w}=wall
    const grade=clearance(tile,b,x,z,dx,dz,w,depth,true)
    const first=Math.max(1,Math.ceil((grade+2.42-b.base)/step))
    const last=Math.min(levels,Math.floor((wall.top-b.base+.08)/step))
    if(last-first<2)continue
    const box=frame(solids,x,z,dx,dz),sheet=frame(panes,x,z,dx,dz)
    const bottom=b.base+step*first,top=b.base+step*last-.12
    // Prefabricated stacks stand between two full-height side walls.
    if(style<2)for(const side of [-1,1])
      box(side*(w/2+.02),(bottom+top)/2-.1,depth/2,.16,top-bottom+.2,depth,b.postwar?concrete:0xdcdad3)
    for(let j=first;j<last;j++){
      const y=b.base+step*j
      if(!near){
        box(0,y+.49,depth/2+.02,w,1.16,depth,front)
        continue
      }
      box(0,y,depth/2+.02,w,.18,depth,concrete)
      box(0,y+.6,depth-.02,w,.94,.07,front)
      if(style>1)for(const side of [-1,1])box(side*(w/2-.03),y+.6,depth/2,.06,.94,depth-.1,front)
      box(0,y+1.1,depth-.02,w+.02,.05,.1,metal)
      // Many balconies have been glazed since they were built.
      if(style%2&&(b.seed+i*7+j*13)%4)sheet(0,y+1.12+(step-1.24)/2,depth-.02,w,step-1.24,1,
        new T.Color(Math.round(w/.8),((b.seed+j*5)%23)/23,(j%6)/6))
    }
    box(0,top+.05,depth/2+.05,w+.2,.14,depth+.12,metal)
  }
}

function stairs(b:Block,p:Plane,tile:Tile,near:boolean,solids:Instance[],panes:Instance[],levels:number,step:number){
  const cx=tile.x+96,cz=tile.z+96,n=Math.max(1,Math.round((p.hi-p.lo)/21)),door=Math.floor(p.count*.51)
  const trim=b.postwar?0x8b9392:metal
  for(let k=0;k<n;k++){
    let i=Math.min(p.count-1,Math.floor((k+.5)*p.count/n))
    // One stair always meets the front door in the facade.
    if(Math.abs(i-door)<p.count/n/2)i=door
    // Keep off the recessed balconies. At the door, cover the recess instead.
    const recess=(at:number)=>(at+b.seed%251)%3===0
    if(i!==door&&recess(i))i+=i+1<p.count?1:-1
    const u=p.lo+(i+.5)*p.pitch,half=recess(i)?p.pitch*.44:Math.min(.95,p.pitch*.3)
    const wall=fitsWallSpan(b,p,cx,cz,u,half,b.base+step,b.base+step*2)
    if(!wall)continue
    const {x,z,dx,dz,w}=wall,box=frame(solids,x,z,dx,dz)
    const grade=clearance(tile,b,x,z,dx,dz,2.4,1.3,true)
    const ground=Number.isFinite(grade)?Math.max(b.base,grade):b.base
    const low=Math.max(b.base+step*.98,ground+2.75),high=Math.min(wall.top-.3,b.base+step*levels-.3)
    if(high-low<step)continue
    box(0,(low+high)/2,.05,w,high-low,.12,glass)
    for(const side of [-1,1])box(side*(w/2+.05),(low+high)/2,.09,.1,high-low+.1,.2,trim)
    for(let j=1;j<levels;j++){
      const y=b.base+step*(j+.5)
      if(y>low+.3&&y<high-.3)box(0,y,.08,w,.3,.14,trim)
    }
    if(near)frame(panes,x,z,dx,dz)(0,(low+high)/2,.125,w-.04,high-low,1,new T.Color(2,0,.5))
    if(!Number.isFinite(grade)||ground-b.base>step*.6)continue
    box(0,ground+2.52,.65,2.6,.16,1.3,trim)
    if(near){
      box(0,ground+1.12,.05,1.7,2.24,.12,glass)
      for(const side of [-1,1])box(side*1.18,ground+1.22,1.15,.08,2.44,.08,trim)
    }
  }
}
