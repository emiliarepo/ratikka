import {FarGround,readFarIndex,readLand,squareFile,squaresOf} from '../town/ground/far-ground.js'
import {readHouses} from '../town/far/houses.js'
import {SkylineSquares,inflate} from '../town/ground/skyline-squares.js'

/** The ground, houses and trees far away, which load around the player. `stored` returns the bytes of a city file as they are stored.
 * A tool that asks about the whole region at once needs more than the usual squares `across`. */
export function farView(meta:{bounds:readonly number[];extras?:readonly string[]},index:unknown,stored:(name:string)=>Promise<ArrayBuffer>,across?:number){
  const {step,raised,relief}=readFarIndex(index),{extras=[]}=meta,[x0,z0,x1,z1]=meta.bounds
  const land=new FarGround([x0,z0,x1,z1],step,squaresOf(extras,'land'),
    async id=>readLand(JSON.parse(new TextDecoder().decode(await inflate(await stored(squareFile('land',id)))))),across,relief)
  // Older cities have no list of all houses. Their horizon keeps its invented blocks.
  const houses=extras.includes('houses.rc')?async()=>readHouses(await inflate(await stored('houses.rc'))):undefined
  return {raised,land,houses,squares:new SkylineSquares(squaresOf(extras,'skyline'),id=>stored(squareFile('skyline',id)))}
}
