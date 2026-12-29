import {clamp,mod,smooth} from '../../core/route.js'
import {sunPosition,type SkyTime} from '../../render/weather.js'

export const DAY=86400
const STEP=1/60
/** Seconds of the film from dusk to dawn. */
export const LENGTH=15
/** Degrees of the sun over the edge of the sky when the film begins and ends. */
const LOW=1,RISEN=1.8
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

/** How long an hour is worth looking at: the colours of the sky, and the city asleep until the first tram leaves. */
function interest(hour:number,light:Light){
  const twilight=smooth((degrees(hour,light)+12)/6),asleep=(hour-3.7)/1.2
  return 1+twilight*(6.2+1.8*Math.cos((hour-18)*Math.PI/12))+1.3*Math.exp(-asleep*asleep)
}

/** How the hours from dusk to dawn go by in the film. */
export class Pace {
  private readonly clock:Float64Array
  private readonly blown:Float64Array
  constructor(readonly dusk:number,readonly dawn:number,light:Light){
    const n=Math.round(LENGTH/STEP),slots=n*4,span=(dawn-dusk)/slots,seen=new Float64Array(slots+1)
    for(let i=0;i<slots;i++)seen[i+1]=seen[i]+interest(mod((dusk+(i+.5)*span)/3600,24),light)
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
