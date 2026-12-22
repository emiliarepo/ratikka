/** The ways in and out of the coast line stations, from OpenStreetMap, the height survey and HSL's station maps.
 * docs/coast-line.md tells what each part rests on, and what is still missing. */

import type {Sign} from './coast-signs.js'
import {leppavaara} from './leppavaara-plan.js'
import type {Room} from './passages.js'

/** East and south, and a height in N2000. Without a height the point is level with the platform beside it. */
export type Spot=readonly [x:number,z:number,y?:number]

/** Stairs or a ramp from a platform down to an underpass. */
export interface Way {id:string,top:Spot,foot:readonly [x:number,z:number,y:number],width:number
  /** None for a ramp. Counted on the map, or worked out from the height. */
  steps:number
  /** The solid house that the map has over it. */
  house?:string
  to:readonly [name:string,sv:string]}

/** A walk outside the platforms. One with steps can wind around corners. */
export interface Walk {id:string,line:readonly Spot[],width:number,steps?:number
  /** Below ground, so the ground gives way. */
  dug?:true
  /** Under a glass roof. */
  glass?:true}

export interface Shaft {id:string,at:readonly [x:number,z:number],upper?:number,lower?:number
  /** A point outside the upper door. The lower door is opposite, or below it with sameSide. */
  door:readonly [x:number,z:number],sameSide?:true,to:readonly [upper:string,lower:string]}

export interface CoastStation {
  name:string,sv:string
  /** One way or relation of each platform in use. */
  decks:readonly string[]
  /** Platform numbers, north to south, beside the decks. */
  tracks:readonly string[]
  ways?:readonly Way[],walks?:readonly Walk[],shafts?:readonly Shaft[]
  /** Roofs that the map has as houses. */
  roofs?:readonly {id:string,width:number,from:Spot,to:Spot
    /** Glass on one row of posts. */
    glass?:true}[]
  /** These roofs replace the ones that the city has at the platforms. */
  ownRoofs?:true
  /** Passages with floors, walls, ceilings and lamps. */
  rooms?:readonly Room[]
  /** Walls that hold the ground beside an entrance. */
  walls?:readonly {line:readonly [from:readonly [x:number,z:number],to:readonly [x:number,z:number]],low:number,high:number,width:number,colour?:number}[]
  signs?:readonly (Omit<Sign,'at'> & {at:readonly [x:number,z:number,y:number]})[]
  /** Lit shop fronts on a wall, seen from the side of `towards`. */
  fronts?:readonly {line:readonly [from:Spot,to:Spot],towards:readonly [x:number,z:number],height:number}[]
  /** Blue frames over the tracks, each from one platform to the next. */
  frames?:readonly (readonly [from:Spot,to:Spot])[]
  /** Glass over a ramp, level along its length. */
  covers?:readonly {from:Spot,to:Spot,width:number,top:number}[]
  /** Other solid houses that stand where these parts are. */
  houses?:readonly string[]
}

const valimopolku=['Valimopolku','Gjuteristigen'] as const
const pitajanmaentie=['Pitäjänmäentie','Sockenbackavägen'] as const
const turuntie=['Turuntie','Åbovägen'] as const
const espoonportti=['Espoonportti','Esboporten'] as const
const hansatie=['Hansatie','Hansavägen'] as const
const tunnelitie=['Tunnelitie','Tunnelvägen'] as const

export const coastPlan:readonly CoastStation[]=[
  {name:'Valimo',sv:'Gjuteriet',decks:['w125828512'],tracks:['3–4'],
    ways:[{id:'w84075895',top:[-3849.7,-5819.6],foot:[-3873.1,-5817.6,17],width:3,steps:30,to:valimopolku}],
    shafts:[{id:'n4600044862',at:[-3875.3,-5817.4],lower:17,door:[-3877.3,-5817.2],to:['Raiteet 3–4','Valimopolku']}],
    roofs:[{id:'w1556189193',width:4.5,from:[-3909.9,-5815.2],to:[-3878.5,-5818.3]},
      {id:'w1556189194',width:5.3,from:[-3846.9,-5820],to:[-3804.4,-5823.4]}]},
  {name:'Pitäjänmäki',sv:'Sockenbacka',decks:['w125828479'],tracks:['3–4'],
    ways:[{id:'w125828492',top:[-4566.5,-5907.7],foot:[-4584.2,-5912.6,16.3],width:2.4,steps:29,to:pitajanmaentie},
      {id:'w125828521',top:[-4631.1,-5925.6],foot:[-4614.3,-5920.9,16.6],width:2.4,steps:27,to:pitajanmaentie}],
    walks:[{id:'w4236258',line:[[-4916.9,-5878.2,23],[-4885.1,-5992.5,29.6],[-4873.9,-6032.9,27.3]],width:3.5},
      {id:'w36812915',line:[[-4859.7,-5986.1],[-4885.1,-5992.5,29.6]],width:2.6,steps:54}],
    shafts:[{id:'n3264278029',at:[-4887.3,-5993],upper:29.6,door:[-4885.1,-5992.5],to:['Takkatie','Raiteet 3–4']}],
    houses:['w36812847','w125828536']},
  {name:'Mäkkylä',sv:'Mäkkylä',decks:['w461400195'],tracks:['3–4'],
    ways:[{id:'w38977933',top:[-5805,-5639.8],foot:[-5820.4,-5627.3,9.8],width:2.4,steps:35,to:turuntie},
      {id:'w58672226',top:[-5598,-5812.9],foot:[-5545.1,-5854.7,13.2],width:3,steps:0,to:turuntie}],
    walks:[{id:'w461391616',line:[[-5819.2,-5630.2],[-5805.9,-5640.9]],width:1.8}],
    shafts:[{id:'n3264278025',at:[-5820.3,-5629.3],lower:9.9,door:[-5805.9,-5640.9],to:['Raiteet 3–4','Turuntie']}]},
  leppavaara,
  {name:'Kilo',sv:'Kilo',decks:['w479462514','w5380921'],tracks:['3','4'],
    ways:[{id:'w1417983366',top:[-9191.6,-5353.3],foot:[-9210.3,-5349.1,15.6],width:2.6,steps:33,to:['Kilontori','Kilotorget']}],
    walks:[{id:'w1545484286',line:[[-9208.5,-5347.5],[-9191.2,-5351.4]],width:1.8},
      {id:'w1545484285',line:[[-9210.3,-5349.1,15.6],[-9215,-5348.1,15.6]],width:2.6,dug:true},
      {id:'w1426336058',line:[[-9211,-5346.9,15.6],[-9214.6,-5346.2,15.6]],width:2,dug:true}],
    shafts:[{id:'n13111739204',at:[-9209.8,-5347.2],lower:15.6,door:[-9191.2,-5351.4],to:['Raide 3','Kilontori']}]},
  {name:'Kera',sv:'Kera',decks:['w36842337'],tracks:['3–4'],
    walks:[{id:'w1296442817',line:[[-10480.1,-5282.8,35.2],[-10467.5,-5241.7,35.2],[-10459,-5213.5,35.2]],width:3},
      {id:'w1296442818',line:[[-10493.6,-5233.5],[-10467.5,-5241.7,35.2]],width:2.2,steps:54},
      {id:'w1419898049',line:[[-10457,-5207.5,26.2],[-10452.6,-5208.9],[-10454.2,-5213.9],[-10459.1,-5212.3],[-10457.5,-5207.1],[-10452.4,-5208.8],[-10454.1,-5214.1],[-10458.7,-5212.6,35.2]],width:1.4,steps:57},
      {id:'w1419898051',line:[[-10483.2,-5289.7,26.3],[-10476.4,-5291.8],[-10474.5,-5285.7],[-10480.7,-5283.7],[-10482.4,-5289.7],[-10476.6,-5291.5],[-10474.8,-5285.9],[-10480.5,-5284,35.2]],width:1.4,steps:57}],
    shafts:[{id:'n12013032340',at:[-10464.5,-5242.6],upper:35.2,door:[-10467.5,-5241.7],to:['Silta','Raiteet 3–4']},
      {id:'n13098171511',at:[-10481.9,-5288.6],upper:35.2,lower:26.3,door:[-10480.1,-5282.8],to:['Silta','Karapellontie']},
      {id:'n13098171514',at:[-10457.9,-5210.2],upper:35.2,lower:26.2,door:[-10458.7,-5212.6],to:['Silta','Kutojantie']}],
    houses:['w1422422083','w1419898048','w1419898050','w1555922920','w1555922924']},
  {name:'Kauniainen',sv:'Grankulla',decks:['w27443519','w1310745967'],tracks:['3','4'],
    ways:[{id:'w1310469495',top:[-11980.6,-4712],foot:[-11996.7,-4709.1,21.5],width:2.6,steps:38,to:tunnelitie},
      {id:'w1545216873',top:[-12074,-4694.2],foot:[-12058.1,-4697.6,21.5],width:2.6,steps:38,to:tunnelitie}],
    walks:[{id:'w1545216862',line:[[-11999.2,-4687.7,21.5],[-11983.2,-4690.8]],width:2.6,steps:38,dug:true},
      {id:'w1545216872',line:[[-12045.7,-4679.2,21.5],[-12061.8,-4676.1]],width:2.6,steps:38,dug:true},
      {id:'w1545216860',line:[[-11999.2,-4687.7,21.5],[-12001.3,-4687.4,21.5],[-12002,-4690.9,21.5],[-12014.1,-4688.5,21.5]],width:2.6,dug:true},
      {id:'w1545216863',line:[[-11996.7,-4709.1,21.5],[-11997.6,-4706.4,21.5],[-12004.9,-4705,21.5],[-12017.9,-4705.3,21.5]],width:2.6,dug:true}],
    shafts:[{id:'n301316615',at:[-12000.5,-4708.2],lower:21.5,door:[-11998.4,-4708.6],to:['Raide 3','Tunnelitie']},
      {id:'n301316612',at:[-12003.8,-4687.1],lower:21.5,door:[-12004.3,-4689.5],sameSide:true,to:['Raide 4','Tunnelitie']}]},
  {name:'Koivuhovi',sv:'Björkgård',decks:['w132925890'],tracks:['3–4'],
    ways:[{id:'w1545260379',top:[-13529.5,-4169.5],foot:[-13544.5,-4172.9,19.6],width:3,steps:39,to:['Bredanportti','Bredaporten']}],
    walks:[{id:'w1545260380',line:[[-13544.5,-4172.9,19.6],[-13546.2,-4171.3,19.6],[-13557.8,-4174.3,19.6]],width:2.8,dug:true},
      {id:'w1545260378',line:[[-13549.2,-4174.4,19.6],[-13551.5,-4174.6,19.6],[-13552,-4172.8,19.6]],width:2,dug:true}],
    shafts:[{id:'n14055109841',at:[-13547.8,-4174.1],lower:19.6,door:[-13545.8,-4173.6],to:['Raiteet 3–4','Bredanportti']}]},
  {name:'Tuomarila',sv:'Domsby',decks:['w34248970'],tracks:['3–4'],
    ways:[{id:'w1545515736',top:[-14723,-4090.9],foot:[-14710,-4087.3,12.4],width:2.6,steps:34,to:['Tuomarilanportti','Tuomarilanportti']}],
    walks:[{id:'w1545515737',line:[[-14710,-4087.3,12.4],[-14707.9,-4087.6,12.4],[-14705.6,-4088.7,12.4],[-14692.2,-4085.5,12.4]],width:2.4,dug:true},
      {id:'w1545515734',line:[[-14702.4,-4085.5,12.4],[-14692.7,-4083.2,12.4]],width:2.2,dug:true}],
    shafts:[{id:'n14057158492',at:[-14703.7,-4085.7],lower:12.4,door:[-14705.6,-4086.1],to:['Raiteet 3–4','Tuomarilanportti']}]},
  {name:'Espoo',sv:'Esbo',decks:['w34007202','w34007203'],tracks:['1','2–3'],
    ways:[{id:'w140769105',top:[-15820.9,-4075.3],foot:[-15805.6,-4081.3,5.3],width:3,steps:30,house:'w1256842432',to:espoonportti},
      {id:'w34007197',top:[-15867.8,-4038.8],foot:[-15794.5,-4067,3.9],width:3,steps:0,house:'w1256842433',to:espoonportti}],
    walks:[{id:'w840190038',line:[[-16069.9,-3980],[-16092.7,-3971.3,16.4]],width:2,steps:39},
      {id:'w34007201',line:[[-16062.7,-3961.1],[-16085.8,-3952.7,16.4]],width:2,steps:39},
      {id:'w34007200',line:[[-16092.7,-3971.3,16.4],[-16088.9,-3961.1,16.4],[-16084.5,-3949.4,16.4]],width:4}],
    shafts:[{id:'n13503399939',at:[-16093.5,-3970.4],upper:16.4,door:[-16092.3,-3970.7],to:['Asemahalli','Raide 1']},
      {id:'n4574558564',at:[-16088.3,-3951.8],upper:16.4,door:[-16085.8,-3952.7],to:['Asemahalli','Raiteet 2–3']}]},
  {name:'Kauklahti',sv:'Köklax',decks:['w82662880','w461441829'],tracks:['1','2–3'],
    ways:[{id:'w83530218',top:[-19219.1,-2226.7],foot:[-19235,-2215.5,2.8],width:2.6,steps:30,to:hansatie},
      {id:'w36843485',top:[-19171.1,-2233.8],foot:[-19228.4,-2193.8,2.7],width:3,steps:0,house:'w322097436',to:hansatie}],
    walks:[{id:'w122563215',line:[[-18867.6,-2449,7.8],[-18855.9,-2457.2,2.6]],width:2.4,steps:35,dug:true},
      {id:'w679289402',line:[[-18877.9,-2463.2,10.1],[-18866,-2471.6,4.5]],width:2.4,steps:36,dug:true}],
    houses:['w1100792104','w1100792105']},
]
