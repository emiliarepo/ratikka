import type {Route} from '../../core/route.js'

export type Tool='brush'|'grind'

/** Line 13 runs around Nihti between its two terminal platforms. */
export function nightLoop(route?:Route){
  if(route?.key!=='13-1')return
  const [arrival,departure]=route.stops.slice(-2)
  if(!arrival||arrival.name!==departure.name||departure.s-arrival.s<150)return
  return {from:arrival.s,to:departure.s}
}

/** Count metres once. Going back over an unfinished part is allowed. */
export class NightWork{
  readonly marks:Uint8Array
  on=false
  done=false
  covered=0
  private previous:number
  private pace=0
  private elapsed=0
  constructor(readonly tool:Tool,readonly from:number,readonly to:number){
    this.previous=from
    this.marks=new Uint8Array(Math.ceil(to-from))
  }
  get season():'winter'|'summer'{return this.tool==='brush'?'winter':'summer'}
  get name(){return this.tool==='brush'?'brush':'grinder'}
  get working(){return this.on&&!this.done&&this.pace>=5&&this.pace<=15}
  get percent(){return Math.floor(this.covered*100/this.marks.length)}
  get status(){
    if(this.done)return (this.elapsed>=600?'Time up':'Shift complete')+' · '+this.covered+' of '+this.marks.length+' m · '+this.percent+'%'
    if(this.to-this.previous<=4)return 'Stop to finish · '+this.percent+'%'
    if(this.elapsed>540)return 'Clear the line in '+Math.ceil(600-this.elapsed)+' s · '+this.percent+'%'
    const guide=!this.on?'Switch on the '+this.name:this.pace>15?'Slow down':this.pace<5?'Pick up speed':'Working'
    return guide+' · 5–15 km/h · '+this.percent+'%'
  }
  advance(s:number,speed:number,dt=0){
    this.pace=Math.abs(speed)*3.6
    const a=this.previous,b=s
    this.previous=b
    if(this.done)return
    this.elapsed+=dt
    if(this.working&&a!==b){
      const start=Math.max(0,Math.floor(Math.min(a,b)-this.from))
      const end=Math.min(this.marks.length,Math.ceil(Math.max(a,b)-this.from))
      for(let i=start;i<end;i++)if(!this.marks[i]){
        this.marks[i]=1
        this.covered++
      }
    }
    if(this.elapsed>=600||s>=this.to-4&&this.pace<.5){this.on=false;this.done=true}
  }
}
