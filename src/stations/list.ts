import type {StationModule} from './room.js'

export interface StationEntry {
  readonly id:string
  load():Promise<StationModule>
}

/** Every station that registers itself. To add one, write its module and add a line here. */
export const stationList:readonly StationEntry[]=[
  {id:'2000104',load:()=>import('./metro/urheilupuisto/index.js')},
  {id:'2000105',load:()=>import('./metro/niittykumpu/room.js')},
  {id:'2000106',load:()=>import('./metro/matinkyla/room.js')},
  {id:'2000107',load:()=>import('./metro/finnoo/west.js')},
  {id:'2000108',load:()=>import('./metro/kaitaa/access.js')},
  {id:'2000109',load:()=>import('./metro/soukka/access.js')},
  {id:'2000110',load:()=>import('./metro/espoonlahti/access.js')},
  {id:'2000111',load:()=>import('./metro/kivenlahti/access.js')},
]
