// Occupancy is independent of render distance, the camera and tile visibility.
interface Point { x:number, y:number, z:number }
interface Axis extends Point { tx:number, tz:number }
interface Box extends Axis { h:number, w:number }
interface Actor { p:Box, prev:Box, crossing?:boolean }
interface Train { key:string, s:number, speed?:number, flip?:boolean }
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
  const samples=new Map<string,Box[]>()
  function boxes(train:Train,i:number){
    const id=train.key+'/'+Number(!!train.flip)+'/'+i
    const saved=samples.get(id)
    if(saved)return saved
    const route=routes[train.key],s=i*pitch
    const body=sections(route,s,lengths,train.flip).map((b,j)=>({
      x:b.x,y:b.y,z:b.z,tx:-Math.sin(b.yaw),tz:-Math.cos(b.yaw),
      w:1.35,h:lengths[j]/2+pitch/2
    }))
    body.push({...route.pose(s),w:1.35,h:half+pitch/2})
    if(samples.size>=4096)samples.delete(samples.keys().next().value??id)
    samples.set(id,body)
    return body
  }

  // The simulation advances a tick ahead of presentation. Protect both
  // ends of the interpolation while the following tram catches a leader.
  let fleet:readonly A[]=[]
  const paths=new Map<A,Box[]>()
  const limits=new Map<string,number>()
  function refresh(actors:readonly A[]){
    fleet=actors
    limits.clear()
    paths.clear()
  }
  function room(t:Train,dir=1){
    const route=routes[t.key]
    if(!fleet.length||!route?.pose)return Infinity
    const speed=Math.abs(t.speed??0)
    const range=Math.ceil((speed*speed/1.8+2*speed+ahead)/10)*10
    const start=Math.round(t.s/pitch)
    const id=[t.key,!!t.flip,start,dir,range].join('/')
    let limit=limits.get(id)
    if(limit===undefined){
      limit=Infinity
      const origin=route.pose(t.s)
      const near=fleet.filter(({p})=>(p.x-origin.x)**2+(p.z-origin.z)**2<(range+31)**2)
      // Broad phase in short blocks along the alignment. This also handles
      // switchbacks and vertically separated roads without projecting them
      // onto an unrelated nearest point of the route.
      for(let d=0;near.length&&d<range;d+=10){
        const p=route.pose(start*pitch+dir*(d+5))
        const candidates=near.filter(({p:q})=>(p.x-q.x)**2+(p.z-q.z)**2<32**2)
        if(!candidates.length)continue
        for(let j=0;j<10;j+=pitch){
          const i=start+dir*(d+j)/pitch
          const body=boxes(t,i)
          if(candidates.some(a=>body.some(b=>contact(a.p,b,.13)||contact(a.prev,b,.13)))){
            // Stop short even when the previous tick was already moving.
            limit=dir*i*pitch-3
            // A road user on the rails can be waiting for an oncoming
            // vehicle to turn across the track. Leave room for that turn
            // even when the oncoming lane itself clears the tram's flank.
            const centre=body[body.length-1]
            for(const a of candidates){
              if(dir*(a.p.tx*centre.tx+a.p.tz*centre.tz)>-.35)continue
              const direct=body.some(b=>contact(a.p,b,.13)||contact(a.prev,b,.13))
              if(!direct&&!a.crossing)continue
              if(direct)limit=Math.min(limit,dir*i*pitch-10)
              let path=paths.get(a)
              if(!path){
                path=Array.from({length:18},(_,k)=>sample(a,2*k+1))
                paths.set(a,path)
              }
              for(let k=Math.max(0,d+j-38);k<d+j;k+=pitch){
                const approach=boxes(t,start+dir*k/pitch)
                if(path.some(q=>approach.some(b=>contact(q,b,.17)))){
                  limit=Math.min(limit,dir*start*pitch+k-10)
                  break
                }
              }
            }
            break
          }
        }
        if(Number.isFinite(limit))break
      }
      limits.set(id,limit)
    }
    return Math.max(0,limit-dir*t.s)
  }

  function protect(t:Train){
    const v=t.speed??0,dir=v<0?-1:1
    const start=Math.round(t.s/pitch)
    const horizon=Math.abs(v)*4.8+ahead
    // A parked tram should not close a distant crossing. Still let a
    // vehicle committed to a shared bend leave the longer reservation.
    const priority=Math.min(horizon,6+Math.abs(v)*12)
    const count=Math.floor(priority/pitch)+1
    // A whole timetable's sweeps exceed the shared cache. Build only
    // samples reached by nearby road users, once per tram and road tick.
    const size=Math.floor(horizon/pitch)+1
    const sweep:Box[][]=[]
    const body=(i:number)=>sweep[i]??=boxes(t,start+dir*i)
    const origin=routes[t.key].pose(t.s)
    return (actor:Box)=>{
      if((actor.x-origin.x)**2+(actor.z-origin.z)**2>(60+horizon)**2)return
      // A vehicle already committed ahead must be able to leave. It still
      // respects the present body. The tram in turn follows it via room().
      const occupied=(p:Box,margin:number,n:number)=>{
        for(let i=0;i<n;i+=20){
          const row=body(i),q=row[row.length-1]
          if((p.x-q.x)**2+(p.z-q.z)**2>37**2)continue
          for(let j=i;j<Math.min(n,i+20);j++){
            for(const b of body(j))if(contact(p,b,margin))return true
          }
        }
        return false
      }
      if(occupied(actor,.13,size))return (p:Box)=>body(0).some(b=>contact(p,b,.13))
      return (p:Box,margin:number)=>occupied(p,margin+.25,count)
    }
  }
  function occupied(t:Train,p:Box){
    return !!routes[t.key]?.pose&&Number.isFinite(t.s)&&
      boxes(t,Math.round(t.s/pitch)).some(b=>contact(p,b,.35))
  }
  return {room,refresh,protect,occupied}
}
