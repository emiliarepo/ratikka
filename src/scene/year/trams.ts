import {mix,smooth} from '../../core/route.js'
import {FILM} from '../../render/year.js'
import type {TrafficEntry} from '../../travel/separation.js'

/** Seconds of the film at which a tram stands at the stop: in the light night of June, and in the dark of December, when its windows light the street.
 * No other tram comes, so that the seasons are seen whole. */
export const CALLS=[3.3,18.5] as const
/** So many times as fast as on the timetable they come and go, how long they stand, and from how many seconds before that until how many after it they are there at all. The first picture of the film has none, like the last. */
const RATE=8,STANDS=1,BEFORE=2.9,AFTER=4
/** Seconds of the timetable that are looked through for them, in steps in which no stop is missed. */
const SEARCH=2400,STEP=5

/** One stop of a tram: from when to when it stands, on the clock of the timetable. */
export interface Call {readonly uid:string;readonly from:number;readonly to:number}
/** What of the timetable this needs. */
export interface Table {at(clock:number):readonly Pick<TrafficEntry,'uid'|'key'|'s'|'speed'>[]}

/** The first trams that stand at this place, no more than there are calls in the film. */
export function callsNear(table:Table,clock:number,here:(key:string,s:number)=>boolean){
  const calls:Call[]=[],stands=(uid:string,t:number)=>table.at(t).some(e=>e.uid===uid&&e.speed<.05&&here(e.key,e.s))
  for(let t=clock;t<clock+SEARCH&&calls.length<CALLS.length;t+=STEP)for(const {uid,key,s,speed} of table.at(t)){
    if(speed>=.05||!here(key,s)||calls.some(c=>c.uid===uid)||calls.length===CALLS.length)continue
    let from=t,to=t
    while(t-from<120&&stands(uid,from-1))from--
    while(to-t<120&&stands(uid,to+1))to++
    calls.push({uid,from,to})
  }
  return calls
}
/** Seconds after a tram has left the stop at which its last car is out of sight, and in which its streaks go too. */
const AWAY=1.5,GOES=.45
/** Seconds of the film that lie on each other in one picture. Whatever stands still is sharp, and whatever passes is a streak. Just after a tram there are fewer, so
 * that no light of it hangs over the next days, and at the end too, as the last picture is the first. */
const EXPOSED=.9,BRIEF=.12
export function exposedAt(calls:readonly Call[],second:number){
  const short=(from:number,until:number)=>smooth((second-from)/.15)*(1-smooth((second-until)/.3))
  return mix(EXPOSED,BRIEF,Math.max(smooth((second-FILM+.9)/.3),...calls.length?CALLS.map(at=>short(at+STANDS/2+AWAY,at+STANDS/2+AWAY+GOES)):[0]))
}
/** Which tram there is at a second of the film, and what its clock shows. While it stands the clock runs faster, as nobody can see that. */
export function callAt(calls:readonly Call[],second:number){
  if(!calls.length)return undefined
  const i=CALLS.findIndex(at=>second>at-BEFORE&&second<at+AFTER)
  if(i<0)return undefined
  const {uid,from,to}=calls[i%calls.length],since=second-CALLS[i]+STANDS/2
  return {uid,clock:since<0?from+since*RATE:since<STANDS?from+(to-from)*since/STANDS:to+(since-STANDS)*RATE}
}
