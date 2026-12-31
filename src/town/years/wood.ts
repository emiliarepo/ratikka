import type {Group} from 'three'
import type {createFlora,Plant} from '../flora/index.js'
import type {Tile} from '../ground/spatial.js'
import {SIZE} from '../../render/standing.js'
import {STREET,PLANTED,type Plots} from './plots.js'

/** Metres between two trees of a close wood. */
const APART=6.5
/** Metres around the camera within which there is a wood, and within which its trees have wood and leaves of their own. */
const FAR=620,NEAR=250
/** Metres to a cell of the map that keeps the tracks free. */
const CELL=3
/** Trees that somebody planted. Those of the rocks and parks can be as old as they like. */
const PLANTED_KINDS=/linden|maple|street|cherry|oak|flower/

interface Route {length:number;pose(s:number):{x:number;z:number}}
interface Land {surface(x:number,z:number):{y:number|null;kind?:string;missing?:boolean};meta:{sea?:number}}
type Flora=Pick<ReturnType<typeof createFlora>,'makeTile'>
type Town=Pick<Tile,'key'|'x'|'z'|'plants'>

const chance=(x:number,z:number,n:number)=>{
  let h=Math.imul(x|0,374761393)^Math.imul(z|0,668265263)^Math.imul(n,2246822519)
  h=Math.imul(h^h>>>13,1274126177)
  return ((h^h>>>16)>>>0)/4294967296
}
/** Slow waves over the land, from 0 to 1, that part a wood from its glades. */
const patch=(x:number,z:number)=>.5+.28*Math.sin(x*.021+Math.sin(z*.017)*1.7)+.22*Math.sin(z*.034-x*.013+1.3)
/** What grows here without a city, by a rule from the height above the sea and the slope. Nothing on some of the bare rock. */
export function treeAt(above:number,slope:number,damp:number,luck:number){
  if(above<.7)return
  if(slope>.24||above>14&&damp<.42)return luck<.42?'pine':undefined
  if(above<3.2)return luck<.4?'birch':luck<.5?'willow':undefined
  if(damp<.34)return luck<.1?'birch':undefined
  return luck<.36?'pine':luck<.62?'spruce':luck<.86?'birch':luck<.9?'rowan':undefined
}

/** The wood that stood here by rule, tile by tile. Its trees grow where the map of plots says that a house or a street has gone. */
export class Wild {
  private readonly free=new Set<number>()
  private readonly woods=new Map<string,{plants:Plant[];far?:Group;near?:Group}>()
  constructor(private readonly root:Group,private readonly flora:Flora,private readonly land:Land,routes:Readonly<Record<string,Route>>,private readonly plots:Plots,x:number,z:number){
    for(const [key,route] of Object.entries(routes))if(/^\d/.test(key))for(let s=0;s<route.length;s+=CELL*.7){
      const p=route.pose(s)
      if(Math.abs(p.x-x)>2000||Math.abs(p.z-z)>2000)s+=40
      else for(let i=-1;i<=1;i++)for(let k=-1;k<=1;k++)this.free.add(this.cell(p.x+i*CELL,p.z+k*CELL))
    }
  }
  private cell(x:number,z:number){return (Math.floor(x/CELL)+40000)*100000+Math.floor(z/CELL)+40000}
  private sow(tile:Town):Plant[]{
    const {land,plots}=this,out:Plant[]=[],sea=land.meta.sea??0,taken=new Set<number>(),at=(x:number,z:number)=>Math.floor(x/5)*100000+Math.floor(z/5)
    for(const plant of tile.plants){
      taken.add(at(plant[0],plant[2]))
      if(PLANTED_KINDS.test(plant[4]))plots.sow(plant[0],plant[2],PLANTED)
    }
    for(let k=0;k*APART<SIZE;k++)for(let i=0;i*APART<SIZE;i++){
      const u=tile.x+i*APART,v=tile.z+k*APART,x=u+chance(u,v,1)*APART*.9,z=v+chance(u,v,2)*APART*.9
      if(this.free.has(this.cell(x,z))||taken.has(at(x,z)))continue
      const here=land.surface(x,z)
      if(here.missing||here.kind==='water'||!(Number(here.y)>sea+.7))continue
      const y=Number(here.y),slope=Math.hypot(Number(land.surface(x+3,z).y)-y,Number(land.surface(x,z+3).y)-y)/3,damp=patch(x,z),kind=treeAt(y-sea,slope,damp,chance(u,v,3))
      if(!kind)continue
      const size=chance(u,v,4),height=(kind==='pine'?slope>.24?6:11:kind==='spruce'?10:kind==='birch'?9:5)*(.6+.75*size)
      plots.sow(x,z,STREET)
      out.push([x,y-.08,z,height,kind,Math.floor(chance(u,v,5)*2**30)])
    }
    return out
  }
  /** One step of the work: sow a tile, or make its trees. True as long as there is more to do. */
  step(tiles:ReadonlyMap<string,Town>,x:number,z:number){
    let best:Town|undefined,least=FAR
    const off=(tile:Town)=>Math.hypot(Math.max(tile.x-x,0,x-tile.x-SIZE),Math.max(tile.z-z,0,z-tile.z-SIZE))
    for(const [key,row] of this.woods)if(!tiles.has(key)){
      for(const part of [row.far,row.near])if(part)this.drop(part)
      this.woods.delete(key)
    }
    for(const tile of tiles.values()){
      const d=off(tile),row=this.woods.get(tile.key)
      if(d<least&&(!row||d<NEAR&&!row.near&&row.plants.length)){best=tile;least=d}
    }
    if(!best)return false
    let row=this.woods.get(best.key)
    if(!row){
      this.woods.set(best.key,row={plants:this.sow(best)})
      if(row.plants.length)this.root.add(row.far=this.flora.makeTile(row.plants,2,true))
    }else this.root.add(row.near=this.flora.makeTile(row.plants,0,true))
    return true
  }
  private drop(part:Group){this.root.remove(part);(part.userData as {dispose?():void}).dispose?.()}
  end(){
    for(const {far,near} of this.woods.values())for(const part of [far,near])if(part)this.drop(part)
    this.woods.clear()
  }
}
