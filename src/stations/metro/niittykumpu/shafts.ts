import {Group} from 'three'
import {Batch,type Point} from '../../parts/platforms/frame.js'
import {hall,lifts,platform,roof,street,type Plan} from './access.js'

/** The lift shafts and the lobby walls between them. The lifts themselves belong to the room. */
export function liftShafts(group:Group,wall:(a:Point,b:Point,h:number,color:number)=>void,
  sign:(at:Point,yaw:number,width:number,letter:'lift')=>void){
  // Close the lobby walls between and beside the lift shafts.
  for(const [y,ends] of [
    [hall,[[14.55,5.93],[14.75,6],[16.58,7.28],[17.52,7.94],[19.35,9.22],[19.25,9.22]]],
    [hall,[[7.21,1.2],[7.21,1.43],[7.21,3.69],[7.21,3.87],[7.21,6.13],[7.21,6.35]]],
    [street,[[9.54,1.2],[9.54,1.43],[9.54,3.69],[9.54,3.87],[9.54,6.13],[9.54,6.35]]],
  ] as [number,Plan[]][])for(let i=0;i<ends.length;i+=2){
    const [a,b]=[ends[i],ends[i+1]]
    wall([a[0],y,a[1]],[b[0],y,b[1]],roof,0xb7bdbe)
  }
  return lifts.flatMap((pair,i)=>pair.map(([x,z])=>{
    const shaft=new Group(),frame=new Batch(p=>p)
    const low=i?hall:platform,high=i?street:hall
    shaft.position.set(x,0,z)
    shaft.rotation.y=i?0:.96
    group.add(shaft)
    for(const side of [-1,1]){
      frame.box(0,low,side*1.14,2.32,high-low+roof,.06,0x344452)
      if(!i&&side===1){
        frame.box(1.15,low,0,.06,high-low+roof,2.24,0x65727a)
        continue
      }
      const bottom=side<0?low+roof:low,ceiling=i&&side<0?high+roof:high
      frame.box(side*1.15,bottom,0,.08,ceiling-bottom,2.24,0x46525b)
    }
    for(const y of [low,high]){
      const side=i&&y===high?1:-1
      for(const k of [-1,1])frame.box(side*1.15,y,k*.97,.16,2.5,.32,0x828b8e)
      frame.box(side*1.15,y+2.5,0,.16,roof-2.5,2.28,0x22364a)
      const yaw=shaft.rotation.y
      sign([x+side*1.25*Math.cos(yaw),y+3.09,z-side*1.25*Math.sin(yaw)],yaw+side*Math.PI/2,2.24,'lift')
    }
    // Bridge the small offsets between mapped car centres and straight lobby edges.
    for(const y of [low,high]){
      const side=i&&y===high?1:-1
      frame.box(side*1.21,y-.08,0,.32,.073,1.9,0x808689)
    }
    return frame.finish(shaft)
  }))
}
