import {valmetSections,valmetSpec,boardingPoints} from '../valmet/spec.js'
import {bodySections} from '../core/duties.js'
import {angle,clamp,mod} from '../core/route.js'

function rand(n){
  n=Math.imul(n^(n>>>16),0x7feb352d)
  n=Math.imul(n^(n>>>15),0x846ca68b)
  return ((n^(n>>>16))>>>0)/4294967296
}
const bin=(x,z)=>Math.floor(x/128)+4096*Math.floor(z/128)
const dist=(a,b)=>(a.x-b.x)**2+(a.z-b.z)**2
const facing=(dx,dz)=>Math.atan2(-dx,-dz)
const lengths=[8.8,5.15,6.1,5.15,8.8]

// Resolve the moving body in its local frame. Both the pedestrian and the
// obstacle move during the forecast. Slab intersection catches fast vehicles
// even when neither sampled endpoint would be inside the body.
function body(p,speed,half,width){
  const u=-Math.sin(p.yaw),v=-Math.cos(p.yaw)
  return {...p,u,v,speed,half,width}
}
function conflict(p,dx,dz,bodies,seconds){
  for(const b of bodies){
    if(Math.abs(p.y-b.y)>2.35)continue
    const x=p.x-b.x,z=p.z-b.z
    if(Math.abs(x)>b.half+4+(Math.abs(b.speed)+2)*seconds||
       Math.abs(z)>b.half+4+(Math.abs(b.speed)+2)*seconds)continue
    const a=x*b.u+z*b.v,c=x*b.v-z*b.u
    const da=dx*b.u+dz*b.v-b.speed||1e-8,dc=dx*b.v-dz*b.u||1e-8
    const lo=(-b.half-a)/da,hi=(b.half-a)/da,l=(-b.width-c)/dc,h=(b.width-c)/dc
    if(Math.max(0,Math.min(lo,hi),Math.min(l,h))<=Math.min(seconds,Math.max(lo,hi),Math.max(l,h)))return true
  }
  return false
}
function sample(loop,s,dir=0){
  const {points,d,length}=loop
  s=mod(s,length)
  let lo=0,hi=points.length
  while(lo+1<hi){
    const mid=(lo+hi)>>1
    if(d[mid]<=s)lo=mid
    else hi=mid
  }
  const a=points[lo],b=points[hi%points.length],t=(s-d[lo])/(d[hi]-d[lo])
  const r=a[5]?dir*.42*Math.min(1,(s-d[lo])/2,(d[hi]-s)/2)/(d[hi]-d[lo]):0
  return {x:a[0]+(b[0]-a[0])*t-(b[1]-a[1])*r,z:a[1]+(b[1]-a[1])*t+(b[0]-a[0])*r,cross:a[4]}
}
function indexLoops(loops){
  const cells=new Map()
  for(const {points,hot} of loops){
    const d=[0],keys=new Set()
    for(let i=0;i<points.length;i++){
      const a=points[i],b=points[(i+1)%points.length]
      d.push(d[i]+Math.hypot(a[0]-b[0],a[1]-b[1]))
      for(let j=0;j<=4;j++)keys.add(bin(a[0]+(b[0]-a[0])*j/4,a[1]+(b[1]-a[1])*j/4))
    }
    const length=d.at(-1),count=Math.ceil(length/(hot?36:105))
    const seed=points.reduce((s,p)=>Math.imul(s^p[2],16777619),2166136261)
    const actors=[]
    for(let i=0;i<count;i++){
      const id=1000000+((seed+Math.imul(i,3811))>>>0)
      actors.push({id,phase:(i+rand(id)*.6)*length/count,
        speed:(rand(id+1)*.65+1.02)*(rand(id+2)<.5?-1:1),lag:0,stamp:-1})
    }
    const loop={points,length,d,actors}
    for(const key of keys){
      if(!cells.has(key))cells.set(key,[])
      cells.get(key).push(loop)
    }
  }
  return cells
}

// X54 local Z positions from tram/body.js. Rear end is rotated by pi.
// Use chord frames, just like Fleet, so doors follow the articulated car.
function portals(parts,side){
  if(parts.length===3)return boardingPoints(parts)
  return [[0,-2.056],[0,2.747],[2,-side*.754],[4,-2.747],[4,2.056]].map(([i,z])=>{
    const p=parts[i],c=Math.cos(p.yaw),s=Math.sin(p.yaw)
    return {x:p.x+s*z+c*side*1.35,z:p.z+c*z-s*side*1.35,y:p.y+.36,
      ux:-c*side,uz:s*side}
  })
}
function stopGroups(paths,routes){
  return paths.platforms.map((d,i)=>{
    const route=routes[d.track],center=route.pose(d.s)
    const dense=d.name==='Rautatientori'||d.name==='Kaisaniemenkatu'
    const slots=[]
    const short=d.end-d.start<34
    const entries=short?boardingPoints(valmetSections(route,d.s)).map(
      p=>route.nearest(p.x,p.z,d.start,d.end).s):null
    for(let j=0;j<(dense?13:7);j++){
      const id=510000+i*100+j,door=j%5
      const dir=door<2?1:door>2?-1:d.side
      const off=[-.82,.51,1.66][Math.floor(j/5)]
      let s
      if(entries){
        // Queue inboard of the end openings. Keep the second row off the ramps.
        s=entries[door]+dir*(off+.29*rand(id))
        if(s<d.start+1.4||s>d.end-1.4)continue
      }else{
        s=d.s+[14.656,9.853,d.side*.754,-9.853,-14.656][door]+dir*(off+.29*rand(id))
        if(s<d.start+2.6||s>d.end-2.6)continue
      }
      const r=door===2?.77+.24*rand(id+1):.76+rand(id+1)*Math.min(d.width-1.23,1.62)
      const home=route.pose(s,d.side*(1.35+r))
      slots.push({id,home,door,delay:Math.floor(j/5)*2.8+.18+rand(id+3)*.65,
        boards:j<5||rand(id+4)<.64})
    }
    // The terminal platform occurs once in paths, but both directions
    // use its stop code with different chainages.
    const stations=new Map()
    for(const route of Object.values(routes)){
      const stop=route.stops.find(p=>p.code===d.code)
      if(stop)stations.set(route.key,stop)
    }
    return {center,d,slots,stations}
  })
}

export function createWalkers(bundle,ground,routes,paths){
  if(bundle.version!==1)throw Error('Unsupported walkers bundle')
  const cells=indexLoops(bundle.loops),stops=stopGroups(paths,routes)
  const aboard=new Map()
  let previous,hadWalker=false,frame=0,last=new Map()
  function update({clock,focus,trams=[],cars=[],walker,limit=56,forward}){
    // Session clock already accounts for pause, time scale and fixed ticks.
    const delta=clock-previous,reset=!(delta>=0&&delta<=1)
    const dt=reset?0:delta
    if(reset){frame++;last.clear();aboard.clear()}
    frame++;previous=clock
    const hour=mod(clock/3600,24)
    const density=hour>1&&hour<5?.07:hour>22||hour<6?.29:hour>7&&hour<9||hour>15&&hour<18?1:.76
    const bodies=[],arrivals=[],people=[],local=new Map()
    for(const car of cars){
      const large=car.kind==='bus'||car.kind==='truck'
      const cycle=car.kind==='cycle'
      bodies.push(body(car,car.speed||0,cycle?1.35:large?6.6:car.kind==='van'?3.2:2.7,cycle?.65:large?1.67:1.35))
    }
    for(const t of trams){
      const route=routes[t.key]
      if(!route||dist(route.pose(t.s),focus)>260**2)continue
      const valmet=t.stock==='valmet',sizes=valmet?valmetSpec.lengths:lengths
      const parts=valmet?valmetSections(route,t.s):bodySections(route,t.s,lengths,t.flip)
      const uid=t.uid??t.key
      local.set(uid,parts)
      for(let i=0;i<parts.length;i++)bodies.push(body(parts[i],(t.flip?-1:1)*(t.speed||0),sizes[i]/2+.55,1.66))
      if(Math.abs(t.speed)<.08&&t.doors>.76){
        const side=t.flip?-t.doorSide:t.doorSide
        arrivals.push({t,uid,side,doors:portals(parts,side)})
      }
    }
    function submit(id,p,yaw,speed,riding=false){
      const d=dist(focus,p)
      if(d>126**2||d<.72)return
      // An avatar can run right through a crowd. Suppress spawning inside
      // the player, but never blink an existing person out on contact.
      if(walker&&dist(walker,p)<.77**2&&Math.abs(walker.y-p.y)<2&&(!last.has(id)||!hadWalker))return
      const along=forward?(p.x-focus.x)*forward.x+(p.z-focus.z)*forward.z:0
      if(along<-.16*Math.sqrt(d)-8)return
      const priority=forward&&along>.65*Math.sqrt(d)?.47:1
      people.push({id,x:p.x,y:p.y,z:p.z,yaw,speed,d,pose:speed>.04?'walk':'stand',
        aboard:riding,rank:d*priority*(last.has(id)?.42:1)})
    }
    for(const stop of stops){
      const {d,slots,center}=stop
      if(dist(center,focus)>150**2)continue
      const arrival=arrivals.find(({t})=>{
        const station=stop.stations.get(t.key)
        return station&&t.doorSide===station.side&&Math.abs(t.s-station.s)<4.5
      })
      const active=stop.stamp===frame-1
      stop.stamp=frame
      stop.time=arrival?(active&&stop.open?stop.time+dt:0):0
      stop.open=!!arrival
      for(const a of slots){
        const {id,home}=a
        if(aboard.has(id))continue
        if(rand(id+983)>density&&!last.has(id)){a.p=null;continue}
        if(!active||!a.p){
          a.p=ground.surface(home.x,home.z,home.y+.27)
          if(a.p.blocked){a.p=null;continue}
          a.gone=false;a.yaw=undefined;a.speed=0
        }
        if(a.p.object!==d)continue
        if(a.gone)continue
        // Door numbering follows the physical car, even after a turnback.
        const index=arrival?.side===d.side?a.door:4-a.door
        const door=arrival?.doors[index]
        const riders=door&&a.boards&&stop.time>a.delay&&dist(home,door)<8**2
          ?[...aboard.values()].filter(b=>b.uid===arrival.uid&&b.index===index):null
        const boarding=riders&&(riders.length===0||riders.length===1&&riders[0].depth>1.55)
        // A brief step out and back, with long rests between movements.
        const cycle=mod(clock+rand(id+57)*24,24)
        const wander=.49*clamp(Math.min(cycle,6-cycle)*1.6,0,1)*(id%2?1:-1)
        const target=boarding?door:{x:home.x+home.tx*wander,z:home.z+home.tz*wander}
        let dx=target.x-a.p.x,dz=target.z-a.p.z
        if(walker&&Math.abs(walker.y-home.y)<2&&dist(walker,a.p)<1.55**2){
          // Make space alongside a passing player instead of racing
          // them lengthwise down the stop.
          const out=Math.abs(a.p.lateral)<d.width+.85?d.side:-d.side
          dx=-home.tz*out;dz=home.tx*out
        }
        const distance=Math.hypot(dx,dz),step=Math.min(distance,dt*(1.04+.33*rand(id)))
        const next=ground.surface(a.p.x+dx*step/(distance||1),a.p.z+dz*step/(distance||1),home.y+.27)
        if(boarding&&dist(next,door)<.0001){
          // Keep the same identity from the queue through the sill.
          aboard.set(id,{uid:arrival.uid,index,side:arrival.side,depth:0,entered:clock,end:riders.length?.96:1.8})
          a.gone=true
          continue
        }
        let speed=dt?0:a.speed
        // The rear Valmet sill at curved H0431 is 12 cm inside the kerb.
        const reach=arrival?.t.stock==='valmet'?.16:.1
        const clear=next.object===d?!next.blocked:boarding&&dist(next,door)<reach**2
        if(dt&&clear&&(boarding||Math.abs(next.lateral)>=Math.min(1.89,Math.abs(a.p.lateral)))&&
           !slots.some(b=>b!==a&&b.p&&!b.gone&&dist(next,b.p)<.76**2&&dist(next,b.p)<dist(a.p,b.p))){
          a.p=next.object===d?next:{...next,object:d,y:door.y};speed=dt?step/dt:0
        }
        const yaw=speed>.19?facing(dx,dz):-home.bearing+d.side*Math.PI/2+
          .88*(rand(id+8)-.5)+.19*Math.sin(clock*.63+id)
        a.speed=speed
        a.yaw=a.yaw===undefined?yaw:a.yaw+clamp(angle(a.yaw,yaw),-dt*4,dt*4)
        submit(id,a.p,a.yaw,speed>.19?speed:0)
      }
    }
    for(const [id,b] of aboard){
      const parts=local.get(b.uid)
      if(!parts){aboard.delete(id);continue}
      const door=portals(parts,b.side)[b.index]
      b.depth=Math.min(b.end,(clock-b.entered)*1.13)
      const p={x:door.x+door.ux*b.depth,z:door.z+door.uz*b.depth,y:door.height?.(b.depth)??door.y}
      submit(id,p,facing(door.ux,door.uz),b.depth<b.end?1.13:0,true)
    }
    // Reserve last frame's space while taking short steps. A following
    // walker can pause behind a slower one without losing their identity.
    const occupied=new Map()
    const bucket=p=>Math.floor(p.x/2)+16384*Math.floor(p.z/2)
    for(const p of last.values()){
      const key=bucket(p)
      if(!occupied.has(key))occupied.set(key,[])
      occupied.get(key).push(p)
    }
    function following(id,p,dx,dz){
      const k=bucket(p)
      for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
        const group=occupied.get(k+i+j*16384)
        if(group)for(const q of group){
          if(id===q.id||dist(q,p)>1.05**2||Math.abs(q.y-p.y)>2)continue
          if((q.x-p.x)*dx+(q.z-p.z)*dz>0&&dx*Math.sin(q.yaw)+dz*Math.cos(q.yaw)<-.6)return true
        }
      }
      return false
    }
    const nearby=new Set(),key=bin(focus.x,focus.z)
    for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
      for(const l of cells.get(key+i+j*4096)||[])nearby.add(l)
    }
    for(const loop of nearby)for(const a of loop.actors){
      const {id,speed}=a
      if(rand(id+6)>density&&!last.has(id))continue
      if(a.stamp!==frame-1)a.lag=0
      const s=a.phase+speed*(clock-a.lag-dt)
      const sign=Math.sign(speed),origin=sample(loop,s,sign)
      if(dist(origin,focus)>145**2)continue
      a.stamp=frame
      const ahead=sample(loop,s+sign*.82,sign),behind=sample(loop,s-sign*.42,sign)
      const yaw=facing(ahead.x-behind.x,ahead.z-behind.z)
      const dx=-Math.sin(yaw),dz=-Math.cos(yaw)
      const base=ground.surface(origin.x,origin.z)
      if(base.blocked||base.kind==='platform')continue
      // Stop before the swept path. Once committed, keep clearing it
      // if standing still would put this person under the approaching body.
      const hazard=conflict(base,dx*Math.abs(speed),dz*Math.abs(speed),bodies,origin.cross||ahead.cross?3.7:1.6)
      const halt=following(id,base,dx,dz)||hazard&&!conflict(base,0,0,bodies,3.7)||
        walker&&Math.abs(walker.y-base.y)<2&&dist(walker,ahead)<1.05**2
      if(halt)a.lag+=dt
      const p=halt?origin:sample(loop,s+speed*dt,sign)
      const groundPoint=ground.surface(p.x,p.z)
      if(groundPoint.blocked||groundPoint.kind==='platform'||conflict(groundPoint,0,0,bodies,0))continue
      submit(id,groundPoint,yaw,halt?0:Math.abs(speed))
    }
    people.sort((a,b)=>a.rank-b.rank||a.id-b.id)
    const visible=[],next=new Map()
    for(const p of people){
      if(visible.length>=limit)break
      if(visible.some(q=>dist(p,q)<.72**2&&Math.abs(p.y-q.y)<2))continue
      visible.push(p);next.set(p.id,p)
    }
    hadWalker=!!walker
    last=next
    return visible
  }
  return {update,dispose(){cells.clear();stops.length=0;last.clear();aboard.clear()}}
}
