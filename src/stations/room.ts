import type {Tile} from '../town/ground/spatial.js'

/** Shader code that opens the ground for one tile, or for all of it when no tile is given. */
export type GroundCut=(x?:number,z?:number,size?:number,fitted?:boolean)=>string

/** What the stations change in the streets around them. It is known before the city is built. */
export interface StreetFit {
  /** Leaves out the ground over stairs and shafts. */
  cut?:GroundCut
  /** Runs in the ground shader beside the player only. */
  near?:(x:number,z:number,size:number)=>string
  /** Map buildings that a station draws itself. */
  shells?:readonly string[]
  fitTile?:(tile:Tile)=>Promise<Tile>
  /** Replaces the packed file of a tile. */
  tileBytes?:(key:string)=>ArrayBuffer|undefined
}
