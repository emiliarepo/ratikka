import {drive,pose,term,type Cars,type Links} from './kernel.js'
import {course,laneLine,turnLine,type Course,type Line,type Site} from './lanes.js'
import {heading,joins,prune,turn,RING,type Net} from './net.js'

// Traffic for every road without trams. Cars follow lanes at even spacing in
// flat arrays, near the player only. The clock decides who drives where, so a
// journey continued at the same time meets the same traffic at any frame rate.
export interface Body {x:number;y:number;z:number;tx:number;tz:number;h:number;w:number;speed:number}
export type Make='car'|'van'|'lorry'|'artic'|'bus'
export interface FlowCar {
  id:number;kind:'car'|'bus';type:Make;x:number;y:number;z:number;yaw:number;pitch:number
  speed:number;braking:boolean;d:number;plough?:boolean
}
export interface Reach {fast:number;street:number}     // furthest a car is drawn
export const makes:readonly Make[]=['car','van','lorry','artic','bus']
const halves=[2.25,2.66,4.7,8.2,6],flanks=[.95,1.02,1.25,1.27,1.28],pulls=[1.7,1.5,.9,.65,1.05]
const tick=.1
// Share of the day's traffic in each hour of a working day.
const hours=[.8,.5,.4,.4,.7,2,5,7.5,7.3,5.6,5.2,5.4,5.6,5.8,6.4,7.7,8.6,7.6,5.8,4.5,3.5,2.7,2,1.3]
const peak=Math.max(...hours)/100
export function share(clock:number){
  const h=((clock/3600)%24+24)%24,i=Math.floor(h),t=h-i
  return (hours[i]*(1-t)+hours[(i+1)%24]*t)/100
}
function hash(a:number,b:number,c=0){
  let h=Math.imul(a^0x9e3779b9,0x85ebca6b)^Math.imul(b^(b>>>15),0xc2b2ae35)^Math.imul(c+0x27d4eb2f,0x165667b1)
  h=Math.imul(h^(h>>>15),0x2c1b3c6d);h=Math.imul(h^(h>>>12),0x297a2d39)
  return (h^(h>>>15))>>>0
}
const unit=(h:number)=>h/4294967296

const LANE=0,TURN=1
interface Exit {f:number;back:boolean;angle:number;weight:number}

export class Flow{
  readonly links:Links
  readonly cars:Cars
  high=0            // one past the last car slot in use
  population=0
  now=0             // the last whole tick
  private ease=1            // drivers stay away from an area already full of queues
  private started=false
  private settle=0
  private focus={x:0,z:0}
  private last={clock:0,x:0,z:0}
  // Links. A lane belongs to a road section and a turn to a junction.
  private kind=new Uint8Array(0)
  private owner=new Int32Array(0)    // global lane number, or junction
  private source=new Int32Array(0)   // lane before a turn
  private goal=new Int32Array(0)     // lane after a turn
  private tail=new Int32Array(0)
  private head=new Int32Array(0)
  private left=new Int32Array(0)     // car that last turned off a lane
  private users=new Int32Array(0)
  private merge=new Uint8Array(0)
  private level=new Uint8Array(0)
  private smooth=new Uint8Array(0)
  private clash:number[][]=[]        // turns that cannot be driven at the same time
  private past:number[][]=[]         // and where each of those has cleared this one
  private mates:number[][]=[]        // turns into the next lane that run too close to pass
  private fork=new Float32Array(0)   // where a turn is clear of the others from its lane
  private turns:number[][]=[]        // turns leaving a lane
  private entries:number[][]=[]      // turns arriving in a lane
  private spare:number[]=[]
  private blocks=new Map<number,number[]>()
  private used=0
  // Cars.
  private id=new Int32Array(0)
  private make=new Uint8Array(0)
  private behind=new Int32Array(0)
  private before=new Int32Array(0)   // link just left, for drawing between ticks
  private pick=new Int32Array(0)     // lane chosen beyond the next junction
  private held=new Int32Array(0)     // turn reserved
  private beside=new Int32Array(0)   // car that left the last lane before this one
  private wait=new Float32Array(0)
  private arcs=new Uint8Array(0)     // arcs of a roundabout driven so far
  private barred=new Uint8Array(0)   // the way on is full, whoever has priority
  private free:number[]=[]
  // Road sections near the player.
  private lanes=new Map<number,number>()          // global lane number to link
  private active=new Map<number,{course:Course;links:number[];open:number}>()
  private routes=new Map<number,Exit[]>()
  private cells=new Map<number,number[]>()
  private fresh=new Set<number>()
  private bodies:readonly Body[]=[]
  private spot=new Float64Array(6)
  private rear=new Float64Array(6)
  private shown:FlowCar[]=[]
  private spareRows:FlowCar[]=[]

  constructor(readonly net:Net,readonly site:Site,public reach:Reach={fast:900,street:330},public strength=1.25){
    this.links={first:new Int32Array(0),count:new Int32Array(0),length:new Float32Array(0),
      x:new Float32Array(0),y:new Float32Array(0),z:new Float32Array(0),v:new Float32Array(0)}
    this.cars={link:new Int32Array(0),s:new Float64Array(0),v:new Float64Array(0),next:new Float64Array(0),
      half:new Float32Array(0),top:new Float32Array(0),pull:new Float32Array(0),ahead:new Int32Array(0),
      cap:new Float32Array(0),brake:new Float32Array(0)}
    this.growCars(1024);this.growLinks(4096);this.growSamples(65536)
    const {points:p,first}=net
    for(let e=0;e<net.from.length;e++){
      if(!net.open[e])continue
      const seen=new Set<number>()
      for(let i=first[e]+1;i<first[e+1];i++){
        const n=Math.ceil(Math.hypot(p[2*i]-p[2*i-2],p[2*i+1]-p[2*i-1])/100)+1
        for(let j=0;j<=n;j++)seen.add(this.cell(p[2*i-2]+(p[2*i]-p[2*i-2])*j/n,p[2*i-1]+(p[2*i+1]-p[2*i-1])*j/n))
      }
      for(const k of seen){
        const row=this.cells.get(k)
        if(row)row.push(e)
        else this.cells.set(k,[e])
      }
    }
  }
  private cell(x:number,z:number){return Math.floor(x/200)+4096+16384*(Math.floor(z/200)+4096)}
  private growCars(n:number){
    const wider=<A extends Float32Array|Float64Array|Int32Array|Uint8Array>(a:A):A=>{
      const b=new (a.constructor as new(n:number)=>A)(n)
      b.set(a);return b
    }
    const c=this.cars,old=c.link.length
    Object.assign(c,Object.fromEntries(Object.entries(c).map(([k,v])=>[k,wider(v as Float32Array)])))
    c.link.fill(-1,old)
    this.id=wider(this.id);this.make=wider(this.make);this.behind=wider(this.behind);this.before=wider(this.before)
    this.pick=wider(this.pick);this.held=wider(this.held);this.beside=wider(this.beside);this.wait=wider(this.wait);this.barred=wider(this.barred);this.arcs=wider(this.arcs)
    for(let i=n-1;i>=old;i--)this.free.push(i)
  }
  private growLinks(n:number){
    const l=this.links,old=l.first.length
    const grow=(a:Int32Array)=>{const b=new Int32Array(n);b.set(a);return b}
    const bytes=(a:Uint8Array)=>{const b=new Uint8Array(n);b.set(a);return b}
    l.first=grow(l.first);l.count=grow(l.count)
    const length=new Float32Array(n);length.set(l.length);l.length=length
    const fork=new Float32Array(n);fork.set(this.fork);this.fork=fork
    this.kind=bytes(this.kind);this.merge=bytes(this.merge);this.level=bytes(this.level);this.smooth=bytes(this.smooth)
    this.owner=grow(this.owner);this.source=grow(this.source);this.goal=grow(this.goal);this.tail=grow(this.tail)
    this.head=grow(this.head);this.left=grow(this.left);this.users=grow(this.users)
    for(let i=n-1;i>=old;i--)this.spare.push(i)
  }
  private growSamples(n:number){
    for(const k of ['x','y','z','v'] as const){const b=new Float32Array(n);b.set(this.links[k]);this.links[k]=b}
  }
  private addLink(kind:number,line:Line){
    if(!this.spare.length)this.growLinks(this.kind.length*2)
    const k=this.spare.pop()!,l=this.links,n=line.x.length
    const size=2**Math.ceil(Math.log2(Math.max(4,n))),row=this.blocks.get(size)
    let at=row?.pop()
    if(at===undefined){
      at=this.used;this.used+=size
      if(this.used>l.x.length)this.growSamples(Math.max(this.used,l.x.length*2))
    }
    l.first[k]=at;l.count[k]=n-1;l.length[k]=line.length
    l.x.set(line.x,at);l.y.set(line.y,at);l.z.set(line.z,at);l.v.set(line.v,at)
    this.kind[k]=kind;this.tail[k]=this.head[k]=this.left[k]=-1
    this.users[k]=this.merge[k]=this.level[k]=0;this.source[k]=this.goal[k]=-1
    this.clash[k]=[];this.past[k]=[];this.mates[k]=[];this.fork[k]=0;this.turns[k]=[];this.entries[k]=[]
    return k
  }
  private dropLink(k:number){
    for(let i=this.head[k];i>=0;){const b=this.behind[i];this.remove(i);i=b}
    const size=2**Math.ceil(Math.log2(Math.max(4,this.links.count[k]+1))),row=this.blocks.get(size)
    if(row)row.push(this.links.first[k])
    else this.blocks.set(size,[this.links.first[k]])
    if(this.kind[k]===TURN){
      for(const c of this.clash[k]){const i=this.clash[c].indexOf(k);this.clash[c].splice(i,1);this.past[c].splice(i,1)}
      for(const c of this.mates[k])this.mates[c].splice(this.mates[c].indexOf(k),1)
      const a=this.turns[this.source[k]],b=this.entries[this.goal[k]]
      a.splice(a.indexOf(k),1);b.splice(b.indexOf(k),1)
    }
    this.spare.push(k)
  }

  // Global lane numbers survive streaming: section, direction and lane.
  private lane=(e:number,back:boolean,k:number)=>e*8+(back?4:0)+k
  private count(e:number,back:boolean){return back?this.net.back[e]:this.net.forward[e]}
  private exits(e:number,back:boolean){
    const key=e*2+(back?1:0),known=this.routes.get(key)
    if(known)return known
    const {net}=this,node=back?net.from[e]:net.to[e],[x,z]=heading(net,e,!back),s=back?-1:1,result:Exit[]=[]
    for(let i=net.at[node];i<net.at[node+1];i++){
      const f=net.meet[i]
      if(f!==e)for(const b of [false,true]){
        if((b?net.to[f]:net.from[f])!==node||!(net.open[f]&(b?2:1)))continue
        const [u,v]=heading(net,f,b),k=b?-1:1,angle=turn(x*s,z*s,u*k,v*k)
        if(!joins(angle,net.rank[e],net.rank[f]))continue
        const straight=Math.abs(angle)<.5?2.4:1
        result.push({f,back:b,angle,weight:net.daily[f]/(net.back[f]?2:1)*straight})
      }
    }
    result.sort((a,b)=>b.angle-a.angle)     // rightmost first
    this.routes.set(key,result)
    return result
  }
  // The lane a driver takes beyond this one, or -1 where the road ends.
  private choose(lane:number,id:number,make:number,arcs=0){
    const e=lane>>3,back=!!(lane&4),k=lane&3,n=this.count(e,back),all=this.exits(e,back)
    if(!all.length)return -1
    let main=0
    for(let i=1;i<all.length;i++){
      const a=all[i],b=all[main]
      if(this.net.rank[a.f]>this.net.rank[b.f]||this.net.rank[a.f]===this.net.rank[b.f]&&Math.abs(a.angle)<Math.abs(b.angle))main=i
    }
    // Only the outer lanes turn off a wider road.
    const from=n===1||k===0?0:main,to=n===1||k===n-1?all.length-1:main
    let total=0
    // Nobody drives round a roundabout more than about once.
    const round=(x:Exit)=>!!(this.net.flags[x.f]&RING),circling=arcs>0&&all.some(round),leaving=circling&&arcs>5&&!all.every(round)
    const weigh=(x:Exit)=>circling&&round(x)?leaving?0:this.net.daily[x.f]/2:x.weight*(make>1&&this.net.rank[x.f]===1?.06:1)
    for(let i=from;i<=to;i++)total+=weigh(all[i])
    let r=unit(hash(id,lane,3+arcs*8))*total,i=from
    while(i<to&&(r-=weigh(all[i]))>=0)i++
    const {f,back:b,angle}=all[i],m=this.count(f,b)
    let target=n===m?k:Math.min(k,m-1)
    if(i!==main||n<m)target=n===1&&i===main&&m>1&&make<2&&hash(id,lane,4)&1?1:angle>-.25||i<main?0:m-1
    return this.lane(f,b,Math.min(m-1,Math.max(0,target)))
  }

  private trim(e:number,last:boolean){
    const {net}=this,node=last?net.to[e]:net.from[e],length=net.length[e]
    let legs=0,wide=0,fast=net.rank[e]===5
    for(let i=net.at[node];i<net.at[node+1];i++){
      const f=net.meet[i]
      if(!net.open[f])continue
      legs++
      if(f!==e){wide=Math.max(wide,(net.forward[f]+net.back[f])*1.7);fast||=net.rank[f]===5}
    }
    const room=net.flags[e]&RING||length<45?.22:.32
    return Math.min(length*room,legs<3?net.rank[e]===5?4:2:fast?22:Math.max(5,wide+3.4))
  }
  private build(e:number,c:Course){
    const {net}=this,links:number[]=[],a=this.trim(e,false),b=this.trim(e,true)
    for(const back of [false,true]){
      if(!(net.open[e]&(back?2:1)))continue
      for(let k=0;k<this.count(e,back);k++){
        const link=this.addLink(LANE,laneLine(net,e,c,back,k,a,b)),lane=this.lane(e,back,k)
        this.owner[link]=lane;this.lanes.set(lane,link);links.push(link)
      }
    }
    return links
  }
  private line(k:number):Line{
    const l=this.links,a=l.first[k],b=a+l.count[k]+1
    return {x:[...l.x.subarray(a,b)],y:[...l.y.subarray(a,b)],z:[...l.z.subarray(a,b)],v:[],length:l.length[k]}
  }
  private connect(a:number,b:number,angle:number){
    const {net}=this,e=this.owner[a]>>3,f=this.owner[b]>>3
    if(this.turns[a].some(t=>this.goal[t]===b))return
    const gentle=Math.abs(angle)<.7,top=Math.min(net.speed[e],net.speed[f],gentle?99:7)
    const line=turnLine(this.line(a),this.line(b),Math.max(3.2,Math.min(net.rank[e]===5||net.rank[f]===5?Math.max(net.speed[e],net.speed[f]):top,99)))
    if(!line)return
    const t=this.addLink(TURN,line)
    this.source[t]=a;this.goal[t]=b
    this.owner[t]=this.owner[a]&4?net.from[e]:net.to[e]
    this.turns[a].push(t);this.entries[b].push(t)
    // Straight on beats a turn, and a main road beats a side street.
    this.smooth[t]=gentle?1:0
    this.level[t]=net.rank[e]*4+(net.flags[e]&RING?30:0)+(gentle?2:0)
    const others:number[]=[]
    for(let i=net.at[this.owner[t]];i<net.at[this.owner[t]+1];i++)for(const link of this.active.get(net.meet[i])?.links??[])
      for(const u of this.turns[link])if(u!==t&&this.owner[u]===this.owner[t]&&this.source[u]!==a)others.push(u)
    const l=this.links,p=l.first[t],n=l.count[t]
    for(const u of this.turns[a])if(u!==t){
      this.fork[t]=Math.max(this.fork[t],this.apart(t,u))
      this.fork[u]=Math.max(this.fork[u],this.apart(u,t))
    }
    for(const u of new Set(others)){
      const same=this.goal[u]===b,q=l.first[u],m=l.count[u]
      // Motorway lanes and their ramps join by taking turns, without stopping.
      if(gentle&&this.smooth[u]&&(net.rank[f]===5||net.rank[e]===5)){
        if(same)this.merge[t]=this.merge[u]=1
        if(same)continue
        if(this.owner[this.goal[u]]>>3===f){
          if(this.owner[this.source[u]]>>3!==e&&this.touching(t,u)){
            this.mates[t].push(u);this.mates[u].push(t)
            this.merge[t]=this.merge[u]=1
          }
          continue
        }
      }
      let near=same
      for(let i=0;i<=n&&!near;i++)for(let j=0;j<=m&&!near;j++)
        near=(l.x[p+i]-l.x[q+j])**2+(l.z[p+i]-l.z[q+j])**2<2.5**2
      if(near){
        this.clash[t].push(u);this.past[t].push(same?l.length[u]:this.apart(u,t))
        this.clash[u].push(t);this.past[u].push(same?l.length[t]:this.apart(t,u))
      }
    }
  }
  // The distance along a turn until it is a car's width from another.
  private apart(t:number,u:number){
    const l=this.links,p=l.first[t],n=l.count[t],q=l.first[u],m=l.count[u]
    let clear=0
    for(let i=0;i<=n;i++)for(let j=0;j<=m;j++)if((l.x[p+i]-l.x[q+j])**2+(l.z[p+i]-l.z[q+j])**2<2.4**2){clear=(i+1)*l.length[t]/n;break}
    return clear
  }
  // Whether two joining paths touch, over the turns and the lanes before them.
  private touching(t:number,u:number){
    const l=this.links,rows=[t,u].map(k=>{
      const a=this.source[k],points:[number,number][]=[],from=l.first[a]+l.count[a]
      for(let i=Math.max(l.first[a],from-7);i<from;i++)points.push([l.x[i],l.z[i]])
      for(let i=0;i<=l.count[k];i++)points.push([l.x[l.first[k]+i],l.z[l.first[k]+i]])
      return points
    })
    return rows[0].some(([x,z])=>rows[1].some(([u,v])=>(x-u)**2+(z-v)**2<2.5**2))
  }
  private wire(e:number){
    const near=new Set<number>()
    for(const node of [this.net.from[e],this.net.to[e]])for(let i=this.net.at[node];i<this.net.at[node+1];i++)near.add(this.net.meet[i])
    for(const f of [...near].sort((a,b)=>a-b)){
      const row=this.active.get(f)
      if(!row)continue
      for(const a of row.links){
        const lane=this.owner[a],back=!!(lane&4),k=lane&3,n=this.count(f,back),all=this.exits(f,back)
        all.forEach((x)=>{
          if(f!==e&&x.f!==e||!this.active.has(x.f))return
          const m=this.count(x.f,x.back)
          for(let j=0;j<m;j++){
            const b=this.lanes.get(this.lane(x.f,x.back,j))
            // Straight on keeps the lane; turns use the lane on their own side.
            if(b!==undefined&&(n===1||m===1||j===k||Math.abs(x.angle)>.4&&(x.angle>0?k===0&&j===0:k===n-1&&j===m-1)||k>=m&&j===m-1||j>=n&&k===n-1))this.connect(a,b,x.angle)
          }
        })
      }
    }
  }

  // Every lane has a fixed row of departures, close enough for its busiest hour.
  // Quieter hours leave some of them out, so a departure keeps its driver.
  private slots(e:number){
    const {net}=this,lanes=net.forward[e]+net.back[e],most=net.rank[e]===5?1650:net.rank[e]>2?560:300
    const busy=net.daily[e]*(net.back[e]?1:.5)*this.strength/lanes
    return {rate:Math.min(most,busy*peak)/3600,part:Math.min(1,share(this.now*tick)/peak)}
  }
  private draw(lane:number,m:number){
    const e=lane>>3,rank=this.net.rank[e],h=hash(lane,m,1),r=unit(hash(h,7)),outer=(lane&3)===0||rank<5
    const make=!outer?r<.06?1:0:rank===5?r<.09?3:r<.17?2:r<.29?1:r<.31?4:0:rank>1?r<.03?2:r<.13?1:r<.16?4:0:r<.012?2:r<.09?1:0
    return {id:(h&0x3fffffff)+0x40000000,make,top:rank===5?(outer?.92:1.04)+.09*unit(hash(h,8)):.86+.16*unit(hash(h,8))}
  }
  private put(link:number,s:number,v:number,lane:number,m:number){
    const {id,make,top}=this.draw(lane,m),half=halves[make]
    let ahead=this.tail[link],behind=-1
    while(ahead>=0&&this.cars.s[ahead]<s){behind=ahead;ahead=this.cars.ahead[ahead]}
    const c=this.cars
    if(ahead>=0&&c.s[ahead]-s<half+c.half[ahead]+3+v*.7)return false
    if(behind>=0&&s-c.s[behind]<half+c.half[behind]+3+c.v[behind]*.7)return false
    if(!this.free.length)this.growCars(this.id.length*2)
    const i=this.free.pop()!,d=this.cars
    this.high=Math.max(this.high,i+1);this.population++
    d.link[i]=link;d.s[i]=s;d.v[i]=v;d.half[i]=half;d.top[i]=make>1?Math.min(top,.98):top;d.pull[i]=pulls[make]
    d.cap[i]=Infinity;d.brake[i]=0;d.ahead[i]=ahead
    this.id[i]=id;this.make[i]=make;this.behind[i]=behind;this.before[i]=this.beside[i]=this.held[i]=-1;this.wait[i]=this.barred[i]=0
    this.arcs[i]=this.circle(link)?1:0
    this.pick[i]=this.choose(lane,id,make,this.arcs[i])
    if(ahead>=0)this.behind[ahead]=i
    else this.head[link]=i
    if(behind>=0)d.ahead[behind]=i
    else this.tail[link]=i
    return true
  }
  private unlink(i:number){
    const c=this.cars,k=c.link[i],a=c.ahead[i],b=this.behind[i]
    if(a>=0)this.behind[a]=b
    else this.head[k]=b
    if(b>=0)c.ahead[b]=a
    else this.tail[k]=a
  }
  private release(i:number){
    if(this.held[i]>=0){this.users[this.held[i]]--;this.held[i]=-1}
  }
  private remove(i:number){
    this.unlink(i);this.release(i)
    const k=this.cars.link[i],lane=this.kind[k]===TURN?this.source[k]:this.before[i]
    if(lane>=0&&this.left[lane]===i)this.left[lane]=-1
    this.cars.link[i]=-1;this.free.push(i);this.population--
  }
  private view(e:number){return this.net.rank[e]>2?this.reach.fast:this.reach.street}
  private beyond(x:number,z:number,far:number){
    return this.settle>0||(x-this.focus.x)**2+(z-this.focus.z)**2>(far+15)**2
  }
  private unseen(x:number,z:number,e:number){return this.beyond(x,z,this.view(e))}
  // Where a lane ends for now. A side street hides a car sooner than open road.
  private leaves(i:number,k:number){
    const l=this.links,end=l.first[k]+l.count[k],next=this.pick[i],e=this.owner[k]>>3
    return this.beyond(l.x[end],l.z[end],next>=0?this.view(next>>3):this.net.rank[e]===5?this.reach.fast*.6:this.reach.street)
  }

  // Cars at the places the clock gives them, as if they had driven here all along.
  private populate(link:number){
    const lane=this.owner[link],e=lane>>3,l=this.links,length=l.length[link],{rate:q,part}=this.slots(e)
    if(q<=0)return
    const v=this.net.speed[e]*.9,t=this.now*tick,last=Math.floor((t+1/q)*q)
    for(let m=last;m>=0;m--){
      const s=v*(t-(m+.42*unit(hash(lane,m,2)))/q)
      if(s>length)break
      if(s<3||s>length-3||unit(hash(lane,m,6))>part)continue
      pose(l,link,s,this.spot,0)
      if(!this.unseen(this.spot[0],this.spot[2],e))continue
      const at=l.first[link]+Math.floor(s*l.count[link]/length)
      this.put(link,s,Math.min(v,l.v[at]*.9),lane,m)
    }
  }
  private feed(link:number){
    // Drivers from the roads beyond the active circle.
    const lane=this.owner[link],e=lane>>3,l=this.links,{net}=this,back=!!(lane&4)
    const node=back?net.to[e]:net.from[e]
    let missing=0,total=0
    for(let i=net.at[node];i<net.at[node+1];i++){
      const f=net.meet[i]
      if(f===e)continue
      for(const b of [false,true])if(net.open[f]&(b?2:1)&&(b?net.from[f]:net.to[f])===node&&this.exits(f,b).some(x=>x.f===e&&x.back===back)){
        total+=net.daily[f]
        if(!this.active.has(f))missing+=net.daily[f]
      }
    }
    const {rate:q,part:busy}=this.slots(e),part=(total?missing/total:1)*busy*this.ease
    if(!part)return
    const t=this.now*tick,m=Math.floor(t*q)
    for(const k of [m-1,m]){
      const start=(k+.42*unit(hash(lane,k,2)))/q
      if(k<0||start>t||start<=t-tick||unit(hash(lane,k,6))>part)continue
      const at=l.first[link]
      if(this.unseen(l.x[at],l.z[at],e))this.put(link,Math.min(9,l.length[link]*.3),Math.min(this.net.speed[e]*.85,l.v[at]),lane,k)
    }
  }

  private refresh(){
    const {net,focus}=this,far=Math.max(this.reach.fast+260,this.reach.street+140),found=new Set<number>()
    const n=Math.ceil(far/200)
    for(let i=-n;i<=n;i++)for(let j=-n;j<=n;j++)for(const e of this.cells.get(this.cell(focus.x+200*i,focus.z+200*j))??[])found.add(e)
    const distance=(e:number)=>{
      const {points:p,first}=net
      let best=Infinity
      for(let i=first[e]+1;i<first[e+1];i++){
        const x=p[2*i-2],z=p[2*i-1],dx=p[2*i]-x,dz=p[2*i+1]-z,d=dx*dx+dz*dz
        const t=d?Math.max(0,Math.min(1,((focus.x-x)*dx+(focus.z-z)*dz)/d)):0
        best=Math.min(best,(x+t*dx-focus.x)**2+(z+t*dz-focus.z)**2)
      }
      return Math.sqrt(best)
    }
    const margin=(e:number)=>net.rank[e]>2?200:90
    for(const [e,row] of [...this.active]){
      if(distance(e)>this.view(e)+margin(e)+70)this.close(e,row.links)
    }
    const added:number[]=[]
    for(const e of [...found].sort((a,b)=>a-b)){
      if(this.active.has(e)||!net.open[e]||distance(e)>this.view(e)+margin(e))continue
      // City streets wait for their tile, which shows the real carriageway.
      if(net.rank[e]<3&&!this.paved(e,false))continue
      const c=course(net,e,this.site)
      if(!c.open){
        net.open[e]=0
        const near:number[]=[]
        for(const v of [net.from[e],net.to[e]])for(let i=net.at[v];i<net.at[v+1];i++)near.push(net.meet[i])
        prune(net,near);this.routes.clear()
        continue
      }
      this.active.set(e,{course:c,links:this.build(e,c),open:net.open[e]})
      if(c.rough)this.fresh.add(e)
      added.push(e)
    }
    // A street that turned out to be blocked can leave others without a way on.
    for(const [e,row] of [...this.active])if(row.open!==net.open[e]&&(this.settle||distance(e)>this.view(e)))this.close(e,row.links)
    for(const e of added)if(this.active.has(e))this.wire(e)
    for(const e of added)for(const k of this.active.get(e)?.links??[])this.populate(k)
    // Fit distant lanes to the real ground once its tiles arrive.
    let fitted=0
    for(const e of this.fresh){
      if(fitted>5||!this.paved(e,true))continue
      fitted++
      this.fresh.delete(e)
      this.fit(e)
    }
  }
  private close(e:number,links:number[]){
    for(const k of links){
      for(const t of [...this.turns[k],...this.entries[k]])this.dropLink(t)
      this.lanes.delete(this.owner[k])
      this.dropLink(k)
    }
    this.active.delete(e);this.fresh.delete(e)
  }
  private paved(e:number,all:boolean){
    const {points:p,first}=this.net,a=first[e],b=first[e+1]-1,m=(a+b)>>1
    let known=0
    for(const i of [a,m,b])if(this.site.paving(p[2*i],p[2*i+1])!==undefined)known++
    return all?known===3:known>0
  }
  private fit(e:number){
    const row=this.active.get(e)
    if(!row)return
    const c=course(this.net,e,this.site),l=this.links,a=this.trim(e,false),b=this.trim(e,true)
    if(!c.open)return
    row.course=c
    const touched=new Set<number>()
    for(const k of row.links){
      const lane=this.owner[k],line=laneLine(this.net,e,c,!!(lane&4),lane&3,a,b)
      if(line.x.length!==l.count[k]+1)continue
      const at=l.first[k]
      l.x.set(line.x,at);l.y.set(line.y,at);l.z.set(line.z,at)
      for(const t of [...this.turns[k],...this.entries[k]])touched.add(t)
    }
    for(const t of touched){
      const line=turnLine(this.line(this.source[t]),this.line(this.goal[t]),30)
      if(!line)continue
      // Keep the sample count, so cars already turning stay where they are.
      const n=l.count[t],m=line.x.length-1,at=l.first[t]
      for(let i=0;i<=n;i++){
        const f=i*m/n,j=Math.min(m-1,Math.floor(f)),u=f-j
        l.x[at+i]=line.x[j]+(line.x[j+1]-line.x[j])*u
        l.y[at+i]=line.y[j]+(line.y[j+1]-line.y[j])*u
        l.z[at+i]=line.z[j]+(line.z[j+1]-line.z[j])*u
      }
    }
  }

  private following(i:number,k:number){
    const want=this.choose(this.owner[k],this.id[i],this.make[i],this.circle(k)?this.arcs[i]+1:0)
    for(const t of this.turns[k])if(this.owner[this.goal[t]]===want)return t
    return -1
  }
  private grant(i:number,t:number,rest:number){
    const c=this.cars,l=this.links,v=c.v[i],clash=this.clash[t]
    const time=(rest+l.length[t]+2*c.half[i])/Math.max(3.4,Math.min(v+1.5,12))
    // Never stop across a junction: the far side needs room for the whole car.
    const b=this.goal[t],last=this.tail[b],into=this.circle(b),from=this.circle(this.source[t])
    // Cars in a roundabout follow each other round. Only those already across go first.
    if(into&&from){
      this.barred[i]=0
      for(let n=0;n<clash.length;n++)if(this.users[clash[n]]>0&&this.crossing(clash[n],this.past[t][n]))return false
      return true
    }
    this.barred[i]=1
    if(last>=0&&c.v[last]<3&&c.s[last]-c.half[last]<2*c.half[i]+3.5)return false
    if(clash.length&&this.users[t]>0&&last<0&&l.length[b]<2*c.half[i]+9)return false
    if(into&&!this.gap(b,2*c.half[i]+2.5))return false
    // A short link between two junctions is no place to wait. Enter it only
    // with room beyond it too, or its queue would close the junction behind.
    if(l.length[b]<48&&this.wait[i]<90){
      const u=this.following(i,b),far=u<0?-1:this.goal[u],end=far<0?-1:this.tail[far]
      if(end>=0&&c.v[end]<2){
        let need=2*c.half[i]+3.5
        for(let j=last;j>=0;j=c.ahead[j])need+=2*c.half[j]+2.5
        for(const g of this.entries[b])for(let j=this.tail[g];j>=0;j=c.ahead[j])need+=2*c.half[j]+2.5
        if(c.s[end]-c.half[end]<need)return false
      }
    }
    this.barred[i]=0
    for(let n=0;n<clash.length;n++)if(this.users[clash[n]]>0&&this.crossing(clash[n],this.past[t][n]))return false
    for(const u of clash){
      const a=this.source[u],j=this.head[a]
      if(j<0||this.barred[j]||this.goalOf(j)!==u)continue
      const left=l.length[a]-c.s[j]-c.half[j],eta=left/Math.max(c.v[j],.8)
      if(this.level[u]>this.level[t]){
        // After a while a side road takes its chance, unless the main road has waited longer.
        if(eta<time+1.2&&(this.wait[i]<12+(this.id[i]&7)||this.wait[j]>this.wait[i]))return false
      }else if(this.level[u]===this.level[t]){
        if(left<6&&(this.wait[j]>this.wait[i]+.05||Math.abs(this.wait[j]-this.wait[i])<=.05&&(left<rest-.01||j<i)))return false
      }else if(this.wait[j]>12+(this.id[j]&7)&&this.wait[j]>this.wait[i]&&left<4&&rest>v*v/4.5)return false
    }
    const p=l.first[t],n=l.count[t]
    for(const o of this.bodies){
      if((o.x-l.x[p])**2+(o.z-l.z[p])**2>45**2||Math.abs(o.y-l.y[p])>3||this.wait[i]>30)continue
      for(let q=0;q<=n;q+=2)for(let s=0;s<3.1;s+=1){
        const x=o.x+o.tx*o.speed*s-l.x[p+q],z=o.z+o.tz*o.speed*s-l.z[p+q]
        if(Math.abs(x*o.tx+z*o.tz)<o.h+1.6&&Math.abs(x*o.tz-z*o.tx)<o.w+1.4)return false
      }
    }
    return true
  }
  private circle(k:number){return !!(this.net.flags[this.owner[k]>>3]&RING)}
  // A full roundabout locks up, since everyone in it waits for the car ahead.
  // Leave room for one more car after this one.
  private gap(b:number,need:number){
    const c=this.cars,l=this.links
    let room=0,load=0,k=b
    const count=(k:number)=>{for(let j=this.tail[k];j>=0;j=c.ahead[j])load+=2*c.half[j]+2.5}
    for(let n=0;n<24;n++){
      room+=l.length[k];count(k)
      let on=-1
      for(const u of this.turns[k])if(this.circle(this.goal[u]))on=u
      for(const u of this.entries[k])if(this.users[u]>0&&!this.circle(this.source[u]))load+=7*this.users[u]
      if(on<0)return true
      room+=l.length[on];count(on)
      k=this.goal[on]
      if(k===b)return !load||load+need+7<room
    }
    return true
  }
  // Whether anyone with the right to a turn has yet to pass a point on it.
  private crossing(u:number,past:number){
    const c=this.cars,a=this.head[this.source[u]],b=this.tail[u]
    if(a>=0&&this.held[a]===u||b>=0&&c.s[b]-c.half[b]<past+.4)return true
    for(let j=this.tail[this.goal[u]];j>=0&&this.held[j]===u;j=c.ahead[j])
      if(this.links.length[u]+c.s[j]-c.half[j]<past+.4)return true
    return false
  }
  private goalOf(i:number){
    const c=this.cars,turns=this.turns[c.link[i]],want=this.pick[i]
    for(const t of turns)if(this.owner[this.goal[t]]===want)return t
    if(want<0||!turns.length||!this.active.has(want>>3))return -1
    // That lane cannot be reached from here. Any lane of the same road will do.
    const t=turns.find(t=>this.owner[this.goal[t]]>>3===want>>3)??turns[0]
    this.pick[i]=this.owner[this.goal[t]]
    return t
  }
  // A turn nobody else crosses needs no grant.
  private open(i:number,k:number){
    const t=this.goalOf(i)
    return this.cars.link[i]===k&&t>=0&&!this.clash[t].length&&!this.bodies.length
  }
  // Drivers stuck behind a full street take another way.
  private detour(i:number,k:number,t:number){
    const c=this.cars
    for(const u of this.turns[k]){
      const b=this.goal[u],last=this.tail[b]
      if(u===t||last>=0&&c.s[last]-c.half[last]<2*c.half[i]+3.5||this.links.length[b]<2*c.half[i]+9)continue
      this.pick[i]=this.owner[b];this.barred[i]=0
      return u
    }
    return t
  }
  // Everything beyond the current link, and the right to enter a junction.
  private look(i:number){
    const c=this.cars,l=this.links,k=c.link[i],v=c.v[i],half=c.half[i]
    c.cap[i]=Infinity;c.brake[i]=0
    // Give the junction back once the rear is clear of it.
    const own=this.held[i]
    if(own>=0&&own!==k&&this.source[own]!==k&&(this.goal[own]!==k||c.s[i]>half+1.2))this.release(i)
    const rem=l.length[k]-c.s[i]
    let first=c.ahead[i]<0
    if(rem>v*4.5+45)return
    let press=0,dist=rem,cur:number
    if(this.kind[k]===TURN){
      cur=this.goal[k]
      const j=this.beside[i]
      if(j>=0&&c.link[j]!==k&&c.link[j]>=0&&this.kind[c.link[j]]===TURN&&this.source[c.link[j]]===this.source[k]&&
          c.s[j]-c.half[j]<this.fork[c.link[j]]&&c.s[j]>c.s[i])press=term(v,c.s[j]-c.s[i]-c.half[j]-half,c.v[j])
    }else{
      cur=this.goalOf(i)
      if(cur<0){
        // The way on is not loaded, or it ends at a tram street. Out of sight
        // the car simply leaves. In sight it waits there like any other queue.
        if(!this.leaves(i,k))press=term(v,rem-half-.8,0)
        c.brake[i]=press
        return
      }
      if(this.merge[cur])press=this.zip(i,cur,rem)
      if((this.clash[cur].length||this.bodies.length)&&this.held[i]!==cur){
        const rest=rem-half-.6
        if(rest<v*v/3.4+v*.6+7){
          // On a stub shorter than the car the last junction has to be given up first.
          if(this.held[i]>=0&&this.held[i]!==k&&l.length[k]<2*half+5)this.release(i)
          // Nobody overtakes the queue: the car in front gets its turn first.
          const front=c.ahead[i],ready=front<0||this.held[front]>=0&&this.source[this.held[front]]===k||this.open(front,k)
          if(this.wait[i]>14+(this.id[i]&7)&&first&&this.barred[i])cur=this.detour(i,k,cur)
          if(this.held[i]<0&&ready&&this.grant(i,cur,rest)){this.held[i]=cur;this.users[cur]++}
          else press=Math.max(press,term(v,rest,0))
        }
      }
      const other=first?this.left[k]:-1
      if(other>=0&&c.link[other]!==cur&&this.kind[c.link[other]]===TURN&&this.source[c.link[other]]===k&&c.s[other]<c.half[other]+Math.max(3,this.fork[c.link[other]]))
        press=Math.max(press,term(v,rem+c.s[other]-half-c.half[other],c.v[other]))
    }
    const horizon=v*4+25
    let cap=Infinity
    while(cur>=0&&dist<horizon){
      const at=l.v[l.first[cur]]*c.top[i],allowed=Math.sqrt(at*at+3.2*dist)
      if(allowed<cap)cap=allowed
      if(first){
        const t=this.tail[cur]
        if(t>=0&&t!==i){press=Math.max(press,term(v,dist+c.s[t]-c.half[t]-half,c.v[t]));first=false}
      }
      dist+=l.length[cur]
      if(this.kind[cur]===LANE&&dist>horizon)break
      cur=this.kind[cur]===TURN?this.goal[cur]:this.following(i,cur)
    }
    c.cap[i]=cap;c.brake[i]=press
  }
  // Two lanes becoming one take turns by their distance to the join.
  private zip(i:number,t:number,rem:number){
    const c=this.cars,l=this.links,own=rem+l.length[t]
    if(own>240)return 0
    let best=-Infinity,lead=-1
    const see=(j:number,d:number)=>{if((d<own||d===own&&this.id[j]<this.id[i])&&d>best){best=d;lead=j}}
    // Whoever holds a grant does not wait for someone still asking for one.
    const sure=this.held[i]===t
    const joining=this.entries[this.goal[t]],mates=this.mates[t],all=joining.length+mates.length
    for(let n=0;n<all;n++){
      const u=n<joining.length?joining[n]:mates[n-joining.length]
      if(u===t||this.source[u]===this.source[t])continue
      for(let j=this.head[u];j>=0;j=this.behind[j])see(j,l.length[u]-c.s[j])
      const a=this.source[u]
      for(let j=this.head[a];j>=0;j=this.behind[j]){
        const d=l.length[u]+l.length[a]-c.s[j]
        if(d>own+1)break
        if(this.goalOf(j)===u&&!(sure&&this.clash[u].length&&this.held[j]!==u))see(j,d)
      }
    }
    if(lead<0)return 0
    const gap=own-best-c.half[lead]-c.half[i],press=term(c.v[i],Math.max(gap,1),c.v[lead])
    // Open the gap gently while there is still road left to do it.
    if(own>55&&c.v[i]<4)return 0
    return Math.min(press,own>120?1+1.3/c.pull[i]:own>55?1+2.8/c.pull[i]:Infinity)
  }
  private obstacles(){
    // People, trams and the other traffic layer, within reach of this one.
    const c=this.cars,l=this.links
    if(!this.bodies.length)return
    for(let i=0;i<this.high;i++){
      const k=c.link[i]
      if(k<0)continue
      pose(l,k,c.s[i],this.spot,0)
      const [x,y,z,tx,,tz]=this.spot,range=c.v[i]*c.v[i]/4+c.v[i]+c.half[i]+7
      if((x-this.focus.x)**2+(z-this.focus.z)**2>260**2)continue
      let gap=Infinity,lead=0
      for(const o of this.bodies){
        const dx=o.x-x,dz=o.z-z
        if(dx*dx+dz*dz>(range+o.h)**2||Math.abs(o.y-y)>2.6||dx*tx+dz*tz<-1)continue
        const along=o.tx*tx+o.tz*tz
        if(along<-.75&&o.h>1)continue        // oncoming traffic keeps to its own side
        let link=k,s=c.s[i],d=0
        while(d<range){
          pose(l,link,Math.min(s,l.length[link]),this.rear,0)
          const u=o.x-this.rear[0],w=o.z-this.rear[2]
          if(Math.abs(u*o.tx+w*o.tz)<o.h+.7&&Math.abs(u*o.tz-w*o.tx)<o.w+flanks[this.make[i]]+.15){
            const free=d-c.half[i]
            if(free<gap){gap=free;lead=Math.max(0,o.speed*along)}
            break
          }
          s+=1.4;d+=1.4
          if(s>l.length[link]){
            s-=l.length[link]
            const n=this.kind[link]===TURN?this.goal[link]:link===k?this.goalOf(i):-1
            if(n<0)break
            link=n
          }
        }
      }
      if(gap<Infinity)c.brake[i]=Math.max(c.brake[i],term(c.v[i],gap,lead))
    }
  }
  private move(){
    const c=this.cars,l=this.links
    let queued=0
    for(let i=0;i<this.high;i++){
      let k=c.link[i]
      if(k<0)continue
      this.wait[i]=c.v[i]<.6?this.wait[i]+tick:0
      if(this.wait[i]>4)queued++
      while(c.s[i]>=l.length[k]){
        const next=this.kind[k]===TURN?this.goal[k]:this.goalOf(i)
        if(next<0){
          if(this.leaves(i,k))this.remove(i)
          else{c.s[i]=l.length[k];c.v[i]=0}
          break
        }
        this.unlink(i)
        c.s[i]-=l.length[k]
        if(this.kind[k]===LANE){this.beside[i]=this.left[k];this.left[k]=i}
        this.before[i]=k
        c.link[i]=k=next
        c.ahead[i]=this.tail[k]
        if(this.tail[k]>=0)this.behind[this.tail[k]]=i
        else this.head[k]=i
        this.tail[k]=i;this.behind[i]=-1
        if(this.kind[k]===LANE){
          this.arcs[i]=this.circle(k)?Math.min(200,this.arcs[i]+1):0
          this.pick[i]=this.choose(this.owner[k],this.id[i],this.make[i],this.arcs[i])
        }
      }
    }
    while(this.high&&c.link[this.high-1]<0)this.high--
    this.ease=Math.min(1,Math.max(0,1.25-5*queued/Math.max(40,this.population)))
  }
  private step(){
    this.now++
    if(this.now%10===0||this.settle===1)this.refresh()
    for(const row of this.active.values())for(const k of row.links)this.feed(k)
    const c=this.cars
    for(let i=0;i<this.high;i++)if(c.link[i]>=0)this.look(i)
    this.obstacles()
    drive(c,this.links,this.high,tick)
    this.move()
  }
  begin(){
    for(const [e,row] of [...this.active])this.close(e,row.links)
    // Hand out places from the start again, so any two fresh starts agree.
    const all=this.cars.link.length,links=this.kind.length
    this.cars.link.fill(-1)
    this.free=Array.from({length:all},(_,i)=>all-1-i)
    this.spare=Array.from({length:links},(_,i)=>links-1-i)
    this.blocks.clear()
    this.used=this.high=this.population=0
    this.ease=1
    this.started=false
  }
  advance(clock:number,x:number,z:number,bodies:readonly Body[]=[]){
    const goal=Math.floor(clock/tick+1e-6),jump=!this.started||goal<this.now||goal-this.now>60||
      (x-this.last.x)**2+(z-this.last.z)**2>120**2
    this.bodies=bodies
    if(jump){
      this.begin()
      this.started=true
      // A few settled seconds sort out the junctions before anyone sees them.
      this.now=goal-50;this.settle=1;this.focus={x,z}
      this.refresh()
      for(let i=0;i<50;i++)this.step()
      this.settle=0
    }else while(this.now<goal){
      // Sample the path of the player at the tick itself, not at the frame.
      const t=clock>this.last.clock?((this.now+1)*tick-this.last.clock)/(clock-this.last.clock):1
      this.focus.x=this.last.x+(x-this.last.x)*Math.min(1,Math.max(0,t))
      this.focus.z=this.last.z+(z-this.last.z)*Math.min(1,Math.max(0,t))
      this.step()
    }
    this.last={clock,x,z}
  }
  // Drawn one tick behind, straight between the two last positions.
  visible(clock:number,x:number,z:number):readonly FlowCar[]{
    const c=this.cars,l=this.links,lag=tick*(1-Math.min(1,Math.max(0,clock/tick-this.now))),out=this.shown
    let n=0
    const locate=(i:number,s:number,to:Float64Array)=>{
      let k=c.link[i]
      if(s<0){
        const b=this.before[i]
        if(b>=0&&(this.kind[b]===LANE?this.turns[b].includes(k):this.goal[b]===k)){s+=l.length[b];k=b}
        // The rear of a car still on the turn it came through.
        else if(this.kind[k]===TURN){k=this.source[k];s+=l.length[k]}
        if(s<0)s=0
      }else if(s>l.length[k]){
        const f=this.kind[k]===TURN?this.goal[k]:this.goalOf(i)
        if(f>=0){s-=l.length[k];k=f}
        if(s>l.length[k])s=l.length[k]
      }
      pose(l,k,s,to,0)
    }
    for(let i=0;i<this.high;i++){
      const k=c.link[i]
      if(k<0)continue
      const s=c.s[i]-c.v[i]*lag,p=this.spot,q=this.rear,base=c.half[i]*.62
      pose(l,k,Math.max(0,s),p,0)
      const e=this.kind[k]===LANE?this.owner[k]>>3:this.owner[this.source[k]]>>3,far=this.view(e)
      let d=(p[0]-x)**2+(p[2]-z)**2
      if(d>(far+20)**2)continue
      // Place both axles on the lane, so the body follows every bend.
      locate(i,s+base,p)
      const fx=p[0],fy=p[1],fz=p[2]
      locate(i,s-base,q)
      if(!Number.isFinite(fy+q[1]))continue
      const dx=fx-q[0],dy=fy-q[1],dz=fz-q[2],flat=Math.hypot(dx,dz)||1
      const px=(fx+q[0])/2,pz=(fz+q[2])/2
      d=(px-x)**2+(pz-z)**2
      if(d>far*far)continue
      const type=makes[this.make[i]],row=this.spareRows[n]??={} as FlowCar
      row.id=this.id[i];row.kind=type==='bus'?'bus':'car';row.type=type
      row.x=px;row.y=(fy+q[1])/2;row.z=pz;row.yaw=Math.atan2(-dx,-dz);row.pitch=Math.atan2(dy,flat)
      row.speed=c.v[i];row.braking=c.brake[i]>1.25&&c.v[i]>.3||c.v[i]<.3;row.d=d
      out[n++]=row
    }
    out.length=n
    return out
  }
}
