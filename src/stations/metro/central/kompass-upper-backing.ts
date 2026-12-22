import {eastCompassStart} from './compass-side-bank.js'
import {Group} from 'three'
import {Batch,type Point} from '../../parts/platforms/frame.js'

type Span=readonly [number,number]
type Side=-1|1
interface Fit {
  end:number
  floor:number
  half:number
  open:(side:Side)=>Span|undefined
  /** The upper balconies pass under the backing and close its lower edge. */
  balconies:boolean
}
export const compassBackingRoof=7.30
export const compassBackingDoorClearance=6.60

/** Only the missing above-head faces over the existing dry Compass hall.
 * Use the outer fascia/covered upper level in the current Ark-byroo plan
 * (pp. 76–85). This is not a new floor, perimeter, door or staircase. */
export function createKompassUpperBacking(world:(p:Point)=>Point,{end,floor,half,open,balconies}:Fit){
  const group=new Group(),skin=new Batch(world)
  group.name='Rautatientori · dry upper Compass backing'
  const west=end-9,east=end+eastCompassStart,roof=floor+compassBackingRoof
  const top=floor+compassBackingDoorClearance,red=0x80655a,beam=0x9c9489
  const wall=(a:number,b:number,d:number,y:number)=>{
    if(b>a)skin.quad([a,y,d],[b,y,d],[b,roof,d],[a,roof,d],red,[.85,.84,.98,1])
  }
  for(const k of [-1,1] as const){
    const door=open(k),d=k*half
    if(door){
      const l=Math.max(west,door[0]),r=Math.min(east,door[1])
      wall(west,l,d,floor+compassBackingDoorClearance)
      wall(l,r,d,floor+compassBackingDoorClearance)
      wall(r,east,d,floor+(balconies?compassBackingDoorClearance:5.83))
      if(!balconies){
        skin.box((r+east)*.5,floor+5.83,d-k*.033,east-r,.14,.069,0x857863)
        skin.box((r+east)*.5,floor+5.74,d-k*.033,east-r,.09,.069,0xb29d83)
      }
    }else wall(west,east,d,floor+4.71)
  }
  // Preserve both fitted western accesses. Only continue the existing
  // far wall line above its lip, where the covered hall actually backs
  // onto the adjoining interior and not onto the tram street.
  skin.quad([east,top,-half],[east,top,half],[east,roof,half],[east,roof,-half],red,[.85,.85,1,1])
  skin.quad([west,roof,-half],[east,roof,-half],[east,roof,half],[west,roof,half],0x706d67)
  for(const d of [-9.45,-6.30,-3.15,0,3.15,6.30,9.45])
    skin.box((east+west)/2,roof-.25,d,east-west,.25,.14,beam)
  const dispose=skin.finish(group)
  return {group,dispose(){dispose();group.removeFromParent();group.clear()}}
}
