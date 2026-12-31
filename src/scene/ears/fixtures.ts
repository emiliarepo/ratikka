import {complete,type Work} from '../../core/works.js'
import {trades} from '../../render/shop-hours.js'
import {looksOf} from '../../town/buildings/shopfronts/looks.js'
import {eatery,shopDoor,shopsOf} from '../../town/buildings/shopfronts/model.js'
import {SIZE,cellKey,type Tile} from '../../town/ground/spatial.js'
import type {Spot} from './survey.js'

/** Something beside a street that is drawn there: the foot of a rain pipe, a drain in the road, the sign of a shop, or a pole. */
export interface Fixture extends Spot {kind:'pipe'|'drain'|'sign'|'pole';/** Its flag is out. */flies?:boolean}
/** What a tile has in its houses, as they are drawn. */
interface Drawn {tile:Pick<Tile,'x'|'z'|'props'>;props?:{visible:boolean;userData:{pipes?:readonly (readonly [number,number])[];blades?:readonly (readonly number[])[]}}|null}
/** Metres around the ears that are looked through. */
const REACH=30
/** Finds what hangs on the houses beside the ears, and what lies before them. */
export function createFixtures(tiles:()=>Iterable<Drawn>,flags:()=>readonly Spot[],height:(x:number,z:number)=>number){
  const list:Fixture[]=[],drains=new WeakMap<object,readonly Fixture[]>()
  return ({x,z}:Spot):readonly Fixture[]=>{
    list.length=0
    for(const {tile,props} of tiles()){
      if(x<tile.x-REACH||z<tile.z-REACH||x>tile.x+SIZE+REACH||z>tile.z+SIZE+REACH)continue
      let grates=drains.get(tile)
      if(!grates)drains.set(tile,grates=(tile.props??[]).flatMap(([name,x,y,z])=>name==='gully'?[{kind:'drain' as const,x,y,z}]:[]))
      for(const one of grates)if(Math.hypot(one.x-x,one.z-z)<REACH)list.push(one)
      if(!props?.visible)continue
      const {pipes=[],blades=[]}=props.userData
      for(const [px,pz] of pipes)if(Math.hypot(px-x,pz-z)<REACH)list.push({kind:'pipe',x:px,y:height(px,pz)+.1,z:pz})
      for(const [bx,by,bz] of blades)if(Math.hypot(bx-x,bz-z)<REACH)list.push({kind:'sign',x:bx,y:by,z:bz})
    }
    for(const {x,y,z} of flags())list.push({kind:'pole',x,y:y+1.4,z,flies:true})
    return list
  }
}

/** What one hears behind a door while it is open. */
export const rooms=['stairs','shop','pub'] as const
export type RoomBehind=typeof rooms[number]
export interface StreetDoor extends Spot {room:RoomBehind;/** The plan by which the shop shuts. */plan?:number}
/** Knows the street doors of a tile, a house at a time. */
export function createDoors(tiles:ReadonlyMap<string,Tile>,fronts:unknown){
  const known=new WeakMap<Tile,StreetDoor[]>(),jobs=new WeakMap<Tile,Work>()
  function* find(tile:Tile,out:StreetDoor[]):Work{
    for(const b of tile.buildings){
      yield
      for(const {wall:[x0,z0,x1,z1],shops,doors} of shopsOf(fronts,tile,b)){
        const run=Math.hypot(x1-x0,z1-z0),dx=(x1-x0)/run,dz=(z1-z0)/run
        const add=(along:number,y:number,room:RoomBehind,plan?:number)=>out.push({x:x0+dx*along-dz*.4,y:y+1.1,z:z0+dz*along+dx*.4,room,plan})
        for(const {x,y} of doors)add(x,y,'stairs')
        const looks=looksOf(shops)
        for(const [i,shop] of shops.entries())if(shop.store!=='display')
          add(shopDoor({doors},shop)?.x??shop.x,shop.y,eatery(shop.kind)?'pub':'shop',looks[i].plan)
      }
    }
  }
  return {
    /** Those between `from` and `to` metres away that somebody can go through at this hour. */
    near({x,z}:Spot,hour:number,from:number,to:number):StreetDoor[]{
      const tile=tiles.get(cellKey(x,z))
      if(!tile)return []
      let list=known.get(tile)
      if(!list){
        known.set(tile,list=[])
        jobs.set(tile,find(tile,list))
      }
      return list.filter(({x:a,z:b,plan})=>{
        const d=Math.hypot(a-x,b-z)
        return d>=from&&d<=to&&(plan===undefined||trades(plan,hour))
      })
    },
    /** One house more, until all are known. */
    pass({x,z}:Spot){
      const tile=tiles.get(cellKey(x,z)),work=tile&&jobs.get(tile)
      if(tile&&work?.next().done)jobs.delete(tile)
    },
    /** All of it at once, for a check. */
    finish({x,z}:Spot){const tile=tiles.get(cellKey(x,z)),work=tile&&jobs.get(tile);if(tile&&work){complete(work);jobs.delete(tile)}},
  }
}
