import type {Balcony} from './balconies.js'
import * as T from 'three'
import {fitsWallSpan,layout,type Plane} from './layout.js'
import {blankGable,frontScore,hallStorey} from './typology.js'
import type {Extrusion,Finish} from './dress.js'
import {besideShop,streetRows,type StreetRow} from '../shopfronts/model.js'
import {clearance,frame,type Instance} from './place.js'
import {localSurface,type Building,type Tile} from '../../ground/spatial.js'

export type Block=Extrusion & Finish & Pick<Building,'rings'>

const concrete=0xaca89f,metal=0x4a4f51,glass=0x26333a
// Fronts follow the panel colours that the facade shader paints on the same
// building, so a balcony keeps its colour as the geometry appears.
const enamel=[0x3f7474,0x3f7474,0x3f7474,0x97563f,0x97563f,0x78899a,0x78899a]
const fronts=[0xe2dfd6,0xe2dfd6,0xb9bfbf,0x8f9a9b,0xd8c9a8,0x5d676b,0xb06a50]

// Balcony stacks, glazed stairs, canopies and roof edges for a dressed block.
// Bays come from the same layout as its windows. A house with `towers` gets its balconies elsewhere.
// Where the street gives the house real shops, `fronts`, they take the ground floor.
export function decorateBlock(b:Block,tile:Tile,near:boolean,solids:Instance[],panes:Instance[],pitched:boolean,flats?:Balcony[],towers=false,fronts?:unknown){
  if(b.kind!=='apartment'&&b.kind!=='modern')return
  const {planes,edges,levels,step}=layout({...b,kind:b.kind,mesh:false})
  if(levels<3)return
  const rows=streetRows(fronts)
  const cx=tile.x+96,cz=tile.z+96,seed=b.seed%251,edge=b.tint?.fascia??metal
  let longest=0
  for(const p of planes.values())if(p.top>b.base+step*levels*.63)longest=Math.max(longest,p.hi-p.lo)
  for(const p of planes.values()){
    if(!pitched)coping(p,edges,cx,cz,solids,edge)
    const width=p.hi-p.lo
    if(p.count<3||p.pitch<2.35||p.pitch>4.2||width<longest*.45||blankGable(b,width,longest))continue
    const middle=fitsWallSpan(b,p,cx,cz,(p.lo+p.hi)/2,.5,b.base+step*1.2,b.base+step*2)
    if(!middle)continue
    if(b.seed%6===2)shopfront(b,p,tile,near,solids,panes,step,rows)
    // The wall faces (-dz,dx), and z grows southwards.
    // Homes face the sun. Stairs and front doors take the shaded side.
    const outward=middle.dx
    if(Math.abs(outward)>.15?outward<0:middle.dz<0)stairs(b,p,tile,near,solids,panes,levels,step,towers,rows)
    else if(!towers&&b.seed%5)balconies(b,p,tile,near,solids,panes,levels,step,seed,flats)
  }
}

// Roof edges, a sign band and canopies for shops, halls, schools and day care.
export function decorateHall(b:Block,tile:Tile,near:boolean,solids:Instance[],pitched:boolean){
  const large=b.type!=='pavilion'
  const {planes,edges}=layout({...b,kind:'apartment',mesh:false},b.bay)
  const cx=tile.x+96,cz=tile.z+96,edge=b.tint?.fascia??metal
  let longest=0,front=-Infinity
  for(const p of planes.values())longest=Math.max(longest,p.hi-p.lo)
  for(const p of planes.values())if(p.hi-p.lo>longest*.55)front=Math.max(front,frontScore(b.seed,p.dx,p.dz))
  const step=large?hallStorey(b.top-b.base).step:3.18
  for(const p of planes.values()){
    if(!pitched)coping(p,edges,cx,cz,solids,edge)
    const width=p.hi-p.lo
    // A continuous folded sunshade over low glazed wings. Follow each
    // uninterrupted run separately, including the returns into a courtyard.
    if(!large&&near&&width>5&&b.top-b.base<5.4){
      const y=b.top-.38
      const wall=fitsWallSpan(b,p,cx,cz,(p.lo+p.hi)/2,width/2-.09,y-.2,y+.2)
      if(wall&&clearance(tile,b,wall.x,wall.z,wall.dx,wall.dz,wall.w,.49,true)<y-2.45){
        const box=frame(solids,wall.x,wall.z,wall.dx,wall.dz)
        box(0,y,.225,wall.w,.105,.48,metal)
        box(0,y+.058,.453,wall.w,.17,.074,edge)
        const n=Math.ceil(width/3.6)
        for(let i=0;i<=n;i++)box((i/n-.5)*(wall.w-.2),y-.119,.18,.067,.135,.38,metal)
      }
    }
    if(b.type==='hall'||width<longest*.55||width<6||frontScore(b.seed,p.dx,p.dz)<=front-.03)continue
    // A canopy over the glazing, or over the middle of a school front.
    const y=b.base+step*(large?.63:.9),half=large?width/2-.3:Math.min(3.2,width/2-.3)
    const wall=fitsWallSpan(b,p,cx,cz,(p.lo+p.hi)/2,half,y-.3,y+.3)
    if(!wall)continue
    const depth=large?1.6:2.2,{x,z,dx,dz,w}=wall
    const grade=clearance(tile,b,x,z,dx,dz,w,depth,true)
    if(!(grade<y-2.2))continue
    const box=frame(solids,x,z,dx,dz)
    box(0,y,depth/2,w,.22,depth,edge)
    if(!large||near)for(let i=0,n=Math.max(1,Math.round(w/6));i<=n;i++){
      const foot=Math.max(b.base-.6,grade-.4)
      box((i/n-.5)*(w-.4),(foot+y)/2,depth-.15,.14,y-foot,.14,metal)
    }
    if(large&&wall.top>y+1.3)box(0,y+.62,.12,Math.min(w*.4,9),.85,.24,enamel[b.seed%7])
  }
}

// One block in six on a paved front has shops on the ground floor.
const paved=new Set([6,8,10,11,15,19,23,24])
function shopfront(b:Block,p:Plane,tile:Tile,near:boolean,solids:Instance[],panes:Instance[],step:number,rows:readonly StreetRow[]){
  const cx=tile.x+96,cz=tile.z+96,tone=fronts[(b.seed>>>4)%7]
  for(let i=0;i<p.count;i++){
    const u=p.lo+(i+.5)*p.pitch,wall=fitsWallSpan(b,p,cx,cz,u,p.pitch*.49,b.base+.4,b.base+step)
    if(!wall)continue
    const {x,z,dx,dz,w}=wall
    if(besideShop(rows,x,z,w/2))continue
    const surface=localSurface(tile,x-dz*2,z+dx*2)
    if(!paved.has(surface.id)||Math.abs(surface.y-b.base)>.45)continue
    const grade=clearance(tile,b,x,z,dx,dz,w,.9,true)
    if(!(Math.abs(grade-b.base)<.6))continue
    const low=Math.max(b.base,grade)+.32,high=b.base+step*.8
    if(high-low<1.5)continue
    const box=frame(solids,x,z,dx,dz)
    box(0,(low+high)/2,.05,w-.22,high-low,.12,glass)
    box(0,high+.24,.12,w+.01,.5,.24,i%3===1?enamel[(b.seed+i)%7]:tone)
    if(near){
      box(0,low-.16,.07,w+.01,.32,.16,concrete)
      frame(panes,x,z,dx,dz)(0,(low+high)/2,.125,w-.26,high-low,1,new T.Color(2,0,.5))
      if((b.seed>>>6)%3===0)box(0,high+.02,.62,w-.15,.07,1.1,tone)
    }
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

function balconies(b:Block,p:Plane,tile:Tile,near:boolean,solids:Instance[],panes:Instance[],levels:number,step:number,seed:number,flats?:Balcony[]){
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
      const glazed=!!(style%2&&(b.seed+i*7+j*13)%4)
      flats?.push({x,z,dx,dz,floor:y+.09,w,depth,rail:1.01,glazed,storey:j,ceiling:step-.18})
      if(glazed)sheet(0,y+1.12+(step-1.24)/2,depth-.02,w,step-1.24,1,
        new T.Color(Math.round(w/.8),((b.seed+j*5)%23)/23,(j%6)/6))
    }
    box(0,top+.05,depth/2+.05,w+.2,.14,depth+.12,metal)
  }
}

function stairs(b:Block,p:Plane,tile:Tile,near:boolean,solids:Instance[],panes:Instance[],levels:number,step:number,towers:boolean,rows:readonly StreetRow[]){
  const cx=tile.x+96,cz=tile.z+96,n=Math.max(1,Math.round((p.hi-p.lo)/21)),door=Math.floor(p.count*.51)
  const trim=b.postwar?0x8b9392:metal
  for(let k=0;k<n;k++){
    let i=Math.min(p.count-1,Math.floor((k+.5)*p.count/n))
    // One stair always meets the front door in the facade.
    if(Math.abs(i-door)<p.count/n/2)i=door
    // Keep off the recessed balconies. At the door, cover the recess instead.
    const recess=(at:number)=>(at+b.seed%251)%3===0
    if(i!==door&&recess(i))i+=i+1<p.count?1:-1
    // Its tower stands there.
    if(towers&&recess(i))continue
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
    if(!Number.isFinite(grade)||ground-b.base>step*.6||besideShop(rows,x,z,1.3))continue
    box(0,ground+2.52,.65,2.6,.16,1.3,trim)
    if(near){
      box(0,ground+1.12,.05,1.7,2.24,.12,glass)
      for(const side of [-1,1])box(side*1.18,ground+1.22,1.15,.08,2.44,.08,trim)
    }
  }
}
