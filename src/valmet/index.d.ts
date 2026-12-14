import type {Camera} from 'three'
import type {Route,Section} from '../core/route.js'
import type {Service,Vehicle} from '../tram/index.js'
import type {valmetSpec} from './spec.js'
export interface Valmet extends Vehicle {
  livery:'valmet'
  spec:typeof valmetSpec
  place(route:Route,s:number):Section[]
  cabView(eye:Camera,look:{yaw:number,pitch:number}):void
}
export function createValmet(options:Service & {number:number}):Valmet
