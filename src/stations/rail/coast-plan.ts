/** The ways in and out of the coast line stations, from OpenStreetMap, the height survey and HSL's station maps.
 * docs/coast-line.md tells what each part rests on, and what is still missing. */

import type {LinePose} from '../../render/mesh.js'
import type {Wood} from './canopy.js'
import type {Sign} from './coast-signs.js'
import {espoo} from './espoo-plan.js'
import {kauklahti} from './kauklahti-plan.js'
import {kauniainen} from './kauniainen-plan.js'
import {kera} from './kera-plan.js'
import {kilo} from './kilo-plan.js'
import {koivukyla} from './koivukyla-plan.js'
import {koivuhovi} from './koivuhovi-plan.js'
import {leppavaara} from './leppavaara-plan.js'
import {makkyla} from './makkyla-plan.js'
import type {Room,Tiles} from './passages.js'
import {pitajanmaki} from './pitajanmaki-plan.js'
import type {Bricks} from './platform-bricks.js'
import type {Side} from './platform-edge.js'
import {huopalahti} from './huopalahti-plan.js'
import {rekola} from './rekola-plan.js'
import {tuomarila} from './tuomarila-plan.js'
import {valimo} from './valimo-plan.js'

/** East and south, and a height in N2000. Without a height the point is level with the platform beside it. */
export type Spot=readonly [x:number,z:number,y?:number]

/** Stairs or a ramp from a platform down to an underpass. */
export interface Way {id:string,top:Spot,foot:readonly [x:number,z:number,y:number],width:number
  /** None for a ramp. Counted on the map, or worked out from the height. */
  steps:number
  /** The solid house that the map has over it. */
  house?:string
  /** One of `vaults` covers it. */
  vault?:true
  /** Among `signs`, instead of a board that hangs over its upper end. */
  ownSign?:true
  to:readonly [name:string,sv:string]}

/** A walk outside the platforms. One with steps can wind around corners. */
export interface Walk {id:string,line:readonly Spot[],width:number,steps?:number
  /** Below ground, so the ground gives way. A number is the width of a stairwell with its walls. */
  dug?:true|number
  /** Above a drop, guard the full flight of stairs or the exposed sides of a landing, including its ends with `round`. */
  rail?:true|'round'
  /** Under a glass roof, on white steel or on steel of this colour. */
  glass?:true|number}

export interface Shaft {id:string,at:readonly [x:number,z:number],upper?:number,lower?:number
  /** A point outside the upper door. The lower door is opposite, or below it with sameSide. */
  door:readonly [x:number,z:number],sameSide?:true,to:readonly [upper:string,lower:string]
  /** A landing between the two, on the side of the upper door. With `through` it is on the side of the lower one. */
  middle?:{y:number,name:string}
  /** The platform is the middle landing, so its paving opens for the shaft. */
  through?:true}

/** One moving stair, from its lower end to its upper end. */
export interface Escalator {id:string,foot:Spot,head:Spot,up:boolean
  /** Metres of the paving that are open, from the upper end on a platform. */
  open?:number}

export interface StairHouse {
  /** Along the middle of its floor, away from the end where people come in. */
  line:readonly [from:Spot,to:Spot],width:number,colour:number
  /** Openings, in metres along the line, or across it in the first end. Left and right are those of someone who walks in. */
  front?:readonly [from:number,to:number],left?:readonly [from:number,to:number],right?:readonly [from:number,to:number]
  /** From here on along the line, the walls have no glass. */
  closed?:number
  /** How far its walls reach down below its floor, where the ground beside the platform lies lower. */
  foot?:number}

export interface CoastStation {
  name:string,sv:string
  /** One way or relation of each platform in use. */
  decks:readonly string[]
  /** Platform numbers, north to south, beside the decks. */
  tracks:readonly string[]
  ways?:readonly Way[],walks?:readonly Walk[],shafts?:readonly Shaft[],escalators?:readonly Escalator[]
  /** Where stairs of the city end instead, by their way. */
  feet?:Readonly<Record<string,readonly [x:number,z:number,y:number]>>
  /** Roofs that the map has as houses. */
  roofs?:readonly {id:string,width:number,from:Spot,to:Spot
    /** Glass on one row of posts. */
    glass?:true,wood?:Wood}[]
  /** These roofs replace the ones that the city has at the platforms. */
  ownRoofs?:true
  /** Passages with floors, walls, ceilings and lamps. */
  rooms?:readonly Room[]
  /** Glass walls that belong to no room, such as one beside stairs. */
  windows?:readonly {line:readonly [from:Spot,to:Spot],height:number}[]
  /** Glazed houses with flat roofs around stairs and lifts, such as those at the ends of a platform. */
  stairHouses?:readonly StairHouse[]
  /** Double doors that stand open, with glass above them. */
  doors?:readonly {line:readonly [from:Spot,to:Spot],height:number,colour:number,inwards:readonly [x:number,z:number]}[]
  /** Openings in the paving of a platform over stairs that belong to the city. */
  holes?:readonly {line:readonly [from:readonly [x:number,z:number],to:readonly [x:number,z:number]],width:number}[]
  /** Railings, such as those of a bridge. */
  rails?:readonly (readonly [from:Spot,to:Spot])[]
  /** Walls that hold the ground beside an entrance, and other plain blocks such as the slab of a floor or a roof.
   * `rise` is how much higher the far end stands. */
  walls?:readonly {line:readonly [from:readonly [x:number,z:number],to:readonly [x:number,z:number]],low:number,high:number,width:number,colour?:number,rise?:number}[]
  signs?:readonly (Omit<Sign,'at'> & {at:readonly [x:number,z:number,y:number]})[]
  /** Lists of the next trains on the walls of `rooms`, near the way up: metres along a side from its first corner. */
  screens?:readonly {room:string,side:number,at:number}[]
  /** Lower edges of lit posters on a wall, from left to right for someone who looks at them. */
  posters?:readonly (readonly [from:Spot,to:Spot])[]
  /** Lit shop fronts on a wall, seen from the side of `towards`. */
  fronts?:readonly {line:readonly [from:Spot,to:Spot],towards:readonly [x:number,z:number],height:number}[]
  /** Blue frames over the tracks, each from one platform to the next. */
  frames?:readonly (readonly [from:Spot,to:Spot])[]
  /** Glass over a ramp. The top is level, or rises from one end to the other. */
  covers?:readonly {from:Spot,to:Spot,width:number,top:number|readonly [from:number,to:number]}[]
  /** Round glass roofs over stairs and lifts, open where they begin. The clock stands in an arch at `arch`. */
  vaults?:readonly {from:Spot,to:Spot,width:number,arch?:readonly [x:number,z:number]}[]
  /** New paving with bands along the track, beside the decks. */
  edges?:readonly Side[]
  /** Footbridges and stairs between steel trusses, with a roof. */
  trusses?:readonly {line:readonly [from:Spot,to:Spot],width:number}[]
  /** Steel towers around stairs and a lift. An omitted first height stands on the platform. */
  towers?:readonly {line:readonly [from:readonly [x:number,z:number],to:readonly [x:number,z:number]],width:number,levels:readonly [number|undefined,...number[]],doors:readonly Spot[]
    /** Metres between two posts, about 3 if not given. */
    bay?:number
    /** Another tower stands on it, or people do. */
    open?:true}[]
  /** Black fences between the tracks, and where a platform ends above the ground. Those stand on the platform and need no height. */
  fences?:readonly (readonly [from:Spot,to:Spot])[]
  fenceColour?:number
  /** Tiles on a wall that belongs to no room, from left to right for someone who looks at them. Lamps light them from below `top`. */
  tiled?:readonly {line:readonly [from:readonly [x:number,z:number],to:readonly [x:number,z:number]],low:number,high:number,tiles:Tiles,top?:number}[]
  /** Rows of warm lamps under a ceiling. */
  lights?:readonly (readonly [from:Spot,to:Spot])[]
  /** Lamps that the city draws, which give no light of their own. These light the floor below them. */
  cityLamps?:readonly Spot[]
  bricks?:readonly Bricks[]
  /** The wooden station house of 1903, from a point on the ground along the railway. */
  oldHouse?:LinePose
  /** Other solid houses that stand where these parts are. */
  houses?:readonly string[]
  /** Bridges of the city that reach over a way of the station. They keep the part to the right of the line. */
  trims?:readonly {way:string,line:readonly [from:readonly [x:number,z:number],to:readonly [x:number,z:number]]}[]
}

export const coastPlan:readonly CoastStation[]=[
  valimo,
  pitajanmaki,
  makkyla,
  leppavaara,
  kilo,
  kera,
  kauniainen,
  koivuhovi,
  tuomarila,
  espoo,
  kauklahti,
]

/** Stations of the main line whose ways in are missing on the map or end in the wrong place. */
export const mainPlan:readonly CoastStation[]=[koivukyla,rekola,huopalahti]
export const stationPlans:readonly CoastStation[]=[...coastPlan,...mainPlan]
