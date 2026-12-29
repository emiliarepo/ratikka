import type {TrainStock} from '../train-type.js'
import {driverSeat} from '../desk/console.js'
import {dashboard} from '../desk/dashboard.js'
import {dials} from '../desk/dials.js'
import type {CarSection,VehicleState} from '../artic/index.js'
import {BACK,RAISED,trainCab,trainPanel} from './console.js'
import {ASIDE,BACK as SM2_BACK,dialPanel,sm2Cab} from './sm2-console.js'
import type {TrainType} from './type.js'

const depth=(stock:TrainStock)=>stock==='sm2'?SM2_BACK:BACK
/** Where the driver's eye is, over the rail and behind the foremost point of the nose. */
export const trainSeat=(stock:TrainStock)=>({x:stock==='sm2'?ASIDE:0,y:driverSeat.y+RAISED,z:driverSeat.z+depth(stock)})

/** Both cabs of a train. `doors` has the doors on one side of each car. */
export function trainDesk(sections:readonly CarSection[],stock:TrainStock,type:Pick<TrainType,'nose'|'room'>,service:{line?:string;destination?:string},doors:readonly number[]){
  const cab=stock==='sm2'?sm2Cab():trainCab(stock,type),rear=cab.twin(),end=type.room.half-type.nose.tip
  // The driver changes ends to go the other way, so a desk always drives forward.
  const screen=stock==='sm2'?dials(cab,[ASIDE,0,0],dialPanel,150):dashboard(cab,[0,0,0],trainPanel,service,'JUNAN TILA',doors,200)
  rear.add(screen.copy())
  for(const [desk,{group,length},side] of [[cab,sections[0],-1],[rear,sections[sections.length-1],1]] as const){
    desk.position.set(0,RAISED,side*(length/2-end-depth(stock)))
    if(side===1)desk.rotation.y=Math.PI
    group.add(desk)
  }
  return {
    visible(on:boolean){cab.visible=rear.visible=on},
    draw(state:VehicleState){
      const {speed=0,doors=0,traction=0,brake=0,time}=state
      screen.refresh(speed,doors,state)
      cab.follow(brake>0?-brake:traction,doors>0,time)
    },
    dispose(){
      cab.geometry.dispose()
      cab.material.dispose()
      screen.dispose()
    }
  }
}
