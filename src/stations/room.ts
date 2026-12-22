import type {Group,Plane} from 'three'
import type {MappedStationWalk} from '../travel/metro/journey.js'
import type {Ground,Tile} from '../town/ground/spatial.js'
import type {WalkPose} from './parts/access/walk-surface.js'
import type {StreetMapApproach} from './parts/access/street-portal.js'
import type {Point,Station} from './parts/platforms/frame.js'

/** Shader code that opens the ground for one tile, or for all of it when no tile is given. */
export type GroundCut=(x?:number,z?:number,size?:number,fitted?:boolean)=>string

/** What a station changes in the streets around it. */
export interface StreetFit {
  /** Leaves out the ground over stairs and shafts. */
  cut?:GroundCut
  /** Runs in the ground shader beside the player only. */
  near?:(x:number,z:number,size:number)=>string
  fitTile?:(tile:Tile)=>Promise<Tile>
}

type Eye={x:number;y:number;z:number}
/** A station below the street, with everything the game asks of it. */
export interface StationRoom {
  readonly station:string
  readonly group:Group
  readonly walk:MappedStationWalk
  /** Holes that the room needs in the ceiling of the platform hall. */
  readonly openings:Plane[][]
  /** Its street doors on the map. Empty while the doors stay closed. */
  readonly points:readonly StreetMapApproach[]
  readonly street:StreetFit
  /** The door that a step goes through. */
  crossing(from:Point,to:WalkPose,inward:boolean):{id:string;label?:string}|undefined
  /** Whether the street can be seen from here. */
  streetSight(at:Point):boolean
  /** Whether daylight falls in from above. */
  skylit(at:Point):boolean
  /** Builds or frees the interior as the player comes and goes. */
  residency(eye:Eye,seconds:number):void
  update(eye:Eye,seconds:number):void
  dispose():void
}

/** The city around a station that is about to open. */
export interface Site {
  readonly stations:readonly Station[]
  readonly quality:'light'|'high'
  /** Build the interior when the player comes near, not at once. */
  readonly onApproach?:boolean
  readonly ground:Ground
  readonly reader:{read(key:string):Promise<Tile>}
  /** Map buildings that nobody draws, because a station draws its own. */
  readonly suppressed:Set<string>
}

/** The module of one station. */
export interface StationModule {
  /** Map buildings that the station draws itself. The horizon leaves them out too. */
  readonly shells?:readonly string[]
  /** Shader code that keeps the sea out of the station. */
  sea?(stations:readonly Station[]):string
  open(site:Site):Promise<StationRoom>
}

type Named='station'|'group'|'walk'|'update'|'dispose'
/** Fills in what a simple station has no answer for. */
export function stationRoom(room:Pick<StationRoom,Named>&Partial<Omit<StationRoom,Named>>):StationRoom{
  return {...room,
    openings:room.openings??[],points:room.points??[],street:room.street??{},
    crossing:room.crossing??(()=>undefined),
    streetSight:room.streetSight??(()=>false),skylit:room.skylit??(()=>false),
    residency:room.residency??(()=>{}),
  }
}

/** The changes of all rooms as one. Rooms may still open after the city has asked for this. */
export function joinStreets(rooms:()=>readonly StationRoom[]):Required<Pick<StreetFit,'cut'|'fitTile'>>{
  return {
    cut:(x,z,size,fitted)=>rooms().map(room=>room.street.cut?.(x,z,size,fitted)??'').join(''),
    async fitTile(tile){
      for(const {street} of rooms())if(street.fitTile)tile=await street.fitTile(tile)
      return tile
    },
  }
}
