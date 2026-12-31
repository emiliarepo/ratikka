import {Color} from 'three'
import {streetRows,streetSign,type StreetRow} from '../shopfronts/model.js'
import {frame,type Instance} from './place.js'
import {inside,layout,type Plane,type Residence} from './layout.js'
import {paintedWalls,type Opening,type PaintedWall} from '../index.js'
import {BAND,type FacadeSpec} from './districts.js'
import {localSurface,type Tile} from '../../ground/spatial.js'
import {moulded,quarry,type Fitter} from './units.js'
import {ageOf} from './sashes.js'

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

/** How far the end of a moulding reaches past the end of its wall for each metre that it stands out, so that it meets that of the
 * next wall. It is next to nothing where there is none, and 0 where the wall goes straight on. */
function mitre(walls:readonly PaintedWall[],wall:PaintedWall,side:'left'|'right',y:number){
  const end=wall.at(side==='left'?wall.lo:wall.hi,y)
  for(const next of walls){
    if(next===wall)continue
    const at=next.at(side==='left'?next.hi:next.lo,y)
    if(Math.hypot(at.x-end.x,at.z-end.z)>.12)continue
    const [a,c]=side==='left'?[next,wall]:[wall,next],turn=Math.atan2(a.dz*c.dx-a.dx*c.dz,a.dx*c.dx+a.dz*c.dz)
    if(Math.abs(turn)<.04)return 0
    return turn>0&&turn<2.4?Math.tan(turn/2):.01
  }
  return .01
}

/** How high the glass and the doors of a shop reach above the pavement. */
const PANE=2.75
/** A ledge that ends at a shop is this long at least. */
const STUB=4
/** A pier between two shops that is shorter than this has a foot of one stone. */
const PIER=4.5
/** The parts of a wall that shops and the doors between them take, from the pavement up. Their signs hang out a little `beside` them. */
function shopSides(wall:PaintedWall,rows:readonly StreetRow[],beside=.06){
  const {x,z}=wall.at(wall.lo,wall.bottom),{dx,dz}=wall
  return rows.flatMap(({wall:[a,c,u,v],shops,doors})=>{
    const l=Math.hypot(u-a,v-c),ux=(u-a)/l,uz=(v-c)/l
    if(ux*dx+uz*dz<.9)return []
    return [...shops.map(s=>({...s,half:s.width/2+beside,high:3.7})),...doors.map(d=>({...d,half:1.02,high:3.1}))].flatMap(({x:at,y,half,high})=>{
      const X=a+ux*at-x,Z=c+uz*at-z,middle=wall.lo+X*dx+Z*dz
      return Math.abs(X*dz-Z*dx)<1.35?[{left:middle-half,right:middle+half,bottom:y-1,top:y+high}]:[]
    })
  })
}

/** The granite foot of a house, up to `high` metres above the pavement. A course under a coping runs along the whole wall below the lowest
 * sills, and where they are low another one fills the piers between the windows. On a slope it climbs in steps. `shops` reach to their frames. */
function stoneFoot({fit}:Fitter,tile:Tile,b:Residence,walls:readonly PaintedWall[],wall:PaintedWall,shops:readonly Opening[],high:number,part:'rock'|'slab',paint:Color){
  const {dx,dz}=wall,look={reach:40,trim:paint},coping={...look,deep:1.7},spot=(u:number,y:number)=>{const {x,z}=wall.at(u,y);return [x,y,z,dx,dz] as const}
  const pavement=(u:number)=>{const [x,,z]=spot(u,b.base);return localSurface(tile,x-dz*.25,z+dx*.25).y}
  const doors:Opening[]=[],windows:Opening[]=[]
  let below=high
  for(const o of wall.openings){
    const sill=o.bottom-.13-pavement((o.left+o.right)/2)
    if(o.door||o.cellar||sill<.14)doors.push({...o,left:o.left-.2,right:o.right+.2})
    else{
      windows.push({...o,left:o.left-.13,right:o.right+.13})
      below=Math.min(below,sill)
    }
  }
  /** Blocks and their coping between two heights above the street, wherever `openings` leave room for them. */
  const course=(from:number,to:number,openings:readonly Opening[],coped:boolean)=>{
    let last:{right:number;top:number}|undefined
    const close=()=>{if(coped&&last&&last.right<wall.hi-.01)fit('plinth-right',spot(last.right,last.top),[1,.055],{...coping,wide:.01})}
    const block=(i:number,start:number,each:number,whole=false)=>{
      const ground=[start,start+each/2,start+each].map(pavement),low=Math.min(...ground),street=Math.floor(Math.max(...ground)/.08)*.08
      const foot=from?street+from:low-.12,top=street+to
      if(street-low>1)return
      const runs=clearRuns({openings:openings.filter(o=>o.left<start+each&&o.right>start)},start,start+each,from?foot:low,top)
      if(whole&&(runs.length!==1||runs[0][1]-runs[0][0]<each-.01))return
      for(const [l,r] of runs){
        const [x,,z]=spot((l+r)/2,top)
        if(!wall.covers(l+.02,r-.02,street+.1,top)||!inside(b,x+dz*.28,z-dx*.28)||inside(b,x-dz*.28,z+dx*.28))continue
        // Two walls push their blocks into each other at a corner, which shows one solid stone.
        const ends=[l<wall.lo+.01?mitre(walls,wall,'left',top):0,r>wall.hi-.01?mitre(walls,wall,'right',top):0],left=l-(ends[0]>.1?.05:0),right=r+(ends[1]>.1?.05:0)
        const rows=Math.max(1,Math.round((top-foot)/.52)),tall=(top-foot)/rows
        for(let j=0;j<rows;j++)fit(`${part}-${right-left<1.2?2:(i+j+(from?1:0))%2}`,spot((left+right)/2,foot+j*tall),[right-left,tall],{...look,bay:[foot+j*tall-low,0,0,0]})
        if(!coped)continue
        if(!last||last.top!==top||last.right<l-.01){
          close()
          if(l>wall.lo+.01)fit('plinth-left',spot(l,top),[1,.055],{...coping,wide:.01})
        }
        for(const [side,u,wide] of [['left',l,ends[0]],['right',r,ends[1]]] as const)if(wide)fit('plinth-'+side,spot(u,top),[1,.055],{...coping,wide})
        fit('plinth',spot((l+r)/2,top),[r-l,.055],coping)
        last={right:r,top}
      }
    }
    // Between two shops the foot is one stone at one height, from frame to frame, or there is none, as where a cellar window
    // is in the way. Only a long pier climbs in steps like a wall.
    for(const [left,right] of shops.length?clearRuns({openings:shops.map(o=>({...o,bottom:0,top:1}))},wall.lo,wall.hi,0,1):[[wall.lo,wall.hi]]){
      const whole=!!shops.length&&right-left<PIER,n=whole?1:Math.max(1,Math.round((right-left)/2)),each=(right-left)/n
      for(let i=0;i<n;i++)block(i,left+i*each,each,whole)
    }
    close()
  }
  const second=high-below>.18
  if(below>.14)course(0,below,[...doors,...shops],!second)
  if(second)course(below,high,[...doors,...shops,...windows],true)
}

// District plinths, courses and corner strips. They follow the floors and
// bays that the shell paints, so none of them crosses a window or a door.
export function decorateWalls(b:Residence & {landmark?:unknown},shell:unknown,tile:Tile,near:boolean,batch:Instance[],spec:FacadeSpec,fronts?:unknown,fitter?:Fitter,flat=batch){
  if(b.landmark||b.top-b.base<6)return
  const cx=tile.x+96,cz=tile.z+96,{profile}=spec
  const {planes,edges}=layout(b)
  for(const {box,y,w,rise} of eaves(planes.values(),edges,batch,cx,cz))
    box(0,y+profile.roof.copingHeight*.38,0,w+.03,profile.roof.copingHeight,profile.roof.copingDepth,spec.roofColor,rise)

  const painted=paintedWalls(shell,cx,cz,fronts,tile.h)
  if(!painted)return
  const {storey,levels}=painted,plaster=moulded(painted.paint)
  /** On Ultra a band is of the same coat as its wall, a shade darker or lighter. A black or a white one looks like tape. */
  const like=(tone:number)=>fitter?new Color(tone).lerp(new Color(painted.paint),.65).getHex():tone
  const age=fitter&&ageOf(b.kind,b.year),rows=streetRows(fronts)
  for(const wall of painted.walls){
    // A curved front is a row of narrow walls. The models meet at their corners.
    if(wall.hi-wall.lo<(fitter?1:3.2))continue
    const strip=(left:number,right:number,bottom:number,top:number,out:number,depth:number,color:number,foot=bottom,solids=batch)=>{
      if(!wall.covers(left,right,bottom,top))return
      const {x,z}=wall.at((left+right)/2,(bottom+top)/2),{dx,dz}=wall
      if(!inside(b,x+dz*.28,z-dx*.28)||inside(b,x-dz*.28,z+dx*.28))return
      frame(solids,x,z,dx,dz)(0,(foot+top)/2,out,right-left,top-foot,depth,color)
    }
    // A storey measured from the downhill side can run into the street
    // uphill. Keep the whole course above grade, except the plinth itself.
    let grade:number|undefined
    const footing=()=>{
      if(grade!==undefined)return grade
      grade=-Infinity
      const n=Math.ceil(wall.hi-wall.lo)
      for(let i=0;i<=n;i++){
        const {x,z}=wall.at(wall.lo+(wall.hi-wall.lo)*i/n,b.base)
        grade=Math.max(grade,localSurface(tile,x-wall.dz*.16,z+wall.dx*.16).y)
      }
      return grade
    }
    // `clearRuns` stays 5 cm off everything. The foot of the wall meets the frame.
    const shops=shopSides(wall,rows),frames=shopSides(wall,rows,-.05)
    /** Where a ledge between two floors runs, with `beside` as what the shops take. Where the street climbs so far that it would run across
     * the glass of a shop, this wall has none, and no short piece hangs alone beside a shop. */
    const ledges=(bottom:number,top:number,beside:readonly Opening[])=>{
      if(shops.some(o=>bottom<o.bottom+1+PANE&&top>o.bottom+1))return []
      const cuts=beside.filter(o=>o.top>bottom&&o.bottom<top)
      return clearRuns({openings:[...wall.openings,...beside]},wall.lo+.04,wall.hi-.04,bottom,top)
        .filter(([left,right])=>right-left>=STUB||!cuts.some(o=>Math.abs(o.right-left)<.1||Math.abs(o.left-right)<.1))
    }
    const band=(bottom:number,top:number,out:number,depth:number,color:number,foot?:number,solids=batch)=>{
      if(foot===undefined&&bottom<footing()+.12)return
      for(const [left,right] of foot===undefined?ledges(bottom,top,shops):clearRuns({openings:[...wall.openings,...frames]},wall.lo+.04,wall.hi-.04,bottom,top))strip(left,right,bottom,top,out,depth,color,foot,solids)
    }
    /** A moulding in lengths of about 2 m, with a mitre at the corners of the house. `simple` draws what stands there for a length. */
    const mould=({fit}:Fitter,part:string,y:number,high:number,trim:number|Color,reach:number,simple:(left:number,right:number,solids:Instance[])=>void,deep=1)=>{
      for(const [from,to] of ledges(y,y+high,shopSides(wall,rows,.3))){
        const left=from<wall.lo+.05?wall.lo:from,right=to>wall.hi-.05?wall.hi:to,n=Math.max(1,Math.round((right-left)/2)),long=(right-left)/n
        const spot=(u:number)=>{const {x,z}=wall.at(u,y);return [x,y,z,wall.dx,wall.dz] as const},middle=spot((left+right)/2)
        if(!wall.covers(from,to,y,y+high)||!inside(b,middle[0]+wall.dz*.28,middle[2]-wall.dx*.28)||inside(b,middle[0]-wall.dz*.28,middle[2]+wall.dx*.28))continue
        for(let i=0;i<n;i++)simple(left+i*long,left+(i+1)*long,fit(part,spot(left+(i+.5)*long),[long,high],{reach,trim,deep}))
        for(const [side,u,end] of [['left',left,left===wall.lo],['right',right,right===wall.hi]] as const){
          const wide=end?mitre(painted.walls,wall,side,y):.01
          if(wide)fit(part+'-'+side,spot(u),[long,high],{reach,trim,deep,wide})
        }
      }
    }
    const kit=near&&wall.upright?fitter:undefined
    if(kit&&age&&profile.plinth.enabled){
      if(wall.bottom<b.base+.2)stoneFoot(kit,tile,b,painted.walls,wall,frames,profile.plinth.height,age==='modern'||age==='functional'?'slab':'rock',age==='modern'?new Color(spec.plinthColor):quarry(b.seed%251))
    }else if(profile.plinth.enabled&&wall.bottom<b.base+.2){
      // Stop under the shop windows and leave gaps for the doors.
      const sills=wall.openings.map(o=>o.bottom-b.base).filter(y=>y>.25)
      const height=Math.min(profile.plinth.height,...sills.map(y=>y-.05))
      // Project only the coping. A solid slab down to the ground would
      // cover the block joints and damp course painted on the wall.
      const {depth}=profile.plinth
      if(height>.08){
        band(b.base+.08,b.base+height,depth/2+.02,depth,spec.plinthColor,b.base+height-.075)
      }
    }
    if(spec.stringCourse&&levels>=2){
      const belt=b.base+storey
      if(kit){
        if(belt-.09>=footing()+.12)mould(kit,'course',belt-.08,.165,plaster,40,(l,r,solids)=>strip(l,r,belt-.09,belt+.09,.065,.09,like(spec.slabColor),undefined,solids))
      }else{
        band(belt-.09,belt+.09,.065,.09,like(spec.slabColor))
        if(near&&!fronts)band(belt+.09,belt+.17,.10,.215,like(spec.trimColor))
      }
    }
    if(near&&levels>=3&&(b.kind==='classic'||b.kind==='jugend'||b.kind==='civic')){
      const eave=b.base+levels*storey
      const steps=[[-.51,-.41,.045,.1,spec.trimColor],[-.41,-.27,.078,.165,spec.slabColor],[-.27,-.13,.15,.31,spec.trimColor],[-.13,-.055,.2,.41,spec.trimColor]] as const
      if(kit){
        const [part,high]=b.kind==='jugend'?['jugend',.42] as const:['classic',.5] as const
        mould(kit,part,eave-.055-high,high,plaster,60,(l,r,solids)=>{for(const [low,top,out,depth,color] of steps)strip(l,r,eave+low,eave+top,out,depth,like(color),undefined,solids)})
      }else for(const [low,top,out,depth,color] of steps)band(eave+low,eave+top,out,depth,color)
    }
    // On Ultra the wall paints the shade of these, see `coursed`.
    if(spec.ribbonBands)for(let j=1;j<levels;j++)
      band(b.base+storey*j-BAND,b.base+storey*j+BAND,.055,.07,like(spec.trimColor),undefined,fitter?flat:batch)

    // An iron grate for the air of the cellar, below some of the windows.
    if(kit&&levels>1&&spec.plinthColor)for(let i=b.seed%3;i<wall.spans;i+=3){
      const u=wall.lo+(i+.5)*wall.pitch,{x,z}=wall.at(u,b.base),y=localSurface(tile,x-wall.dz*.3,z+wall.dx*.3).y+.27
      if(wall.covers(u-.15,u+.15,y-.1,y+.1)&&![...wall.openings,...shopSides(wall,rows)].some(o=>o.left<u+.42&&o.right>u-.42&&o.bottom<y+.26&&o.top>y-.1))
        kit.fit('vent',[x,y,z,wall.dx,wall.dz],[1,1],{reach:14,out:.075})
    }

    if(!near||levels<2||wall.spans<3||wall.pitch<2.2||wall.pitch>4.5||!wall.upright)continue
    const low=b.base+storey+.12,high=b.base+storey*levels-.18
    const post=(u:number,half:number,out:number,depth:number,color:number,from=low)=>{
      if(!wall.openings.some(o=>o.left<u+half&&o.right>u-half&&o.top>from&&o.bottom<high))
        strip(u-half,u+half,from,high,out,depth,color)
    }
    /** A corner strip stands on the ledge above the street floor, or where that has none by the corner, on the foot of the wall. */
    const stand=(u:number)=>{
      const belt=b.base+storey,[bottom,top]=spec.stringCourse?[belt-.09,belt+.09]:[belt-BAND,belt+BAND]
      if(!spec.stringCourse&&!spec.ribbonBands||bottom>=footing()+.12&&ledges(bottom,top,shops).some(([l,r])=>l<u&&r>u))return low
      const {x,z}=wall.at(u,b.base),foot=localSurface(tile,x-wall.dz*.25,z+wall.dx*.25).y+(profile.plinth.enabled?profile.plinth.height-.1:-.05)
      return foot<low&&!shops.some(o=>o.left<u+.12&&o.right>u-.12)?foot:low
    }
    if(spec.cornerPilasters)for(const side of [-1,1]){
      // A wall can carry on in line on another plane. Only a corner gets a strip.
      const end=side<0?wall.lo:wall.hi,{x,z}=wall.at(end+side*.5,low),{dx,dz}=wall
      if(!inside(b,x+dz*.3,z-dx*.3)&&!inside(b,x-dz*.3,z+dx*.3))post(end-side*.15,.12,.055,.08,like(spec.slabColor),stand(end-side*.15))
    }else if(spec.ribbonBands)
      for(let i=1;i<wall.spans;i+=2)post(wall.lo+i*wall.pitch,.055,.06,.09,like(spec.trimColor))
  }
}

// Cut the casing back to a zinc sill where the wall cannot take a full surround.
// The doors and shopfronts have their own thresholds and glazing.
export function windowSills(shell:unknown,tile:Tile,fronts:unknown,batch:Instance[],surrounds?:Instance[],modelled?:(wall:PaintedWall,opening:Opening,house:{levels:number;paint:number;office:boolean},free:boolean)=>boolean){
  const painted=paintedWalls(shell,tile.x+96,tile.z+96,fronts,tile.h)
  if(!painted)return
  let reserved=-Infinity
  for(const row of streetRows(fronts)){
    if(row.street)reserved=Math.max(reserved,row.street.y+4.2)
    for(const shop of row.shops)reserved=Math.max(reserved,shop.y+3.68)
    for(const door of row.doors)reserved=Math.max(reserved,door.y+2.7)
  }
  /** Whether a shop or its door stands in front, or with `below` the name of the street hangs so little below. */
  const taken=(x:number,z:number,bottom:number,half:number,below=0)=>streetRows(fronts).some(row=>{
    const {wall:[a,c,u,v],shops,doors}=row,sign=below?streetSign(row):undefined
    const l=Math.hypot(u-a,v-c),along=((x-a)*(u-a)+(z-c)*(v-c))/l
    return Math.abs((x-a)*(v-c)-(z-c)*(u-a))<l*1.35&&(shops.some(s=>Math.abs(along-s.x)<s.width/2+half&&bottom-below<s.y+3.4)||doors.some(d=>Math.abs(along-d.x)<.85+half&&bottom-below<d.y+2.6)||
      !!sign&&Math.abs(along-sign.x)<sign.width/2+half&&Math.abs(bottom-below/2-sign.y)<(sign.height+below)/2)
  })
  for(const wall of painted.walls){
    for(const opening of wall.openings){
      const {left,right,top,bottom,door,balcony,cellar}=opening,w=right-left,h=top-bottom,at=wall.at((left+right)/2,bottom)
      const own=!!modelled&&!door&&!balcony&&!cellar&&!taken(at.x,at.z,bottom,w/2)&&wall.covers(left+.03,right-.03,bottom+.03,top-.03)&&modelled(wall,opening,painted,!taken(at.x,at.z,bottom,w/2+.2,.2))
      if(!wall.upright)continue
      // The ground floor of a furnished frontage belongs to its shop kit.
      // Keep thresholds, balcony doors and the mouths of loggias open.
      if(door||balcony||cellar||w<.65||h<.75||w>3.9||h>4.5||
        bottom-h*.07<reserved||h>painted.storey*.87)continue
      if(!wall.covers(left-.06,right+.06,bottom-.055,bottom+.01))continue
      const {x,z}=at
      if(surrounds&&w<2.8&&h<3&&w*1.18<wall.pitch&&bottom-.065*h>reserved&&
        wall.covers(left-w*.09,right+w*.09,bottom-h*.065,top+h*.061)){
        frame(surrounds,x,z,wall.dx,wall.dz)(0,bottom,0,w,h,.235,0xbfb8ab)
      }else if(!own)frame(batch,x,z,wall.dx,wall.dz)(0,bottom,0,w+.12,.044,.085,0xc0c4c4)
    }
  }
}
