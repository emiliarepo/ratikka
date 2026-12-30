import * as T from 'three'
import {inside,type Residence} from './layout.js'
import {frame,type Instance} from './place.js'
import {limed} from './units.js'
import {accentOf,chance,slabHouse} from './typology.js'
import {paintedWalls,type Opening,type PaintedWall} from '../index.js'
import {streetRows} from '../shopfronts/model.js'
import {localSurface,type Building,type Tile} from '../../ground/spatial.js'
import type {Polygon} from '../walls.js'
import type {Balcony} from './balconies.js'

const concrete=0x9d9a92,metal=0xb9bcba,dark=0x3d4244,cap=0x5b6062
const pale=new T.Color(.74,.73,.69)
/** Enamelled sheet of the seventies, dulled by the years. */
const enamel=[0x4f706c,0x8a5238,0x6b7c8c,0xa8834a]
/** Free height below a stack that does not reach the ground, over a path or a door and over a carriageway. */
const HEADROOM=2.7,VANS=4.4
const carriageways=new Set([7,8,13,16,18,20,22])

/** What lies under a stack: the highest ground, the lowest, and how much free height that needs. 0 lets the stack stand on the ground.
 * Nothing where the house itself or another one is in the way. */
function below(tile:Tile,b:Slab,x:number,z:number,dx:number,dz:number,w:number,depth:number){
  let high=-Infinity,low=Infinity,free=0
  for(let i=0,n=Math.ceil(w/.6);i<=n;i++)for(const d of [.28,depth*.6,depth+.15]){
    const u=w*(i/n-.5),X=x+dx*u-dz*d,Z=z+dz*u+dx*d
    if(inside(b,X,Z)||tile.buildings.some(o=>o!==b&&o.id!==b.id&&inside(o,X,Z)))return
    const {y,id,blocked}=localSurface(tile,X,Z)
    high=Math.max(high,y);low=Math.min(low,y)
    if(carriageways.has(id))free=VANS
    else if(blocked&&d>1)free=Math.max(free,HEADROOM)
  }
  return {high,low,free}
}

/** What all towers of one house share. The seed decides, so no two neighbours need look alike. */
export function characterOf(seed:number){
  const own=(salt:number)=>chance(seed,salt)
  return {
    /** Every balcony bay, every other one, or the outer ones. */
    bays:own(41)<.6?'all' as const:own(41)<.82?'other' as const:'outer' as const,
    depth:1.35+.35*own(42),reach:.5+.12*own(43),
    /** A solid front over a part of the width with a rail beside it, over all of it, or a rail alone. */
    front:own(44)<.5?'split' as const:own(44)<.82?'solid' as const:'rail' as const,
    share:.52+.16*own(45),left:own(46)<.5,
    /** Walls on both sides, or on one with a rail and a post on the other. */
    walls:own(47)<.6?2 as const:1 as const,
    glazed:own(48)<.3?.75:own(48)<.6?.2:0,
    /** The paint of the fronts: pale, that of the gables, or enamel. */
    paint:own(49)<.6?'pale' as const:own(49)<.75?'accent' as const:'enamel' as const,
    enamel:enamel[Math.floor(own(50)*enamel.length)],
  }
}

/** A side wall that reaches the ground, for the walls that stop people. */
export type Barrier=[id:string,poly:Polygon]
export interface Tower {
  x:number;z:number;dx:number;dz:number;w:number;depth:number
  /** Height of the ground, or of the lowest slab where a door needs the room, and of the roof. */
  foot:number;top:number;grounded:boolean;ground:number
  /** Heights of its floors, and the storey of the first. */
  floors:readonly number[];first:number
}

type Slab=Building & Pick<Residence,'seed'|'base'|'top'>
/** The balcony stacks of a slab house. They stand on the bays that the wall glazes from floor to ceiling, and keep off all other windows. */
export function towersOf(b:Slab,painted:NonNullable<ReturnType<typeof paintedWalls>>,tile:Tile,fronts?:unknown):Tower[]{
  const out:Tower[]=[],{walls,storey,levels}=painted,own=characterOf(b.seed)
  const upright=walls.filter(w=>w.upright&&w.spans>2&&w.pitch>2.3&&w.pitch<4.6)
  const longest=Math.max(0,...upright.map(w=>w.hi-w.lo)),rows=streetRows(fronts)
  // The stairs of a long block take its shaded side. A tower block has balconies all round.
  const long=upright.some(w=>w.hi-w.lo<longest*.6)||longest>34
  for(const wall of upright){
    if(wall.hi-wall.lo<longest*(long?.45:.3)||long&&(Math.abs(wall.dx)>.15?wall.dx<0:wall.dz<0))continue
    const columns=new Map<number,Opening[]>()
    for(const o of wall.openings)if(o.bay){const [i]=o.bay;columns.set(i,[...columns.get(i)??[],o])}
    const bays:number[]=[]
    for(let i=0;i<wall.spans;i++)if((i+b.seed%251)%3===0)bays.push(i)
    const chosen=own.bays==='all'||bays.length<3||own.bays==='outer'&&bays.length>4?bays:own.bays==='other'?bays.filter((_,k)=>k%2===0):bays.filter((_,k)=>k===0||k===bays.length-1)
    for(const i of chosen){
      const stack=(columns.get(i)??[]).filter(o=>o.bay![1]>0&&!o.door&&o.top-o.bottom>storey*.8).sort((a,c)=>a.bay![1]-c.bay![1])
      const middle=wall.lo+(i+.5)*wall.pitch
      if(stack.length<3)continue
      let left=Math.max(wall.lo+.02,middle-wall.pitch*own.reach),right=Math.min(wall.hi-.02,middle+wall.pitch*own.reach)
      for(const o of wall.openings)if(o.bay?.[0]!==i){
        if(o.right<middle)left=Math.max(left,o.right+.1)
        else if(o.left>middle)right=Math.min(right,o.left-.1)
      }
      // Both sides as wide as the narrower one, so that the door stays in the middle.
      const half=Math.min(middle-left,right-middle),w=half*2
      if(w<2.3||stack.some(o=>o.left<middle-half+.05||o.right>middle+half-.05))continue
      const at=wall.at(middle,stack[0].bottom),{dx,dz}=wall,{x,z}=at
      const first=stack[0].bay![1],last=stack[stack.length-1].bay![1]
      if(stack.length!==last-first+1||last<levels-2)continue
      if(!inside(b,x+dz*.3,z-dx*.3)||!wall.covers(middle-half+.05,middle+half-.05,b.base+first*storey+.05,b.base+(last+1)*storey-.25))continue
      const ground=below(tile,b,x,z,dx,dz,w,own.depth)
      if(!ground)continue
      if(rows.some(({wall:[a,c,u,v]})=>{
        const l=Math.hypot(u-a,v-c),t=((x-a)*(u-a)+(z-c)*(v-c))/l
        return t>-w/2&&t<l+w/2&&Math.abs((x-a)*(v-c)-(z-c)*(u-a))<l*1.4
      }))continue
      const door=(columns.get(i)??[]).some(o=>o.door),free=Math.max(ground.free,door?HEADROOM:0),floors:number[]=[]
      for(let j=first;j<=last;j++)if(b.base+j*storey>=ground.high+(free||1.9))floors.push(b.base+j*storey)
      if(floors.length<3)continue
      out.push({x,z,dx,dz,w,depth:own.depth,grounded:!free,ground:ground.high,foot:free?floors[0]-.2:ground.low-.3,top:b.base+(last+1)*storey,floors,first:last+1-floors.length})
    }
  }
  return out
}

/** The balcony towers of a slab house and the cladding of its stairs. The two tones are those of the house. */
export function balconyTowers(b:Slab,shell:unknown,tile:Tile,fronts:unknown,near:boolean,solids:Instance[],panes:Instance[],flats?:Balcony[],barriers?:Barrier[]){
  if(!slabHouse(b))return
  const painted=paintedWalls(shell,tile.x+96,tile.z+96,fronts,tile.h)
  if(!painted)return
  const own=characterOf(b.seed),wall=new T.Color(painted.paint),white=limed(pale,wall),accent=new T.Color(accentOf(b.seed))
  const front=own.paint==='pale'?white:own.paint==='accent'?accent:new T.Color(own.enamel)
  for(const t of towersOf(b,painted,tile,fronts)){
    const {x,z,dx,dz,w,depth,foot,top,floors}=t,box=frame(solids,x,z,dx,dz),sheet=frame(panes,x,z,dx,dz)
    const thick=.17,crest=top+.16,side=own.left?-1:1,open=own.walls===1?-side:0
    for(const s of [-1,1])if(s!==open)box(s*(w/2-thick/2),(foot+crest)/2,depth/2,thick,crest-foot,depth+.04,white)
    if(t.grounded){
      const plot=(l:number,r:number):Barrier=>[b.id,[[[l,0],[r,0],[r,depth],[l,depth]].map(([u,d]):[number,number]=>[x+dx*u-dz*d,z+dz*u+dx*d])]]
      // Nobody stoops below a first floor that hangs low.
      if(floors[0]-.2-t.ground<2.2)barriers?.push(plot(-w/2,w/2))
      else for(const s of [-1,1])if(s!==open)barriers?.push(plot(s*(w/2-thick/2)-thick/2,s*(w/2-thick/2)+thick/2))
    }
    // The post stands where the solid part of the front ends, and carries the open corner.
    const inner=w-thick*2,solid=own.front==='solid'?1:own.front==='rail'?0:own.share
    const span=open?inner+thick:inner,centre=open?open*thick/2:0
    const seam=centre+side*(span/2-span*solid)
    if(near){
      if(solid>0&&solid<1)box(seam,(foot+crest)/2,depth-.05,.07,crest-foot,.07,metal)
      if(open)box(open*(w/2-.05),(foot+crest)/2,depth-.05,.08,crest-foot,.08,metal)
    }
    floors.forEach((y,k)=>{
      box(centre,y-.08,depth/2,span,.17,depth-.03,concrete)
      if(!near){
        if(solid>0)box(centre+side*(span-span*solid)/2,y+.47,depth-.05,span*solid,.96,.09,front)
        return
      }
      const storey=t.first+k
      if(solid>0){
        const wide=span*solid-.02,mid=centre+side*(span-wide)/2
        box(mid,y+.46,depth-.02,wide,1.02,.09,front)
        box(mid,y+.985,depth-.02,wide+.01,.035,.12,metal)
      }
      if(solid<1){
        const wide=span*(1-solid)-.06,mid=centre-side*(span-wide)/2
        for(const h of [.1,1])box(mid,y+h,depth-.05,wide,.04,.045,metal)
        for(let i=1,n=Math.round(wide/.13);i<n;i++)box(mid+(i/n-.5)*wide,y+.55,depth-.05,.018,.88,.018,metal)
      }
      if(open){
        for(const h of [.1,1])box(open*(w/2-.05),y+h,depth/2,.045,.04,depth-.1,metal)
        for(let i=1,n=Math.round(depth/.13);i<n;i++)box(open*(w/2-.05),y+.55,i/n*depth-.05,.018,.88,.018,metal)
      }
      const step=(floors[1]-floors[0]),glazed=chance(b.seed+storey*97+Math.round(x*3+z*5),51)<own.glazed
      flats?.push({x:x+dx*centre,z:z+dz*centre,dx,dz,floor:y,w:span,depth,rail:1,glazed,storey,ceiling:step-.17,bare:true})
      if(glazed){
        const high=step-1.2
        sheet(centre,y+1.01+high/2,depth-.03,span,high,1,new T.Color(Math.round(span/.7),chance(b.seed+storey,52),.5))
        for(let i=0,n=Math.round(span/.7);i<=n;i++)box(centre+(i/n-.5)*(span-.03),y+1.01+high/2,depth-.03,.03,high,.035,metal)
      }
    })
    box(centre,top+.02,depth/2,span,.16,depth-.03,concrete)
    box(0,crest+.03,depth/2+.02,w+.1,.07,depth+.1,cap)
  }
  // An extruded house has a glazed stair of its own.
  if(b.mesh)for(const face of painted.walls)stairCladding(b,face,painted,tile,accent,solids)
}

/** The bay of the stairs has narrow windows. Its wall stands a hand's breadth in front of the panels, in the tone of the gables, and rises over the roof. */
function stairCladding(b:Slab,wall:PaintedWall,{storey,levels}:{storey:number;levels:number},tile:Tile,accent:T.Color,solids:Instance[]){
  if(!wall.upright||wall.spans<4||wall.pitch<2.4||wall.pitch>4.6||wall.hi-wall.lo<9)return
  const i=Math.floor(wall.spans*.51),lo=wall.lo+i*wall.pitch+.02,hi=lo+wall.pitch-.04
  const holes=wall.openings.filter(o=>o.bay?.[0]===i).sort((a,c)=>a.bottom-c.bottom),upper=holes.filter(o=>o.bay![1]>0)
  if(upper.length<2||upper.some(o=>o.right-o.left>wall.pitch*.45))return
  const top=b.base+levels*storey,out=.13,from=b.base+storey
  if(!wall.covers(lo,hi,from,top-.3)||(i+b.seed%251)%3===0)return
  const {dx,dz}=wall,{x,z}=wall.at((lo+hi)/2,from),mid=(lo+hi)/2,box=frame(solids,x,z,dx,dz)
  if(localSurface(tile,x-dz*.4,z+dx*.4).y>from-.4||!inside(b,x+dz*.3,z-dx*.3))return
  const block=(l:number,r:number,low:number,high:number)=>{if(r-l>.05&&high-low>.05)box((l+r)/2-mid,(low+high)/2,out/2,r-l,high-low,out,accent)}
  const left=Math.min(...upper.map(o=>o.left))-.05,right=Math.max(...upper.map(o=>o.right))+.05,crest=top+.7
  block(lo,left,from,crest);block(right,hi,from,crest)
  let low=from
  for(const o of upper){block(left,right,low,o.bottom-.05);low=o.top+.04}
  block(left,right,low,crest)
  box(0,crest+.03,out/2,hi-lo+.08,.06,out+.3,cap)
}
