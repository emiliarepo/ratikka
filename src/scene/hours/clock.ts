import {mod} from '../../core/route.js'

/** Time flies, so the clock goes on in steps that can be read. */
const STEP=600
export interface Reading {readonly time:string;readonly moving:string}
export function reading(clock:number,vehicles:number):Reading{
  const minutes=Math.floor(mod(clock,86400)/STEP)*STEP/60,two=(n:number)=>String(n).padStart(2,'0')
  return {time:two(Math.floor(minutes/60))+':'+two(minutes%60),moving:vehicles+' on the move'}
}

/** The clock over the sleeping city, on the page and in the film alike. It stands in the sky, where no light is
 * behind it: across an upright picture, and in the corner of a wide one. */
export class Clock {
  readonly node=document.createElement('p')
  private readonly time=document.createElement('b')
  private readonly moving=document.createElement('span')
  private now:Reading={time:'',moving:''}
  constructor(){this.node.append(this.time,this.moving)}
  set(clock:number,vehicles:number){
    const now=reading(clock,vehicles)
    if(now.time===this.now.time)return
    this.now=now
    this.time.textContent=now.time
    this.moving.textContent=' · '+now.moving
  }
  /** How much of it shows, from 0 to 1. */
  show(share:number){this.node.style.opacity=share.toFixed(2)}
  /** Draw it into a film. */
  paint(pen:CanvasRenderingContext2D,width:number,height:number,share:number){
    if(share<=0)return
    const {time,moving}=this.now,upright=height>width,size=upright?width*.145:height*.088,small=size*.44
    const big=`700 ${size}px Finlandica,sans-serif`,little=`500 ${small}px Finlandica,sans-serif`
    pen.save()
    pen.globalAlpha=share
    pen.fillStyle='#fcf9eb'
    pen.shadowColor='rgb(0 0 0/.5)'
    pen.shadowBlur=size*.22
    // The digits have the same width, so that the running clock stands still.
    pen.font=big
    const digit=pen.measureText('0').width,colon=pen.measureText(':').width,whole=4*digit+colon
    pen.font=little
    const rest=' · '+moving,y=height*(upright?.135:.15)
    let x=upright?(width-whole-pen.measureText(' · 188 on the move').width)/2:height*.07
    pen.fillText(rest,x+whole,y)
    pen.font=big
    pen.textAlign='center'
    for(const c of time){
      const wide=c===':'?colon:digit
      pen.fillText(c,x+wide/2,y)
      x+=wide
    }
    pen.restore()
  }
}
