import {clamp,mod,smooth} from '../../core/route.js'
import {sunPosition,type SkyTime} from '../../render/weather.js'

export const DAY=86400
const STEP=1/60
/** Seconds of the film from dusk to dawn. */
export const LENGTH=15
/** Degrees of the sun over the edge of the sky when the film begins and ends. Lamps are on behind windows at the beginning. */
const LOW=-.6,RISEN=1.1
/** In June the film begins before the sun is that low, and lasts until the first trams are out. */
const LATEST=22.4,EARLIEST=5.75
/** Metres that the clouds move in a second of the picture, at most, and in a second of the day. */
const STREAM=400,BREEZE=6

type Light=Pick<SkyTime,'season'|'date'>
const degrees=(hour:number,{season,date}:Light)=>Math.asin(sunPosition(hour,season,undefined,date).y)*180/Math.PI

/** The clock at the dusk nearest to `clock`, and at the dawn after it. */
export function nightAround(clock:number,light:Light){
  let dusk=12.5,dawn=EARLIEST
  while(dusk<LATEST&&degrees(dusk,light)>LOW)dusk+=.05
  while(dawn<12&&degrees(dawn,light)<RISEN)dawn+=.05
  const from=clock+mod(dusk*3600-clock+DAY/2,DAY)-DAY/2
  return {dusk:from,dawn:from+mod(dawn-dusk,24)*3600}
}

/** The hours, counted from midnight, in which the city goes to bed, gets up, and is awake. */
const LATE=-2.2,EARLY=5.4,AWAKE=7.7
/** For so many hours after it has set out, the first tram of the morning has the picture for itself. */
const ALONE=.22

/** Hours after midnight at which the sky is still full of rockets, and what they are worth. */
const FULL=.28,ROCKETS=26

/** How long a moment is worth looking at: the colours of the sky, a city that falls asleep house by house, and the first tram. */
function interest(clock:number,light:Light,first:number,rockets:boolean){
  const hour=mod(clock/3600,24),twilight=smooth((degrees(hour,light)+12)/6),night=mod(hour+12,24)-12
  const asleep=smooth((night-LATE)/.8)*(1-smooth((night-EARLY+.4)/.8)),waking=smooth((night-EARLY)/.4)*(1-smooth((night-AWAKE+.6)/.6)),tram=((clock-first)/3600-ALONE)/.2
  return 1+twilight*(7.4+3*Math.cos((hour-18)*Math.PI/12))+.9*asleep+2.1*waking+10*Math.exp(-tram*tram)+(rockets?ROCKETS*Math.exp(-(((night-FULL)/FULL)**2)):0)
}

/** How the hours from dusk to dawn go by in the film. */
export class Pace {
  private readonly clock:Float64Array
  private readonly blown:Float64Array
  /** `first` is the moment at which the first tram of the morning sets out. `rockets` is whether the town sends up its own at midnight. */
  constructor(readonly dusk:number,readonly dawn:number,light:Light,first=-Infinity,rockets=false){
    const n=Math.round(LENGTH/STEP),slots=n*4,span=(dawn-dusk)/slots,seen=new Float64Array(slots+1)
    for(let i=0;i<slots;i++)seen[i+1]=seen[i]+interest(dusk+(i+.5)*span,light,first,rockets)
    this.clock=new Float64Array(n+1)
    for(let i=0,k=0;i<=n;i++){
      const want=seen[slots]*i/n
      while(k<slots-1&&seen[k+1]<want)k++
      this.clock[i]=dusk+(k+clamp((want-seen[k])/(seen[k+1]-seen[k]),0,1))*span
    }
    this.blown=new Float64Array(n+1)
    for(let i=0;i<n;i++)this.blown[i+1]=this.blown[i]+STREAM*Math.tanh((this.clock[i+1]-this.clock[i])*BREEZE/STREAM/STEP)*STEP
  }
  /** The clock after `t` seconds of the film. */
  at(t:number){return this.read(this.clock,t)}
  /** Metres that the clouds have moved. */
  clouds(t:number){return this.read(this.blown,t)}
  private read(row:Float64Array,t:number){
    const x=clamp(t/STEP,0,row.length-1),i=Math.min(row.length-2,Math.floor(x))
    return row[i]+(row[i+1]-row[i])*(x-i)
  }
}

/** How much of `gap` seconds is left when time rushes over them: each moment multiplies it, so the last vehicles are seen to stop. */
export const rush=(gap:number,share:number)=>Math.sign(gap)*((Math.abs(gap)+1)**share-1)
