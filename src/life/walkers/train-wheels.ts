// Prams and wheelchairs in commuter trains and at their platforms. All doors are low.
import {bodySections,type Routes} from '../../core/route.js'
import {xyz} from '../../render/mesh.js'
import {seed as hash} from '../people/kit.js'
import {signedBerths,type Berth} from '../../stations/rail/berths.js'
import {isTrain,trains,trainStock,type TrainStock} from '../../vehicles/train-type.js'
import type {StreetPerson} from '../people/index.js'
import type {Tram} from './index.js'
import {close,figure,floorFor,placeAt,settle,somebody,visit,waitingAt,type Frame,type Place,type Room,type Seat,type Shown} from './rollers.js'

const sill=1.6
/** The folding seats beside the accessible toilet, next to a door of the first car of the second half. The Sm2 has none. */
export const trainBays:Record<Exclude<TrainStock,'sm2'>,Room&{section:number;door:number}>={
  sm4:{section:1,door:18,sill,mid:.2,past:1.4,x:-.82,z:-2.35},
  sm5:{section:2,door:12.45,sill,mid:.2,past:1.4,x:-.82,z:-2.35},
  sm7:{section:2,door:16.83,sill,mid:0,past:2.75,x:-.82,z:-2.72,back:.28},
}
const usualBay=(line:string|undefined)=>{
  const stock=trainStock(line)
  return trainBays[stock==='sm2'?'sm4':stock]
}
const NEAR=150,STOPPED=4
interface Hit {y:number;blocked?:boolean;kind?:string}
interface Stop {berth:Berth;bay:Room;place:Place}
interface Now {
  clock:number;eye:{x:number;y:number;z:number};trams:readonly Tram[];routes:Routes
  /** The player is on foot, and sees into every train nearby. */
  walking:boolean
  people:(StreetPerson&{d:number})[]
}

/** The middle of the car at the door beside the bay, on the floor. */
export function bayFrame(route:Routes[string],s:number,stock:keyof typeof trainBays,flip?:boolean):Frame{
  const {lengths,centres,floorAt}=trains[stock],{section,door}=trainBays[stock]
  const {x,y,z,yaw,pitch}=bodySections(route,s,lengths,flip)[section]
  const tx=-Math.sin(yaw),tz=-Math.cos(yaw),climb=Math.tan(pitch),back=door-centres[section]
  return {x:x-tx*back,y:y+floorAt(door)-climb*back,z:z-tz*back,tx,tz,climb}
}

export function createTrainWheels(paths:unknown,surface:(x:number,z:number,y:number)=>Hit,seed=53000000){
  const stops=signedBerths(paths).map((berth,i):Stop=>{
    const bay=usualBay(berth.line),{x,y,z,tx,tz}=berth.at(-bay.door)
    return {berth,bay,place:placeAt({x,y,z,tx,tz,climb:0},berth.side,sill,seed+i*37,.35)}
  })
  const seats=new Map<string,Seat>()
  let last=NaN
  /** Whether the platform is there and has nothing in the way. Not known while the city still loads. */
  function check({place,bay,berth}:Stop){
    const {at}=place,level=(x:number,z:number)=>{
      const hit=surface(x,z,at.y+1.1)
      return hit.kind==='platform'&&Math.abs(hit.y-at.y)<1.6?hit:undefined
    }
    const [x,,z]=xyz(at,berth.side*(sill+1.3)),deck=level(x,z)
    if(!deck){
      const middle=xyz(berth.at(0),berth.side*(sill+1.3))
      if(!level(middle[0],middle[2]))return
    }
    for(const lane of [1,-1] as const){
      const free=deck&&floorFor(place,bay,lane).every(({x,z,r},i)=>i%3||[[0,0],[r,0],[-r,0],[0,r],[0,-r]].every(([u,v])=>{
        // The edge itself is in reach of the wheels, and may be a little further out than the sill.
        const across=Math.abs((z+v-at.z)*at.tx-(x+u-at.x)*at.tz)
        if(across<2.1)return true
        const hit=level(x+u,z+v)
        return !!hit&&!hit.blocked&&Math.abs(hit.y-deck.y)<.2
      }))
      if(!free)close(place,lane)
    }
    if(deck)at.y=deck.y
    place.checked=true
  }
  /** Where a crowd leaves room: metres along the track from the mark of this platform. */
  const roomAt=(berth:Berth)=>-usualBay(berth.line).door

  function update({clock,eye,trams,routes,walking,people}:Now){
    let dt=Math.max(0,clock-last)
    if(!(dt<=3)){seats.forEach(settle);dt=0}
    last=clock
    const draw=(shown:Shown|undefined,aboard:boolean)=>{
      if(!shown)return
      const {actor}=figure(shown,sill),d=(actor.x-eye.x)**2+(actor.z-eye.z)**2
      people.push({...actor,aboard,d})
    }
    const near=(p:{x:number;z:number},r=NEAR)=>Math.hypot(p.x-eye.x,p.z-eye.z)<r
    const around=stops.filter(({place})=>near(place.at)&&Math.abs(place.at.y-eye.y)<40)
    const found=around.find(({place})=>!place.checked)
    // The floor of one platform in each step.
    if(found)check(found)
    const active=new Set<string>()
    for(const t of trams){
      const {stock}=t,route=routes[t.key]
      if(!isTrain(stock)||stock==='sm2'||!route||route.beyond(t.s,eye.x,eye.z,NEAR+60))continue
      const at=bayFrame(route,t.s,stock,t.flip)
      if(!near(at))continue
      const uid=t.uid??t.key,key=hash([...uid].reduce((n,c)=>Math.imul(n,31)+c.charCodeAt(0)|0,7))
      active.add(uid)
      let seat=seats.get(uid)
      if(!seat)seats.set(uid,seat={aboard:somebody(key,.4),open:0})
      const stop=t.speed===0||Math.abs(t.speed)<.02?around.find(({berth,place})=>Object.hasOwn(berth.marks,t.key)&&Math.abs((t.at??t.s)-berth.marks[t.key])<STOPPED&&
        // Trains of the other type and trains that turned round have this door elsewhere.
        Math.hypot(place.at.x-at.x,place.at.z-at.z)<5):undefined
      const shown=visit(seat,{dt,at,bay:trainBays[stock],place:stop?.place,doors:t.open===false?0:t.doors,key})
      // Other trains only show their rooms to somebody on foot.
      if(shown){
        const out=shown.deck!==undefined
        if(out||t.player||walking&&near(at,100))draw(shown,!out||inside(shown.stand.person.x))
      }
    }
    for(const [uid,seat] of seats)if(!active.has(uid)){settle(seat);seats.delete(uid)}
    for(const {place} of around)for(const shown of waitingAt(place))draw(shown,false)
  }
  return {update,roomAt}
}
/** Drawn with the train, where the lamps of the saloon light them. */
const inside=(x:number)=>Math.abs(x)<sill-.2
