import type {StationModule} from './room.js'

export interface StationEntry {
  readonly id:string
  /** Only the regional city has it. */
  readonly regional?:true
  load():Promise<StationModule>
}

/** Every station with a module of its own. To add one, write its module and add a line here.
 * The street doors of the trunk come from the reviewed roster and describe themselves. */
export const stationList:readonly StationEntry[]=[
  {id:'1000103',load:()=>import('./metro/central/hall.js')},
  {id:'1000105',load:()=>import('./metro/hakaniemi/hall.js')},
  {id:'1000107',load:()=>import('./metro/kalasatama/scenery.js')},
  {id:'1000108',load:()=>import('./metro/kulosaari/scenery.js')},
  {id:'1000109',load:()=>import('./metro/hertsi/hall.js')},
  {id:'1000111',load:()=>import('./metro/itakeskus/scenery.js')},
  {id:'2000101',load:()=>import('./metro/keilaniemi/scenery.js')},
  {id:'2000102',load:()=>import('./metro/aalto/scenery.js')},
  {id:'2000103',load:()=>import('./metro/tapiola/scenery.js')},
  {id:'2000104',regional:true,load:()=>import('./metro/urheilupuisto/index.js')},
  {id:'2000105',regional:true,load:()=>import('./metro/niittykumpu/room.js')},
  {id:'2000106',regional:true,load:()=>import('./metro/matinkyla/room.js')},
  {id:'2000107',regional:true,load:()=>import('./metro/finnoo/west.js')},
  {id:'2000108',regional:true,load:()=>import('./metro/kaitaa/access.js')},
  {id:'2000109',regional:true,load:()=>import('./metro/soukka/access.js')},
  {id:'2000110',regional:true,load:()=>import('./metro/espoonlahti/access.js')},
  {id:'2000111',regional:true,load:()=>import('./metro/kivenlahti/access.js')},
]
