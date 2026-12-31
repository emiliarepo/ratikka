import type {Camera} from 'three'
import type {Point} from '../../stations/parts/platforms/frame.js'
import type {Bodies} from '../metro-crowd/bodies.js'
import {demand} from '../central-passengers/flow.js'
import {curve,towards,yieldTo,type Curve,type Spot} from '../central-passengers/paths.js'
import {arrivals} from './arrivals.js'
import {stepsUnder} from '../../stations/parts/escalator/banks.js'
import {cleared} from '../people/clear.js'
import {seed} from '../people/kit.js'

/** A place that people walk past, with its floor and how far beside it they may walk. */
export type Node=readonly [x:number,y:number,z:number,room:number]
/** People walk through a passage, from one end to another. Give it a map of its ways, and it gets its people. */
export interface Passage {
  id:string
  /** The middle, and the distance from it within which people walk here. */
  centre:Point
  reach:number
  nodes:Readonly<Record<string,Node>>
  /** A third word lets people walk from the first place to the second only. */
  links:readonly (readonly [string,string,'one way'?])[]
  /** Where people come in and leave, with their share of everybody. Best out of sight of the passage, as at the top of stairs. */
  ends:Readonly<Record<string,number>>
  /** An end that others look after while somebody watches from the floor above. */
  shared?:string
  /** Places before the shop windows. */
  windows?:readonly {at:Point;yaw:number;near:string}[]
  /** People who stay behind the glass of the shops. They come once the passage is as busy as `from`, of 1 at most. */
  indoors?:readonly {at:Point;yaw:number;from:number;seat?:number}[]
  /** Outlines of solid blocks, which hide who is behind them. */
  blocks?:readonly (readonly Spot[])[]
  /** Columns, which people walk round. */
  posts?:readonly Spot[]
  /** Whether a person can step aside to here. */
  open:(x:number,z:number)=>boolean
  /** People each second at the busiest hour. */
  rate:number
  /** The most who walk here at once, where the passage is long. */
  most?:number
}
export interface Moment {clock:number;hour:number;eye:{x:number;y:number;z:number};camera?:Camera;walker?:{x:number;y:number;z:number}|null;season?:string}

interface Leg {path:Curve;heights:readonly (readonly [along:number,y:number])[]}
interface Person {
  id:number;legs:Leg[];leg:number;along:number;distance:number;speed:number;until:number;face:number
  yaw:number;aside:number;way:number;moving:boolean;effort:number
}
interface Bystander {id:number;at:Point;yaw:number;rank:number;here:boolean;seat?:number;indoors?:boolean}

const MOST=70,FAR=75,INDOORS=38,ROUND=1
const random=(id:number)=>seed(id)/4294967296

/** The shortest way between any two places of a passage. */
export function ways({nodes,links}:Pick<Passage,'nodes'|'links'>){
  const near=new Map<string,string[]>()
  for(const [a,b,only] of links)for(const [from,to] of only?[[a,b]]:[[a,b],[b,a]])near.set(from,[...near.get(from)??[],to])
  const gap=(a:string,b:string)=>Math.hypot(nodes[a][0]-nodes[b][0],nodes[a][1]-nodes[b][1],nodes[a][2]-nodes[b][2])
  return (from:string,to:string):string[]=>{
    const cost=new Map([[from,0]]),before=new Map<string,string>(),open=new Set([from])
    while(open.size){
      const at=[...open].reduce((a,b)=>cost.get(a)!<=cost.get(b)!?a:b)
      if(at===to)break
      open.delete(at)
      for(const next of near.get(at)??[]){
        const total=cost.get(at)!+gap(at,next)
        if(total>=(cost.get(next)??Infinity))continue
        cost.set(next,total)
        before.set(next,at)
        open.add(next)
      }
    }
    const path=[to]
    while(path[0]!==from){
      const step=before.get(path[0])
      if(!step)return []
      path.unshift(step)
    }
    return path
  }
}

/** The way as people walk it, each a little to the right of the middle. */
export function legOf(points:readonly Node[],wide:number,posts:readonly Spot[]=[]):Leg{
  const beside=points.map(([x,,z,room],i):Spot=>{
    const a=points[Math.max(0,i-1)],b=points[Math.min(points.length-1,i+1)],n=Math.hypot(b[0]-a[0],b[2]-a[2])||1
    const off=room*wide
    return {u:x-(b[2]-a[2])/n*off,v:z+(b[0]-a[0])/n*off}
  })
  const line:Spot[]=[beside[0]],rise=[points[0][1]]
  for(const [i,b] of beside.slice(1).entries()){
    const a=beside[i],du=b.u-a.u,dv=b.v-a.v,n=Math.hypot(du,dv)||1,y=points[i][1],h=points[i+1][1]
    const round=y!==h?[]:posts.flatMap(p=>{
      const s=((p.u-a.u)*du+(p.v-a.v)*dv)/n,off=((p.v-a.v)*du-(p.u-a.u)*dv)/n
      // Round the side that is closer, a metre from the middle of the column.
      const k=(off>0?off-ROUND:off+ROUND)/n
      return s>.3&&s<n-.3&&Math.abs(off)<ROUND?[{s,u:a.u+du/n*s-dv*k,v:a.v+dv/n*s+du*k}]:[]
    }).sort((p,q)=>p.s-q.s)
    for(const {u,v} of round){line.push({u,v});rise.push(y)}
    line.push(b)
    rise.push(h)
  }
  const path=curve(line),heights:[number,number][]=[]
  let along=0
  for(const [i,p] of line.entries()){
    // Corners are round, so look for the place on the way that is closest to each point.
    let best=Infinity,at=along
    for(let s=along;s<=path.length+.2;s+=.2){
      const q=path.at(s),d=Math.hypot(q.u-p.u,q.v-p.v)
      if(d<best){best=d;at=Math.min(s,path.length)}
      else if(d>best+6)break
    }
    along=i===line.length-1?path.length:at
    heights.push([along,rise[i]])
  }
  return {path,heights}
}
export function heightOn({heights}:Leg,along:number){
  let i=1
  while(i<heights.length-1&&heights[i][0]<along)i++
  const [a,y]=heights[i-1],[b,h]=heights[i]
  return b-a<.01?h:y+(h-y)*Math.max(0,Math.min(1,(along-a)/(b-a)))
}

function crosses(a:Spot,b:Spot,ring:readonly Spot[]){
  const side=(p:Spot,q:Spot,r:Spot)=>(q.u-p.u)*(r.v-p.v)-(q.v-p.v)*(r.u-p.u)
  return ring.some((c,i)=>{
    const d=ring[(i+1)%ring.length]
    return side(a,b,c)*side(a,b,d)<0&&side(c,d,a)*side(c,d,b)<0
  })
}

export function createPassage(passage:Passage,share=1){
  const {nodes,centre,windows=[],indoors=[],blocks=[],posts=[],open,most=MOST}=passage,route=ways(passage),people:Person[]=[]
  let above=false
  const ends=Object.entries(passage.ends)
  const staying:Bystander[]=windows.map(({at,yaw},i)=>{
    const id=31_900_000+seed(Math.round(centre[0]*7+centre[2]))%4096+i*7
    return {id,at,yaw:yaw+.5*random(id+4)-.25,rank:.08+1.7*random(id+5),here:false}
  })
  for(const [i,{from,...one}] of indoors.entries())staying.push({...one,id:31_950_000+seed(Math.round(centre[0]*7+centre[2]))%4096+i*7,rank:from,here:false,indoors:true})
  let serial=0,due=0,last=NaN
  const next=()=>31_000_000+serial++%4096
  const end=(luck:number,other?:string)=>{
    const from=ends.filter(([name])=>name!==other&&!(above&&name===passage.shared))
    let left=luck*from.reduce((n,[,share])=>n+share,0)
    return (from.find(([,share])=>(left-=share)<0)??from[0])[0]
  }
  const wideOf=(id:number)=>.3+.6*random(id+6)
  function legs(id:number,from:string,to:string,start?:Point):{legs:Leg[];face:number}|undefined{
    const wide=wideOf(id),points=(a:string,b:string)=>route(a,b).map(name=>nodes[name])
    const first:Node[]=start?[[...start,0]]:[]
    const window=random(id+7)<.24?windows[Math.floor(random(id+8)*windows.length)]:undefined
    if(window&&window.near!==from&&window.near!==to){
      const at:Node=[...window.at,0]
      const there=[...first,...points(from,window.near),at],on=[at,...points(window.near,to)]
      return {legs:[legOf(there,wide,posts),legOf(on,wide,posts)],face:window.yaw}
    }
    const line=[...first,...points(from,to)]
    return line.length>1?{legs:[legOf(line,wide,posts)],face:0}:undefined
  }
  function add(id:number,from:string,to:string,start?:Point){
    const way=legs(id,from,to,start)
    if(!way)return
    const p:Person={id,...way,leg:0,along:0,distance:0,speed:1.1+.45*random(id+1),until:7+22*random(id+9),
      yaw:way.legs[0].path.at(0).yaw,aside:0,way:0,moving:true,effort:1}
    people.push(p)
    return p
  }
  function place(p:Person){
    const leg=p.legs[p.leg],at=leg.path.at(p.along),cos=Math.cos(at.yaw),sin=Math.sin(at.yaw)
    const x=at.u+cos*p.aside,y=heightOn(leg,p.along),z=at.v-sin*p.aside
    // Moving steps are level at both ends and steeper between them than a straight line.
    return {x,y:stepsUnder(x,y,z)??y,z}
  }
  /** Nobody sees this place: it is far off, behind the camera, behind the shops, or on another floor. */
  function hidden({x,y,z}:{x:number;y:number;z:number},{eye,camera}:Moment,indoors=false){
    const dx=x-eye.x,dz=z-eye.z,d=Math.hypot(dx,dz),under=eye.y-1.6-y
    if(d>(indoors?INDOORS:FAR)||Math.abs(under)>2.4&&d>5||Math.abs(under)>1.2&&d>16)return true
    if(camera){
      const e=camera.matrixWorld.elements
      if(d>1.5&&-(dx*e[8]+dz*e[10])<.3*d)return true
    }
    return !indoors&&blocks.some(ring=>crosses({u:eye.x,v:eye.z},{u:x,v:z},ring))
  }
  const newcomer=(id=next())=>{const from=end(random(id+2));return add(id,from,end(random(id+3),from))}
  function fill(level:number){
    people.length=0
    for(let i=0;i<passage.rate*level*70;i++){
      const p=newcomer()
      if(!p)continue
      p.leg=Math.floor(random(p.id+12)*p.legs.length)
      p.along=p.distance=p.legs[p.leg].path.length*random(p.id+13)
      p.yaw=p.legs[p.leg].path.at(p.along).yaw
    }
    for(const b of staying)b.here=b.rank<level
  }
  /** False once the person has left. */
  function step(p:Person,now:Moment,dt:number,walker:Spot|null){
    const {path}=p.legs[p.leg]
    if(p.along<path.length){
      const at=path.at(p.along),near=walker&&Math.hypot(at.u-walker.u,at.v-walker.v)<5?walker:null
      p.moving=!(near||p.aside?yieldTo(p,at,near,dt,open):false)
      if(p.moving){
        const ahead=Math.min(p.speed*dt,path.length-p.along)
        p.along+=ahead
        p.distance+=ahead
      }
      p.yaw=towards(p.yaw,path.at(p.along).yaw,Math.min(1,dt*7))
      return true
    }
    if(p.leg<p.legs.length-1){
      p.moving=false
      p.yaw=towards(p.yaw,p.face,Math.min(1,dt*3))
      if((p.until-=dt)<=0){p.leg++;p.along=0}
      return true
    }
    if(hidden(place(p),now))return false
    // Somebody watches the end. They have forgotten something, and go back another way.
    const from=ends.map(([name])=>name).reduce((a,b)=>{
      const gap=(name:string)=>Math.hypot(nodes[name][0]-at.u,nodes[name][2]-at.v),at=path.at(p.along)
      return gap(a)<gap(b)?a:b
    }),at=place(p),way=legs(p.id+1,from,end(random(p.id+Math.floor(p.distance)),from),[at.x,at.y,at.z])
    if(!way)return false
    Object.assign(p,way,{leg:0,along:0,aside:0,until:10})
    return true
  }
  function update(now:Moment,bodies:Bodies){
    const {clock,eye,walker}=now,dt=clock-last,level=demand(now.hour)*share
    if(Math.hypot(eye.x-centre[0],eye.z-centre[2])>passage.reach||Math.abs(eye.y-centre[1])>14){
      last=NaN
      return
    }
    last=clock
    above=eye.y-centre[1]>3.5
    if(!(dt>=0&&dt<30))fill(level)
    else if(dt>0){
      const spot=walker&&Math.abs(walker.y-centre[1])<1.4?{u:walker.x,v:walker.z}:null
      for(const {id,at} of arrivals.take(centre,passage.reach)){
        if(people.length>=most)continue
        const from=ends.map(([name])=>name).reduce((a,b)=>{
          const gap=(name:string)=>{const [x,,z]=nodes[name];return Math.hypot(x-at[0],z-at[2])}
          return gap(a)<gap(b)?a:b
        })
        // From where they are, on past the foot of the stairs that they came down.
        const to=end(random(id+3),from),way=route(from,to)
        const path=way.slice(way.findIndex(name=>Math.abs(nodes[name][1]-at[1])<.3))
        if(path.length>1){
          const p=add(id,path[0],to,at)
          if(p&&p.legs.length)p.speed=1.1+.45*random(id+84)
        }
      }
      if((due+=passage.rate*level*dt)>=1){
        due=Math.min(1,due-1)
        if(people.length<most){
          const p=newcomer()
          if(p&&!hidden(place(p),now))people.pop()
        }
      }
      for(let i=people.length-1;i>=0;i--){
        const p=people[i]
        if(!step(p,now,dt,spot))people.splice(i,1)
        else p.effort+=(Number(p.moving)-p.effort)*-Math.expm1(-9*dt)
      }
      for(const b of staying)if(b.here!==b.rank<level&&hidden({x:b.at[0],y:b.at[1],z:b.at[2]},now,b.indoors))b.here=!b.here
    }
    const show=(id:number,x:number,y:number,z:number,yaw:number,speed:number,effort:number,distance:number,inside?:Bystander)=>{
      if(Math.hypot(x-eye.x,z-eye.z)>(inside?INDOORS:FAR)||cleared(x,y,z)||!inside&&blocks.some(ring=>crosses({u:eye.x,v:eye.z},{u:x,v:z},ring)))return
      const seat=inside?.seat
      bodies.draw({id,x,y,z,yaw,speed,pose:seat?'sit':effort>.01?'walk':'wait',...seat?{seat}:{},lamps:.4,footing:{effort}},clock,now.season??'summer',distance,eye)
    }
    for(const p of people){
      const {x,y,z}=place(p)
      show(p.id,x,y,z,p.yaw,p.moving?p.speed:0,p.effort,p.distance)
    }
    for(const b of staying)if(b.here)show(b.id,...b.at,b.yaw,0,0,0,b.indoors?b:undefined)
  }
  return {people,update}
}
/** Everybody who walks through the passages of the Metro. */
/** With a `share` below 1, fewer come than the passage asks for. */
export function createPassages(list:readonly Passage[],share=1){
  const all=list.map(passage=>createPassage(passage,share))
  return {update(now:Moment,bodies:Bodies){for(const p of all)p.update(now,bodies)}}
}
