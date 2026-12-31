import type {Object3D} from 'three'
import type {Drum} from '../../audio/index.js'
import type {Work} from '../../core/works.js'
import {initialLevel} from '../../render/levels.js'
import {rutSpan} from '../../render/ruts.js'
import {furled} from '../../town/buildings/shopfronts/cloth.js'
import {awningOf,AWNING,shopsOf} from '../../town/buildings/shopfronts/model.js'
import {streetsOf} from '../../town/streets/roads/record.js'
import {shelters} from '../../town/ground/shelter.js'
import {SIZE,cellKey,type Tile} from '../../town/ground/spatial.js'
import {createDrawn} from './drawn.js'
import type {Spot} from './survey.js'

/** Metres that the ears may go, or climb, before the search begins again, and the milliseconds it gets in a frame. */
const AGAIN=24,CLIMB=2.5,SLICE=.2
type Corners=readonly [x:number,z:number,x:number,z:number,x:number,z:number]
interface Roof {corners:Corners;y:number;drum:Drum}
interface Crown {x:number;z:number;radius:number;share:number}
interface Town {
  tiles:ReadonlyMap<string,Tile>
  stops:Parameters<typeof shelters>[2]
  /** The shops of the city, as `fronts.json` lists them. */
  fronts:unknown
  /** Stations, whose roofs nobody has a list of. */
  stations?:()=>Iterable<Object3D>
}

const left=([ax,az,bx,bz]:readonly [number,number,number,number],{x,z}:Spot)=>(bx-ax)*(z-az)-(bz-az)*(x-ax)>=0
export function under([ax,az,bx,bz,cx,cz]:Corners,p:Spot){
  const a=left([ax,az,bx,bz],p)
  return a===left([bx,bz,cx,cz],p)&&a===left([cx,cz,ax,az],p)
}

/** Knows what keeps the rain off the ears: the floors, bridges and stops that also keep the ground dry, trees, and the
 * cloth over shop windows, and the roofs of stations. It looks around in small steps while somebody walks. A phone does so only while it rains. */
export function createOverhead({tiles,stops,fronts,stations=()=>[]}:Town){
  const drawn=createDrawn(stations)
  const cloths=new WeakMap<Tile,readonly Roof[]>(),found={share:0,drum:'stone' as Drum}
  let roofs:Roof[]=[],crowns:Crown[]=[],from:Spot={x:Infinity,y:0,z:0},loaded=0,work:Work|undefined
  function* awnings(tile:Tile):Work<readonly Roof[]>{
    const known=cloths.get(tile)
    if(known)return known
    const list:Roof[]=[]
    for(const b of tile.buildings){
      yield
      for(const {wall:[x0,z0,x1,z1],shops} of shopsOf(fronts,tile,b)){
        const run=Math.hypot(x1-x0,z1-z0),dx=(x1-x0)/run,dz=(z1-z0)/run
        const at=(along:number,out:number)=>[x0+dx*along-dz*out,z0+dz*along+dx*out] as const
        for(const shop of shops)if(awningOf(shops,shop,!initialLevel.compact)){
          const a=shop.x-shop.width/2,b=shop.x+shop.width/2,y=shop.y+AWNING.high
          list.push({corners:[...at(a,0),...at(b,0),...at(b,AWNING.out)],y,drum:'cloth'},{corners:[...at(a,0),...at(b,AWNING.out),...at(a,AWNING.out)],y,drum:'cloth'})
        }
      }
    }
    cloths.set(tile,list)
    return list
  }
  function* look(eye:Spot):Work{
    const {x,z}=eye
    const near:Tile[]=[],next:Roof[]=[],trees:Crown[]=[],reach=rutSpan/2
    for(let i=Math.floor((x-reach)/SIZE);i<=Math.floor((x+reach)/SIZE);i++)for(let k=Math.floor((z-reach)/SIZE);k<=Math.floor((z+reach)/SIZE);k++){
      const tile=tiles.get(cellKey(i*SIZE,k*SIZE))
      if(tile)near.push(tile)
    }
    yield* shelters(near,tile=>streetsOf(tile.streets),stops,x-reach,z-reach,{
      round(x,z,radius,share){trees.push({x,z,radius,share})},
      roof(corners,y,glass){next.push({corners,y,drum:glass?'glass':'stone'})}
    })
    if(furled.value<.5)for(const tile of near)for(const roof of yield* awnings(tile))if(Math.hypot(roof.corners[0]-x,roof.corners[1]-z)<reach)next.push(roof)
    roofs=next
    crowns=trees
    yield* drawn.look(eye)
  }
  return {
    /** How high stone hangs over a place near the last look, or no height. */
    stone(x:number,z:number,above:number){
      for(const {corners,y,drum} of roofs)if(drum==='stone'&&y>above&&y<above+22&&under(corners,{x,y,z}))return y
      return drawn.at(x,z)
    },
    /** How much of the rain something keeps off the ears, and what the rain drums on there. `leafy` as in `Survey`. */
    over(eye:Spot,leafy:number):Readonly<typeof found>{
      if(!work&&(Math.hypot(eye.x-from.x,eye.z-from.z)>AGAIN||Math.abs(eye.y-from.y)>CLIMB||tiles.size!==loaded)){
        from={...eye}
        loaded=tiles.size
        work=look(from)
      }
      const until=performance.now()+SLICE
      while(work){
        if(work.next().done)work=undefined
        if(performance.now()>=until)break
      }
      found.share=0
      for(const {x,z,radius,share} of crowns){
        const here=share*leafy*Math.min(1,2*(1-Math.hypot(eye.x-x,eye.z-z)/radius))
        if(here>found.share){found.share=here;found.drum='leaves'}
      }
      for(const {corners,y,drum} of roofs)if(y>eye.y-.3&&y<eye.y+22&&under(corners,eye)){
        found.share=1
        found.drum=drum
        return found
      }
      const {share,thick,clear}=drawn.over(eye)
      if(share>found.share){found.share=share;found.drum=thick?'stone':clear?'glass':'metal'}
      return found
    },
  }
}
