import {Vector3} from 'three'

/** Rounds of rays in which the light of a new place gathers, how many of them go into one picture there, and after how many pictures a cover
 * waits no longer. */
export const GATHERS=60,AT_ONCE=5,ENOUGH=60
/** Metres in one picture that no ride makes. */
const JUMP=60

/** Whether the light in the shade is still growing after a jump. In these pictures it has blots, so nobody should see them. */
export class Gathering {
  private known=0
  private since=0
  private street=false
  private readonly last=new Vector3(Infinity,Infinity,Infinity)
  /** One picture from `place`, and how many rounds of rays it wants. `daylight` is false deep below the street, and `complete` once all houses
   * close by can be asked. */
  picture(place:Vector3,daylight:boolean,complete:boolean){
    if(!(place.distanceTo(this.last)<JUMP))this.known=this.since=0
    this.last.copy(place)
    this.street=daylight
    this.since++
    const rounds=this.waits?AT_ONCE:1
    if(daylight&&complete)this.known+=rounds
    return rounds
  }
  get waits(){return this.street&&this.known<GATHERS&&this.since<ENOUGH}
}
