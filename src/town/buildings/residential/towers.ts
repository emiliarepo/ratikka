import * as T from 'three'
import {inside,type Residence} from './layout.js'
import {frame,type Instance} from './place.js'
import {limed} from './units.js'
import {chance,secondTone,slabHouse} from './typology.js'
import {paintedWalls,type Opening,type PaintedWall} from '../index.js'
import {streetRows} from '../shopfronts/model.js'
import {localSurface,type Building,type Tile} from '../../ground/spatial.js'
import type {Polygon} from '../walls.js'
import type {Balcony} from './balconies.js'

const concrete=0x9d9a92,cap=0x5b6062
const pale=new T.Color(.74,.73,.69)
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
    depth:1.35+.35*own(42),reach:.5+.12*own(43),
    /** The solid front hides the lower half of the balcony over this share of its width. A rail takes the rest. */
    share:own(44)<.6?1:.6+.14*own(45),left:own(46)<.5,
    /** Walls on both sides, or on one with a rail and a post on the other. */
    walls:own(47)<.6?2 as const:1 as const,
    glazed:own(48)<.3?.75:own(48)<.6?.2:0,
    /** Fronts in the second tone. */
    toned:own(49)<.45,
  }
}

/** A side wall that reaches the ground, for the walls that stop people. */
export type Barrier=[id:string,poly:Polygon,foot:number]
export interface Tower {
  x:number;z:number;dx:number;dz:number;w:number;depth:number
  /** Height of the ground, or of the lowest slab where a door needs the room, and of the roof. */
  foot:number;top:number;grounded:boolean;ground:number
  /** Heights of its floors, and the storey of the first. */
  floors:readonly number[];first:number
  /** Half the width of the glass behind it. */
  glass:number
}

type Slab=Building & Pick<Residence,'seed'|'base'|'top'>
/** The balcony stacks of a slab house. They stand on the bays that the wall glazes from floor to ceiling, and keep off all other windows. */
export function towersOf(b:Slab,painted:NonNullable<ReturnType<typeof paintedWalls>>,tile:Tile,fronts?:unknown):Tower[]{
  const out:Tower[]=[],{walls,storey,levels}=painted,own=characterOf(b.seed)
  const upright=walls.filter(w=>w.upright&&w.spans>2&&w.pitch>2.3&&w.pitch<4.6)
  const longest=Math.max(0,...upright.map(w=>w.hi-w.lo)),rows=streetRows(fronts)
  for(const wall of upright){
    if(wall.hi-wall.lo<longest*.3)continue
    const columns=new Map<number,Opening[]>()
    for(const o of wall.openings)if(o.bay){const [i]=o.bay;columns.set(i,[...columns.get(i)??[],o])}
    const bays:number[]=[]
    for(let i=0;i<wall.spans;i++)if((i+b.seed%251)%3===0)bays.push(i)
    for(const i of bays){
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
      out.push({x,z,dx,dz,w,depth:own.depth,grounded:!free,ground:ground.high,foot:free?floors[0]-.2:ground.low-.3,top:b.base+(last+1)*storey,floors,first:last+1-floors.length,glass:(stack[0].right-stack[0].left)/2})
    }
  }
  return out
}

const shaded=(c:T.Color,share:number)=>c.clone().multiplyScalar(share)
const metal=new T.Color(0x8f9391),iron=new T.Color(0x4a4e50),soffit=new T.Color(0x67645e),joint=new T.Color(0x3b3a37),gravel=new T.Color(0x77736b),plinth=new T.Color(0x716d65)

/** The balcony towers of a slab house and the cladding of its stairs. The two tones are those of the house. */
export function balconyTowers(b:Slab,shell:unknown,tile:Tile,fronts:unknown,near:boolean,solids:Instance[],panes:Instance[],flats?:Balcony[],barriers?:Barrier[]){
  if(!slabHouse(b))return
  const painted=paintedWalls(shell,tile.x+96,tile.z+96,fronts,tile.h)
  if(!painted)return
  const own=characterOf(b.seed),wall=new T.Color(painted.paint),white=limed(pale,wall),second=new T.Color(...secondTone(b.seed,wall)),built=new T.Color(...secondTone(b.seed,wall,true))
  const front=own.toned?second:white,step=painted.storey
  let cloths=0
  for(const t of towersOf(b,painted,tile,fronts)){
    const {x,z,dx,dz,w,depth,foot,top,floors}=t,box=frame(solids,x,z,dx,dz),sheet=frame(panes,x,z,dx,dz)
    const thick=.17,crest=top+.16,side=own.left?-1:1,open=own.walls===1?-side:0
    for(const s of [-1,1])if(s!==open)box(s*(w/2-thick/2),(foot+crest)/2,depth/2,thick,crest-foot,depth+.04,white)
    if(t.grounded){
      const plot=(l:number,r:number):Barrier=>[b.id,[[[l,0],[r,0],[r,depth],[l,depth]].map(([u,d]):[number,number]=>[x+dx*u-dz*d,z+dz*u+dx*d])],t.ground]
      // Nobody stoops below a first floor that hangs low.
      if(floors[0]-.2-t.ground<2.2)barriers?.push(plot(-w/2,w/2))
      else for(const s of [-1,1])if(s!==open)barriers?.push(plot(s*(w/2-thick/2)-thick/2,s*(w/2-thick/2)+thick/2))
      // The walls stand on a darker base, and gravel lies between them where the ground is level. A dark one looks like a gap below the wall.
      for(const s of [-1,1])if(s!==open)box(s*(w/2-thick/2),(foot+t.ground+.16)/2,depth/2+.01,thick+.05,t.ground+.16-foot,depth+.08,plinth)
      if(near&&t.ground-foot<.36)box(0,t.ground-.05,depth/2,w-thick*2,.14,depth,gravel)
    }
    const inner=w-thick*2,span=open?inner+thick:inner,centre=open?open*thick/2:0,seam=centre+side*(span/2-span*own.share)
    if(near){
      if(own.share<1)box(seam,(foot+crest)/2,depth-.05,.06,crest-foot,.06,metal)
      if(open)box(open*(w/2-.05),(foot+crest)/2,depth-.05,.08,crest-foot,.08,metal)
    }
    floors.forEach((y,k)=>{
      const storey=t.first+k,ceiling=step-.17,luck=(salt:number)=>chance(b.seed+storey*97+Math.round(x*3+z*5),salt)
      box(centre,y-.08,depth/2,span,.17,depth-.03,concrete)
      backWall(box,near,wall,{y,ceiling,inner,glass:t.glass,side})
      const wide=span*own.share-.02,mid=centre+side*(span-wide)/2
      box(mid,y+.46,depth-.02,wide,1.02,.09,front)
      if(!near)return
      // Little light reaches the underside of the slab above.
      box(centre,y+ceiling-.012,depth/2,span-.02,.024,depth-.12,soffit)
      box(mid,y+.985,depth-.02,wide+.01,.035,.12,metal)
      if(own.share<1){
        const rail=span*(1-own.share)-.06,at=centre-side*(span-rail)/2
        for(const h of [.1,1])box(at,y+h,depth-.05,rail,.04,.045,metal)
        for(let i=1,n=Math.round(rail/.13);i<n;i++)box(at+(i/n-.5)*rail,y+.55,depth-.05,.018,.88,.018,metal)
      }
      if(open){
        for(const h of [.1,1])box(open*(w/2-.05),y+h,depth/2,.045,.04,depth-.1,metal)
        for(let i=1,n=Math.round(depth/.13);i<n;i++)box(open*(w/2-.05),y+.55,i/n*depth-.05,.018,.88,.018,metal)
      }
      const glazed=luck(51)<own.glazed,cloth=!glazed&&cloths<2&&luck(53)<.06
      if(cloth)cloths++
      flats?.push({x:x+dx*centre,z:z+dz*centre,dx,dz,floor:y,w:span,depth,rail:1,glazed,storey,ceiling,cloth,
        tower:{head:Math.min(2.14,ceiling-.25),wide:w+.1,...(k===floors.length-1?{roof:crest+.065}:{})}})
      if(glazed){
        const high=step-1.2
        sheet(centre,y+1.01+high/2,depth-.03,span,high,1,new T.Color(Math.round(span/.7),luck(52),.5))
        for(let i=0,n=Math.round(span/.7);i<=n;i++)box(centre+(i/n-.5)*(span-.03),y+1.01+high/2,depth-.03,.03,high,.035,metal)
      }
      if(!cloth)belongings(solids,t,box,luck,{y,ceiling,glazed,at:centre,span,mid,wide})
    })
    box(centre,top+.02,depth/2,span,.16,depth-.03,concrete)
    box(0,crest+.03,depth/2+.02,w+.1,.07,depth+.1,cap)
  }
  // An extruded house has a glazed stair of its own.
  if(b.mesh)for(const face of painted.walls)stairCladding(b,face,painted,tile,built,solids)
}

type Box=ReturnType<typeof frame>
/** The wall of a balcony, with a door and a window. It stands in front of the glass that the shell paints from side to side, and leaves out
 * what the two of them show. It gets darker towards the slab above. */
function backWall(box:Box,near:boolean,tone:T.Color,{y,ceiling,inner,glass,side}:{y:number;ceiling:number;inner:number;glass:number;side:number}){
  const DOOR=.86,EDGE=.2,PIER=.3,HEAD=Math.min(2.14,ceiling-.25),SILL=.88,out=.045
  // From the side of the solid front: the window, a pier, the door.
  const u=(at:number)=>side*(glass-at),window=glass*2-EDGE*2-PIER-DOOR
  const block=(from:number,to:number,low:number,high:number,colour:T.Color)=>box((u(from)+u(to))/2,y+(low+high)/2,out,Math.abs(to-from),high-low,out*2,colour)
  const start=glass-inner/2,a=EDGE,c=EDGE+window,d=c+PIER,e=d+DOOR,end=glass+inner/2
  const low=shaded(tone,.92),middle=shaded(tone,.8),high=shaded(tone,.58)
  block(start,end,HEAD,ceiling,high)
  block(start,c,.01,SILL,low)
  block(c,d,.01,HEAD,middle)
  block(start,a,SILL,HEAD,middle)
  block(e,end,.01,HEAD,middle)
  if(!near)return
  block(d,e,.01,.12,low)
  const rim=(from:number,to:number,l:number,h:number)=>box((u(from)+u(to))/2,y+(l+h)/2,out+.012,Math.abs(to-from),h-l,out*2,metal)
  for(const at of [a,c-.05,d,e-.05])rim(at,at+.05,at<d?SILL:.12,HEAD)
  rim(a,c,SILL-.03,SILL+.03)
  rim(a,e,HEAD-.05,HEAD+.01)
  rim(d+.05,e-.05,.12,.6)
}

const linen=[0xb9b09c,0xa7a79f,0x9a8f7c].map(c=>new T.Color(c)),greens=[0x3f5a2b,0x4d6b33,0x59702f].map(c=>new T.Color(c)),blooms=[0xa83f43,0xc9b7b0,0xb8863a].map(c=>new T.Color(c))
const washing=[0x8696a3,0xa08a86,0xb6b2a8].map(c=>new T.Color(c)),dish=new T.Color(0xa9aaa6)
const clay=new T.Color(0x7c4a36),wood=new T.Color(0x806246),tyre=new T.Color(0x222425),frames=[0x3a5166,0x6d2f2c,0x2f4a3a].map(c=>new T.Color(c))
/** What people keep on their balconies. Most show nothing from the street. */
function belongings(solids:Instance[],{x,z,dx,dz,depth}:Tower,box:Box,luck:(salt:number)=>number,{y,ceiling,glazed,at,span,mid,wide}:{y:number;ceiling:number;glazed:boolean;at:number;span:number;mid:number;wide:number}){
  const lot=luck(54),spot=luck(55),choose=<V>(of:readonly V[])=>of[Math.floor(luck(56)*of.length)]
  /** A bar between two points of an upright plane `d` metres in front of the wall. */
  const bar=(u0:number,h0:number,u1:number,h1:number,thick:number,colour:T.Color,d=.22,wide=thick)=>{
    const long=Math.hypot(u1-u0,h1-h0),c=(u1-u0)/long,s=(h1-h0)/long,m=(u0+u1)/2,h=(h0+h1)/2
    solids.push([new T.Matrix4().set(dx*c*long,-dx*s*wide,-dz*thick,x+dx*m-dz*d,s*long,c*wide,0,y+h,dz*c*long,-dz*s*wide,dx*thick,z+dz*m+dx*d,0,0,0,1),colour])
  }
  if(lot<(glazed?.3:.12)){
    // A roller blind, pulled down some of the way behind the rail or the glass.
    const high=(ceiling-1)*(.2+.75*spot)
    box(at,y+ceiling-.03-high/2,depth-.12,span-.1,high,.02,choose(linen))
  }else if(lot<.2&&!glazed){
    // Boxes of flowers hang on the inside of the front and show their tops.
    const long=Math.min(1.3,wide*.6),u=mid+(spot-.5)*(wide-long)
    box(u,y+.98,depth-.17,long,.16,.17,clay)
    for(let i=0,n=Math.round(long/.13);i<n;i++){
      const tall=.12+.13*((i*7+Math.floor(spot*9))%5)/4
      box(u+(i/n-.5)*long+.06,y+1.05+tall/2,depth-.17+((i%3)-1)*.03,.14,tall,.15,greens[i%3])
      if(i%2)box(u+(i/n-.5)*long+.06,y+1.06+tall,depth-.12,.06,.06,.06,choose(blooms))
    }
  }else if(lot<.29){
    const u=at+(spot-.5)*(span-.9)
    box(u,y+.44,depth*.45,.44,.05,.42,wood)
    box(u-.2,y+.72,depth*.45,.04,.56,.42,wood)
    for(const s of [-1,1])for(const d of [-.18,.18])box(u+s*.19,y+.22,depth*.45+d,.035,.44,.035,wood)
  }else if(lot<.34&&span>2.2){
    // A bicycle leans on the wall. Its wheels are rings of ten short pieces.
    const u=at+(spot-.5)*Math.max(0,span-1.9),paint=choose(frames)
    for(const s of [-1,1])for(let i=0;i<10;i++){
      const p=i*Math.PI/5,q=(i+1)*Math.PI/5
      bar(u+s*.53+Math.cos(p)*.33,.36+Math.sin(p)*.33,u+s*.53+Math.cos(q)*.33,.36+Math.sin(q)*.33,.035,tyre)
    }
    for(const [a,h,c,k] of [[-.53,.36,-.2,.85],[-.2,.85,.4,.88],[-.1,.33,.4,.88],[-.1,.33,-.2,.95],[-.53,.36,-.1,.33],[.53,.36,.38,1.03]])bar(u+a,h,u+c,k,.035,paint)
    bar(u-.32,.97,u-.08,.97,.06,tyre);bar(u+.3,1.04,u+.46,1.04,.04,iron)
  }else if(lot<.4&&!glazed){
    // A rack with washing shows its upper half over the front.
    const u=at+(spot-.5)*Math.max(0,span-1.3),d=depth*.55
    for(const e of [-.55,.55]){bar(u+e,0,u+e,1.32,.025,metal,d-.2);bar(u+e,0,u+e,1.32,.025,metal,d+.2)}
    for(const e of [-.2,0,.2])bar(u-.57,1.32,u+.57,1.32,.02,metal,d+e)
    for(let i=0;i<3;i++)box(u-.36+i*.36,y+1.33-(.26+.09*((i+Math.floor(spot*7))%3)),d+[-.2,.2,0][i],.3,.52+.18*((i+Math.floor(spot*7))%3),.02,i%2?linen[2]:choose(washing))
  }else if(lot<.44&&!glazed){
    // A dish on the end of the front: three crossed plates make it round.
    const u=mid+(spot<.5?-1:1)*(wide/2-.4)
    for(let i=0;i<3;i++){const p=i*Math.PI/3,c=Math.cos(p)*.3,e=Math.sin(p)*.3;bar(u-c,1.32-e,u+c,1.32+e,.025,dish,depth+.1,.35)}
    bar(u,1.02,u,1.34,.035,iron,depth+.06)
    box(u,y+1.2,depth+.25,.03,.03,.3,iron);box(u,y+1.22,depth+.4,.07,.07,.08,iron)
  }
}

/** The bay of the stairs has narrow windows. Its wall stands a hand's breadth in front of the panels, in slabs of the second tone a storey
 * high with open joints, and rises over the roof. */
function stairCladding(b:Slab,wall:PaintedWall,{storey,levels}:{storey:number;levels:number},tile:Tile,second:T.Color,solids:Instance[]){
  if(!wall.upright||wall.spans<4||wall.pitch<2.4||wall.pitch>4.6||wall.hi-wall.lo<9)return
  const i=Math.floor(wall.spans*.51),lo=wall.lo+i*wall.pitch+.02,hi=lo+wall.pitch-.04,mid=(lo+hi)/2
  if((i+b.seed%251)%3===0)return
  const {dx,dz}=wall,{x,z}=wall.at(mid,b.base+storey),ground=localSurface(tile,x-dz*.4,z+dx*.4).y
  // It starts at the first floor that lies clear of the street, which may be some storeys above the lowest.
  const first=Math.max(1,Math.ceil((ground+2.2-b.base)/storey)),from=b.base+first*storey,top=b.base+levels*storey,out=.13
  const holes=wall.openings.filter(o=>o.bay?.[0]===i&&o.bay[1]>=first).sort((a,c)=>a.bottom-c.bottom)
  if(holes.length<2||levels-first<2||holes.some(o=>o.right-o.left>wall.pitch*.45)||!wall.covers(lo,hi,from,top-.3)||!inside(b,x+dz*.3,z-dx*.3))return
  const box=frame(solids,x,z,dx,dz),crest=top+.7,GAP=.014
  const left=Math.min(...holes.map(o=>o.left))-.05,right=Math.max(...holes.map(o=>o.right))+.05
  const block=(l:number,r:number,low:number,high:number,share:number)=>{
    if(r-l<.06||high-low<.06)return
    box((l+r)/2-mid,(low+high)/2,(out-.03)/2,r-l,high-low,out-.03,joint)
    box((l+r)/2-mid,(low+high)/2,out/2,r-l-GAP,high-low-GAP,out,shaded(second,share))
  }
  for(let j=first;j<=levels;j++){
    const low=b.base+j*storey,high=j===levels?crest:low+storey,own=(k:number)=>.94+.1*chance(b.seed+j*31+k,57)
    block(lo,left,low,high,own(1));block(right,hi,low,high,own(2))
    const hole=holes.find(o=>o.bay![1]===j)
    if(hole){block(left,right,low,hole.bottom-.05,own(3));block(left,right,hole.top+.04,high,own(4))}
    else block(left,right,low,high,own(3))
  }
  box(0,crest+.03,out/2,hi-lo+.08,.06,out+.3,cap)
}
