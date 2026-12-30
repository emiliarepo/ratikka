import {mod,smooth} from '../../core/route.js'
import {BRIDGE,ONEWAY,TUNNEL,type Net} from '../../life/traffic/flow/net.js'
import type {Lanes} from '../../render/trails.js'

/** The share of ploughs that are out in the dead of a winter night, and of sweepers in any other one. */
const PLOUGHS=.42,SWEEPERS=.14
/** How many crews clear the roads at this hour. They go home before the city wakes up. */
export function crews(hour:number,snow:boolean){
  const night=mod(hour+12,24)-12
  return snow?PLOUGHS*smooth(night+2)*(1-smooth(night-5.8)):SWEEPERS*smooth(night-2)*(1-smooth(night-5))
}
/** Roads with fewer cars in a day than this stay dark from above. */
const QUIET=2500
/** Metres that a side of the road keeps from its middle, and that the lamps are above it. */
const ASIDE=2.1,ABOVE=1.1,DECK=4
/** The sharpest turn that a stream takes at a crossing, as the cosine of its angle, and the widest crossing in metres. */
const SHARP=.1,WIDE=140

/** One direction of a road: x, y and z of its places, one after the other. */
interface Lane {way:number[];cars:number;daily:number;start:number;end:number;next?:Lane;led?:boolean}

/** How a lane runs at one of its ends. */
function course({way}:Lane,last:boolean){
  const i=last?way.length-6:0,x=way[i+3]-way[i],z=way[i+5]-way[i+2],l=Math.hypot(x,z)||1
  return {x:x/l,z:z/l}
}
/** Leads every stream on across the crossings, to the road that goes straight on and has as many cars. */
function join(lanes:readonly Lane[]){
  const leaving=new Map<number,Lane[]>(),pairs:{a:Lane;b:Lane;cost:number}[]=[]
  for(const lane of lanes){
    const row=leaving.get(lane.start)
    if(row)row.push(lane)
    else leaving.set(lane.start,[lane])
  }
  for(const a of lanes)for(const b of leaving.get(a.end)??[]){
    const u=course(a,true),v=course(b,false),k=a.way.length-3,gap=Math.hypot(b.way[0]-a.way[k],b.way[2]-a.way[k+2]),straight=u.x*v.x+u.z*v.z
    if(straight>SHARP&&gap<WIDE)pairs.push({a,b,cost:1-straight+.4*Math.abs(Math.log(a.daily/b.daily))+gap/WIDE})
  }
  for(const {a,b} of pairs.sort((p,q)=>p.cost-q.cost))if(!a.next&&!b.led){
    a.next=b
    b.led=true
  }
}

/** Both sides of every busy road within `reach`, for the light of its cars. */
export function lanes({points,first,rank,flags,daily,from,to}:Net,x:number,z:number,reach:number,relief:(x:number,z:number)=>number|undefined):Lanes{
  const all:Lane[]=[]
  for(let e=0;e<rank.length;e++){
    if(daily[e]<QUIET||flags[e]&TUNNEL)continue
    const p=first[e],q=first[e+1]-1
    if(Math.hypot(points[2*p]-x,points[2*p+1]-z)>reach||q<=p)continue
    const bridge=flags[e]&BRIDGE,over=!!(flags[e]&ONEWAY),low=relief(points[2*p],points[2*p+1])??0,high=relief(points[2*q],points[2*q+1])??0
    const spots:{x:number;y:number;z:number;s:number}[]=[]
    for(let i=p,s=0;i<=q;i++){
      const u=points[2*i],v=points[2*i+1],step=i>p?Math.hypot(u-points[2*i-2],v-points[2*i-1]):0
      if(i>p&&step<.5)continue
      s+=step
      spots.push({x:u,y:relief(u,v)??0,z:v,s})
    }
    if(spots.length<2)continue
    const long=spots[spots.length-1].s,aside=over?0:ASIDE*(rank[e]>3?2.4:1),cars=Math.min(1,daily[e]/(over?22000:36000))
    if(bridge)for(const spot of spots)spot.y=Math.max(spot.y,low+(high-low)*spot.s/long,3)+DECK
    const side=(row:typeof spots,start:number,end:number)=>{
      const way=row.flatMap((spot,i)=>{
        const a=row[Math.max(0,i-1)],b=row[Math.min(row.length-1,i+1)],l=Math.hypot(b.x-a.x,b.z-a.z)||1
        // People drive on the right.
        return [spot.x-(b.z-a.z)/l*aside,spot.y+ABOVE,spot.z+(b.x-a.x)/l*aside]
      })
      all.push({way,cars,daily:daily[e],start,end})
    }
    side(spots,from[e],to[e])
    if(!over)side(spots.toReversed(),to[e],from[e])
  }
  join(all)
  const a:number[]=[],b:number[]=[],flow:number[]=[],done=new Set<Lane>()
  let streams=0
  // First the streams that begin somewhere, and then the rings.
  for(const head of [...all.filter(lane=>!lane.led),...all]){
    if(done.has(head))continue
    const seed=(streams++*.618034)%1
    let s=0,last:readonly number[]|undefined
    for(let lane:Lane|undefined=head;lane&&!done.has(lane);lane=lane.next){
      done.add(lane)
      const {way,cars}=lane
      for(let i=0;i<way.length;i+=3){
        const here=way.slice(i,i+3)
        if(last){
          const step=Math.hypot(here[0]-last[0],here[2]-last[2])
          if(step>.05){
            a.push(...last,s)
            b.push(...here,s+=step)
            flow.push(cars,seed)
          }
        }
        last=here
      }
    }
  }
  return {count:flow.length/2,from:new Float32Array(a),to:new Float32Array(b),flow:new Float32Array(flow)}
}
