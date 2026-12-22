import {frame,type Instance} from './place.js'
import {inside,layout,type Plane,type Residence} from './layout.js'
import {paintedWalls,type PaintedWall} from '../index.js'
import type {FacadeSpec} from './districts.js'
import type {Tile} from '../../ground/spatial.js'

// Edges where a wall ends under a roof. Where a lower roof meets a taller
// wall, that wall carries on above the edge and gets no coping.
export function *eaves(planes:Iterable<Plane>,edges:ReadonlySet<string>,solids:Instance[],cx:number,cz:number){
  for(const p of planes)for(const face of p.faces)for(let i=0;i<3;i++){
    const a=face[i],c=face[(i+1)%3]
    if(!edges.has(a.id+'|'+c.id)||face[(i+2)%3].y>Math.max(a.y,c.y))continue
    const w=Math.hypot(c.x-a.x,c.z-a.z)
    if(w<1.6||Math.abs(c.y-a.y)>.45*w)continue
    const box=frame(solids,cx+(a.x+c.x)/2,cz+(a.z+c.z)/2,(c.x-a.x)/w,(c.z-a.z)/w)
    yield {box,y:(a.y+c.y)/2,w,rise:c.y-a.y}
  }
}

// Parts of a wall between two heights that no window, door or shop reaches.
export function clearRuns(wall:Pick<PaintedWall,'openings'>,left:number,right:number,bottom:number,top:number){
  const runs:[number,number][]=[]
  const cuts=wall.openings.filter(o=>o.top>bottom&&o.bottom<top).sort((a,b)=>a.left-b.left)
  let from=left
  for(const cut of cuts){
    if(cut.left-.05-from>.3)runs.push([from,cut.left-.05])
    from=Math.max(from,cut.right+.05)
  }
  if(right-from>.3)runs.push([from,right])
  return runs
}

// District plinths, courses and corner strips. They follow the floors and
// bays that the shell paints, so none of them crosses a window or a door.
export function decorateWalls(b:Residence & {landmark?:unknown},shell:unknown,tile:Tile,near:boolean,solids:Instance[],spec:FacadeSpec,fronts?:unknown){
  if(b.landmark||b.top-b.base<6)return
  const cx=tile.x+96,cz=tile.z+96,{profile}=spec
  const {planes,edges}=layout(b)
  for(const {box,y,w,rise} of eaves(planes.values(),edges,solids,cx,cz))
    box(0,y+profile.roof.copingHeight*.38,0,w+.03,profile.roof.copingHeight,profile.roof.copingDepth,spec.roofColor,rise)

  const painted=paintedWalls(shell,cx,cz,fronts,tile.h)
  if(!painted)return
  const {storey,levels}=painted
  for(const wall of painted.walls){
    if(wall.hi-wall.lo<3.2)continue
    const strip=(left:number,right:number,bottom:number,top:number,out:number,depth:number,color:number,foot=bottom)=>{
      if(!wall.covers(left,right,bottom,top))return
      const {x,z}=wall.at((left+right)/2,(bottom+top)/2),{dx,dz}=wall
      if(!inside(b,x+dz*.28,z-dx*.28)||inside(b,x-dz*.28,z+dx*.28))return
      frame(solids,x,z,dx,dz)(0,(foot+top)/2,out,right-left,top-foot,depth,color)
    }
    const band=(bottom:number,top:number,out:number,depth:number,color:number,foot?:number)=>{
      for(const [left,right] of clearRuns(wall,wall.lo+.04,wall.hi-.04,bottom,top))strip(left,right,bottom,top,out,depth,color,foot)
    }
    if(profile.plinth.enabled&&wall.bottom<b.base+.2){
      // Stop under the shop windows and leave gaps for the doors.
      const sills=wall.openings.map(o=>o.bottom-b.base).filter(y=>y>.25)
      const height=Math.min(profile.plinth.height,...sills.map(y=>y-.05))
      band(b.base+.08,b.base+height,profile.plinth.depth/2+.02,profile.plinth.depth,spec.plinthColor,Math.min(wall.bottom,b.base))
    }
    if(spec.stringCourse&&levels>=2)
      band(b.base+storey-.09,b.base+storey+.09,.065,.09,spec.slabColor)
    if(spec.ribbonBands)for(let j=1;j<levels;j++)
      band(b.base+storey*j-.17,b.base+storey*j+.17,.055,.07,spec.trimColor)

    if(!near||levels<2||wall.spans<3||wall.pitch<2.2||wall.pitch>4.5||!wall.upright)continue
    const low=b.base+storey+.12,high=b.base+storey*levels-.18
    const post=(u:number,half:number,out:number,depth:number,color:number)=>{
      if(!wall.openings.some(o=>o.left<u+half&&o.right>u-half&&o.top>low&&o.bottom<high))
        strip(u-half,u+half,low,high,out,depth,color)
    }
    if(spec.cornerPilasters)for(const side of [-1,1]){
      // A wall can carry on in line on another plane. Only a corner gets a strip.
      const end=side<0?wall.lo:wall.hi,{x,z}=wall.at(end+side*.5,low),{dx,dz}=wall
      if(!inside(b,x+dz*.3,z-dx*.3)&&!inside(b,x-dz*.3,z+dx*.3))post(end-side*.15,.12,.055,.08,spec.slabColor)
    }else if(spec.ribbonBands)
      for(let i=1;i<wall.spans;i+=2)post(wall.lo+i*wall.pitch,.055,.06,.09,spec.trimColor)
  }
}
