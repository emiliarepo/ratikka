import type {Work} from '../core/works.js'
import type {Group,Plane,Scene} from 'three'
import type {MetroData} from '../travel/metro/data.js'
import type {MappedStationWalk} from '../travel/metro/journey.js'
import type {Ground,Tile} from '../town/ground/spatial.js'
import type {WalkPose} from './parts/access/walk-surface.js'
import type {MetroReleaseFiles,RegionalTerrain} from './metro/admission/release.js'
import type {StreetMapApproach,StreetPortals,StreetThreshold} from './parts/access/street-portal.js'
import type {Obstacle,Point,Station} from './parts/platforms/frame.js'
import type {StationParts} from '../town/landmarks/station-parts.js'

/** Shader code that opens the ground for one tile, or for all of it when no tile is given. */
export type GroundCut=(x?:number,z?:number,size?:number,fitted?:boolean)=>string

/** What a station changes in the streets around it. */
export interface StreetFit {
  /** Leaves out the ground over stairs and shafts. */
  cut?:GroundCut
  /** Runs in the ground shader beside the player only. */
  near?:(x:number,z:number,size:number)=>string
  fitTile?:(tile:Tile)=>Promise<Tile>
  /** Replaces the packed file of a tile. */
  tileBytes?:(key:string)=>ArrayBuffer|undefined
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
  /** The real lines of those doors, where its drawn walls stand in the street. */
  readonly thresholds:readonly StreetThreshold[]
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

/** The trunk line when its street doors are fitted, before the city is built. */
export interface Trunk {
  readonly portals:StreetPortals
  readonly metro:MetroData
  readonly scene:Scene
  readonly quality:'light'|'high'
  readonly files:MetroReleaseFiles
  readonly terrain?:RegionalTerrain
}

/** What a trunk station adds to its street doors, such as a hall that they share. */
export interface StationHall {
  /** Doors to the street that are not on the list of Metro entrances. */
  streetDoors?:readonly {x:number;z:number}[]
  readonly station:string
  readonly group?:Group
  /** The centre and reach of a polished hall floor, in world metres. */
  readonly mirror?:{centre:Readonly<Point>;radius:number;tiles:readonly [number,number]}
  /** Where people walk between the doors and the platform. */
  readonly walk?:Pick<MappedStationWalk,'contact'|'contains'>
  /** Holes that the hall needs in the ceiling of the platform. */
  readonly openings?:readonly Plane[][]
  readonly sea?:string
  readonly street?:StreetFit
  /** Adds to the landmarks once the city stands. */
  mount?(landmarks:Group,replaced:ReadonlySet<string>):void
  /** Follows the tiles that are loaded. */
  resident?(tiles:ReadonlyMap<string,Tile>):void
  update?(clock:number):void
}

/** What a station finds when the city around it is built. */
export interface Surroundings {
  readonly metro:MetroData
  readonly ground:Ground
  readonly quality:'light'|'high'
  readonly parts:StationParts
}

/** The part of a station that stands in the city itself. */
export interface StationScenery {
  readonly station:string
  /** What stands above the ground. */
  readonly group?:Group
  /** What lies below it. */
  readonly room?:Group
  /** A deck that people cross. */
  readonly bridge?:Group
  readonly obstacles?:readonly Obstacle[]
  /** Where nobody waits, although one can walk there. */
  readonly crowdObstacles?:readonly Obstacle[]
  readonly near?:StreetFit['near']
  /** Builds onto a new tile, and names the map buildings that this replaces. */
  readonly furnish?:(tile:Tile)=>{group:Group;replaced:ReadonlySet<string>}|undefined
  /** Whether the station roofs a place over, so that no grass, weed or hedge finds any light there. */
  readonly roofs?:(x:number,z:number)=>boolean
  /** The plants of a tile that may stay. */
  readonly plants?:(tile:Pick<Tile,'key'|'plants'>)=>Tile['plants']
  readonly update?:(eye:Eye,time:number)=>void
  dispose?():void
}

/** The module of one station. */
export interface StationModule {
  /** Map buildings that the station draws itself. The horizon leaves them out too. */
  readonly shells?:readonly string[]
  /** Shader code that keeps the sea out of the station. */
  sea?(stations:readonly Station[]):string
  scenery?(city:Surroundings):StationScenery|undefined|Work<StationScenery|undefined>
  hall?(trunk:Trunk):StationHall|undefined|Promise<StationHall|undefined>
  /** A station whose doors are not part of the trunk opens its whole room. */
  open?(site:Site):Promise<StationRoom>
}

type Named='station'|'group'|'walk'|'update'|'dispose'
/** Fills in what a simple station has no answer for. */
export function stationRoom(room:Pick<StationRoom,Named>&Partial<Omit<StationRoom,Named>>):StationRoom{
  return {...room,
    openings:room.openings??[],points:room.points??[],thresholds:room.thresholds??[],street:room.street??{},
    crossing:room.crossing??(()=>undefined),
    streetSight:room.streetSight??(()=>false),skylit:room.skylit??(()=>false),
    residency:room.residency??(()=>{}),
  }
}

/** The changes of all stations as one. A station may still open after the city has asked for this. */
export function joinStreets(streets:()=>readonly StreetFit[]):Required<StreetFit>{
  return {
    cut:(x,z,size,fitted)=>streets().map(street=>street.cut?.(x,z,size,fitted)??'').join(''),
    near:(x,z,size)=>streets().map(street=>street.near?.(x,z,size)??'').join(''),
    async fitTile(tile){
      for(const street of streets())if(street.fitTile)tile=await street.fitTile(tile)
      return tile
    },
    tileBytes(key){
      for(const street of streets()){
        const bytes=street.tileBytes?.(key)
        if(bytes)return bytes
      }
    },
  }
}

export function* buildScenery(builders:readonly NonNullable<StationModule['scenery']>[],city:Surroundings):Work<StationScenery[]>{
  const scenery:StationScenery[]=[]
  for(const build of builders){
    yield
    const model=build(city)
    const station=model&&'next' in model?yield* model:model
    if(station)scenery.push(station)
  }
  return scenery
}
