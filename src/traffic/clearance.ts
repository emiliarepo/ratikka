// Occupancy is independent of render distance, the camera and tile visibility.
interface Point { x:number, y:number, z:number }
interface Axis extends Point { tx:number, tz:number }
interface Box extends Axis { h:number, w:number }
interface Actor { p:Box, prev:Box, crossing?:boolean, lease?:number }
interface Train { claim?:number, key:string, s:number, speed?:number, flip?:boolean, parked?:boolean }
interface Path { pose(s:number):Axis }
type Contact = (a:Box,b:Box,margin?:number)=>boolean
type Sections<R extends Path> = (route:R,s:number,lengths:readonly number[],flip?:boolean)=>Array<Point & { yaw:number }>

// Half-metre samples with longitudinal overlap. Retain the straight centre
// envelope too, including the outside swing on a tight bend.
const pitch=.5
// The road planner keeps 40 m ready, including heading samples up to
// 3 m ahead. Reserve the next 35 m of a closing vehicle plus a bus length
// of stopping room. Keep this within the horizon even when starting up.
const ahead=50
export function createClearance<A extends Actor,R extends Path>(routes:Record<string,R>,lengths:readonly number[],
  sections:Sections<R>,contact:Contact,sample:(actor:A,d:number)=>Box){
  const half=lengths.reduce((sum,n)=>sum+n,0)/2
  // Cache 5 m spans of the alignment. Project every section corner onto
  // a common pair of axes, including the straight centre envelope. A
  // negative span test skips ten poses without approximating the curve.
  const span=10
  interface Sweep {first:number;rows:Box[][];axis:Axis;h:number;w:number}
  const cache=new Map<string,Sweep>()
  function sweep(train:Train,i:number){
    const first=Math.floor(i/span)*span
    const id=train.key+'/'+Number(!!train.flip)+'/'+first
    const saved=cache.get(id)
    if(saved)return saved
    const route=routes[train.key],axis=route.pose((first+span/2)*pitch)
    const rows:Box[][]=[]
    let h=0,w=0
    for(let k=first;k<first+span;k++){
      const s=k*pitch
      const body=sections(route,s,lengths,train.flip).map((b,j)=>({
        x:b.x,y:b.y,z:b.z,tx:-Math.sin(b.yaw),tz:-Math.cos(b.yaw),
        w:1.35,h:lengths[j]/2+pitch/2
      }))
      body.push({...route.pose(s),w:1.35,h:half+pitch/2})
      for(const b of body){
        const x=b.x-axis.x,z=b.z-axis.z
        const cos=Math.abs(b.tx*axis.tx+b.tz*axis.tz),sin=Math.abs(b.tx*axis.tz-b.tz*axis.tx)
        h=Math.max(h,Math.abs(x*axis.tx+z*axis.tz)+cos*b.h+sin*b.w)
        w=Math.max(w,Math.abs(x*axis.tz-z*axis.tx)+cos*b.w+sin*b.h)
      }
      rows.push(body)
    }
    const value={first,axis,rows,h,w}
    if(cache.size>=512)cache.delete(cache.keys().next().value??id)
    cache.set(id,value)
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
  const limits=new Map<string,Constraint>()
  let west=Infinity,east=-Infinity,north=Infinity,south=-Infinity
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
    limits.clear()
    paths.clear()
  }
  function constraint(t:Train,dir:number):Constraint{
    const route=routes[t.key]
    if(!fleet.length||!route?.pose)return {limit:Infinity}
    const speed=Math.abs(t.speed??0)
    const range=Math.ceil((speed*speed/1.8+2*speed+ahead)/10)*10
    const start=Math.round(t.s/pitch)
    const id=[t.key,!!t.flip,start,dir,range].join('/')
    const saved=limits.get(id)
    if(saved)return saved
    let limit=Infinity,actor:A|undefined
    const origin=route.pose(t.s)
    const reach=range+31
    if(origin.x+reach>=west&&origin.x-reach<=east&&origin.z+reach>=north&&origin.z-reach<=south){
      const near=fleet.filter(({p})=>(p.x-origin.x)**2+(p.z-origin.z)**2<(range+31)**2)
      // Broad phase in short blocks along the alignment. This also handles
      // switchbacks and vertically separated roads without projecting them
      // onto an unrelated nearest point of the route.
      for(let d=0;near.length&&d<range;d+=10){
        const p=route.pose(start*pitch+dir*(d+5))
        const candidates=near.filter(({p:q})=>(p.x-q.x)**2+(p.z-q.z)**2<32**2)
        if(!candidates.length)continue
        let block:Sweep|undefined
        let hits:A[]=[]
        for(let j=0;j<10;j+=pitch){
          const i=start+dir*(d+j)/pitch
          if(!block||i<block.first||i>=block.first+span){
            const next=sweep(t,i)
            block=next
            hits=candidates.filter(a=>within(a.p,next,.13)||within(a.prev,next,.13))
          }
          if(!hits.length)continue
          const body=block.rows[i-block.first]
          actor=hits.find(a=>body.some(b=>contact(a.p,b,.13)||contact(a.prev,b,.13)))
          if(actor){
            // Stop short even when the previous tick was already moving.
            limit=dir*i*pitch-3
            // A road user on the rails can be waiting for an oncoming
            // vehicle to turn across the track. Leave room for that turn
            // even when the oncoming lane itself clears the tram's flank.
            const centre=body[body.length-1]
            for(const a of candidates){
              if(dir*(a.p.tx*centre.tx+a.p.tz*centre.tz)>-.35)continue
              const direct=body.some(b=>contact(a.p,b,.13)||contact(a.prev,b,.13))
              // Crossing marks proximity to any track. Only a live exit
              // reservation commits a turn outside this tram's sweep.
              // Otherwise a waiting driver can displace the real blocker
              // and receive a grant straight into the stationary nose.
              if(!direct&&(!a.crossing||(a.lease??0)<=0))continue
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
                if(path.some(q=>present.some(b=>contact(q,b,.17)))&&
                  !path.some(q=>stop.some(b=>contact(q,b,.17))))continue
              }
              for(let k=Math.max(0,d+j-38);k<d+j;k+=pitch){
                const approach=boxes(t,start+dir*k/pitch)
                if(path.some(q=>approach.some(b=>contact(q,b,.17)))){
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
    const result={limit,actor}
    limits.set(id,result)
    return result
  }
  function room(t:Train,dir=1){
    return Math.max(0,constraint(t,dir).limit-dir*t.s)
  }

  function protect(t:Train){
    const v=t.speed??0,dir=t.claim??(v<0?-1:1)
    const start=Math.round(t.s/pitch)
    if(t.parked&&!v){
      const body=boxes(t,start)
      const contactAtRest=(p:Box)=>body.some(b=>contact(p,b,.13))
      return ()=>contactAtRest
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
        const present=boxes(t,start)
        return (p:Box)=>present.some(b=>contact(p,b,.13))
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
  function occupied(t:Train,p:Box){
    return !!routes[t.key]?.pose&&Number.isFinite(t.s)&&
      boxes(t,Math.round(t.s/pitch)).some(b=>contact(p,b,.35))
  }
  return {room,refresh,protect,occupied,blocker:(t:Train,dir=1)=>constraint(t,dir).actor}
}
