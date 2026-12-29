/** Rain and snow start the wipers of a vehicle in which nobody has touched the switch. */
export const needsWipers=(weather?:string)=>weather==='rain'||weather==='snow'

/** The rounds of a wiper. It starts from rest, and ends the round that it is in before it stops. */
export class Rounds{
  /** Seconds since the last round began, seconds from one to the next, seconds between the last two, and how many there have been. */
  since=Infinity
  every=1
  gap=Infinity
  count=0
  private clock?:number
  private going=false
  /** Go on to `clock`, and say how long ago the last round began. While the wiper is on, one starts `every` so many seconds. */
  step(on:boolean,every:number,clock?:number){
    if(clock===undefined)return this.since
    // A vehicle that comes into view in the rain has wiped for a while.
    if(this.clock===undefined||clock<this.clock){
      this.since=on?clock%every:Infinity
      this.gap=on?every:Infinity
    }else{
      this.since+=clock-this.clock
      if(on&&this.since>=every){
        const next=this.going?this.since%every:0
        this.gap=this.since-next
        this.since=next
        this.count++
      }
    }
    this.every=every
    this.going=on
    this.clock=clock
    return this.since
  }
}
