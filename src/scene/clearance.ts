import {contains,SIZE,type Surface} from '../town/ground/spatial.js'
import {clamp,mix,type Points} from '../core/route.js'
import {isIsland,shelterBack,shelterFront,sheltered,signAlong,signDepth} from '../town/stops/footprint.js'
import {boxes,type Box,type RoofTile} from '../town/buildings/roofs.js'

/** What an outside camera must not pass through. Every such camera asks this one class. */
export interface Place {x:number;y:number;z:number}
/** A pole, trunk or crown: a standing cylinder. */
export interface Slim extends Place {top:number;r:number}
type Prop=readonly [kind:string,x:number,y:number,z:number,yaw:number,size:number,...rest:unknown[]]
type Plant=readonly [x:number,y:number,z:number,height:number,kind:string,...rest:unknown[]]
export interface ClearTile extends RoofTile {props?:readonly Prop[];plants?:readonly Plant[]}
export interface ClearGround {
  tiles?:ReadonlyMap<string,ClearTile>
  surface(x:number,z:number,y?:number):Pick<Surface,'y'|'blocked'>&{kind?:string;object?:object;missing?:boolean}
}
type Cells=Map<number,Slim[]>
const CELL=8
const low=new Set(['bush','grass','flower'])
// Crown radius as a share of the height, a little inside the outer twigs.
const crowns:Record<string,number>={birch:.26,pine:.25,spruce:.2,rowan:.27}

function add(cells:Cells,s:Slim){
  for(let i=Math.floor((s.x-s.r)/CELL);i<=Math.floor((s.x+s.r)/CELL);i++)for(let k=Math.floor((s.z-s.r)/CELL);k<=Math.floor((s.z+s.r)/CELL);k++){
    const key=i+65536*k,list=cells.get(key)
    if(list)list.push(s)
    else cells.set(key,[s])
  }
}
// Built on the first look at a tile and dropped with it.
const indexed=new WeakMap<ClearTile,Cells>()
function slims(tile:ClearTile){
  let cells=indexed.get(tile)
  if(cells)return cells
  indexed.set(tile,cells=new Map())
  for(const [kind,x,y,z,,size] of tile.props??[]){
    if(kind==='light')add(cells,{x,y,z,top:y+8*Math.max(size,.65),r:.12})
    else if(kind==='signal')add(cells,{x,y,z,top:y+3.6,r:.2})
    else if(kind==='sign')add(cells,{x,y,z,top:y+2.9,r:.32})
  }
  for(const [x,y,z,height,kind] of tile.plants??[]){
    if(low.has(kind)||height<2.5)continue
    add(cells,{x,y,z,top:y+height*.4,r:.2})
    // The branches of a spruce begin near the ground.
    add(cells,{x,y:y+height*(kind==='spruce'?.08:.3),z,top:y+height,r:Math.min(5.5,height*(crowns[kind]??.34))})
  }
  return cells
}

// The heads of the street lamps, which hang far above whoever walks.
const lamps=new WeakMap<ClearTile,Cells>()
function heads(tile:ClearTile){
  let cells=lamps.get(tile)
  if(cells)return cells
  lamps.set(tile,cells=new Map())
  for(const [kind,x,y,z,,size] of tile.props??[])if(kind==='light'){
    const top=y+8*Math.max(size,.65)
    add(cells,{x,y:top-.5,z,top:top+.2,r:.5})
  }
  return cells
}

interface Halt {origin:Place&{tx:number;tz:number};sign:{width?:number;side?:number;code?:string}}
/** All that shines at the stops: the signs, and the shelters with their lamps, their boards and their posters. */
export function glows(stops:readonly Halt[]):Slim[]{
  return stops.flatMap(({origin:{x,y,z,tx,tz},sign:{width=3.8,side=1,code}})=>{
    const island=isIsland(code),full=sheltered(width),at=(along:number,depth:number,r:number,low:number,high:number)=>
      ({x:x+tx*along-tz*depth*side,y:y+low,z:z+tz*along+tx*depth*side,top:y+high,r})
    const sign=at(full?signAlong(island):0,width<2?width-.33:signDepth(width),.47,2.1,3.4)
    if(!full)return [sign]
    const back=shelterBack(width),front=shelterFront(width,island),n=island?5:3
    return [sign,...Array.from({length:2*n+1},(_,i)=>at((i-n)*1.35,(front+back)/2,(back-front)/2,.1,2.8))]
  })
}

/** The masts of the tram wires and the signs of the stops. */
export function posts(masts:readonly (readonly number[])[],stops:readonly Halt[]):Slim[]{
  return [...masts.map(([x,y,z])=>({x,y,z,top:y+8,r:.15})),
    ...stops.map(({origin:{x,y,z,tx,tz},sign:{width=3.8,side=1,code}})=>{
      const depth=side*(width<2?width-.33:signDepth(width)),along=sheltered(width)?signAlong(isIsland(code)):0
      return {x:x+tx*along-tz*depth,y,z:z+tz*along+tx*depth,top:y+3.7,r:.33}
    })]
}

/** A length of contact wire. */
export type Wire=readonly [a:Place,b:Place]
/** The wires over the tracks. Routes that share a track share its wire. */
export function wires(routes:Iterable<{points:Points}>):Wire[]{
  const out:Wire[]=[],seen=new Set<string>(),step=6
  for(const {points} of routes)for(let i=0;i<points.length-1;i+=step){
    const [a,b]=[points.at(i),points.at(Math.min(points.length-1,i+step))].map(([x,y,z])=>({x,y:y+5.5,z}))
    const key=[a.x+b.x,a.y+b.y,a.z+b.z].map(Math.round).join()
    if(!seen.has(key))out.push([a,b])
    seen.add(key)
  }
  return out
}

export class Clearance{
  private fixed:Cells=new Map()
  private lit:Cells=new Map()
  private strung?:Map<number,Wire[]>
  /** Asked for once, when somebody first flies. */
  wires?:()=>Iterable<Wire>
  constructor(readonly ground:ClearGround){}
  /** Masts and stop signs, which belong to the network and not to a tile. */
  stand(posts:Iterable<Slim>){
    for(const s of posts)add(this.fixed,s)
  }
  /** What shines at the stops and on the masts. */
  shine(lit:Iterable<Slim>){
    for(const s of lit)add(this.lit,s)
  }
  private each(x0:number,z0:number,x1:number,z1:number,visit:(s:Slim)=>void,fixed=this.fixed,own=slims){
    for(let i=Math.floor(x0/CELL);i<=Math.floor(x1/CELL);i++)for(let k=Math.floor(z0/CELL);k<=Math.floor(z1/CELL);k++){
      const key=i+65536*k,x=(i+.5)*CELL,z=(k+.5)*CELL
      fixed.get(key)?.forEach(visit)
      // Crowns reach over the edge of the tile that owns the tree.
      for(let a=Math.floor((x-6)/SIZE);a<=Math.floor((x+6)/SIZE);a++)for(let b=Math.floor((z-6)/SIZE);b<=Math.floor((z+6)/SIZE);b++){
        const tile=this.ground.tiles?.get(a+'_'+b)
        if(tile)own(tile).get(key)?.forEach(visit)
      }
    }
  }
  /** How many slim things the line passes closer than `room`. One in two cells counts twice. */
  crossed(a:Place,b:Place,room:number){
    const dx=b.x-a.x,dz=b.z-a.z,l=dx*dx+dz*dz
    let count=0
    this.each(Math.min(a.x,b.x)-room,Math.min(a.z,b.z)-room,Math.max(a.x,b.x)+room,Math.max(a.z,b.z)+room,s=>{
      const t=l?clamp(((s.x-a.x)*dx+(s.z-a.z)*dz)/l,0,1):0,y=mix(a.y,b.y,t)
      if(y>s.y-room&&y<s.top+room&&Math.hypot(a.x+dx*t-s.x,a.z+dz*t-s.z)<s.r+room)count++
    })
    return count
  }
  /** How many metres the line comes closer than `room` to something that shines. A sign at arm's length would fill the picture with white. */
  glare(a:Place,b:Place,room:number){
    const dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z,l=dx*dx+dy*dy+dz*dz
    let most=0
    this.each(Math.min(a.x,b.x)-room,Math.min(a.z,b.z)-room,Math.max(a.x,b.x)+room,Math.max(a.z,b.z)+room,s=>{
      const t=l?clamp(((s.x-a.x)*dx+((s.y+s.top)/2-a.y)*dy+(s.z-a.z)*dz)/l,0,1):0,y=mix(a.y,b.y,t)
      most=Math.max(most,room-Math.hypot(Math.max(0,Math.hypot(a.x+dx*t-s.x,a.z+dz*t-s.z)-s.r),Math.max(0,s.y-y,y-s.top)))
    },this.lit,heads)
    return most
  }
  /** Slide a flying eye round anything slim. The push grows from nothing, so it never jumps. */
  slide(p:Place,most=Infinity,room=.55){
    this.each(p.x-room,p.z-room,p.x+room,p.z+room,s=>{
      const over=Math.max(s.y-p.y,p.y-s.top,0)
      if(over>=room)return
      const r=s.r+Math.sqrt(room*room-over*over),dx=p.x-s.x,dz=p.z-s.z,d=Math.hypot(dx,dz)
      if(d>=r)return
      // `most` lets an eye that starts inside a crown leave it gently.
      const push=Math.min(most,r-d)
      p.x+=(d>1e-6?dx/d:1)*push
      p.z+=(d>1e-6?dz/d:0)*push
    })
  }
  /** Pass over or under a wire. */
  duck(p:Place,room=.55){
    if(!this.strung){
      this.strung=new Map()
      for(const w of this.wires?.()??[]){
        const [a,b]=w
        for(let i=Math.floor((Math.min(a.x,b.x)-1)/CELL);i<=Math.floor((Math.max(a.x,b.x)+1)/CELL);i++)for(let k=Math.floor((Math.min(a.z,b.z)-1)/CELL);k<=Math.floor((Math.max(a.z,b.z)+1)/CELL);k++){
          const key=i+65536*k,list=this.strung.get(key)
          if(list)list.push(w)
          else this.strung.set(key,[w])
        }
      }
    }
    for(const [a,b] of this.strung.get(Math.floor(p.x/CELL)+65536*Math.floor(p.z/CELL))??[]){
      const dx=b.x-a.x,dz=b.z-a.z,l=dx*dx+dz*dz
      if(!l)continue
      const t=clamp(((p.x-a.x)*dx+(p.z-a.z)*dz)/l,0,1),y=p.y-mix(a.y,b.y,t)
      const aside=Math.hypot(a.x+dx*t-p.x,a.z+dz*t-p.z)
      if(aside>=room)continue
      const need=Math.sqrt(room*room-aside*aside)
      if(Math.abs(y)<need)p.y+=(y<0?-need:need)-y
    }
  }
  private *walls(a:Place,b:Place,bodies:readonly Box[]):Generator<Box>{
    const tiles=this.ground.tiles
    yield* bodies
    if(!tiles?.size)return
    const left=Math.min(a.x,b.x),right=Math.max(a.x,b.x),north=Math.min(a.z,b.z),south=Math.max(a.z,b.z)
    // A building can reach into the next cell from the one that owns it.
    for(let i=Math.floor(left/SIZE)-1;i<=Math.floor(right/SIZE)+1;i++)for(let k=Math.floor(north/SIZE)-1;k<=Math.floor(south/SIZE)+1;k++){
      const tile=tiles.get(i+'_'+k)
      if(tile)for(const r of boxes(tile))if(r.right>=left&&r.left<=right&&r.south>=north&&r.north<=south)yield r
    }
  }
  /** Metres from a towards b before a wall or roof. A building around `a` itself does not count. `bodies` are vehicles. */
  reach(a:Place,b:Place,bodies:readonly Box[]=[]){
    const dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z
    let t=1
    for(const r of this.walls(a,b,bodies)){
      const {top}=r
      let outer=r.outer
      if(a.y<top&&contains(a.x,a.z,outer)){
        // From a courtyard the walls around it hide the street.
        const yard=r.holes.find(h=>contains(a.x,a.z,h))
        if(!yard)continue
        outer=yard
      }
      for(let i=0,j=outer.length-1;i<outer.length;j=i++){
        const [x,z]=outer[j],ex=outer[i][0]-x,ez=outer[i][1]-z,cross=dx*ez-dz*ex
        if(!cross)continue
        const u=((x-a.x)*ez-(z-a.z)*ex)/cross,v=((x-a.x)*dz-(z-a.z)*dx)/cross
        if(u>=0&&u<t&&v>=0&&v<=1&&a.y+u*dy<top)t=u
      }
      // Coming down on the roof from above.
      if(dy<0&&a.y>=top){
        const u=(top-a.y)/dy
        if(u<t&&contains(a.x+u*dx,a.z+u*dz,outer))t=u
      }
    }
    return t*Math.hypot(dx,dy,dz)
  }
}

/** How far one can see at a lead, in the unit of the slope. */
export type View=readonly [lead:number,free:number]
/** One arm for every camera that watches something from outside. */
export class Boom{
  private short?:number
  private speed=0
  private rest=0
  reset(){this.short=undefined;this.rest=this.speed=0}
  /** `views` gives the clear length now (lead 0) and a little to each side. A
   * wall that comes near from a side draws the arm in before it arrives. */
  step(full:number,views:readonly View[],slope:number,dt:number,cut:boolean,room=.3){
    // Count from the full length, so that a zoom without walls has no lag.
    let now=0,goal=0
    for(const [lead,free] of views){
      if(free>=full-1e-6)continue
      const short=clamp(full-free+room,0,full)
      if(!lead)now=Math.max(now,short)
      goal=Math.max(goal,short-slope*Math.abs(lead))
    }
    if(cut||this.short===undefined){
      this.short=cut?goal:now
      this.speed=0
    }else{
      const nearer=goal>this.short
      if(nearer)this.rest=.4
      else this.rest-=dt
      // Critically damped, so that a wall that comes into sight all at once does not jerk the eye. It waits a moment before it goes back.
      const rate=nearer?13:4,x=this.short-(nearer||this.rest<=0?goal:this.short),e=Math.exp(-rate*dt),v=this.speed+rate*x
      const next=this.short-x+(x+v*dt)*e
      this.speed=next<now?0:(this.speed-rate*v*dt)*e
      this.short=Math.max(now,next)
    }
    return full-Math.min(full,this.short)
  }
}

/** The free length in fixed directions round a point. Each is measured once while the view stays the same. */
export class Fan{
  private key=''
  private seen=new Map<number,number>()
  constructor(private readonly node:number,private readonly span:number){}
  look(yaw:number,key:string,measure:(yaw:number)=>number){
    if(key!==this.key){this.key=key;this.seen.clear()}
    const mid=Math.round(yaw/this.node),views:View[]=[]
    for(let i=mid-this.span;i<=mid+this.span;i++){
      let free=this.seen.get(i)
      if(free===undefined)this.seen.set(i,free=measure(i*this.node))
      // Never the present view itself, which must be exact.
      views.push([Math.max(1e-3,Math.abs(i*this.node-yaw)-this.node),free])
    }
    if(this.seen.size>200)this.seen.clear()
    return views
  }
}

/** Drifts to the place with the fewest poles and trees in the way. It never reacts to a single pole at once. */
export class Lane{
  value?:number
  private speed=0
  private goal=0
  private wait=0
  reset(){this.value=undefined;this.speed=this.wait=0}
  step(options:readonly number[],cost:(at:number)=>number,dt:number,rate:number,cut:boolean){
    if((this.wait-=dt)<=0||cut||this.value===undefined){
      this.wait=.2
      if(this.value===undefined)this.goal=options[0]
      const held=cost(this.goal)
      let best=held-(cut?0:.35)
      for(const at of options){
        const c=cost(at)
        if(c<best){best=c;this.goal=at}
      }
    }
    if(cut){this.speed=0;return this.value=this.goal}
    this.value??=options[0]
    // Critically damped, exact for any step length.
    const x=this.value-this.goal,e=Math.exp(-rate*dt),v=this.speed+rate*x
    this.value=this.goal+(x+v*dt)*e
    this.speed=(this.speed-rate*v*dt)*e
    return this.value
  }
}

const NODE=3,SPAN=12
/** So many places are looked at again in one frame, the near ones first. The rest wait with what they knew. */
const AGAIN=4
interface Gauge {free:number;roof:number;posts:readonly number[]}
/** The free space beside a track. Each three metres are measured once and kept while the view stays the same. */
export class Corridor{
  private track=''
  private key=''
  private stale=new Set<number>()
  private nodes=new Map<number,Gauge>()
  views:View[]=[]
  roof=Infinity
  /** Free width, with less weight further on. */
  width=Infinity
  /** Slim things in each lane, the near ones first. */
  posts:number[]=[]
  /** The key tells how the camera looks along this track. When it changes, the places are measured again over a few frames, or all at once after a cut. */
  look(at:number,track:string,key:string,cut:boolean,measure:(s:number)=>Gauge){
    if(track!==this.track||cut){this.track=track;this.nodes.clear();this.stale.clear()}
    else if(key!==this.key)this.stale=new Set(this.nodes.keys())
    this.key=key
    const mid=Math.round(at/NODE)
    for(let d=0,left=AGAIN;d<=SPAN&&left&&this.stale.size;d++)for(const i of d?[mid-d,mid+d]:[mid])
      if(left&&this.stale.delete(i)){this.nodes.set(i,measure(i*NODE));left--}
    this.views=[];this.posts=[];this.roof=this.width=Infinity
    for(let i=mid-SPAN;i<=mid+SPAN;i++){
      let g=this.nodes.get(i)
      if(!g)this.nodes.set(i,g=measure(i*NODE))
      const lead=Math.abs(i*NODE-at)
      this.views.push([lead<NODE?0:lead-NODE,g.free])
      this.roof=Math.min(this.roof,g.roof+.2*lead)
      this.width=Math.min(this.width,g.free+.15*lead)
      for(const [n,count] of g.posts.entries())this.posts[n]=(this.posts[n]??0)+count/(1+lead/20)
    }
    if(this.nodes.size>4*SPAN)for(const i of this.nodes.keys())if(Math.abs(i-mid)>SPAN){this.nodes.delete(i);this.stale.delete(i)}
  }
}
