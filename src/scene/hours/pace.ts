import {clamp,mod} from '../../core/route.js'
import {sunPosition,type SkyTime} from '../../render/weather.js'

export const DAY=86400
const STEP=1/60
/** How long the picture takes, and when time begins to move, runs at its full speed, slows down and stands still again, in seconds. */
export const LENGTH=68
const [HELD,FAST,SLOW,STILL]=[3.4,12.6,57.5,65.4]
/** How many times slower time is at first than in the middle of the day. */
const SPAN=1700
/** The timetable of the same day begins again at this hour, when hardly anything runs. */
export const TURN=3.7*3600

/** Metres that the clouds move in a second of the picture, at most, and in a second of the day. */
const STREAM=1000,BREEZE=6

const smoother=(x:number)=>{const t=clamp(x,0,1);return t*t*t*(t*(6*t-15)+10)}
/** The speed of time as a share of its highest. Every second of the picture multiplies it, as every second of a climb multiplies the view. */
const gathered=(t:number)=>(SPAN**(smoother((t-HELD)/(FAST-HELD))*(1-smoother((t-SLOW)/(STILL-SLOW))))-1)/(SPAN-1)

/** Lingers while the sun is near the edge of the sky, and hurries through the hours when the city sleeps. */
function interest(hour:number,{season,date}:Pick<SkyTime,'season'|'date'>){
  const degrees=Math.asin(sunPosition(hour,season,undefined,date).y)*180/Math.PI,asleep=(hour-2.8)/1.3
  return (1-.42*Math.exp(-(((degrees+1.5)/6)**2)))*(1+.8*Math.exp(-asleep*asleep))
}

/** How a day goes by in a minute: from a standstill, faster and faster, and to a standstill exactly 24 hours later. */
export class Pace {
  private readonly gone:Float64Array
  private readonly blown:Float64Array
  constructor(readonly start:number,light:Pick<SkyTime,'season'|'date'>){
    const slots=1440,weights=Float64Array.from({length:slots},(_,i)=>interest(i*24/slots,light))
    const n=Math.round(LENGTH/STEP),shape=Float64Array.from({length:n},(_,i)=>gathered((i+.5)*STEP)*STEP),gone=new Float64Array(n+1)
    const run=(most:number)=>{
      for(let i=0;i<n;i++){
        const at=mod((start+gone[i])/DAY,1)*slots,k=Math.floor(at),part=at-k
        gone[i+1]=gone[i]+most*shape[i]*(weights[k]*(1-part)+weights[(k+1)%slots]*part)
      }
      return gone[n]
    }
    let low=0,high=6000
    for(let i=0;i<40;i++){
      const most=(low+high)/2
      if(run(most)<DAY)low=most
      else high=most
    }
    this.gone=gone.map(s=>s*DAY/gone[n])
    this.blown=new Float64Array(n+1)
    for(let i=0;i<n;i++)this.blown[i+1]=this.blown[i]+STREAM*Math.tanh((this.gone[i+1]-this.gone[i])*BREEZE/STREAM/STEP)*STEP
  }
  /** Seconds of the day that are gone after `t` seconds of the picture. */
  at(t:number){return this.read(this.gone,t)}
  private read(row:Float64Array,t:number){
    const x=clamp(t/STEP,0,row.length-1),i=Math.min(row.length-2,Math.floor(x))
    return row[i]+(row[i+1]-row[i])*(x-i)
  }
  /** Metres that the clouds have moved. They too go back while the city sleeps, and end where they began. */
  clouds(t:number){
    return this.read(this.blown,t)-(this.slept(this.at(t))?this.blown[this.blown.length-1]:0)
  }
  private slept(gone:number){return gone>mod(TURN-this.start,DAY)}
  /** The clock of the timetable. It goes back a day while the city sleeps, so that the last vehicles are those of the first moment. */
  service(gone:number){
    return this.start+gone-(this.slept(gone)?DAY:0)
  }
}
