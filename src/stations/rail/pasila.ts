import type {Cut} from './ground-cuts.js'
import type {Group} from 'three'
import {xyz,type Ink,type Point} from '../../render/mesh.js'
import {accessDeck,deckAt,type Walk} from './access.js'
import {platformBoard} from './platform-boards.js'
import {glowing,type StationBatch} from './station-batch.js'
import {pasilaHall} from './pasila-hall.js'
import {PASILA_ARMS as ARMS,PASILA_FRONT as FRONT,doorsOf,PASILA_BALCONY as BALCONY,PASILA_DOORS,inDoorway,besideWells,pasilaArms as arms,pasilaHallRoom,pasilaFloor,pasilaGlass,pasilaSouth,pasilaTubes,pasilaUpstairs} from './pasila-plan.js'
import {pasilaSouthStairs} from './pasila-south.js'
import {pasilaStairs} from './pasila-stairs.js'
import {pasilaUnderpass} from './pasila-underpass.js'
import type {Walker} from './moving-stair.js'
import type {Berth} from './berths.js'
import type {Room} from './pasila-plan.js'
import type {Departures} from './departures.js'
import {wellPose} from './stairwell.js'
import {SOFFIT,shelter,type Canopy} from './canopy.js'
import type {StationLift} from './station-lifts.js'

const c=Math.cos(.233),s=Math.sin(.233)
const frame={x:-700,y:0,z:-3133,tx:-s,tz:-c}
const point=(u:number,v:number,h:number)=>xyz(frame,u,h,-v)
const top=31.94,stone=0xbcbab1,pale=0xd6d2c8,steel=0x354854,opal=glowing
/** Where the ramp to the northern underpass starts on each platform. */
const NORTH=[-25,-11,5.5,25,43.6,62.6]
const banks=pasilaTubes.map((tube,i)=>({...tube,north:NORTH[i]}))

/** One of the names of each platform. */
export const pasilaPlatforms:ReadonlySet<string>=new Set(banks.map(({id})=>id))

export function insidePasilaRamp([x,,z]:Point){
  return Math.abs((x+700)*c-(z+3133)*s+25)<1.66&&(x+700)*s+(z+3133)*c< -330.49
}

export function pasilaOpening(ids:string[]){
  if(ids.includes('w688162493'))return {pose:frame,holes:[{r:-25,s:349.5,w:3.3,l:39}],colour:0xb4afa4}
}

// Keep the posts in line with the stairs and the ramp. The tracks can
// converge along that line, so keep both eaves back by the platform gap.
export function roofWidth(axis:Canopy['axis'],width:number,berths:readonly Pick<Berth,'at'>[]){
  const {pose,length,at}=wellPose({points:axis})
  for(const berth of berths){
    const p=berth.at(0),start=at(p.x,p.z).s
    const direction=Math.sign(pose.tx*p.tx+pose.tz*p.tz)
    for(let d=0;d<=Math.ceil(length);d++){
      const {x,z}=berth.at(direction*(d-start)),{r,s}=at(x,z)
      if(s>=-1&&s<=length+1&&Math.abs(r)>1.8)width=Math.min(width,2*(Math.abs(r)-1.8))
    }
  }
  return width
}

export function* pasila(root:Group,m:StationBatch,level:(x:number,z:number,y:number)=>number,berths:readonly Berth[]){
  const lifts:StationLift[]=[],roofs:{roof:Canopy,posts:readonly number[]}[]=[],walks:Walk[]=[]
  const box=(x:number,v:number,h:number,w:number,d:number,t:number,colour:Ink)=>
    m.axis(frame,x,h,-v,w,t,d,colour)
  function sign(u:number,v:number,h:number,n:string,fi:string,sv:string,roof:number){
    platformBoard(root,m,frame,u,h,-v,n,fi,sv)
    for(const side of [-1,1])box(u+side,v,(roof+h+.35)/2,.046,.046,roof-h-.35,steel)
  }
  // Two arms of the building reach over the tracks, and a glass front stands back between them.
  const floors=(room:Room)=>{for(const [u0,u1,v0,v1] of besideWells(room))box((u0+u1)/2,(v0+v1)/2,top-.36,u1-u0,v1-v0,.68,stone)}
  const slab=([u0,u1,v0,v1]:Room)=>{
    const u=(u0+u1)/2,v=(v0+v1)/2,w=u1-u0+.3,d=v1-v0+.3
    floors([u0-.15,u1+.15,v0-.15,v1+.15])
    return {u,v,w,d}
  }
  for(const room of Object.values(arms)){
    const {u,v,w,d}=slab(room)
    box(u,v,37.18,w,d,.36,steel)
  }
  floors([-11.5,59.9,-117,-62])
  for(const {u,indoors} of pasilaSouth)if(!indoors)floors([u-1.4,u+1.4,arms.westWay[3]+.15,-96.4])
  yield
  // Walls outside, and between the arms and the towers.
  const wall=(u:number,v0:number,v1:number,colour:Ink=pale)=>box(u,(v0+v1)/2,34.47,.16,v1-v0,5.08,colour)
  const across=(u0:number,u1:number,v:number)=>box((u0+u1)/2,v,34.47,u1-u0,.16,5.08,pale)
  wall(arms.west[0]-.08,ARMS,FRONT)
  wall(arms.east[1]+.08,ARMS,arms.eastWay[3])
  wall(arms.west[1]+.08,ARMS,FRONT)
  wall(arms.east[0]-.08,ARMS,FRONT)
  for(const [[u0,u1,,v],{u}] of [[arms.westWay,pasilaSouth[0]],[arms.eastWay,pasilaSouth[4]]] as const){
    across(u0,u-1.36,v+.08)
    across(u+1.36,u1,v+.08)
  }
  wall(arms.westWay[0]-.08,FRONT,arms.westWay[3])
  across(arms.west[0],arms.westWay[0],FRONT+.08)
  // What the towers stand on beside those ways.
  box(-26.63,(FRONT-104)/2,33.5,4.94,-104-FRONT,7,pale)
  box(72.5,(ARMS-104)/2,30.9,8.9,-104-ARMS,1.7,stone)
  // The hall between the towers, open to the arms at its north end.
  for(const u of [-11.36,59.76])box(u,(arms.westWay[3]-62)/2,34.95,.24,-62-arms.westWay[3],6.06,steel)
  yield
  yield
  for(const x of PASILA_DOORS){
    sign(x,-74.2,35.2,'T','Pasilansilta','Böle bro',35.82)
    for(const side of [-1,1])box(x+side*1.73,-61.94,33.58,.1,.38,3.28,steel)
  }
  // The two wide ways under the balcony lead to all trains.
  for(const [u,letter,line,platform] of [[14.4,'I','Lentoasema','2'],[35,'P','Lentoasema','11']] as const){
    sign(u,-101.7,35.2,'↑','Raiteet 1–11','Spår 1–11',35.82)
    sign(u,-108.2,35.2,letter,line,'Flygplatsen · '+platform,35.82)
  }
  yield
  const south=yield* pasilaSouthStairs(root,m,frame,point)
  for(const {u,tracks} of pasilaSouth){
    sign(u,-105.2,34.98,'↓','Raiteet '+tracks,'Spår '+tracks,35.82)
    sign(u,-87.6,26.9,'↑','Asemahalli','Stationshall',31.2)
    yield
  }
  const hall=yield* pasilaHall(root,m,frame,point,top,berths)
  yield
  const letters:{u:number,v:number,h:number}[]=[]
  /** Glass on a low wall, but not where stairs and lifts lead out. */
  for(const {from,to,v} of pasilaGlass){
    const line=v+.12,holes=banks.filter(b=>b.head===v&&b.step>from&&b.step<to)
      .flatMap(({step,car,width})=>[[step,width/2+.24],[car,1.08]]).sort((a,b)=>a[0]-b[0])
    let edge=from
    for(const [u,r] of [...holes,[to,0]]){
      const end=u-r,w=end-edge
      if(w>.1){
        box(edge+w/2,line,32.47,w,.2,1.06,steel)
        box(edge+w/2,line,33.05,w,.23,.1,0xcacccd)
        for(let x=edge+.08;x<end;x+=2)box(x,line,34.52,.1,.13,5.1,steel)
      }
      edge=u+r
    }
    box((from+to)/2,line,37.55,to-from,.24,1.1,steel)
    yield
  }
  yield
  for(const bank of banks){
    const {step,car,north,tracks,id,head}=bank,start=doorsOf(bank)-1.65
    const x=tracks==='11'?-27.3:(step+car)/2
    // The roof begins before the doors, on its line to the northern ramp.
    const a=point(x+(north-x)*(start+164.4)/-153.6,start,24.08-(start+164.4)*.0034),b=point(north,-318,24.6)
    const width=roofWidth([a,b],tracks==='11'?5.4:6.25,berths)
    const roof:Canopy={name:'Pasila · Böle',ribbed:true,id,width,axis:[a,b]},posts=shelter(roof,root,m,level)
    roofs.push({roof,posts})
    const [cx,,cz]=point(car,head-1.24,0)
    lifts.push({id:'Böle '+tracks,center:[cx,cz],direction:[s,c],levels:[top,level(cx,cz,24)],
      destinations:['Asemahalli','Raide '+tracks]})
    letters.push({u:x,v:0,h:27.05})
    yield
    sign(step,head+(head===FRONT?2.6:4.4),34.86,tracks,'Pasila','Böle',36.8)
    const soffit=a[1]+SOFFIT
    sign(x,start-3,soffit-.66,tracks,'Asemahalli','Stationshall',soffit)
    sign(north,-309,soffit-.48,tracks,'Ratapihantie','Bangårdsvägen',soffit)
    const foot=point(north,-330,24.65),end=point(north,-368.6,18)
    walks.push(accessDeck({id,points:[foot,end],steps:0,width:3.3,covered:false},m))
    yield
    for(const side of [-1,1]){
      const r=north+side*1.68
      m.solid.beam(point(r,-330,23.36),point(r,-368.6,16.71),.14,4.9,stone)
      m.beam(point(r-side*.1,-330,25.61),point(r-side*.1,-368.6,18.96),.07,.07,steel)
    }
    m.beam(point(north,-330,27.87),point(north,-368.6,21.22),3.62,.24,steel)
    yield
    for(const side of [-1,1])for(let j=0;j<10;j++)
      box(north+side*1.68,-331-3.86*j,26.49-.665*j,.12,.12,3,steel)
    yield
    for(let j=0;j<10;j++)box(north,-332-3.86*j,27.32-.665*j,2.9,.13,.06,opal)
  }
  const stairs=yield* pasilaStairs(banks,root,m,frame,point,letters)
  let left=-43
  yield
  for(const right of [...banks.map(b=>b.north-1.65),82]){
    const x=(left+right)/2,w=right-left
    m.solid.axis(frame,x,19.5,368.57,w,3.3,.2,stone)
    box(x,-368.69,19.3,w,.08,.28,0x356184)
    left=right+3.3
  }
  box(19.5,-371.8,21.34,125,6.4,.46,0x747676)
  const underpass=yield* pasilaUnderpass(banks.map(({north,tracks})=>({u:north,tracks})),root,m,frame,point)
  const east={...frame,tx:c,tz:-s}
  yield
  for(const u of [-31,69]){
    const [x,y,z]=point(u,-371.8,18)
    platformBoard(root,m,{...east,x,y,z},0,2.68,0,'↑',u<0?'Veturitie':'Ratapihantie',u<0?'Lokvägen':'Bangårdsvägen')
  }
  function surface(x:number,z:number,y:number){
    if(z< -3550||z> -3160||x< -860||x> -620||!Number.isFinite(y))return null
    const u=(x+700)*c-(z+3133)*s,v=(x+700)*s+(z+3133)*c
    const floor=(h:number,blocked=false)=>({x,z,y:h,blocked,kind:'passage',id:'Pasila',object:frame})
    const moved=hall.surface(x,z,y)??south.surface(x,z,y)
    if(moved)return moved
    const upstairs=Math.abs(y-BALCONY)<.55&&pasilaUpstairs(u,v)
    if(upstairs)return floor(BALCONY,upstairs==='wall')
    if(Math.abs(y-top)<.55){
      const way=stairs.leads(u,v)||banks.some(b=>Math.abs(u-b.car)<.8&&Math.abs(v-b.head)<.38)
      const at=way?'free':pasilaFloor(u,v)
      if(at&&v>-62.9)return floor(top,!inDoorway(u))
      if(at&&!way)return floor(top,at==='wall'||hall.solid.meets(x,z,top))
      if(way&&v>=ARMS-.02&&pasilaFloor(u,v))return floor(top)
    }
    if(v>=-375&&v<=-368.6&&u>=-43&&u<=82&&Math.abs(y-18)<.56)return floor(18,v< -374.7)
    const tube=stairs.surface(x,z,y)
    if(tube)return tube
    return deckAt(walks,x,z,y)
  }
  const cuts:Cut[]=[{p:frame,s:[368.59,375.01],r:[-43,82],below:21.2},
    ...banks.map(({north}):Cut=>({p:frame,s:[330,368.61],r:[north-1.68,north+1.68]}))]
  function polishedHall(eye:{x:number;y?:number;z:number}){
    if(eye.y===undefined||eye.y<top||eye.y>=BALCONY)return null
    const u=(eye.x-frame.x)*c-(eye.z-frame.z)*s,v=(eye.x-frame.x)*s+(eye.z-frame.z)*c
    const [west,east,north,south]=pasilaHallRoom
    return u>west&&u<east&&v>north&&v<south?{floor:top,objects:hall.reflected}:null
  }
  return {surface,cuts,roofs,lifts,polishedHall,screens:[...stairs.screens,...underpass.screens],approach:stairs.approach,ride(p:Walker,dt:number){stairs.ride(p,dt);hall.ride(p,dt)},show(on:boolean){hall.show(on)},
    update(clock:number,departures?:Departures){hall.update(clock,departures);stairs.update(clock)},
    dispose(){hall.dispose();south.dispose();stairs.dispose();underpass.dispose()}}
}
