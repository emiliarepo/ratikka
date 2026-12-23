/** Where the front page's trip is at every point of the scroll. Nothing is drawn here,
 * so a test can follow the camera and the vehicles all the way. */
export type Point=readonly [x:number,z:number]
export type Stop=readonly [name:string,along:number,x:number,z:number]
export interface Ride{line:string;path:readonly number[];stops:readonly Stop[]}
/** `map.json` from `scripts/landing_map.py`, in metres east and south. */
export interface Chart{
  lines:readonly (readonly [name:string,path:readonly number[]])[]
  water:readonly (readonly number[])[]
  rides:readonly Ride[]
}
export type Sky='day'|'snow'|'dusk'|'night'|'late'
export interface Track extends Ride{sums:readonly number[];length:number}

interface Station{name:string;stop:string;line:string;sky:Sky;next?:true}
/** The hero, six stops with a picture each, and the last stop. */
export const stations:readonly Station[]=[
  {name:'',stop:'',line:'',sky:'day'},
  {name:'Laajasalo',stop:'Yliskylän keskusta',line:'12',sky:'snow'},
  // The bridge is not a stop, so the sign keeps the one after it.
  {name:'Kruunuvuorensilta',stop:'Korkeasaari',line:'12',sky:'dusk',next:true},
  {name:'Aleksanterinkatu',stop:'Aleksanterinkatu',line:'4',sky:'night'},
  {name:'Lasipalatsi',stop:'Lasipalatsi',line:'4',sky:'night'},
  {name:'Helsinki',stop:'Helsinki',line:'I',sky:'day'},
  {name:'Urheilupuisto',stop:'Urheilupuisto',line:'M1',sky:'day'},
  {name:'',stop:'',line:'M1',sky:'late'}
]

/** A stop's name, or metres along the ride. */
type Place=string|number
/** A share of the way between two stations: on a vehicle, or on foot to the next one.
 * A gentle ride is so long that it waits for the camera to back off first. */
type Leg={ride:number;from:Place;to?:Place;share:number;gentle?:true}|{walk:string;share:number}
interface Step{
  /** How much scrolling it takes, where 1 is an ordinary step. */
  weight:number
  legs:readonly Leg[]
  /** Metres across the screen at points along the way. */
  view:readonly (readonly [at:number,span:number])[]
  /** What the camera looks at while it is far out, and the span at which it is back on the vehicle. */
  far?:{at:Point;near:number;narrow?:Point}
}
const home:Point=[-2600,-6000],loop:Point=[-9000,-8300]
const bridge=3401
export const steps:readonly Step[]=[
  {weight:1.1,legs:[{ride:0,from:'Gunillankallio',share:1}],view:[[0,39000],[1,5200]],far:{at:home,near:5200}},
  {weight:1.1,legs:[{ride:1,from:0,to:bridge,share:1}],view:[[0,5200],[.5,6800],[1,5200]]},
  {weight:1.7,legs:[{ride:1,from:bridge,share:.76},{walk:'Aleksanterinkatu',share:.24}],
    view:[[0,5200],[.35,6800],[.76,2600],[1,2600]]},
  {weight:1,legs:[{ride:2,from:'Aleksanterinkatu',share:1}],view:[[0,2600],[1,2600]]},
  {weight:2.6,legs:[{walk:'Helsinki',share:.16},{ride:3,from:'Helsinki',share:.84,gentle:true}],
    view:[[0,2600],[.1,2600],[.5,46000],[.6,46000],[1,3400]],far:{at:loop,near:3400,narrow:[-1500,-8300]}},
  {weight:1.9,legs:[{walk:'Rautatientori',share:.2},{ride:4,from:'Rautatientori',to:'Urheilupuisto',share:.8}],
    view:[[0,3400],[.2,2900],[.55,13000],[.75,13000],[1,9000]]},
  {weight:1.1,legs:[{ride:4,from:'Urheilupuisto',share:1}],view:[[0,9000],[1,39000]],far:{at:home,near:9000}}
]
export const last=steps.length

export const clamp=(value:number,low=0,high=1)=>Math.max(low,Math.min(high,value))
const smooth=(t:number)=>t*t*(3-2*t)
/** 0 before `from`, 1 after `to`, and a soft start and end between them. */
export const phase=(value:number,from:number,to:number)=>smooth(clamp((value-from)/(to-from)))

export function track(ride:Ride):Track{
  const sums=[0],{path}=ride
  for(let i=2;i<path.length;i+=2)sums.push(sums[i/2-1]+Math.hypot(path[i]-path[i-2],path[i+1]-path[i-1]))
  return {...ride,sums,length:sums[sums.length-1]}
}

/** The first point of the path that lies past this distance, never its start. */
export function beyond({sums}:Track,along:number){
  let low=1,high=sums.length-1
  while(low<high){
    const middle=low+high>>1
    if(sums[middle]>along)high=middle
    else low=middle+1
  }
  return low
}

/** A point along a track. Before the start it goes straight on, where a waiting vehicle has its tail. */
export function at(track:Track,along:number):Point{
  const {path,sums}=track,i=beyond(track,along),a=i*2-2
  const t=Math.min(1,(along-sums[i-1])/(sums[i]-sums[i-1]||1))
  return [path[a]+(path[a+2]-path[a])*t,path[a+1]+(path[a+3]-path[a+1])*t]
}

export interface Moment{
  step:number
  /** 0 at the station that this step leaves, 1 at the next. */
  part:number
  /** How far the vehicles and the camera are between the two pictures. */
  travel:number
  leg:number
  /** The same for the leg, already softened at both ends. */
  gone:number
  /** The front of the vehicle, or the person who walks. */
  focus:Point
  centre:Point
  span:number
}

const leaves=.14,arrives=.78
/** How open the pictures are: the one behind, and the one ahead. */
export const pictures=({step,part}:Moment)=>({
  behind:step?1-phase(part,.05,.2):0,
  ahead:step<last-1?phase(part,.78,.96):0
})

function place(track:Track,at:Place){
  if(typeof at==='number')return at
  const stop=track.stops.find(stop=>stop[0]===at)
  if(!stop)throw Error('The map has no stop '+at+' on line '+track.line)
  return stop[1]
}
export const start=(track:Track,leg:{from:Place})=>place(track,leg.from)
export const end=(track:Track,leg:{to?:Place})=>leg.to===undefined?track.length:place(track,leg.to)
/** How far along its ride the front of a vehicle is. */
export const along=(track:Track,leg:{from:Place;to?:Place},gone:number)=>start(track,leg)+(end(track,leg)-start(track,leg))*gone

/** Both ends of a walk: where the last vehicle stopped, and where the next one waits. */
export function walk(tracks:readonly Track[],step:number,leg:number):readonly [Point,Point]{
  const before=steps[step].legs[leg-1]??steps[step-1].legs[steps[step-1].legs.length-1]
  const after=steps[step].legs[leg+1]??steps[step+1].legs[0]
  if(!('ride' in before)||!('ride' in after))throw Error('A walk joins two rides')
  return [at(tracks[before.ride],end(tracks[before.ride],before)),at(tracks[after.ride],start(tracks[after.ride],after))]
}

/** `narrow` is for phones held upright, where a wide view has to sit in the middle. */
export function moment(tracks:readonly Track[],u:number,narrow=false):Moment{
  const step=Math.min(last-1,Math.max(0,Math.floor(u))),part=u-step,{legs,view,far}=steps[step]
  const travel=clamp((part-leaves)/(arrives-leaves))
  let leg=0,before=0
  while(leg<legs.length-1&&travel>=before+legs[leg].share)before+=legs[leg++].share
  const now=legs[leg],t=clamp((travel-before)/now.share),gone='gentle' in now?t*t*t*(10-15*t+6*t*t):smooth(t)
  let focus:Point
  if('ride' in now){
    focus=at(tracks[now.ride],along(tracks[now.ride],now,gone))
  }else{
    const [a,b]=walk(tracks,step,leg)
    focus=[a[0]+(b[0]-a[0])*gone,a[1]+(b[1]-a[1])*gone]
  }
  let key=1
  while(key<view.length-1&&travel>view[key][0])key++
  const [t0,s0]=view[key-1],[t1,s1]=view[key],span=Math.exp(Math.log(s0)+(Math.log(s1)-Math.log(s0))*phase(travel,t0,t1))
  // Tied to the zoom, so the vehicle stays put on the screen while the camera moves away.
  const widest=Math.max(...view.map(row=>row[1])),away=far?clamp((span-far.near)/(widest-far.near)):0
  const aim=far&&(narrow&&far.narrow||far.at)
  const centre:Point=aim?[focus[0]+(aim[0]-focus[0])*away,focus[1]+(aim[1]-focus[1])*away]:focus
  return {step,part,travel,leg,gone,focus,centre,span}
}

export interface Sign{line:string;kind:'stop'|'next'|'change';name:string}
/** What the sign over the trip says. */
export function sign(tracks:readonly Track[],now:Moment):Sign|undefined{
  const {step,part}=now
  if(part<.09||part>.9){
    const {line,stop,next}=stations[part<.5?step:step+1]
    return stop?{line,kind:next?'next':'stop',name:stop}:undefined
  }
  if(!step&&part<.2)return
  const leg=steps[step].legs[now.leg]
  if('walk' in leg){
    const after=steps[step].legs[now.leg+1]??steps[step+1].legs[0]
    return 'ride' in after?{line:tracks[after.ride].line,kind:'change',name:leg.walk}:undefined
  }
  const ride=tracks[leg.ride],front=along(ride,leg,now.gone)
  const ahead=ride.stops.find(stop=>stop[1]>front+40)??ride.stops[ride.stops.length-1]
  return {line:ride.line,kind:'next',name:ahead[0]}
}
