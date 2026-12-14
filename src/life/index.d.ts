import type {Group} from 'three'
import type {Position} from '../interior/index.js'

export interface Passenger extends Position {
  id:number
  speed:number
  yaw:number
  pose:'sit'
}
export function createLife():{
  group:Group
  update(frame:{eye?:Position,time:number,season?:string,night:number,people:Passenger[],cars:[]}):void
  dispose():void
}
