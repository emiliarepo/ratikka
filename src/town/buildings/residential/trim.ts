import {streetRows} from '../shopfronts/model.js'
import {frame,type Instance} from './place.js'
import {inside,layout,type Plane,type Residence} from './layout.js'
import {paintedWalls,type Opening,type PaintedWall} from '../index.js'
import type {FacadeSpec} from './districts.js'
import {localSurface,type Tile} from '../../ground/spatial.js'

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
    // A storey measured from the downhill side can run into the street
    // uphill. Keep the whole course above grade, except the plinth itself.
    let grade:number|undefined
    const band=(bottom:number,top:number,out:number,depth:number,color:number,foot?:number)=>{
      if(foot===undefined){
        if(grade===undefined){
          grade=-Infinity
          const n=Math.ceil(wall.hi-wall.lo)
          for(let i=0;i<=n;i++){
            const {x,z}=wall.at(wall.lo+(wall.hi-wall.lo)*i/n,bottom)
            grade=Math.max(grade,localSurface(tile,x-wall.dz*.16,z+wall.dx*.16).y)
          }
        }
        if(bottom<grade+.12)return
      }
      for(const [left,right] of clearRuns(wall,wall.lo+.04,wall.hi-.04,bottom,top))strip(left,right,bottom,top,out,depth,color,foot)
    }
    if(profile.plinth.enabled&&wall.bottom<b.base+.2){
      // Stop under the shop windows and leave gaps for the doors.
      const sills=wall.openings.map(o=>o.bottom-b.base).filter(y=>y>.25)
      const height=Math.min(profile.plinth.height,...sills.map(y=>y-.05))
      // Project only the coping. A solid slab down to the ground would
      // cover the block joints and damp course painted on the wall.
      if(height>.08)band(b.base+.08,b.base+height,profile.plinth.depth/2+.02,profile.plinth.depth,spec.plinthColor,b.base+height-.075)
    }
    if(spec.stringCourse&&levels>=2){
      const belt=b.base+storey
      band(belt-.09,belt+.09,.065,.09,spec.slabColor)
      if(near&&!fronts)band(belt+.09,belt+.17,.10,.215,spec.trimColor)
    }
    if(near&&levels>=3&&(b.kind==='classic'||b.kind==='jugend'||b.kind==='civic')){
      const eave=b.base+levels*storey
      band(eave-.51,eave-.41,.045,.10,spec.trimColor)
      band(eave-.41,eave-.27,.078,.165,spec.slabColor)
      band(eave-.27,eave-.13,.15,.31,spec.trimColor)
      band(eave-.13,eave-.055,.2,.41,spec.trimColor)
    }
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

// Cut the casing back to a zinc sill where the wall cannot take a full surround.
// The doors and shopfronts have their own thresholds and glazing.
export function windowSills(shell:unknown,tile:Tile,fronts:unknown,batch:Instance[],surrounds?:Instance[],modelled?:(wall:PaintedWall,opening:Opening,house:{levels:number;paint:number})=>void){
  const painted=paintedWalls(shell,tile.x+96,tile.z+96,fronts,tile.h)
  if(!painted)return
  let reserved=-Infinity
  for(const row of streetRows(fronts)){
    if(row.street)reserved=Math.max(reserved,row.street.y+4.2)
    for(const shop of row.shops)reserved=Math.max(reserved,shop.y+3.68)
    for(const door of row.doors)reserved=Math.max(reserved,door.y+2.7)
  }
  for(const wall of painted.walls){
    if(!wall.upright)continue
    for(const opening of wall.openings){
      const {left,right,top,bottom,door,balcony,cellar}=opening,w=right-left,h=top-bottom
      // The ground floor of a furnished frontage belongs to its shop kit.
      // Keep thresholds, balcony doors and the mouths of loggias open.
      if(door||balcony||cellar||w<.65||h<.75||w>3.9||h>4.5||
        bottom-h*.07<reserved||h>painted.storey*.87)continue
      if(!wall.covers(left-.06,right+.06,bottom-.055,bottom+.01))continue
      const {x,z}=wall.at((left+right)/2,bottom)
      if(surrounds&&w<2.8&&h<3&&w*1.18<wall.pitch&&bottom-.065*h>reserved&&
        wall.covers(left-w*.09,right+w*.09,bottom-h*.065,top+h*.061)){
        frame(surrounds,x,z,wall.dx,wall.dz)(0,bottom,0,w,h,.235,0xbfb8ab)
        modelled?.(wall,opening,painted)
      }else frame(batch,x,z,wall.dx,wall.dz)(0,bottom,0,w+.12,.044,.085,0xc0c4c4)
    }
  }
}
