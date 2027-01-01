// Who leaves prints: the player, everybody who walks nearby, and cars that leave the tracks of the others.
import {BODY} from '../../render/rain/cars.js'
import {grit} from '../../render/grit.js'
import {SUNKEN,hollowNear} from '../../render/hollows.js'
import {pressedAt} from '../../render/ruts.js'
import {LEFT,RIGHT,TYRE,clearTraces,leave,type Trace} from '../../render/traces.js'
import type {Gait,Shoe} from '../../core/gait.js'
import type {StreetPerson,StreetVehicle} from '../people/index.js'

interface Eye {x:number;y:number;z:number}
export interface Around {
  clock:number
  season?:string
  /** How wet the street is, and how hard it rains or snows, from 0 to 1. */
  wet:number;fall:number
  eye:Eye
  /** The player's steps, while they walk. */
  gait?:Pick<Gait,'feet'>
  people:readonly Pick<StreetPerson,'id'|'pose'|'aboard'|'aid'|'y'>[]
  feet(id:number):readonly [Shoe,Shoe]|undefined
  cars:readonly StreetVehicle[]
}
type Foot=Shoe&{goal?:{x:number;z:number}}

/** Metres from the eye within which others leave prints, and cars tracks. */
const NEAR=30,ROAD=45
/** The share of its water that a sole still has after each step. Some twenty steps, 15 metres, and it is dry. */
const DRIES=.9
/** From the ankle to the middle of the sole, and metres of a tyre track in one piece. */
const MIDDLE=.045,PIECE=1
/** Wheels that press harder than this, of 255, have worn a lane there already. */
const LANE=46
/** How wet a street is on which every sole gets wet, and on which only the puddles are left. */
const SOAKED=.3,PUDDLES=.03
const PLAYER='player'

/** The noise that says where a street has sunk, as the puddles of the shaders ask it. */
function sunk(x:number,z:number){
  const data=grit.image.data as Uint8Array,[a,b]=hollowNear(x,z),u=a*SUNKEN-.5,v=b*SUNKEN-.5,i=Math.floor(u),k=Math.floor(v),f=u-i,g=v-k
  const at=(a:number,b:number)=>data[((b&255)*256+(a&255))*4]/255
  return (at(i,k)*(1-f)+at(i+1,k)*f)*(1-g)+(at(i,k+1)*(1-f)+at(i+1,k+1)*f)*g>.68
}
/** Whether a roof keeps snow and rain off a place. */
function roofed(x:number,z:number,winter:boolean){
  const marks=pressedAt(x,z)
  return !!marks&&(winter?marks.wheels===255&&marks.feet===255:marks.lee>250)
}

export function createTraces(out:(trace:Trace)=>void=leave){
  /** Which feet were in the air, and how wet the soles are. */
  const walkers=new Map<number|string,{air:[boolean,boolean];soak:number;seen:number}>()
  const wheels=new Map<number|string,{at:{x:number;z:number}[];yaw:number;seen:number}>()
  let season:string|undefined,round=0,last=NaN
  function steps(id:number|string,feet:readonly [Foot,Foot],size:number,{season,wet,fall}:Around){
    let one=walkers.get(id)
    if(!one)walkers.set(id,one={air:[feet[0].swinging,feet[1].swinging],soak:0,seen:round})
    one.seen=round
    for(const [i,foot] of feet.entries()){
      const was=one.air[i]
      one.air[i]=foot.swinging
      if(!was||foot.swinging)continue
      const {x:a,z:b}=foot.goal??foot,x=a-Math.sin(foot.yaw)*MIDDLE,z=b-Math.cos(foot.yaw)*MIDDLE,winter=season==='winter',under=roofed(x,z,winter)
      // Snow sticks to a sole and melts on it. Without snow it takes rain, a wet street or a puddle.
      const soaks=!under&&(winter||fall>.05||wet>SOAKED||wet>PUDDLES&&sunk(x,z))
      one.soak=soaks?1:one.soak*DRIES
      const print={press:winter&&!under?1:0,wet:soaks?0:one.soak}
      if(print.press||print.wet>.12)out({x,y:foot.y,z,yaw:foot.yaw,kind:i?RIGHT:LEFT,size,...print,own:id===PLAYER})
    }
  }
  function rolls({id,x,y,z,yaw,speed,type='car'}:StreetVehicle){
    const body=BODY[type]
    if(!body)return
    const tx=-Math.sin(yaw),tz=-Math.cos(yaw),at=[-1,1].flatMap(end=>[-1,1].map(side=>({x:x+tx*end*body[0]*.62-tz*side*body[1],z:z+tz*end*body[0]*.62+tx*side*body[1]})))
    const row=wheels.get(id)
    if(!row){wheels.set(id,{at,yaw,seen:round});return}
    row.seen=round
    if(!speed)return
    for(const [i,now] of at.entries()){
      const was=row.at[i],dx=now.x-was.x,dz=now.z-was.z,far=Math.hypot(dx,dz)
      if(far<PIECE)continue
      row.at[i]=now
      // A jump is no way.
      if(far>PIECE*6)continue
      const way=Math.atan2(-dx,-dz),n=Math.ceil(far/PIECE-1e-6)
      // On a straight way the rear wheels roll in the tracks of the front ones.
      if(i>1&&Math.abs(Math.sin(way-yaw))<.006)continue
      for(let k=0;k<n;k++){
        const px=was.x+dx*(k+.5)/n,pz=was.z+dz*(k+.5)/n,marks=pressedAt(px,pz)
        if(!marks||marks.wheels>LANE)continue
        out({x:px,y,z:pz,yaw:way,kind:TYRE,size:.6,press:.9,wet:0,own:false})
      }
    }
  }
  return {
    update(around:Around){
      const {clock,eye,gait,people,cars}=around,still=clock===last
      if(season!==undefined&&season!==around.season){clearTraces();walkers.clear();wheels.clear()}
      season=around.season
      if(still)return
      last=clock
      round++
      if(gait)steps(PLAYER,gait.feet,.3,around)
      for(const p of people){
        if(p.aboard||p.pose==='sit'||p.pose==='cycle'||p.aid==='chair'||Math.abs(p.y-eye.y)>9)continue
        const feet=around.feet(p.id)
        if(feet&&Math.hypot(feet[0].x-eye.x,feet[0].z-eye.z)<NEAR)steps(p.id,feet,.255+.05*((Math.imul(p.id,2654435761)>>>28)/15),around)
      }
      if(season==='winter')for(const car of cars)if(Math.hypot(car.x-eye.x,car.z-eye.z)<ROAD&&Math.abs(car.y-eye.y)<9)rolls(car)
      if(round%300===0)for(const list of [walkers,wheels])for(const [id,{seen}] of list)if(round-seen>300)list.delete(id)
    }
  }
}
