import * as T from 'three'
import type {Work} from '../../../core/works.js'
import {Batch,group,type Ink,type Point} from '../../../render/mesh.js'
import {holdsThin} from '../../../render/slim.js'
import {localSurface,type Tile} from '../../ground/spatial.js'
import {beyond,BLOCKS,BRICKS,CAST,COPING,cut,garden,PLASTER,veiled} from './finish.js'
import {BARS,BRICK,CONCRETE,IRON,MESH,PANEL,PORTAL,RAILS,readEnclosures,RENDER,STONE,THICK,UNSEEN,WOOD,type Enclosure} from './record.js'

type Spot=readonly [x:number,z:number]
/** Boards, bars or wires in a bay: metres from one to the next along it and up, and how much of that each fills. */
interface Weave {along:number;up:number;fill:number;across:number}
const PALES:Weave={along:.125,up:1,fill:.8,across:0},ROUND:Weave={along:.115,up:1,fill:.15,across:0},SPEARS:Weave={along:.13,up:1,fill:.17,across:0}
const WIRES:Weave={along:.05,up:.2,fill:.1,across:.035},NET:Weave={along:.04,up:.04,fill:.11,across:.11}

const black=0x24282a,granite=0x9a958c
const boards=[0x7c3227,0xd9d5c8,0x8b7a64,0x85847c,0x573f30,0x967552],wires=[0x2b4133,0x2b4133,0x6f7779,0x33383a],bars=[0x33383a,0x6f7779,0x24282a]
const plaster=[0xc9b893,0xd3cbb9,0xb9ab95,0xc7b7a3],stones=[0x8f8b84,0x9b9086,0x85868a],bricks=[0x75483a,0x6b4136,0x805847],concrete=[0xa5a39c]
const pick=(colours:readonly number[],tone:number)=>colours[tone%colours.length]

/** Places along a line with about `every` metres between them, with one at each corner. */
function posts(line:readonly Spot[],every:number,narrow=0):Spot[]{
  const out:Spot[]=[line[0]]
  let run:Spot[]=[line[0]]
  const flush=()=>{
    const s=[0]
    for(let i=1;i<run.length;i++)s.push(s[i-1]+Math.hypot(run[i][0]-run[i-1][0],run[i][1]-run[i-1][1]))
    const long=s[s.length-1],n=Math.max(1,Math.round(long/(every+narrow)))
    // The museum on Helsinginkatu has a narrow bay after each wide one.
    const stops=Array.from({length:n},(_,i)=>i).flatMap(i=>narrow&&long/n>1.5*narrow?[(i+every/(every+narrow))/n,(i+1)/n]:[(i+1)/n])
    let j=1
    for(const stop of stops){
      const d=stop*long
      while(j<s.length-1&&s[j]<d)j++
      const t=(d-s[j-1])/(s[j]-s[j-1]||1),[a,b]=run[j-1],[c,e]=run[j]
      out.push([a+(c-a)*t,b+(e-b)*t])
    }
  }
  for(let i=1;i<line.length;i++){
    run.push(line[i])
    const next=line[i+1]
    if(next){
      const [a,b]=line[i-1],[c,d]=line[i],u=c-a,v=d-b,x=next[0]-c,z=next[1]-d
      if((u*x+v*z)>.92*Math.hypot(u,v)*Math.hypot(x,z))continue
    }
    flush()
    run=[line[i]]
  }
  return out
}

class Yard {
  readonly woven=new Batch()
  readonly weave:number[]=[]
  readonly walls=new Batch()
  readonly wall:number[]=[]
  constructor(private readonly tile:Tile,private readonly level:number,private readonly solid:Batch){}

  at([x,z]:Spot,h:number):Point{return [x,localSurface(this.tile,x,z).y+h,z]}
  bay(a:Spot,b:Spot,low:number,high:number,{along,up,fill,across}:Weave,ink:Ink){
    const n=Math.max(1,Math.round(Math.hypot(b[0]-a[0],b[1]-a[1])/along)),k=(high-low)/up
    this.woven.quad(this.at(a,low),this.at(b,low),this.at(b,high),this.at(a,high),ink)
    this.weave.push(0,0,fill,across,n,0,fill,across,n,k,fill,across,0,k,fill,across)
  }
  rail(a:Spot,b:Spot,h:number,w:number,t:number,ink:Ink){this.solid.beam(this.at(a,h),this.at(b,h),w,t,ink)}
  /** A square post that stands with its sides along the fence. */
  square(p:Spot,way:Spot,wide:number,high:number,ink:Ink,cap=0){
    const l=Math.hypot(...way)||1,r=wide/2,u=way[0]/l*r,v=way[1]/l*r,y=localSurface(this.tile,...p).y
    const ring=(h:number,f=1):Point[]=>[[p[0]+(u-v)*f,y+h,p[1]+(v+u)*f],[p[0]+(-u-v)*f,y+h,p[1]+(-v+u)*f],[p[0]+(-u+v)*f,y+h,p[1]+(-v-u)*f],[p[0]+(u+v)*f,y+h,p[1]+(v-u)*f]]
    const foot=ring(-.2),top=ring(high)
    for(let i=0;i<4;i++)this.solid.quad(foot[i],foot[(i+1)%4],top[(i+1)%4],top[i],ink)
    if(!cap){this.solid.quad(top[0],top[1],top[2],top[3],ink);return}
    // A small roof of sheet metal, with its ridge across the fence.
    const eave=ring(high,1.16),mid=(a:Point,b:Point):Point=>[(a[0]+b[0])/2,a[1]+cap,(a[2]+b[2])/2],A=mid(eave[0],eave[1]),B=mid(eave[2],eave[3]),lid=0x565b5d
    this.solid.quad(eave[0],A,B,eave[3],lid)
    this.solid.quad(eave[1],eave[2],B,A,lid)
    this.solid.quad(eave[0],eave[1],A,A,ink)
    this.solid.quad(eave[2],eave[3],B,B,ink)
  }

  /** A wall of stone, brick or plaster. Its panels share their corners. */
  masonry(line:readonly Spot[],high:number,half:number,style:number,ink:Ink,coping:Ink|undefined,over=.03){
    const p=line.flatMap((a,i):Spot[]=>{
      const b=line[i+1]
      if(!b)return [a]
      const n=Math.max(1,Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/3))
      return Array.from({length:n},(_,j)=>[a[0]+(b[0]-a[0])*j/n,a[1]+(b[1]-a[1])*j/n])
    })
    const side=(i:number):Spot=>{
      const [a,b]=p[i],[c,d]=p[i+1],l=Math.hypot(c-a,d-b)||1
      return [(b-d)/l,(c-a)/l]
    }
    const point=(i:number,d:number,h:number):Point=>{
      const a=side(Math.max(0,i-1)),b=side(Math.min(p.length-2,i)),x=a[0]+b[0],z=a[1]+b[1],f=2*d/Math.max(1,x*x+z*z)
      const y=localSurface(this.tile,...p[i]).y
      return [p[i][0]+x*f,y+h,p[i][1]+z*f]
    }
    const face=(A:Point,B:Point,C:Point,D:Point,s:readonly [number,number,number,number],style:number,ink:Ink)=>{
      this.walls.quad(A,B,C,D,ink)
      const [s0,s1,h0,h1]=s
      this.wall.push(s0,h0,style,s1,h0,style,s1,h1,style,s0,h1,style)
    }
    const top=coping===undefined?high:high-.07
    let s=0
    for(let i=0;i+1<p.length;i++){
      const t=s+Math.hypot(p[i+1][0]-p[i][0],p[i+1][1]-p[i][1])
      for(const d of [-half,half])face(point(i,d,-.25),point(i+1,d,-.25),point(i+1,d,top),point(i,d,top),[s,t,-.25,top],style,ink)
      if(coping===undefined)face(point(i,-half,top),point(i+1,-half,top),point(i+1,half,top),point(i,half,top),[s,t,1,1+2*half],style,ink)
      else{
        const w=half+over
        for(const d of this.level?[]:[-w,w])face(point(i,d,top),point(i+1,d,top),point(i+1,d,high),point(i,d,high),[s,t,1,1.07],COPING,coping)
        face(point(i,-w,high),point(i+1,-w,high),point(i+1,w,high),point(i,w,high),[s,t,1,1+2*w],COPING,coping)
        if(!this.level)for(const d of [-1,1])face(point(i,d*half,top),point(i+1,d*half,top),point(i+1,d*w,top),point(i,d*w,top),[s,t,1,1+over],COPING,coping)
      }
      s=t
    }
    for(const i of [0,p.length-1]){
      face(point(i,-half,-.25),point(i,half,-.25),point(i,half,top),point(i,-half,top),[0,2*half,-.25,top],style,ink)
      if(coping!==undefined)face(point(i,-half-over,top),point(i,half+over,top),point(i,half+over,high),point(i,-half-over,high),[0,2*half,1,1.07],COPING,coping)
    }
  }

  draw({kind,height:h,tone,points}:Enclosure){
    const near=!this.level
    if(kind===UNSEEN)return
    if(kind===RENDER)return this.masonry(points,h,THICK,PLASTER,pick(plaster,tone),pick(stones,tone))
    if(kind===STONE)return this.masonry(points,h,THICK,BLOCKS,pick(stones,tone),undefined)
    if(kind===BRICK)return this.masonry(points,h,THICK,BRICKS,pick(bricks,tone),granite)
    if(kind===CONCRETE)return this.masonry(points,h,THICK,CAST,pick(concrete,tone),undefined)
    if(kind===PORTAL){
      const [a,b]=[points[0],points[points.length-1]],way:Spot=[b[0]-a[0],b[1]-a[1]],y=Math.max(this.at(a,h)[1],this.at(b,h)[1]),l=Math.hypot(...way)||1
      for(const p of [a,b])this.square(p,way,.24,h,black)
      const out=(p:Spot,f:number):Point=>[p[0]+way[0]/l*f,y+.06,p[1]+way[1]/l*f]
      this.solid.beam(out(a,-.22),out(b,.22),.3,.13,black)
      return
    }
    const foot=kind===IRON?.28:0,spots=posts(points,kind===PANEL?2.6:kind===WOOD?2.1:2.5,kind===PANEL?1.2:0)
    if(foot)this.masonry(points,foot,.14,BLOCKS,granite,granite,.02)
    const ink=kind===WOOD||kind===RAILS?pick(boards,kind===WOOD?tone:2+tone%2):kind===MESH?pick(wires,tone):kind===BARS?pick(bars,tone):black
    for(let i=0;i+1<spots.length;i++){
      const a=spots[i],b=spots[i+1],l=Math.hypot(b[0]-a[0],b[1]-a[1])
      if(l<.05)continue
      const u=(b[0]-a[0])/l,v=(b[1]-a[1])/l,inset=(d:number):[Spot,Spot]=>[[a[0]+u*d,a[1]+v*d],[b[0]-u*d,b[1]-v*d]]
      if(kind===PANEL){
        // Bent steel tube around wire netting, with a second tube a hand below the top.
        const d=l>.6?.15:0,[p,q]=inset(d),low=.13,high=h-.07,second=high-.26
        this.bay(p,q,low,second,NET,ink)
        this.rail(...inset(near?d+.09:d),high,.055,.055,ink)
        if(!near)continue
        this.rail(p,q,second,.042,.042,ink)
        this.rail(p,q,low,.042,.042,ink)
        const corners=inset(d+.09)
        for(const [n,p1] of [p,q].entries()){
          this.solid.beam(this.at(p1,low),this.at(p1,high-.09),.05,.05,ink)
          this.solid.beam(this.at(p1,high-.1),this.at(corners[n],high),.05,.05,ink)
        }
      }else if(kind===IRON){
        this.bay(a,b,foot,h,SPEARS,ink)
        this.rail(a,b,h-.17,.035,.035,ink)
        if(near)this.rail(a,b,foot+.13,.03,.03,ink)
      }else if(kind===BARS){
        this.bay(a,b,.1,h-.03,ROUND,ink)
        this.rail(a,b,h-.02,.045,.04,ink)
        if(near)this.rail(a,b,.1,.035,.035,ink)
      }else if(kind===MESH){
        this.bay(a,b,.04,h,WIRES,ink)
        if(near&&h>1.6)this.rail(a,b,h-.02,.035,.035,ink)
      }else if(kind===WOOD){
        this.bay(a,b,.07,h,PALES,ink)
        // The laths lie on the back of the pales.
        if(near)for(const y of [.24,h-.22]){
          const back=(p:Spot):Spot=>[p[0]-v*.03,p[1]+u*.03]
          this.rail(back(a),back(b),y,.035,.075,ink)
        }
      }else if(kind===RAILS){
        for(const y of h<.7?[h-.06]:h<1?[h-.06,h*.5]:[h-.06,h*.62,h*.3])this.rail(a,b,y,.045,.11,ink)
      }
    }
    if(!near&&kind!==PANEL)return
    for(const [i,p] of spots.entries()){
      const a=spots[Math.max(0,i-1)],b=spots[Math.min(spots.length-1,i+1)],way:Spot=[b[0]-a[0],b[1]-a[1]]
      if(kind===PANEL)this.square(p,way,.2,h+.1,ink,near?.07:0)
      else if(kind===WOOD||kind===RAILS)this.square([p[0]-(kind===WOOD?way[1]/(Math.hypot(...way)||1)*.06:0),p[1]+(kind===WOOD?way[0]/(Math.hypot(...way)||1)*.06:0)],way,.09,h-(kind===WOOD?.06:0),ink)
      else this.square(p,way,kind===IRON?.05:.055,h+(kind===IRON?.05:0),ink)
    }
  }
}

let materials:{bars:T.Material[];wall:T.Material}|undefined

/** The fences and garden walls of a tile. Posts and rails go into `solid` with the rest of the street. */
export function* fenceSteps(tile:Tile,level:number,solid:Batch):Work<T.Group|null>{
  if(level>1||!tile.enclosures)return null
  const yard=new Yard(tile,level,solid),rows=readEnclosures(tile)
  for(const [i,row] of rows.entries()){
    yard.draw(row)
    if(i%12===11)yield
  }
  const {bars,wall}=materials??={bars:holdsThin()?[cut(),beyond()]:[veiled()],wall:garden()},root=group('fences '+tile.key)
  const walls=yield* yard.walls.meshing(wall,'garden walls',level===0)
  if(walls){
    walls.geometry.setAttribute('wall',new T.Float32BufferAttribute(yard.wall,3))
    root.add(walls)
  }
  yield
  const woven=yield* yard.woven.meshing(bars[0],'fence bars',level===0&&bars.length>1)
  if(woven){
    woven.geometry.setAttribute('weave',new T.Float32BufferAttribute(yard.weave,4))
    root.add(woven)
    if(bars.length>1){
      const veil=new T.Mesh(woven.geometry,bars[1])
      veil.name='fence veil';veil.receiveShadow=true
      root.add(veil)
    }
  }
  return root.children.length?root:null
}
