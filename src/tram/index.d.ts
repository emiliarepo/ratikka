import type {Group,Vector3} from 'three'
import type {Seat} from '../interior/layout.js'
import type {Train} from '../core/session.js'

export interface Service {
  line?:string
  destination?:string
  detail:'high'|'low'
}
export interface Instruments {
  night:number
  reverse:boolean
  doorSide:number
  time:number
  weather:string
  clock:number
  limit:number
  wireHeight:number
  nextStop?:string
  distance:number
}
type Eye={section:number,position:Vector3,yaw:number,pitch:number}
export interface Vehicle {
  group:Group
  sections:{length:number,group:Group}[]
  seats:(Seat & {floor?:number,yaw?:number})[]
  driverEye:Eye
  passengerEye:Eye
  fleetNumber:number
  length:number
  livery:string
  update(state:Partial<Omit<Train,'doorSide'>> & Omit<Service,'detail'> & Instruments):void
  dispose():void
}

export function createTram(options:Service & {fleetNumber:number}):Vehicle & {livery:'city'|'jokeri'|'artic'}
