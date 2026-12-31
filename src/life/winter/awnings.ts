import {BufferGeometry,Float32BufferAttribute,Matrix4} from 'three'
import {HEAD} from '../../town/buildings/shopfronts/fitout.js'
import {awningOf,AWNING,shopsOf} from '../../town/buildings/shopfronts/model.js'
import {ageOf} from '../../town/buildings/residential/sashes.js'
import {buildsOf} from '../../town/buildings/shopfronts/looks.js'
import {modelled} from '../../render/models.js'
import type {Tile} from '../../town/ground/spatial.js'
import {furled} from '../../town/buildings/shopfronts/cloth.js'
import type {Loose} from '../../render/loose.js'

/** An awning over the window of a shop: the middle of its front bar, which way the street is, and how wide it is, in metres. */
export interface Awning extends Loose {y:number;away:{x:number;z:number};width:number}
/** The most snow that stays on the slope of the cloth, and how far the cloth hangs through in its middle, in metres. */
const HOLDS=.075,SAG=.05
/** Rows of cloth from the bar in front up to the wall. */
const ROWS=5
const known=new WeakMap<Tile,readonly Awning[]>()

/** Every awning of a tile. `fronts` are the shops of the city, as `fronts.json` lists them. */
export function awnings(fronts:unknown,tile:Tile):readonly Awning[]{
  // Nothing lies on one that is rolled up.
  if(furled.value>.5)return []
  let own=known.get(tile)
  if(own)return own
  const found:Awning[]=[]
  for(const b of tile.buildings??[]){
    const age=typeof b.kind==='string'?ageOf(b.kind,typeof b.year==='number'?b.year:null):undefined
    for(const {wall:[ax,az,bx,bz],shops} of shopsOf(fronts,tile,b)){
      const run=Math.hypot(bx-ax,bz-az),dx=(bx-ax)/run,dz=(bz-az)/run,builds=buildsOf(shops,age)
      for(const [i,shop] of shops.entries())if(awningOf(shops,shop,true)){
        // The model of a shop front has a cloth of its own, and that hangs lower.
        const {x:along,y,width}=shop,model=modelled()&&!shop.store&&width>1.5,wall=model?builds[i].sign==='board'?.27:.11:.12,out=model?wall+1:AWNING.out,low=model?HEAD-.42:AWNING.high,rise=model?.42:.25
        const at=(u:number,d:number)=>[ax+dx*u-dz*d,az+dz*u+dx*d] as const,[x,z]=at(along,out)
        found.push({x,y:y+low,z,away:{x:-dz,z:dx},width,most:HOLDS,sources(){
          const points:number[]=[],index:number[]=[]
          for(let row=0;row<=ROWS;row++){
            const t=row/ROWS
            for(const side of [-.5,.5]){
              const [u,v]=at(along+side*width,out+(wall-out)*t)
              points.push(u-x,rise*t-(model?SAG*Math.sin(Math.PI*t):0),v-z)
            }
            if(row){const k=row*2-2;index.push(k,k+1,k+3,k,k+3,k+2)}
          }
          const geometry=new BufferGeometry()
          geometry.setAttribute('position',new Float32BufferAttribute(points,3))
          geometry.setIndex(index)
          return [{geometry,matrix:new Matrix4().makeTranslation(x,y+low,z)}]
        }})
      }
    }
  }
  known.set(tile,own=found)
  return own
}
