import type {Group,Plane} from 'three'
import type {Batch,Point,Station,stationFrame} from './frame.js'
import type {finishes,signs} from './finishes.js'

export interface PlatformInterior {
  station:Station
  line:readonly Station[]
  frame:ReturnType<typeof stationFrame>
  maps:ReturnType<typeof finishes>
  boards:ReturnType<typeof signs>
  high:boolean
  group:Group
  solid:Batch
  rock:Batch
  dots:Batch
  tiles:Batch
  landings:Point[]
  opening?:Plane[][]
  sign(a:Point,b:Point,h:number,row:number):void
  block(x:number,z:number,radius:number):void
  bench(x:number,z:number,side:number):void
}
