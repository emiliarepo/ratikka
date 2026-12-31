import {radius} from '../buildings/walls.js'
import {SIZE} from './spatial.js'
import {isThing,sizes} from '../yards/sizes.js'
import {clamp,smooth} from '../../core/route.js'
import type {Horizontal} from '../../core/stride.js'

interface Place extends Horizontal {y:number}
export interface VehicleBox extends Place {tx:number;tz:number;h:number;w:number}
/** Something upright that a walker goes round: a point, or a line for a bench, with a radius. */
export interface Solid extends Place {r:number;dx?:number;dz?:number;car?:VehicleBox;
  /** How high it is, unless it is higher than a person. */
  high?:number}
/** A solid as somebody on the way sees it: metres ahead and to the right, and half its size both ways. */
export interface Upright {ahead:number;across:number;along:number;wide:number}
/** Anybody else on foot or on a bicycle. */
export interface Bystander extends Place {id:string|number;aboard?:boolean}
export interface SolidTile {
  emptyBays?:ReadonlySet<string>
  props?:readonly (readonly [kind:string,x:number,y:number,z:number,yaw:number,size:number,...rest:unknown[]])[]
  plants?:readonly (readonly [x:number,y:number,z:number,height:number,kind:string,...rest:unknown[]])[]
}
export interface SolidGround {
  tiles?:ReadonlyMap<string,SolidTile>
  rata?:{standing?(x:number,z:number):readonly Solid[]}
  surface?(x:number,z:number,y:number):{y:number}
  move(p:Place,dx:number,dz:number,slide?:boolean):boolean
}
type Cells=Map<number,Solid[]>
/** How many metres ahead a pedestrian looks for something to go round. */
const SIGHT=4.8
const CELL=6,body=.25,person=.3,tyreReach=.92,glancing=Math.cos(Math.PI/6)
/** The player's own figure in the list of people. */
export const playerId=98231
const cell=(x:number,z:number)=>Math.floor(x/CELL)+65536*Math.floor(z/CELL)
const low=new Set(['bush','grass','flower'])

// Each solid is filed under every cell from which a walker can touch it.
function file(cells:Cells,s:Solid){
  const reach=s.car?Math.hypot(s.car.h,s.car.w)+body+.1:0
  const w=reach||Math.abs(s.dx??0)+s.r+body+.1,d=reach||Math.abs(s.dz??0)+s.r+body+.1
  for(let i=Math.floor((s.x-w)/CELL);i<=Math.floor((s.x+w)/CELL);i++)for(let k=Math.floor((s.z-d)/CELL);k<=Math.floor((s.z+d)/CELL);k++){
    const key=i+65536*k,list=cells.get(key)
    if(list)list.push(s)
    else cells.set(key,[s])
  }
}
/** A line of the given half length. A yaw of zero runs along x. */
const line=(x:number,y:number,z:number,yaw:number,half:number,r:number):Solid=>{
  const c=Math.cos(yaw)*half,s=Math.sin(yaw)*half
  return {x,y,z,r,dx:c,dz:s}
}
const indexed=new WeakMap<SolidTile,Cells>()
export function updateParking(tile:SolidTile,empty:ReadonlySet<string>|undefined){
  if(tile.emptyBays===empty)return
  if(empty)tile.emptyBays=empty
  else delete tile.emptyBays
  indexed.delete(tile)
}
function solids(tile:SolidTile){
  let cells=indexed.get(tile)
  if(cells)return cells
  indexed.set(tile,cells=new Map())
  for(const [kind,x,y,z,yaw,,id] of tile.props??[]){
    if(kind==='light'||kind==='signal')file(cells,{x,y,z,r:.1})
    else if(kind==='sign')file(cells,{x,y,z,r:.05})
    else if(kind==='cabinet')file(cells,line(x,y,z,yaw,.24,.2))
    else if(kind==='bin')file(cells,{x,y,z,r:.2,high:.95})
    else if(kind==='bollard')file(cells,{x,y,z,r:.07})
    else if(kind==='seat')file(cells,line(x,y,z,yaw,.68,.25))
    else if(kind==='rack')file(cells,line(x,y,z,yaw,.6,.33))
    else if(isThing(kind)&&kind!=='fence'&&kind!=='hedge'){
      const [long,wide]=sizes[kind],r=Math.min(long,wide)
      file(cells,{...line(x,y,z,yaw,long-r,r),...kind==='sandpit'&&{high:.3}})
    }
    else if(kind==='fence'||kind==='hedge')file(cells,line(x,y,z,yaw,sizes[kind][0],kind==='hedge'?.3:.05))
    else if(kind==='parked_car'&&!(typeof id==='string'&&tile.emptyBays?.has(id))){
      // Parked cars can turn and shift inside their surveyed bay.
      const car={x,y,z,tx:Math.cos(yaw),tz:Math.sin(yaw),h:2.43,w:.95}
      file(cells,{...line(x,y,z,yaw,1.35,.78),car})
    }
  }
  for(const [x,y,z,height,kind] of tile.plants??[])if(!low.has(kind)&&height>=2.5)file(cells,{x,y,z,r:.14})
  return cells
}

/**
 * Leads a walker round furniture and other people.
 *
 * Nobody gets stuck: it only stops steps that go deeper into something, so a
 * walker who starts inside can always leave, and people give way to a push.
 */
export class Solids{
  private fixed:Cells=new Map()
  private displays:Cells=new Map()
  furnish(list:readonly Solid[]){
    this.displays.clear()
    for(const s of list)file(this.displays,s)
  }
  private press=0
  private pass=0
  constructor(private readonly ground:SolidGround){}
  /** Masts, stop signs and shelter benches, which belong to the network and not to a tile. */
  stand(list:Iterable<Solid>){for(const s of list)file(this.fixed,s)}
  private near(p:Place,people:readonly Bystander[],cars?:readonly VehicleBox[]){
    const list:Solid[]=[]
    const take=(s:Solid)=>{if(Math.abs(s.y-p.y)<1.4)list.push(s)}
    const key=cell(p.x,p.z),i=Math.floor(p.x/SIZE),k=Math.floor(p.z/SIZE)
    this.fixed.get(key)?.forEach(take)
    this.displays.get(key)?.forEach(take)
    for(const s of this.ground.rata?.standing?.(p.x,p.z)??[])if(Math.abs(s.x-p.x)<2.5&&Math.abs(s.z-p.z)<2.5)take(s)
    // A bench can stand just over the edge of the tile that owns it.
    for(let a=i-1;a<=i+1;a++)for(let b=k-1;b<=k+1;b++){
      if(a!==i&&Math.min(Math.abs(p.x-a*SIZE),Math.abs(p.x-(a+1)*SIZE))>3||b!==k&&Math.min(Math.abs(p.z-b*SIZE),Math.abs(p.z-(b+1)*SIZE))>3)continue
      const tile=this.ground.tiles?.get(a+'_'+b)
      if(tile)solids(tile).get(key)?.forEach(take)
    }
    if(cars)for(const car of cars){
      const reach=car.h+car.w+body
      if(Math.abs(p.x-car.x)<reach&&Math.abs(p.z-car.z)<reach)take({x:car.x,y:car.y,z:car.z,r:0,car})
    }
    const fixed=list.length
    if(this.pass<=0)for(const s of people)if(!s.aboard&&s.id!==playerId&&Math.abs(s.x-p.x)<1&&Math.abs(s.z-p.z)<1)take({x:s.x,y:s.y,z:s.z,r:person})
    return {list,fixed}
  }
  /** What stands within `reach` metres and is thick enough for a shadow in the light of a window. */
  within({x,z}:Horizontal,reach:number){
    const found=new Set<Solid>(),take=(s:Solid)=>{if(s.r>=.09&&s.dx===undefined&&Math.hypot(s.x-x,s.z-z)<reach)found.add(s)}
    const tiles:SolidTile[]=[]
    for(let i=Math.floor((x-reach)/SIZE);i<=(x+reach)/SIZE;i++)for(let k=Math.floor((z-reach)/SIZE);k<=(z+reach)/SIZE;k++){
      const tile=this.ground.tiles?.get(i+'_'+k)
      if(tile)tiles.push(tile)
    }
    for(let i=x-reach;i<=x+reach+CELL;i+=CELL)for(let k=z-reach;k<=z+reach+CELL;k+=CELL){
      const key=cell(i,k)
      for(const cells of [this.fixed,this.displays,...tiles.map(solids)])cells.get(key)?.forEach(take)
    }
    return found
  }
  /** Whether nothing stands here. */
  free(p:Place,people:readonly Bystander[]=[]){return this.near(p,people).list.every(s=>gap(s,p).d>=s.r+body)}
  /** A tyre extends .89 m from the rider. The same .25 m clearance
   * used at the rider's centre also surrounds the forward contact. */
  private wheel(p:Place,heading:number,reach=tyreReach-body){
    const x=p.x+reach*Math.sin(heading),z=p.z-reach*Math.cos(heading)
    // Start the sweep at the tyre's own elevation on a ramp.
    return {x,y:this.ground.surface?.(x,z,p.y).y??p.y,z}
  }
  clearBike(p:Place,heading:number,cars?:readonly VehicleBox[]){
    // When a tram moves the whole bike aside, both wheels need a landing.
    for(const q of [p,this.wheel(p,heading),this.wheel(p,heading+Math.PI)]){
      if(q!==p&&!this.ground.move({...p},q.x-p.x,q.z-p.z))return false
      if(this.near(q,[],cars).list.some(s=>gap(s,q).d<s.r+body))return false
    }
    return true
  }
  /** Correct the step from `previous` to `p`, where the walls have had their say. */
  guide(p:Place,previous:Place,dt:number,people:readonly Bystander[]=[],heading?:number,cars?:readonly VehicleBox[]){
    if(heading===undefined)return this.correct(p,previous,dt,people,false)
    const dx=p.x-previous.x,dz=p.z-previous.z
    if(!dx&&!dz)return
    // Sweep the front wheel through the same walls and fixed objects
    // as the rider. Turning in place and walking the bike remain free.
    // Wall sweeps already include the pedestrian radius. Count it once.
    const wall=this.wheel(previous,heading,tyreReach-radius),probe={...wall}
    if(!this.ground.move(probe,dx,dz,true)){this.back(p,previous);return}
    // A sliding wall sweep removed the inward component of the step.
    const rx=dx-(probe.x-wall.x),rz=dz-(probe.z-wall.z),removed=Math.hypot(rx,rz)
    let tangent:number|undefined
    if(removed>1e-8){
      const along=(dz*rx-dx*rz)/removed
      if(Math.abs(along)<glancing*Math.hypot(dx,dz)){this.back(p,previous);return}
      tangent=Math.atan2(-rz*along,-rx*along)
    }
    const from=this.wheel(previous,heading),front={x:from.x+dx-rx,y:from.y,z:from.z+dz-rz}
    const slide=this.correct(front,from,0,[],true,cars)
    const x=front.x-from.x,z=front.z-from.z
    if(Math.hypot(x-dx,z-dz)>1e-8){
      this.back(p,previous)
      if(!this.ground.move(p,x,z,true))return
    }
    return this.correct(p,previous,dt,people,true,cars)??slide??tangent
  }
  private correct(p:Place,previous:Place,dt:number,people:readonly Bystander[],riding:boolean,cars?:readonly VehicleBox[]){
    this.pass-=dt
    const wx=p.x-previous.x,wz=p.z-previous.z,want=Math.hypot(wx,wz)
    if(!want){this.press=Math.max(0,this.press-dt);return}
    const {list,fixed}=this.near(p,people,cars)
    let crowd=false,turned=false,slide:number|undefined
    for(let round=0;round<3;round++){
      let touched=false
      for(const [i,s] of list.entries()){
        const now=gap(s,p),reach=s.r+body,before=gap(s,previous).d
        // Whoever is already inside may go out, but not further in. Others can
        // also walk up to the player, who then makes room while walking on.
        const least=Math.min(reach,before+(i<fixed?0:2*dt))
        if(now.d>=least-1e-7)continue
        touched=true
        if(i>=fixed)crowd=true
        const {nx,nz}=now
        let x=nx*(least-now.d),z=nz*(least-now.d)
        // Walking straight at a pole would end there, so step to a side.
        const along=wx*-nz+wz*nx
        if(riding&&i<fixed){
          // A wheel can glance along an edge but cannot sidestep a head-on hit.
          // Align it once so the same contact does not brake it again each tick.
          if(Math.abs(along)<glancing*want){this.back(p,previous);return}
          slide=Math.atan2(-nz*along,-nx*along)
        }else if(!turned&&Math.abs(along)<.6*want){
          // Met head on, a bench has a nearer end. Rounding must not choose, or the walker turns back and forth.
          const nearer=(p.x-s.x)*-nz+(p.z-s.z)*nx
          const side=Math.abs(along)>1e-6*want?along:Math.abs(nearer)>1e-6?nearer:1
          const extra=Math.sign(side)*(.6*want-Math.abs(along))
          x+=-nz*extra;z+=nx*extra
          turned=true
        }
        if(!this.ground.move(p,x,z,true))this.back(p,previous)
      }
      if(!touched)break
      if(round===2&&list.some(s=>gap(s,p).d<Math.min(s.r+body,gap(s,previous).d)-1e-6))this.back(p,previous)
    }
    // People step aside after a moment of pushing. A lamp post does not.
    if(crowd&&Math.hypot(p.x-previous.x,p.z-previous.z)<.75*want){
      if((this.press+=dt)>.6){this.pass=1.4;this.press=0}
    }else this.press=Math.max(0,this.press-dt)
    if(p.x!==previous.x||p.z!==previous.z)return slide
  }
  /** Every solid that touches a square around a place, once. */
  private around({x,z}:Horizontal,y:number,reach:number,visit:(s:Solid)=>void){
    const seen=new Set<Solid>(),take=(s:Solid)=>{
      if(seen.has(s))return
      seen.add(s)
      if(Math.abs(s.y-y)<=1.4)visit(s)
    }
    for(let i=Math.floor((x-reach)/CELL);i<=Math.floor((x+reach)/CELL);i++)for(let k=Math.floor((z-reach)/CELL);k<=Math.floor((z+reach)/CELL);k++){
      const key=i+65536*k
      this.fixed.get(key)?.forEach(take)
      this.displays.get(key)?.forEach(take)
      const tile=this.ground.tiles?.get(Math.floor((i+.5)*CELL/SIZE)+'_'+Math.floor((k+.5)*CELL/SIZE))
      if(tile)solids(tile).get(key)?.forEach(take)
    }
  }
  /** What stands in front of somebody who walks this way, as far as they look ahead. */
  ahead(p:Place,dx:number,dz:number):readonly Upright[]{
    const found:Upright[]=[],middle={x:p.x+dx*SIGHT/2,z:p.z+dz*SIGHT/2}
    this.around(middle,p.y,SIGHT/2,({x,z,r,dx:hx=0,dz:hz=0})=>{
      const u=x-p.x,v=z-p.z,ahead=u*dx+v*dz,across=v*dx-u*dz,along=Math.abs(hx*dx+hz*dz)+r,wide=Math.abs(hz*dx-hx*dz)+r
      if(ahead+along>-.3&&ahead-along<SIGHT&&Math.abs(across)<wide+SIGHT/2)found.push({ahead,across,along,wide})
    })
    return found
  }
  /** Bend a pedestrian's straight path round furniture. The detour grows and fades along the way. */
  aside<P extends Horizontal>(p:P,y:number,dx:number,dz:number):P{
    let shift=0
    this.around(p,y,2.1,s=>{
      const {dx:hx=0,dz:hz=0}=s,x=p.x-s.x,z=p.z-s.z
      const left=x*-dz+z*dx,need=s.r+.3+Math.abs(hx*-dz+hz*dx)-Math.abs(left)
      if(need<=0)return
      const along=Math.max(0,Math.abs(x*dx+z*dz)-Math.abs(hx*dx+hz*dz)-s.r-.15)
      shift+=(left<0?-need:need)*smooth(1-along/1.4)
    })
    if(!shift)return p
    shift=clamp(shift,-1.4,1.4)
    return {...p,x:p.x-dz*shift,z:p.z+dx*shift}
  }
  private back(p:Place,previous:Place){p.x=previous.x;p.y=previous.y;p.z=previous.z}
}
/** Distance from the middle of a solid, and the way out. */
function gap(s:Solid,p:Horizontal){
  if(s.car){
    const {x,z,tx,tz,h,w}=s.car
    const u=(p.x-x)*tx+(p.z-z)*tz,v=(p.z-z)*tx-(p.x-x)*tz
    // Round the bumper corners, so a glancing wheel can follow them.
    const bevel=.18,a=Math.abs(u)-h+bevel,b=Math.abs(v)-w+bevel
    const corner=a>0&&b>0,d=corner?Math.hypot(a,b):Math.max(a,b)
    const along=Math.sign(u)*(corner?a/d:a>b?1:0),across=Math.sign(v)*(corner?b/d:b>=a?1:0)
    return {d:d-bevel+s.r,nx:along*tx-across*tz,nz:along*tz+across*tx}
  }
  const {dx=0,dz=0}=s,l=dx*dx+dz*dz
  const t=l?clamp(((p.x-s.x)*dx+(p.z-s.z)*dz)/l,-1,1):0
  const x=p.x-s.x-dx*t,z=p.z-s.z-dz*t,d=Math.hypot(x,z)
  return d>1e-9?{d,nx:x/d,nz:z/d}:{d,nx:1,nz:0}
}
