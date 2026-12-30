import {Route,type Pose,type Section} from '../../core/route.js'
import {bodySections} from '../../travel/duties.js'
import {isWork,type Stock,type SceneryStock} from '../../vehicles/stock.js'
import {workSections,workSpecs} from '../../vehicles/workcars/spec.js'
import {trains} from '../../vehicles/train-type.js'
import {lengths as x54} from '../../vehicles/saloon/layout.js'
import {x34Sections,x34Spec} from '../../vehicles/x34/spec.js'
import {valmetSections,valmetSpec} from '../../vehicles/valmet/spec.js'
import {sparakoffSections,sparakoffSpec} from '../../vehicles/sparakoff/spec.js'

interface TrainBody {
  parts:readonly Section[]
  spec:{lengths:readonly number[];width:number}
}
const x54Spec={lengths:x54,width:2.7}

// Same truck chords and pins as the visible fleet. Only the double-ended
// X54 changes physical ends. Retain its existing 14 cm side allowance.
export function trainBody(route:Route,s:number,stock:Stock|SceneryStock,flip?:boolean):TrainBody{
  if(isWork(stock))return {parts:workSections(route,s,stock,flip),spec:workSpecs[stock]}
  // They never cross a street, so one carriage is enough here.
  if(stock==='kauko')return {parts:route.sections(s,[26.4]),spec:{lengths:[26.4],width:3.2}}
  switch(stock){
    case 'sm2':
    case 'sm4':
    case 'sm5':
    case 'sm7':{
      const {lengths}=trains[stock]
      return {parts:bodySections(route,s,lengths,flip),spec:{lengths,width:3.2}}
    }
    case 'x34':return {parts:x34Sections(route,s),spec:x34Spec}
    case 'valmet':return {parts:valmetSections(route,s),spec:valmetSpec}
    case 'sparakoff':return {parts:sparakoffSections(route,s),spec:sparakoffSpec}
    case 'x54':return {parts:bodySections(route,s,x54,flip),spec:x54Spec}
  }
}

// Occupancy is independent of render distance, the camera and tile visibility.
interface Point { x:number, y:number, z:number }
interface Axis extends Point { tx:number, tz:number }
interface Box extends Axis { h:number, w:number }
interface Actor { p:Box, prev:Box, crossing?:boolean, lease?:number, blockedBy?:unknown }
interface Train { uid?:string, stock?:Stock|SceneryStock, claim?:number, key:string, s:number, speed?:number, flip?:boolean, parked?:boolean }
interface Path { pose(s:number,lateral?:number,out?:Pose):Axis; beyond?(s:number,x:number,z:number,reach:number):boolean }
/** How far along its route a tram may go until somebody is off its track. */
export interface Hold<A> { dir:number, limit:number, actor:A }
type Contact = (a:Box,b:Box,margin?:number)=>boolean
type Sections<R extends Path> = (route:R,s:number,lengths:readonly number[],flip?:boolean)=>Array<Point & { yaw:number }>

// Half-metre samples with longitudinal overlap.
const pitch=.5
// The road planner keeps 40 m ready, including heading samples up to
// 3 m ahead. Reserve the next 35 m of a closing vehicle plus a bus length
// of stopping room. Keep this within the horizon even when starting up.
const ahead=50
// Drivers who turn across a track give way to a tram this far off.
export const sight=260
export function createClearance<A extends Actor,R extends Path>(routes:Record<string,R>,lengths:readonly number[],
  sections:Sections<R>,contact:Contact,sample:(actor:A,d:number)=>Box){
  const half=lengths.reduce((sum,n)=>sum+n,0)/2
  function bodyAt(route:R,t:Train,s:number,pad:number){
    const model=t.stock&&route instanceof Route?trainBody(route,s,t.stock,t.flip):undefined
    const parts=model?.parts??sections(route,s,lengths,t.flip)
    const sizes=model?.spec.lengths??lengths
    const w=model?model.spec.width/2:1.35
    const body=parts.map((b,j)=>({
      x:b.x,y:b.y,z:b.z,tx:-Math.sin(b.yaw),tz:-Math.cos(b.yaw),w,h:sizes[j]/2+pad
    }))
    // Without a fleet assignment keep both the long articulated tram
    // and the straight envelope used by pose-only callers.
    if(!model)body.push({...route.pose(s),w,h:half+pad})
    return body
  }
  // Cache 5 m spans of the alignment. Project every section corner onto
  // a common pair of axes. A negative span test skips ten poses without
  // approximating the curve.
  const span=10
  interface Sweep {first:number;rows:Box[][];axis:Axis;h:number;w:number}
  const stockIds=new Map<string|undefined,number>()
  let nextStockId=0
  const cacheByRoute=new Map<string,Map<number,Sweep>>()
  const cacheOrder:{map:Map<number,Sweep>;key:number}[]=[]
  let cacheHead=0
  // Points on a road and the track stay where they are, so each pair meets at one
  // place. `hit` is that place, and no contact lies between `from` and `to`.
  interface Place {from:number;to:number;hit:number}
  const firsts=new Map<string,[WeakMap<Box,Place>,WeakMap<Box,Place>]>()
  function sweep(train:Train,i:number){
    const first=Math.floor(i/span)*span
    let sid=stockIds.get(train.stock)
    if(sid===undefined)stockIds.set(train.stock,sid=nextStockId++)
    const numKey=((sid*2+(train.flip?1:0))*1048576)+(first+524288)
    let byRoute=cacheByRoute.get(train.key)
    const saved=byRoute?.get(numKey)
    if(saved)return saved
    if(!byRoute)cacheByRoute.set(train.key,byRoute=new Map())
    const route=routes[train.key],axis=route.pose((first+span/2)*pitch)
    const rows:Box[][]=[]
    let h=0,w=0
    for(let k=first;k<first+span;k++){
      const body=bodyAt(route,train,k*pitch,pitch/2)
      for(const b of body){
        const x=b.x-axis.x,z=b.z-axis.z
        const cos=Math.abs(b.tx*axis.tx+b.tz*axis.tz),sin=Math.abs(b.tx*axis.tz-b.tz*axis.tx)
        h=Math.max(h,Math.abs(x*axis.tx+z*axis.tz)+cos*b.h+sin*b.w)
        w=Math.max(w,Math.abs(x*axis.tz-z*axis.tx)+cos*b.w+sin*b.h)
      }
      rows.push(body)
    }
    const value={first,axis,rows,h,w}
    if(cacheOrder.length-cacheHead>=512){
      const old=cacheOrder[cacheHead++]
      old.map.delete(old.key)
      if(cacheHead>=256){
        cacheOrder.copyWithin(0,cacheHead)
        cacheOrder.length-=cacheHead
        cacheHead=0
      }
    }
    byRoute.set(numKey,value)
    cacheOrder.push({map:byRoute,key:numKey})
    return value
  }
  function within(p:Box,{axis,h,w}:Sweep,margin:number){
    const x=p.x-axis.x,z=p.z-axis.z
    const cos=Math.abs(p.tx*axis.tx+p.tz*axis.tz),sin=Math.abs(p.tx*axis.tz-p.tz*axis.tx)
    // A contact can use the margin on both box axes at once. Allow
    // the diagonal on the span axes before checking individual boxes.
    const pad=margin*Math.SQRT2
    return Math.abs(x*axis.tz-z*axis.tx)<=w+sin*p.h+cos*p.w+pad&&
      Math.abs(x*axis.tx+z*axis.tz)<=h+cos*p.h+sin*p.w+pad
  }
  function boxes(train:Train,i:number){
    const block=sweep(train,i)
    return block.rows[i-block.first]
  }

  // The simulation advances a tick ahead of presentation. Protect both
  // ends of the interpolation while the following tram catches a leader.
  let fleet:readonly A[]=[]
  const paths=new Map<A,Box[]>()
  interface Constraint {limit:number;actor?:A}
  // Several models or directions can share a half-metre sample. Keep
  // those rare collisions separate without formatting a key per tram.
  interface Cached extends Constraint {
    key:string;stock?:Stock|SceneryStock;flip:boolean;dir:number;range:number;next?:Cached
  }
  const limits=new Map<number,Cached>()
  const nearBuf:A[]=[],candBuf:A[]=[],hitsBuf:A[]=[]
  const FREE:Constraint={limit:Infinity}
  const originScratch={} as Pose,stepScratch={} as Pose,centreScratch={} as Pose
  let west=Infinity,east=-Infinity,north=Infinity,south=-Infinity,midX=0,midZ=0,boxR=0
  function refresh(actors:readonly A[]){
    fleet=actors
    west=north=Infinity
    east=south=-Infinity
    for(const {p} of actors){
      west=Math.min(west,p.x)
      east=Math.max(east,p.x)
      north=Math.min(north,p.z)
      south=Math.max(south,p.z)
    }
    midX=(west+east)*.5
    midZ=(north+south)*.5
    boxR=actors.length?Math.hypot(east-midX,south-midZ):0
    limits.clear()
    paths.clear()
  }
  let holds:ReadonlyMap<string,Hold<A>>=new Map()
  function constraint(t:Train,dir:number):Constraint{
    const ahead=swept(t,dir),hold=holds.get(t.uid??t.key)
    return hold&&hold.dir===dir&&hold.limit<ahead.limit?hold:ahead
  }
  function swept(t:Train,dir:number):Constraint{
    const route=routes[t.key]
    if(!fleet.length||!route?.pose)return FREE
    const speed=Math.abs(t.speed??0)
    const range=Math.ceil((speed*speed/1.8+2*speed+ahead)/10)*10
    const reach=range+31
    if(route.beyond?.(t.s,midX,midZ,boxR+1.42*reach))return FREE
    const start=Math.round(t.s/pitch)
    const saved=limits.get(start)
    for(let c=saved;c;c=c.next){
      if(c.key===t.key&&c.stock===t.stock&&c.flip===!!t.flip&&c.dir===dir&&c.range===range)return c
    }
    let limit=Infinity,actor:A|undefined
    const origin=route.pose(t.s,0,originScratch)
    if(origin.x+reach>=west&&origin.x-reach<=east&&origin.z+reach>=north&&origin.z-reach<=south){
      const reach2=reach*reach
      nearBuf.length=0
      for(let fi=0;fi<fleet.length;fi++){
        const a=fleet[fi]
        const dx=a.p.x-origin.x,dz=a.p.z-origin.z
        if(dx*dx+dz*dz<reach2)nearBuf.push(a)
      }
      // Broad phase in short blocks along the alignment. This also handles
      // switchbacks and vertically separated roads without projecting them
      // onto an unrelated nearest point of the route.
      for(let d=0;nearBuf.length&&d<range;d+=10){
        const p=route.pose(start*pitch+dir*(d+5),0,stepScratch)
        candBuf.length=0
        for(let ni=0;ni<nearBuf.length;ni++){
          const a=nearBuf[ni]
          const dx=p.x-a.p.x,dz=p.z-a.p.z
          if(dx*dx+dz*dz<1024)candBuf.push(a)
        }
        if(!candBuf.length)continue
        let block:Sweep|undefined
        hitsBuf.length=0
        for(let j=0;j<10;j+=pitch){
          const i=start+dir*(d+j)/pitch
          if(!block||i<block.first||i>=block.first+span){
            const next=sweep(t,i)
            block=next
            hitsBuf.length=0
            for(let ci=0;ci<candBuf.length;ci++){
              const a=candBuf[ci]
              if(within(a.p,next,.13)||within(a.prev,next,.13))hitsBuf.push(a)
            }
          }
          if(!hitsBuf.length)continue
          const body=block.rows[i-block.first]
          actor=undefined
          for(let hi=0;hi<hitsBuf.length;hi++){
            const a=hitsBuf[hi]
            let hit=false
            for(let bi=0;bi<body.length;bi++){
              const b=body[bi]
              if(contact(a.p,b,.13)||contact(a.prev,b,.13)){hit=true;break}
            }
            if(hit){actor=a;break}
          }
          if(actor){
            // Stop short even when the previous tick was already moving.
            limit=dir*i*pitch-3
            const firstBlocker=actor
            // A road user on the rails can be waiting for an oncoming
            // vehicle to turn across the track. Leave room for that turn
            // even when the oncoming lane itself clears the tram's flank.
            const centre=route.pose(i*pitch,0,centreScratch)
            for(let ci=0;ci<candBuf.length;ci++){
              const a=candBuf[ci]
              if(dir*(a.p.tx*centre.tx+a.p.tz*centre.tz)>-.35)continue
              let direct=false
              for(let bi=0;bi<body.length;bi++){
                const b=body[bi]
                if(contact(a.p,b,.13)||contact(a.prev,b,.13)){direct=true;break}
              }
              // Crossing marks proximity to any track. An off-sweep
              // turn needs a live exit or must directly block the road
              // user already in the tram's sweep. Otherwise it must not
              // displace the real blocker.
              if(!direct&&(!a.crossing||((a.lease??0)<=0&&firstBlocker.blockedBy!==a)))continue
              if(direct&&dir*i*pitch-10<limit){
                limit=dir*i*pitch-10
                actor=a
              }
              let path=paths.get(a)
              if(!path){
                path=Array.from({length:18},(_,k)=>sample(a,2*k+1))
                paths.set(a,path)
              }
              // A tram already across a turn cannot give it back by
              // stopping there. Keep the full stop before the opposing
              // body if it leaves the whole turn clear again.
              if(direct&&d+j>10){
                const present=boxes(t,start),stop=boxes(t,i-dir*10/pitch)
                let hitsPresent=false
                for(let pi=0;pi<path.length&&!hitsPresent;pi++){
                  const q=path[pi]
                  for(let bi=0;bi<present.length;bi++)if(contact(q,present[bi],.17)){hitsPresent=true;break}
                }
                if(hitsPresent){
                  let hitsStop=false
                  for(let pi=0;pi<path.length&&!hitsStop;pi++){
                    const q=path[pi]
                    for(let bi=0;bi<stop.length;bi++)if(contact(q,stop[bi],.17)){hitsStop=true;break}
                  }
                  if(!hitsStop)continue
                }
              }
              for(let k=Math.max(0,d+j-38);k<d+j;k+=pitch){
                const approach=boxes(t,start+dir*k/pitch)
                let hitsApproach=false
                for(let pi=0;pi<path.length&&!hitsApproach;pi++){
                  const q=path[pi]
                  for(let bi=0;bi<approach.length;bi++)if(contact(q,approach[bi],.17)){hitsApproach=true;break}
                }
                if(hitsApproach){
                  if(dir*start*pitch+k-10<limit){
                    limit=dir*start*pitch+k-10
                    actor=a
                  }
                  break
                }
              }
            }
            break
          }
        }
        if(Number.isFinite(limit))break
      }
    }
    const result={limit,actor,key:t.key,stock:t.stock,flip:!!t.flip,dir,range,next:saved}
    limits.set(start,result)
    return result
  }
  function room(t:Train,dir=1){
    return Math.max(0,constraint(t,dir).limit-dir*t.s)
  }

  // The final steering check can allow a driver to leave a safety margin
  // but must never grant a move into the actual body. Reuse the exact
  // section poses across drivers, even between half-metre sweep samples.
  const current=new WeakMap<Train,{key:string;s:number;stock?:Stock|SceneryStock;flip?:boolean;body:Box[]}>()
  function present(t:Train){
    const {key,s,stock,flip}=t
    const saved=current.get(t)
    if(saved&&saved.key===key&&saved.s===s&&saved.stock===stock&&saved.flip===flip)return saved.body
    const body=bodyAt(routes[key],t,s,0)
    current.set(t,{key,s,stock,flip,body})
    return body
  }
  function contactAtRest(t:Train,p:Box){
    return present(t).some(b=>contact(p,b,0))
  }

  function protect(t:Train){
    const v=t.speed??0,dir=t.claim??(v<0?-1:1)
    const start=Math.round(t.s/pitch)
    if(t.parked&&!v){
      const body=t.stock?present(t):boxes(t,start)
      const parked=(p:Box)=>body.some(b=>contact(p,b,.13))
      return ()=>parked
    }
    const horizon=Math.abs(v)*4.8+ahead
    // Speed alone loses the crossing as soon as the tram stops for
    // a road user. Hold the full approach for an actual request to
    // move. A parked tram still leaves distant crossings available.
    const priority=t.claim?horizon:Math.min(horizon,6+Math.abs(v)*12)
    const count=Math.floor(priority/pitch)+1
    // A whole timetable's sweeps exceed the shared cache. Build only
    // samples reached by nearby road users, once per tram and road tick.
    const size=Math.floor(horizon/pitch)+1
    const origin=routes[t.key].pose(t.s)
    const spans:Sweep[]=[]
    function occupied(p:Box,margin:number,n:number){
      for(let j=0,index=0;j<n;index++){
        const i=start+dir*j
        const block=spans[index]??=sweep(t,i)
        const offset=i-block.first
        const count=Math.min(n-j,dir>0?span-offset:offset+1)
        if(within(p,block,margin)){
          for(let k=0;k<count;k++){
            for(const b of block.rows[offset+dir*k])if(contact(p,b,margin))return true
          }
        }
        j+=count
      }
      return false
    }
    return (actor:Box,committed=false)=>{
      if((actor.x-origin.x)**2+(actor.z-origin.z)**2>(60+horizon)**2)return
      // A vehicle already committed ahead must be able to leave. It still
      // respects the present body. The tram in turn follows it via room().
      if(occupied(actor,.13,size)){
        const body=t.stock?present(t):boxes(t,start)
        return (p:Box)=>body.some(b=>contact(p,b,.13))
      }
      // The tram cannot claim through a road user it must follow. Let a
      // committed turn use the gap beyond that stop, preserving the
      // full articulated sweep up to the tram's actual travel limit.
      // Two approaching vehicles close the gap even at a slow tram
      // restart. Reserve the same sweep that commits an oncoming driver
      // above, including the tail as it swings around the next bend.
      const opposing=Math.sign(v)*(actor.tx*origin.tx+actor.tz*origin.tz)<-.98
      const permitted=committed||(!v&&!t.claim)?Math.min(count,Math.ceil(room(t,dir)/pitch)+1):opposing?size:count
      // A stopped tram does not drift sideways. Parallel traffic can
      // drain past the platform with physical clearance over the whole
      // starting sweep. Keep the extra allowance on crossing movements.
      return (p:Box,margin:number)=>{
        const parallel=!v&&Math.abs(p.tx*origin.tx+p.tz*origin.tz)>.98
        return occupied(p,parallel?Math.max(.13,margin):margin+.25,permitted)
      }
    }
  }
  /**
   * How far a tram drives until its body touches a box, or Infinity if it does
   * not on the road ahead. Nothing for a tram that is nowhere near anybody.
   * Whoever crosses the track keeps the distance that `protect` asks for.
   */
  function touches(t:Train){
    const dir=t.claim??((t.speed??0)<0?-1:1),origin=routes[t.key]?.pose(t.s)
    const far=60+sight
    if(!origin||origin.x+far<west||origin.x-far>east||origin.z+far<north||origin.z-far>south)return
    // Count upwards in the direction of travel.
    const start=dir*Math.round(t.s/pitch),end=start+sight/pitch
    const id=t.key+'/'+t.stock+'/'+Number(!!t.flip)+'/'+dir
    let known=firsts.get(id)
    if(!known)firsts.set(id,known=[new WeakMap(),new WeakMap()])
    const [standing,passing]=known
    return (p:Box,crossing:boolean)=>{
      if((p.x-origin.x)**2+(p.z-origin.z)**2>far**2)return Infinity
      const places=crossing?passing:standing
      let place=places.get(p)
      // The tram has not reached what was searched, or has passed the contact.
      if(!place||place.from>start||place.hit<start)places.set(p,place={from:start,to:start,hit:Infinity})
      if(place.hit===Infinity&&place.to<end)search(t,p,crossing,dir,place,Math.max(start,place.to),end)
      return place.hit<end?(place.hit-start)*pitch:Infinity
    }
  }
  function search(t:Train,p:Box,crossing:boolean,dir:number,place:Place,from:number,end:number){
    for(let u=from;u<end;){
      const i=dir*u,block=sweep(t,i),offset=i-block.first
      const count=Math.min(end-u,dir>0?span-offset:offset+1)
      // No track is shorter than the straight line to the box.
      const off=Math.hypot(p.x-block.axis.x,p.z-block.axis.z)-Math.hypot(block.h,block.w)-Math.hypot(p.h,p.w)-1
      const skip=Math.floor(off/span/pitch)-1
      if(skip>0){
        u+=count+(skip-1)*span
        continue
      }
      const margin=!crossing?.13:Math.abs(p.tx*block.axis.tx+p.tz*block.axis.tz)>.98?.15:.4
      if(within(p,block,margin))for(let k=0;k<count;k++)if(block.rows[offset+dir*k].some(b=>contact(p,b,margin))){
        place.hit=u+k
        return
      }
      u+=count
    }
    place.to=end
  }
  function occupied(t:Train,p:Box){
    if(!routes[t.key]?.pose||!Number.isFinite(t.s))return false
    // Seed and rejoin against one second of motion along the track.
    const v=t.speed??0,start=Math.round(t.s/pitch)
    const steps=t.stock?Math.ceil(Math.abs(v)/pitch):0
    for(let i=0;i<=steps;i++){
      if(boxes(t,start+Math.sign(v)*i).some(b=>contact(p,b,.35)))return true
    }
    return false
  }
  return {room,hold(next:typeof holds){holds=next},refresh,protect,touches,occupied,contactAtRest,blocker:(t:Train,dir=1)=>constraint(t,dir).actor}
}
