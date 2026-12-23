import {ShapeUtils,Vector2,type Group} from 'three'
import {lerp3,xyz,type Batch,type LinePose,type Point} from '../../render/mesh.js'
import type {Access} from './access.js'
import type {Canopy} from './canopy.js'
import {clearance,strip,walked} from './coast-clearance.js'
import {rampFloors} from './ramps.js'
import {stationPlans,type Escalator,type Shaft,type Spot} from './coast-plan.js'
import {glassStairs,rampRoof,shopFront,trackFrame} from './coast-parts.js'
import {createEscalator,escalatorHeight,escalatorSpeed} from '../parts/escalator/index.js'
import {coastSigns,type Sign} from './coast-signs.js'
import {LIST,WIDTH} from './departures.js'
import {cutAround,type Cut} from './ground-cuts.js'
import {passages,railing,windows,type Room} from './passages.js'
import {platformBoard} from './platform-boards.js'
import {edgeBands,trackFence} from './platform-edge.js'
import {heightOn} from './platform-ground.js'
import {wellPose,type Well} from './stairwell.js'
import {latticeTower,truss} from './steel-bridge.js'
import {stairVault,type Clock} from './stair-vault.js'
import type {StationBatch} from './station-batch.js'
import type {StationLift} from './station-lifts.js'
import {carries,openSides,type Strip} from './walk-rails.js'

export interface Hole {pose:LinePose,r:number,s:number,w:number,l:number}
interface Deck {ids:string[],points:Point[],faces?:number[][],wells?:Well[],canopy?:Canopy,roofs?:Canopy[],shafts?:Hole[],coast?:true,paved?:true}

/** People need this much between the stairs and the paving above them, and the paving is .4 m thick. */
const HEADROOM=2.8
/** Across an escalator, and across its opening in the paving. */
const BELT=1.42,SLOT=1.9,UNDER=.62
/** Lifts and stairs stand up to 18 m past the end of a platform. Farther away there is no platform height. */
const REACH=20

const tops=new WeakMap<Point[],ReturnType<typeof heightOn>>()
/** The height of the paving, where the point is on it. */
function paving({points,faces}:Deck,x:number,z:number){
  let top=tops.get(points)
  if(!top){
    const rim=points.slice(0,-1)
    tops.set(points,top=heightOn(rim,faces??ShapeUtils.triangulateShape(rim.map(([u,,v])=>new Vector2(u,v)),[])))
  }
  return top(x,z)
}

/** The platform at a point, or else the nearest one, with its height there. */
function edge(decks:readonly Deck[],x:number,z:number){
  for(const deck of decks){
    const y=paving(deck,x,z)
    if(y!==undefined)return {deck,y}
  }
  let best:{deck:Deck,y:number}|undefined,near=Infinity
  for(const deck of decks)for(let i=1;i<deck.points.length;i++){
    const a=deck.points[i-1],b=deck.points[i],dx=b[0]-a[0],dz=b[2]-a[2]
    const t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[2])*dz)/(dx*dx+dz*dz||1)))
    const d=Math.hypot(a[0]+t*dx-x,a[2]+t*dz-z)
    if(d<near){near=d;best={deck,y:a[1]+t*(b[1]-a[1])}}
  }
  return near<=REACH?best:undefined
}

/** The stations of the coast line that have every platform here. */
function present<T extends Deck>(islands:readonly T[]){
  return stationPlans.flatMap(station=>{
    const decks=station.decks.flatMap(id=>islands.filter(i=>i.ids.includes(id)))
    return decks.length===station.decks.length?[{station,decks}]:[]
  })
}

const level=(decks:readonly Deck[],[x,z,y]:Spot)=>{
  const h=y??edge(decks,x,z)?.y
  if(h===undefined)throw Error(`No platform at ${x}, ${z}`)
  return h
}

function shaftPose({at:[x,z],door:[u,v]}:Shaft):LinePose{
  const d=Math.hypot(u-x,v-z)
  return {x,y:0,z,tx:(u-x)/d,tz:(v-z)/d}
}

/** Add the stairs, lift shafts and roofs that the map lacks to the platforms.
 * Only for a city with coast trains. Without them the platforms are scenery and stay as they are. */
export function coastIslands<T extends Deck>(islands:readonly T[]):T[]{
  const more=new Map<Deck,{wells:Well[],roofs:Canopy[],shafts:Hole[]}>()
  const parts=(deck:Deck)=>{
    let row=more.get(deck)
    if(!row)more.set(deck,row={wells:[],roofs:[],shafts:[]})
    return row
  }
  for(const {station,decks} of present(islands)){
    const beside=(x:number,z:number)=>edge(decks,x,z)?.deck??decks[0]
    for(const {id,top,foot:[x,z,y],width,steps,house,vault} of station.ways??[]){
      const deck=beside(top[0],top[1]),high=level(decks,top)
      if(deck.wells?.some(w=>w.id===id))continue
      const length=Math.hypot(x-top[0],z-top[1])
      parts(deck).wells.push({id,house:house??id,points:[[top[0],high,top[1]],[x,y,z]],width,steps,
        ...vault&&{vault},open:vault?length:Math.min(length,length*HEADROOM/(high-y))})
    }
    for(const {foot,head,open} of station.escalators??[])if(open){
      const {pose}=wellPose({points:[[head[0],0,head[1]],[foot[0],0,foot[1]]]})
      parts(beside(head[0],head[1])).shafts.push({pose,r:0,s:open/2,w:SLOT,l:open})
    }
    for(const shaft of station.shafts??[])if(shaft.upper===undefined||shaft.through)
      parts(beside(...shaft.at)).shafts.push({pose:shaftPose(shaft),r:0,s:0,w:2.2,l:2.6})
    for(const {id,width,from,to,glass,wood} of station.roofs??[])
      parts(beside(from[0],from[1])).roofs.push({id,name:station.name,width,...glass&&{glass},...wood&&{wood},
        axis:[[from[0],level(decks,from),from[1]],[to[0],level(decks,to),to[1]]]})
  }
  const feet=new Map(present(islands).flatMap(s=>Object.entries(s.station.feet??{})))
  const footed=(deck:Deck)=>deck.wells?.map((w):Well=>{
    const foot=feet.get(w.id)
    return foot?{...w,points:[w.points[0],[foot[0],foot[2],foot[1]]]}:w
  })
  const served=new Set<Deck>(present(islands).flatMap(s=>s.decks))
  const bare=new Set<Deck>(present(islands).flatMap(s=>s.station.ownRoofs?s.decks:[]))
  const paved=new Set<Deck>(present(islands).flatMap(s=>s.station.edges?s.decks:[]))
  return islands.map(plain=>{
    const row=more.get(plain),wells=footed(plain),island={...plain,...paved.has(plain)&&{paved:true as const},...wells&&{wells}}
    if(!row)return served.has(plain)?{...island,coast:true}:plain
    const own=bare.has(plain)
    return {...island,coast:true,...own&&{canopy:undefined},shafts:row.shafts,...row.wells.length&&{wells:[...island.wells??[],...row.wells]},
      ...(own||row.roofs.length)&&{roofs:[...own?[]:island.roofs??[],...row.roofs]}}
  })
}

/** Houses that give way to the parts of these stations. */
export function coastHouses(islands:readonly Deck[]){
  return present(islands.filter(i=>i.coast)).flatMap(({station})=>(station.houses??[]).map(id=>'b'+id))
}

/** Tells which houses and plants of the city stand where people walk at these stations, and on the ramps of every station. */
export function coastClearance(islands:readonly Deck[]){
  return clearance([...present(islands.filter(i=>i.coast)).flatMap(({station,decks})=>walked(station,decks,p=>level(decks,p))),
    ...rampFloors(new Set(islands.flatMap(i=>i.ids))).map(({from,to,width})=>strip(from,to,width))])
}

/** A walk with its heights. Points between two known heights share the climb by length. */
function climb(decks:readonly Deck[],line:readonly Spot[]){
  const run=[0]
  for(let i=1;i<line.length;i++)run.push(run[i-1]+Math.hypot(line[i][0]-line[i-1][0],line[i][1]-line[i-1][1]))
  const last=line.length-1,from:Point=[0,level(decks,line[0]),0],to:Point=[0,level(decks,line[last]),0]
  return line.map(([x,z,y],i):Point=>[x,y??lerp3(from,to,run[i]/run[last])[1],z])
}

/** Metres from the floor to the middle of a list of trains, and its width. */
const EYES=1.95,SCREEN=1.2

/** A flat screen on a wall of a room, which looks into it. */
export function wallScreen({rim}:Pick<Room,'rim'>,side:number,at:number,m?:Batch):Clock{
  const a=rim[side],b=rim[(side+1)%rim.length],length=Math.hypot(b[0]-a[0],b[2]-a[2]),[x,y,z]=lerp3(a,b,at/length)
  const middle=[0,2].map(i=>rim.reduce((sum,p)=>sum+p[i],0)/rim.length)
  let tx=-(b[2]-a[2])/length,tz=(b[0]-a[0])/length
  if((middle[0]-x)*tx+(middle[1]-z)*tz<0){tx=-tx;tz=-tz}
  const p={x,y:y+EYES,z,tx,tz},size=SCREEN
  m?.axis(p,0,0,.04,size+.06,size*LIST/WIDTH+.06,.08,0x1d2126)
  return {centre:xyz(p,0,0,.085),right:[tz,-tx],out:[tx,tz],size}
}

/** A line in straight pieces that keep to the floor. Some platforms slope from one track to the other. */
function onFloor(decks:readonly Deck[],[from,to]:readonly [Spot,Spot]):[Point,Point][]{
  const n=Math.max(1,Math.round(Math.hypot(to[0]-from[0],to[1]-from[1])/.5))
  const line=Array.from({length:n+1},(_,i):Point=>{
    const x=from[0]+(to[0]-from[0])*i/n,z=from[1]+(to[1]-from[1])*i/n
    return [x,from[2]!==undefined&&to[2]!==undefined?from[2]+(to[2]-from[2])*i/n:level(decks,[x,z]),z]
  })
  const found:[Point,Point][]=[]
  for(let i=0;i<n;){
    let k=i+1
    const fits=(end:number)=>line.slice(i+1,end).every((p,j)=>Math.abs(lerp3(line[i],line[end],(j+1)/(end-i))[1]-p[1])<.02)
    while(k<n&&fits(k+1))k++
    found.push([line[i],line[k]])
    i=k
  }
  return found
}

/** Metres between two name boards on a platform. */
const NAMES=48

/** Name boards towards the trains, and the track numbers for people who walk along the platform. */
function platformSigns({axis:[a,b],width,name,wood}:Canopy,sv:string,track:string){
  const {pose,length}=wellPose({points:[a,b]}),n=Math.max(1,Math.round(length/NAMES)),signs:Sign[]=[]
  const [first,second]=track.split('–'),sides=second?[-1,1]:[0]
  // Posts stand in the middle under a wooden roof that rises to both sides.
  const rows=wood&&!wood.lean?[-1,1]:[0]
  for(let i=0;i<n;i++){
    const s=(i+.5)*length/n,at=(r:number,h:number,s:number)=>xyz(pose,r,lerp3(a,b,s/length)[1]+h,s)
    for(const r of rows){
      const [u,,v]=at(5+r*width*.27,0,s)
      signs.push({at:at(r*width*.27,2.72,s),towards:[u,v],width:2.4,text:name,sv})
    }
    for(const r of sides){
      const number=at(r*width*.3,2.72,s+4),[x,,z]=at(r*width*.3,0,s+9)
      // Tracks are numbered from north to south.
      const north=at(r,0,s)[2]<at(0,0,s)[2]
      signs.push({at:number,towards:[x,z],width:.6,square:true,text:second&&!north?second:first})
    }
  }
  return signs
}

/** Cuts of neighbours end a few centimetres apart. Steep ground would stand as a splinter between them. */
const JOIN=.05
const joined=(cut:Cut):Cut=>({...cut,s:[cut.s[0]-JOIN,cut.s[1]+JOIN],r:[cut.r[0]-JOIN,cut.r[1]+JOIN]})

/** A person: room to the nearest wall, the highest edge to step over, and the height of the head. */
const CLEAR=.28,STEP=.3,HEAD=1.75
function wallAt(a:readonly [number,number],b:readonly [number,number],low:number,high:number,width:number){
  const {length,at}=wellPose({points:[[a[0],0,a[1]],[b[0],0,b[1]]]})
  return (x:number,z:number,y:number)=>{
    if(!(y+HEAD>low&&y+STEP<high))return false
    const {s,r}=at(x,z)
    return s>-CLEAR&&s<length+CLEAR&&Math.abs(r)<width/2+CLEAR
  }
}

type Walker={x:number,y:number,z:number}
/** A moving stair that carries whoever stands on it. */
function moving({id,up,open}:Escalator,foot:Point,head:Point,root:Group){
  const {pose,length:run}=wellPose({points:[foot,head]}),rise=head[1]-foot[1]
  const bank=createEscalator({run,rise,width:BELT,quality:'light',lanes:1,singleDirection:up?1:-1}),speed=escalatorSpeed(run,rise)*(up?1:-1)
  bank.group.position.set(...foot)
  bank.group.rotation.y=Math.atan2(-pose.tz,pose.tx)
  root.add(bank.group)
  const frame=(x:number,z:number)=>({s:(x-foot[0])*pose.tx+(z-foot[2])*pose.tz,r:Math.abs((z-foot[2])*pose.tx-(x-foot[0])*pose.tz)})
  const on=({x,y,z}:Walker)=>{
    const {s,r}=frame(x,z)
    return s>=0&&s<=run&&r<=BELT/2&&Math.abs(foot[1]+escalatorHeight(s,run,rise)-y)<.62?s:undefined
  }
  return {bank,
    surface(x:number,z:number,y:number){
      const s=on({x,y,z})
      if(s!==undefined)return {x,z,y:foot[1]+escalatorHeight(s,run,rise),blocked:frame(x,z).r>BELT/2-.14,kind:'steps',id,object:pose}
      // Railings stand around the opening above.
      const q=frame(x,z)
      if(open&&Math.abs(y-head[1])<.6&&q.r<SLOT/2+.25&&q.s>run-open-.25&&q.s<run-.05)return {x,z,y:head[1],blocked:true,kind:'steps',id}
      return undefined
    },
    ride(w:Walker,dt:number){
      const s=on(w)
      if(s===undefined)return
      const to=s+speed*dt
      w.x+=pose.tx*speed*dt
      w.z+=pose.tz*speed*dt
      w.y=foot[1]+escalatorHeight(Math.max(0,Math.min(run,to)),run,rise)
    }}
}

/** The walks and lifts of the coast line stations among these platforms. */
export function coast(islands:readonly Deck[],m:StationBatch,root:Group,glass:Batch){
  const solid:((x:number,z:number,y:number)=>boolean)[]=[]
  const links:Access[]=[],lifts:StationLift[]=[],cuts:Cut[]=[],rooms:ReturnType<typeof passages>[]=[],posts:Point[]=[],clocks:Clock[]=[],screens:Clock[]=[],belts:ReturnType<typeof moving>[]=[]
  for(const {station,decks} of present(islands.filter(i=>i.coast))){
    const over:(Strip & {round:boolean})[]=[],strips:Strip[]=(station.ways??[]).map(({top,foot:[x,z,y],width})=>({points:[[top[0],level(decks,top),top[1]],[x,y,z]],width}))
    for(const {id,line,width,steps=0,dug,rail,glass:covered} of station.walks??[]){
      const points=climb(decks,line)
      strips.push({points,width})
      if(rail)over.push({points,width,round:rail==='round'})
      if(steps){
        const rise=points[points.length-1][1]-points[0][1]
        let done=0
        for(let i=1;i<points.length;i++){
          const upTo=Math.round(steps*(points[i][1]-points[0][1])/rise)
          links.push({id,points:[points[i-1],points[i]],width,steps:upTo-done,covered:false})
          done=upTo
        }
      }else links.push({id,points,width,steps:0,covered:false})
      if(covered)glassStairs([points[0],points[points.length-1]],width,m,glass,covered===true?undefined:covered)
      if(dug)for(let i=1;i<points.length;i++){
        const {pose,length}=wellPose({points:[points[i-1],points[i]]})
        cuts.push(cutAround(pose,0,length/2,dug===true?width:dug,length))
      }
    }
    // People also walk into a lift, on both sides of it.
    for(const {at:[x,z],upper,lower,middle,...shaft} of station.shafts??[]){
      const {tx,tz}=shaftPose({at:[x,z],...shaft})
      for(const y of [upper,lower,middle?.y])if(y!==undefined)strips.push({points:[[x-2*tx,y,z-2*tz],[x+2*tx,y,z+2*tz]],width:2.1})
    }
    for(const belt of station.escalators??[]){
      const {foot,head,open}=belt,ends=[foot,head].map((p):Point=>[p[0],level(decks,p),p[1]])
      strips.push({points:ends,width:BELT})
      belts.push(moving(belt,ends[0],ends[1],root))
      if(open){
        const {pose,length}=wellPose({points:[ends[0],ends[1]]})
        // The ground gives way over a floor of the station, and moving treads do not count.
        m.beam([ends[0][0],ends[0][1]-UNDER,ends[0][2]],[ends[1][0],ends[1][1]-UNDER,ends[1][2]],SLOT,.1,0x8b8d8c)
        cuts.push(cutAround(pose,0,length/2,SLOT+.2,length))
      }
    }
    const floors=strips.map(carries)
    const joins=(x:number,z:number,y:number)=>floors.some(on=>on(x,z,y))||
      decks.some(deck=>{const h=paving(deck,x,z);return h!==undefined&&Math.abs(h-y)<.5})
    for(const walk of over)for(const [a,b] of openSides(walk,joins,walk.round))railing(a,b,m,glass)
    for(const shaft of station.shafts??[]){
      const {id,at,upper,lower,sameSide,middle,to}=shaft,pose=shaftPose(shaft),beside=level(decks,[at[0],at[1],upper??lower])
      const platform=upper===undefined||lower===undefined?level(decks,at):beside
      lifts.push({id,center:[at[0],at[1]],direction:[pose.tx,pose.tz],levels:[upper??platform,lower??platform],
        destinations:[to[0],to[1]],...sameSide&&{sameSide},
        ...middle&&{intermediate:{y:middle.y,names:[to[0],to[1],middle.name]}}})
      m.axis(pose,0,(upper??platform)+2.7,0,2.6,.2,3,0x455158)
      if(lower!==undefined){
        // No ground stays between the shaft and the room before its lower door.
        const reach=Math.max(1.3,Math.hypot(shaft.door[0]-at[0],shaft.door[1]-at[1])),mid=(reach-1.3)/2*(sameSide?1:-1)
        cuts.push(cutAround(pose,0,mid,2.2,reach+1.3))
      }
    }
    for(const {top,foot:[x,z,y],to:[name,sv]} of station.ways??[]){
      const {pose}=wellPose({points:[[top[0],level(decks,top),top[1]],[x,y,z]]})
      // The roof of the stairs reaches almost half a metre out.
      platformBoard(root,m,pose,0,level(decks,top)+2.75,-.55,'↓',name,sv)
    }
    const spot=(p:Spot):Point=>[p[0],level(decks,p),p[1]]
    if(station.rooms){
      const own=passages(station.rooms,m,root,glass)
      rooms.push(own)
      cuts.push(...own.cuts)
    }
    for(const {room,side,at} of station.screens??[]){
      const place=station.rooms?.find(r=>r.id===room)
      if(place)screens.push(wallScreen(place,side,at,m))
    }
    for(const {line:[a,b],low,high,width,colour=0xa7a39a} of station.walls??[]){
      const y=(low+high)/2
      m.beam([a[0],y,a[1]],[b[0],y,b[1]],width,high-low,colour)
      solid.push(wallAt(a,b,low,high,width))
    }
    for(const {line:[a,b],height} of station.windows??[])windows(spot(a),spot(b),height,m,glass)
    for(const [a,b] of station.rails??[])railing(spot(a),spot(b),m,glass)
    for(const [a,b] of station.frames??[]){
      const from=spot(a),to=spot(b)
      trackFrame(from,to,m)
      posts.push(from,to)
    }
    for(const {from,to,width,top} of station.covers??[]){
      const a=spot(from),b=spot(to),{pose,length}=wellPose({points:[a,b]})
      const [low,high]=typeof top==='number'?[top,top]:top
      rampRoof(pose,length,width,s=>lerp3(a,b,s/length)[1],s=>low+(high-low)*s/length,m,glass)
    }
    for(const {line:[a,b],towards,height} of station.fronts??[])shopFront([spot(a),spot(b)],towards,height,m)
    for(const {from,to,width,arch} of station.vaults??[])clocks.push(...stairVault({axis:[spot(from),spot(to)],width,arch},m,glass))
    for(const [i,side] of (station.edges??[]).entries())edgeBands(decks[i].points,side,(x,z)=>paving(decks[i],x,z),m)
    for(const {line:[a,b],width} of station.trusses??[])truss([spot(a),spot(b)],width,m,glass)
    for(const {line:[a,b],doors,...tower} of station.towers??[])
      latticeTower({...tower,line:[[a[0],0,a[1]],[b[0],0,b[1]]],doors:doors.map(([x,z,y]):Point=>[x,y,z])},m,glass)
    for(const line of station.fences??[])for(const piece of onFloor(decks,line))trackFence(piece,m,glass)
    coastSigns([...(station.signs??[]).map(({at:[x,z,y],...sign}):Sign=>({...sign,at:[x,y,z]})),
      ...decks.flatMap((deck,i)=>(deck.roofs??[]).flatMap(roof=>roof.glass||roof.wood?platformSigns(roof,station.sv,station.tracks[i]):[]))],m,root)
  }
  let clock=0
  return {links,lifts,cuts:cuts.map(joined),clocks,screens,
    surface(x:number,z:number,y:number){
      for(const room of rooms){
        const hit=room.surface(x,z,y)
        if(hit)return hit
      }
      for(const belt of belts){
        const hit=belt.surface(x,z,y)
        if(hit)return hit
      }
      return undefined
    },
    /** Whether someone whose feet are at this height would stand in a wall. */
    walled:(x:number,z:number,y:number)=>solid.some(hit=>hit(x,z,y)),
    advance(w:Walker,dt:number){
      clock+=dt
      for(const {bank,ride} of belts){
        if(Math.hypot(w.x-bank.group.position.x,w.z-bank.group.position.z)<60)bank.update(clock)
        ride(w,dt)
      }
    },
    blocked:(x:number,z:number)=>posts.some(p=>Math.abs(p[0]-x)<.4&&Math.abs(p[2]-z)<.4),
    dispose(){for(const part of [...rooms,...belts.map(b=>b.bank)])part.dispose()}}
}
