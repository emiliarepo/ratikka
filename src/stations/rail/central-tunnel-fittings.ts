import {xyz,type Ink,type LinePose,type Point} from '../../render/mesh.js'
import {adverts} from '../parts/adverts/index.js'
import {accessDeck,type Walk} from './access.js'
import {BELT} from './moving-stair.js'
import {escalatorHeight} from '../parts/escalator/index.js'
import {initialLevel} from '../../render/levels.js'
import {Boards,type Sign} from './central-tunnel-signs.js'
import {type Corner,type Faces,type Shell,type Tint} from './central-tunnel-shell.js'
import {bicycleGarage,type Parked} from './central-tunnel-garage.js'
import {lamps} from './central-tunnel-light.js'
import {BEND,DECK,EAST,FLOOR,LOW,RISERS,WEST,flights,inCity,nearestWall,posters,rooms,shafts,walls,wing,type Flight,type Room,type Spot} from './central-tunnel-plan.js'
import type {Clock} from './stair-vault.js'
import type {StationBatch} from './station-batch.js'
import type {Work} from './ground-cuts.js'

const steel=0x8f9496,dark=0x3a4044,ink=0x2b3033,worn=0xb9b8b1,panel=0x4b565c,well=0xbfb7a3
const c=Math.cos(.052),s=Math.sin(.052)
/** A pose in the city that looks the way (du, dv) in the yard. */
export function facing(u:number,v:number,du:number,dv:number,y=0):LinePose{
  const [x,,z]=inCity(u,v,0),l=Math.hypot(du,dv)
  return {x,y,z,tx:(c*du+s*dv)/l,tz:(c*dv-s*du)/l}
}
const roomOf=(id:string)=>{
  const room=rooms.find(r=>r.id===id)
  if(!room)throw Error('Unknown tunnel '+id)
  return room
}
/** The nearest wall to a place, as a pose that looks into the room. `free` is the wall left to both sides. */
export function onWall(room:Room,u:number,v:number){
  const {at,nu,nv,free}=nearestWall(room,u,v)
  return {pose:facing(...at,nu,nv),free,at}
}

const lampTint:Tint=[1,.98,.94],line:Tint=[1,.97,.9]
/** Round lights in the slats of the older tunnel, long ones and a hidden line of light in the newer. */
function* lighting(faces:Faces):Work<void>{
  const still=()=>[0,0] as const
  for(const [i,{u,v,h,long,power,warm}] of lamps.entries()){
    if(i%30===0)yield
    if(long){
      const [du,dv,l,w]=long,at=(a:number,b:number):Corner=>[u+du*a*l/2-dv*b*w/2,v+dv*a*l/2+du*b*w/2,h-.012]
      faces.face([at(-1,-1),at(1,-1),at(1,1),at(-1,1)],[0,0,-1],still,lampTint,[2.1,0])
      continue
    }
    const ring=(r:number,y:number)=>Array.from({length:12},(_,k):Corner=>[u+r*Math.cos(k*Math.PI/6),v+r*Math.sin(k*Math.PI/6),y])
    faces.face(ring(.115,h-.006),[0,0,-1],still,[.5,.5,.48],[.9,0])
    // One lamp is out, and shows its grey glass.
    faces.face(ring(.082,h-.012),[0,0,-1],still,power?lampTint:[.36,.36,.35],[power?2.3:.5,0,warm])
  }
  const room=rooms.find(r=>r.finish==='stone')
  if(room)for(const {a,b,nu,nv,side} of walls(room))if(!side||side==='window'){
    const at=([u,v]:Spot,o:number,d:number):Corner=>[u+nu*o,v+nv*o,room.ceiling(u)-d]
    const p:Spot=[a[0],a[1]],q:Spot=[b[0],b[1]]
    faces.face([at(p,.02,.035),at(q,.02,.035),at(q,.09,.01),at(p,.09,.01)],[nu,nv,0],still,line,[1.5,0])
  }
}

/** A stair with its side walls, a parapet round the opening above, and handrails. */
function stairs(flight:Flight,m:StationBatch):Walk{
  const {id,foot,head,width,to}=flight,l=Math.hypot(head[0]-foot[0],head[1]-foot[1]),du=(head[0]-foot[0])/l,dv=(head[1]-foot[1])/l
  const p=facing(...foot,du,dv),own=to==='hall'
  const steps=(middle:Spot,wide:number)=>{
    const end:Spot=[middle[0]+du*l,middle[1]+dv*l]
    return accessDeck({id,points:[inCity(...middle,FLOOR),inCity(...end,DECK)],width:wide,steps:RISERS,covered:false},m)
  }
  const deck=own?steps([wing.steps,foot[1]],wing.wide):steps(foot,width)
  if(width>3&&!own){
    // A second pair of rails along the middle of the wide stair.
    for(const h of [.9,.65])m.solid.beam(xyz(p,0,FLOOR+h,.3),xyz(p,0,DECK+h,l),.045,.045,worn)
    for(let i=0;i<=5;i++){const t=.3+(l-.3)*i/5;m.solid.post(xyz(p,0,FLOOR+(DECK-FLOOR)*t/l-.05,t),.024,.95,steel)}
  }
  for(const e of [-1,1]){
    const r=e*(width/2+.05)
    m.axis(p,r,(FLOOR+DECK-.04)/2,l/2,.1,DECK-FLOOR-.04,l,well)
    // Steel plates under a rail that hands keep bright.
    m.solid.axis(p,r,DECK+.5,l/2,.05,.92,l,panel)
    m.solid.axis(p,r,DECK+1.02,l/2,.075,.05,l,worn)
    for(let i=0;i<=Math.round(l/1.5);i++)m.axis(p,r,DECK+.5,l*i/Math.round(l/1.5),.085,1,.05,dark)
  }
  if(own){
    // The pan under the treads. The ground opens only over a floor that stays.
    const pan=(t:number)=>xyz(p,foot[0]-wing.belt,FLOOR+escalatorHeight(t,l,DECK-FLOOR)-.5,t)
    for(let i=0;i<8;i++)m.beam(pan(l*i/8),pan(l*(i+1)/8),BELT,.06,dark)
    // Steel closes the slots beside the moving stair, from the steps to the belt and from the belt to the wall.
    const height=(t:number)=>FLOOR+escalatorHeight(t,l,DECK-FLOOR)+.1,n=initialLevel.compact?8:20
    for(const [from,till] of [[wing.steps+wing.wide/2,wing.belt-BELT/2+.03],[wing.belt+BELT/2-.03,foot[0]+width/2]])
      for(let i=0;i<n;i++)m.beam(xyz(p,foot[0]-(from+till)/2,height(l*i/n),l*i/n),xyz(p,foot[0]-(from+till)/2,height(l*(i+1)/n),l*(i+1)/n),till-from,.05,panel)
  }
  // Over the foot the edge of the platform shows, with a plate above it.
  m.axis(p,0,(LOW+DECK-.02)/2,-.06,width+.2,DECK-LOW+.04,.1,well)
  m.solid.axis(p,0,DECK+.5,-.05,width+.2,.92,.06,panel)
  m.solid.axis(p,0,DECK+1.02,-.05,width+.24,.05,.08,worn)
  // A rail for bicycles along the street stairs.
  if(to==='street')m.beam(xyz(p,-(width/2-.24),FLOOR+.05,.1),xyz(p,-(width/2-.24),DECK+.05,l),.09,.03,steel)
  return deck
}

/** Handrails along the tiled walls, on brackets. */
function rails(m:StationBatch){
  for(const room of rooms)if(room.finish==='tiles')for(const {a,b,length,du,dv,nu,nv,side} of walls(room)){
    if(side||length<1.6)continue
    const at=(t:number,o:number,h:number):Point=>inCity(a[0]+du*t+nu*o,a[1]+dv*t+nv*o,FLOOR+h)
    m.beam(at(.02,.075,.9),at(length-.02,.075,.9),.044,.044,worn)
    for(let i=0,n=Math.max(1,Math.round(length/1.5));i<n;i++){
      const t=length*(i+.5)/n
      m.beam(at(t,0,.83),at(t,.075,.875),.018,.018,steel)
      m.beam(at(t,0,.83),at(t,.012,.83),.06,.06,steel)
    }
    if(b[0]===a[0]&&length<2)continue
  }
}

const e='w16759161-east',w='w16759161-west',join='w1148057152',kaisa='w753384651'
const up=(name:readonly [string,string],tracks?:string):Sign=>({arrow:'up',name,...tracks?{tracks}:{}})
const eliel=['Elielinaukio','Elielplatsen'] as const,park=['Kaisaniemi','Kajsaniemi'] as const,hall=['Rautatieasema','Järnvägsstationen'] as const
const tracks=['Raiteet','Spår'] as const,cycle=['Kaisantunneli','Kajsatunneln'] as const
/** Boards across the ways: where, which way the first one looks, and what each side says. */
const hung:readonly (readonly [Spot,Spot,Sign,Sign])[]=[
  [[4,-247.6],[1,.03],up(tracks,'5–10'),up(park)],
  [[-20,-246.9],[1,.02],up(hall),up(park)],
  [[-40.5,-245.6],[1,-.12],up(tracks,'7–10'),up(tracks,'5–6')],
  [[-56.5,-241.9],[1,-.4],up(eliel),up(tracks,'5–8')],
  [[-69.4,-232.9],[.62,-.78],up(hall),up(tracks,'5–10')],
  [[-79.5,-214.4],[.4,-.92],up(eliel),up(park)],
  [[-88.2,-197.8],[.4,-.92],up(hall),up(tracks,'5–10')],
  [[-83.6,-244.6],[.6,.8],up(cycle),{arrow:'up',name:tracks,tracks:'5–10'}]
]
/** What gathers in a public way: a grate along one wall, a duct for cables, stickers and what is left of scribbles. */
function* smallLife(shell:Shell,m:StationBatch):Work<void>{
  for(const id of [e,w,join]){
    const room=roomOf(id)
    for(const {a,length,du,dv,nu,nv,side} of walls(room)){
      if(side||length<1.8)continue
      yield
      // The floor falls to a channel under the walls. The slats of the ceiling make its bars.
      const at=(t:number,o:number):Corner=>[a[0]+du*t+nu*o,a[1]+dv*t+nv*o,FLOOR+.006]
      for(let t=0,n=Math.ceil(length);t<n;t++)
        shell.slats.face([at(length*t/n,.1),at(length*(t+1)/n,.1),at(length*(t+1)/n,.22),at(length*t/n,.22)],[0,0,1],([u,v])=>[0,((u-a[0])*du+(v-a[1])*dv)/4*2],[.34,.35,.36])
      // The duct runs along the southern walls only.
      if(nv<0)continue
      const up=(t:number,o:number,h:number)=>inCity(a[0]+du*t+nu*o,a[1]+dv*t+nv*o,LOW-h)
      m.beam(up(0,.045,.06),up(length,.045,.06),.085,.055,0xc9c8c1)
      for(let t=1.2;t<length;t+=2.4)m.beam(up(t,.045,.06),up(t+.05,.045,.06),.092,.062,0xaeada6)
    }
  }
  if(initialLevel.compact)return
  const stuck=[[e,-10.2,-249.4,1.52,0x2d6f8e],[e,-10.05,-249.4,1.41,0xd8b13a],[e,-28.4,-244.5,1.62,0xb5473a],[e,-41.4,-243.6,1.3,0xe6e3da],[w,-73.6,-223.4,1.55,0x3a3f45],
    [w,-73.75,-223,1.47,0xc85a86],[w,-87,-203.2,1.66,0x5b8f4c],[w,-91,-181.5,1.35,0xe6e3da],[join,-83.2,-250.6,1.5,0x43536b],[join,-77,-242.4,1.58,0xd8b13a]] as const
  for(const [i,[id,u,v,h,colour]] of stuck.entries()){
    const {pose}=onWall(roomOf(id),u,v),size=.05+.018*(i%3)
    m.axis(pose,0,FLOOR+h,.002,size*(i%2?1.5:1),size,.003,colour)
    // Half of it has been torn away.
    if(i%3===1)m.axis(pose,size*.4,FLOOR+h-size*.2,.0035,size*.5,size*.5,.002,0xd9d5ca)
  }
  // Somebody has scrubbed the walls. The strokes still show, a little paler than the glaze.
  const strokes=[[0,0],[.12,.26],[.2,-.02],[.33,.22],[.38,.02],[.55,.2],[.62,.05],[.8,.16]] as const
  for(const [id,u,v,h,size] of [[e,-34.8,-248.7,1.25,1],[w,-79.6,-205.8,1.35,.8],[join,-79.4,-240.4,1.2,1.1]] as const){
    const {pose}=onWall(roomOf(id),u,v),on=([x,y]:readonly [number,number])=>xyz(pose,(x-.4)*size,FLOOR+h+y*size,.0015)
    for(let k=1;k<strokes.length;k++)m.beam(on(strokes[k-1]),on(strokes[k]),.02,.002,0xb7b9b8)
  }
}
export function* tunnelFittings(shell:Shell,m:StationBatch):Work<{walks:Walk[],parked:Parked,boards:Boards,screens:Clock[],clocks:Clock[],papers:ReturnType<typeof adverts>}>{
  const boards=new Boards(),screens:Clock[]=[],clocks:Clock[]=[],papers=adverts(p=>p,'central-tunnel'),walks:Walk[]=[]
  const box=(p:LinePose,r:number,h:number,out:number,wide:number,high:number,deep:number,colour:Ink)=>m.axis(p,r,FLOOR+h,out,wide,high,deep,colour)
  yield* lighting(shell.plain)
  for(const flight of flights){yield;walks.push(stairs(flight,m))}
  yield
  rails(m)
  yield
  const parked=yield* bicycleGarage(shell,m)
  // The track numbers over every stair and lift, straight below the platform that they name.
  for(const {foot:[u,v],head:[p,q],width,name,tracks} of flights){
    const l=Math.hypot(u-p,v-q),pose=facing(u,v,(u-p)/l,(v-q)/l),size:[number,number]=[Math.min(2.56,width+.3),Math.min(2.56,width+.3)/6.4]
    m.axis(pose,0,LOW-size[1]/2-.03,.09,size[0]+.05,size[1]+.04,.07,ink)
    boards.put(pose,LOW-size[1]/2-.03,{arrow:'up',name,...tracks?{tracks}:{}},.128,size)
  }
  for(const {at:[u,v],tracks,name,levels} of shafts){
    const pose=facing(u,v-1.24,0,-1),h=levels?levels[1]+2.52:LOW-.2
    m.axis(pose,0,h,.02,1.98,.31,.07,ink)
    boards.put(pose,h,{arrow:'up',name,lift:true,...tracks?{tracks}:{}},.058,[1.92,.3])
  }
  for(const [[u,v],[du,dv],front,back] of hung){
    const pose=facing(u,v,du,dv),h=LOW-.27
    m.axis(pose,0,h,0,2.62,.45,.08,ink)
    for(const r of [-.95,.95])m.axis(pose,r,LOW-.03,0,.03,.07,.03,steel)
    boards.put(pose,h,front,.043)
    boards.put({...pose,tx:-pose.tx,tz:-pose.tz},h,back,.043)
  }
  yield
  // Departures and clocks, where people decide which way to go.
  for(const [id,u,v,first] of [[e,-6,-244.5,true],[e,-26.6,-244.6,false],[e,-42,-247.6,false],[w,-77,-227.6,true],[w,-84.4,-196.1,false]] as const){
    const {pose}=onWall(roomOf(id),u,v),size=1.25,right:[number,number]=[pose.tz,-pose.tx],out:[number,number]=[pose.tx,pose.tz]
    box(pose,0,1.86,.06,size+.1,size*.625+.1,.12,ink)
    screens.push({centre:xyz(pose,0,FLOOR+1.86,.128),right,out,size})
    if(!first)continue
    box(pose,1.15,1.9,.07,.44,.44,.13,ink)
    clocks.push({centre:xyz(pose,1.15,FLOOR+1.9,.142),right,out,size:.4})
  }
  yield
  // Lit cases with posters, let into frames on the straight walls.
  for(const [id,u,v] of posters){
    const {pose,free}=onWall(roomOf(id),u,v),wide=1.16,high=1.74
    if(free<.6)continue
    box(pose,0,1.42,.05,wide+.14,high+.14,.1,0xa9adad)
    papers.frame(xyz(pose,wide/2,FLOOR+.55,.106),xyz(pose,-wide/2,FLOOR+.55,.106),high)
  }
  yield
  // Small things that belong to a public way.
  const bins=[[e,-9.4,-249.4],[e,-24.6,-244.6],[e,-40.6,-248],[w,-72.9,-224.4],[w,-88,-187.4]] as const
  for(const [id,u,v] of bins){
    const {pose}=onWall(roomOf(id),u,v)
    m.solid.whole(()=>{
      m.solid.axis(pose,0,FLOOR+.5,.22,.46,.84,.34,0x596066)
      m.solid.axis(pose,0,FLOOR+.95,.22,.5,.05,.38,0x7f8587)
    })
    box(pose,0,.8,.392,.3,.11,.004,0x14171a)
    box(pose,.09,.52,.393,.13,.13,.004,0xd8d6cb)
  }
  for(const [id,u,v] of [[e,-14.6,-249.4],[e,-55.2,-240.3],[w,-81.6,-202.7]] as const){
    // A hose in a cabinet behind a red door, and an extinguisher sign above it.
    const {pose}=onWall(roomOf(id),u,v)
    box(pose,0,1.4,.06,.72,.78,.12,0xa32a21)
    box(pose,-.3,1.4,.124,.03,.16,.02,steel)
    box(pose,0,2.02,.02,.24,.24,.02,0xb3291f)
    box(pose,0,2.02,.031,.05,.13,.004,0xf2efe8)
  }
  for(const [id,u,v] of [[e,8,-245.7],[e,5.6,-245.6],[e,-1,-249.2],[e,-8,-249.4],[e,-12.6,-249.4],[e,-29,-249.1],[e,-35,-248.7],[e,-57,-243.8],[w,-78.4,-223.9],[w,-81,-217.7],[w,-86.4,-206],[join,-86.2,-249.6]] as const){
    // Air comes out of upright slots between the tiles.
    const {pose,free}=onWall(roomOf(id),u,v)
    for(let k=-3;k<=3;k++)if(Math.abs(k)*.1<free)box(pose,k*.1,2.1,.002,.045,.2,.008,0x1d1f20)
  }
  for(const [id,u,v] of [[e,10,-247.6],[e,-27.8,-246.8],[e,-51.8,-243.5],[w,-73.8,-227],[w,-85.6,-200.4],[kaisa,-20,-262],[kaisa,-84,-259],[kaisa,-130,-252.6]] as const){
    const [x,,z]=inCity(u,v,0),top=roomOf(id).ceiling(u)
    m.post([x,top-.05,z],.075,.05,0xe4e4de,.085,12)
    m.post([x,top-.12,z],.028,.075,0x16181a,.066,12)
  }
  for(const [id,u,v] of [[e,-17.6,-249.4],[e,-45,-247.4],[w,-70,-236.8],[w,-80.5,-218.9]] as const){
    // A loudspeaker, tilted down.
    const {pose}=onWall(roomOf(id),u,v)
    m.beam(xyz(pose,0,FLOOR+2.32,.02),xyz(pose,0,FLOOR+2.25,.16),.24,.17,0xd9d8d0)
  }
  yield
  for(const [id,u,v,du,dv,sign] of [
    [e,EAST-1.2,-248.1,-1,0,park],[w,-88.6,-196,0,-1,eliel],[kaisa,EAST-1.5,-253.4,-1,0,park],[kaisa,WEST+1.5,-252.6,1,0,eliel]] as const){
    const pose=facing(u,v,du,dv),top=roomOf(id).ceiling(u)
    m.axis(pose,0,top-.13,0,1.16,.21,.06,ink)
    for(const way of [1,-1])boards.put({...pose,tx:pose.tx*way,tz:pose.tz*way},top-.13,{arrow:'up',name:sign,exit:true},.034,[1.1,.172])
  }
  yield* smallLife(shell,m)
  // The joint of the building at the bend, covered with a steel strip on the floor, on both walls and overhead.
  const [p,q]=BEND
  for(const h of [FLOOR+.004,LOW-.006])m.beam(inCity(...p,h),inCity(...q,h),.11,.012,steel)
  for(const at of [p,q])m.post(inCity(...at,FLOOR),.045,LOW-FLOOR,steel)
  // Studs and ribs in the floor lead from stair to stair and warn at each of them.
  for(const {foot:[u,v],head:[a,b],width} of flights){
    const l=Math.hypot(u-a,v-b),pose=facing(u,v,(u-a)/l,(v-b)/l)
    m.axis(pose,0,FLOOR+.004,.55,width-.1,.008,.6,0xd9d3c4)
    for(let r=-width/2+.12;r<width/2-.1;r+=.12)for(let k=0;k<5;k++)m.axis(pose,r,FLOOR+.011,.31+k*.12,.035,.007,.035,0xf1ecdf)
  }
  return {walks,parked,boards,screens,clocks,papers}
}
