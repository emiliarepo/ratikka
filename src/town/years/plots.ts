import {DataTexture,FloatType,NearestFilter,RGBAFormat,RGFormat} from 'three'
import {finite} from '../../core/rc.js'
import type {Tile} from '../ground/spatial.js'
import {GONE,LAST,SIDE,SIZE,TILES,houses,middle,nothing,now,plots,running,slotOf} from '../../render/standing.js'
import {yearOf,yearsFor,type Site} from './when.js'

/** The most houses of one tile, and the numbers above them for trees in the open: those that grow where a street was, and those that somebody planted there. */
const MOST=255
export const STREET=255,PLANTED=LAST+1
/** Between these years a street goes back to land, and its avenues are not yet planted. A rule, as no map says it. */
const LAND=[1752,1808],AVENUES=[1872,1896]
/** Metres before its walls in which signs, lamps, steps, drainpipes and eaves belong to a house. */
const BEFORE=2.6
/** So many times as long as a house takes, the wood takes to come back to its plot. */
const WOODS=1.6
type Town=Pick<Tile,'i'|'k'|'x'|'z'|'key'|'buildings'>
export interface House {slot:number;number:number;year:number;base:number;top:number;storey:number;levels:number;own:number;x:number;z:number;ring:Ring}
type Ring=readonly (readonly [number,number])[]

const smooth=(t:number)=>{const k=Math.max(0,Math.min(1,t));return k*k*(3-2*k)}
/** What stands of a house when `done` of the work is done: the plinth first, then a storey at a time, and the roof last. */
export function cutOf({base,storey,levels,top}:Pick<House,'base'|'storey'|'levels'|'top'>,done:number){
  if(done<=0)return GONE
  if(done>=1)return top+30
  const steps=levels+1,at=done*steps,whole=Math.floor(at),part=smooth((at-whole)*1.35)
  return whole>=levels?base+levels*storey+part*Math.max(0,top-base-levels*storey):base-1+(whole+part)*storey+(whole+part)/levels
}

/** Every house around, on which metre it stands, and what of it there is in a year. */
export class Plots {
  private readonly table=new Float32Array(TILES*TILES*(MOST+1)*4)
  private readonly ground=new Uint8Array(SIDE*SIDE*2)
  private readonly rows=new DataTexture(this.table,MOST+1,TILES*TILES,RGBAFormat,FloatType)
  private readonly map=new DataTexture(this.ground,SIDE,SIDE,RGFormat)
  readonly known=new Map<string,House[]>()
  /** The houses that go up or come down in the year that is shown. */
  readonly busy:{house:House;cut:number;done:number}[]=[]
  constructor(){
    for(const map of [this.rows,this.map]){
      map.minFilter=map.magFilter=NearestFilter
      map.needsUpdate=true
    }
  }
  /** Take in the tiles around and forget the others. True if something changed. */
  hold(tiles:ReadonlyMap<string,Town>,x:number,z:number){
    middle.value.set(Math.floor(x),Math.floor(z))
    let changed=false
    for(const key of this.known.keys())if(!tiles.has(key)){this.known.delete(key);changed=true}
    const fresh=[...tiles.values()].filter(tile=>!this.known.has(tile.key))
    if(!fresh.length)return changed
    const sites=(tile:Town):Site[]=>tile.buildings.map(b=>{
      const ring:Ring=b.rings[0]?.[0] as Ring|undefined??[],n=Math.max(1,ring.length),{base,top}=b as unknown as {base:number;top:number}
      let area=0,u=0,v=0
      for(let i=0;i<ring.length;i++){
        const [a,c]=ring[i],[d,e]=ring[(i+1)%ring.length]
        area+=a*e-d*c;u+=a/n;v+=c/n
      }
      return {x:u,z:v,size:Math.abs(area)/2*(top-base),year:yearOf(b)}
    })
    const all=new Map([...tiles.values()].map(tile=>[tile.key,sites(tile)])),around=[...all.values()].flat()
    for(const tile of fresh){
      const slot=slotOf(tile.i,tile.k),years=yearsFor(all.get(tile.key)!,around)
      this.known.set(tile.key,tile.buildings.slice(0,PLANTED-1).map((b,n)=>{
        const {base,top,floors,seed}=b as unknown as {base:number;top:number;floors?:number|null;seed:number},{x,z}=all.get(tile.key)![n]
        const levels=Math.max(1,finite(floors)&&floors>0?Math.min(floors,Math.ceil((top-base)/2.6)):Math.round((top-base)/3.4))
        return {slot,number:n+1,year:years[n],base,top,levels,storey:Math.min(4.6,(top-base)/levels),own:(seed%997)/997,x,z,ring:b.rings[0]?.[0] as Ring|undefined??[]}
      }))
      this.draw(tile,slot)
    }
    this.map.needsUpdate=true
    return true
  }
  /** A tree of its own number stands here, if this is no plot of a house. */
  sow(x:number,z:number,number:number){
    const i=Math.floor(x),k=Math.floor(z),at=(((k%SIDE)+SIDE)%SIDE*SIDE+((i%SIDE)+SIDE)%SIDE)*2
    if(this.ground[at])return
    this.ground[at]=number
    this.ground[at+1]=slotOf(Math.floor(x/SIZE),Math.floor(z/SIZE))
    this.map.needsUpdate=true
  }
  /** Writes each house onto the metres below it, and then onto the free ones just before its walls. */
  private draw(tile:Town,slot:number){
    const near=Math.ceil(BEFORE),put=(x:number,z:number,n:number,over:boolean)=>{
      const at=(((z%SIDE)+SIDE)%SIDE*SIDE+((x%SIDE)+SIDE)%SIDE)*2
      if(over||!this.ground[at]){this.ground[at]=n;this.ground[at+1]=slot}
    }
    for(let z=tile.z;z<tile.z+SIZE;z++)for(let x=tile.x;x<tile.x+SIZE;x++){const at=(((z%SIDE)+SIDE)%SIDE*SIDE+((x%SIDE)+SIDE)%SIDE)*2;if(this.ground[at+1]===slot)this.ground[at]=0}
    const cells=tile.buildings.slice(0,PLANTED-1).map(b=>{
      const out:[number,number][]=[]
      for(const polygon of b.rings as unknown as Ring[][]){
        let x0=Infinity,z0=Infinity,x1=-Infinity,z1=-Infinity
        for(const [x,z] of polygon[0]??[]){x0=Math.min(x0,x);x1=Math.max(x1,x);z0=Math.min(z0,z);z1=Math.max(z1,z)}
        for(let z=Math.floor(z0);z<=z1;z++){
          const cross:number[]=[]
          for(const ring of polygon)for(let i=0;i<ring.length;i++){
            const [a,b]=ring[i],[c,d]=ring[(i+1)%ring.length]
            if(b>z+.5!==d>z+.5)cross.push(a+(z+.5-b)*(c-a)/(d-b))
          }
          cross.sort((a,b)=>a-b)
          for(let i=0;i+1<cross.length;i+=2)for(let x=Math.ceil(cross[i]-.5);x<cross[i+1]-.5;x++)out.push([x,z])
        }
      }
      return out
    })
    cells.forEach((own,n)=>{for(const [x,z] of own)put(x,z,n+1,true)})
    const at=(x:number,z:number)=>(((z%SIDE)+SIDE)%SIDE*SIDE+((x%SIDE)+SIDE)%SIDE)*2
    // Only the metres along the edge of a plot have free ones beside them.
    const edge=(x:number,z:number,n:number)=>[at(x+1,z),at(x-1,z),at(x,z+1),at(x,z-1)].some(k=>this.ground[k]!==n)
    cells.forEach((own,n)=>{for(const [x,z] of own.filter(([x,z])=>edge(x,z,n+1)))for(let dz=-near;dz<=near;dz++)for(let dx=-near;dx<=near;dx++)if(dx*dx+dz*dz<=(BEFORE+.5)**2)put(x+dx,z+dz,n+1,false)})
  }
  /** Shows a year. A house takes `years` to go up and stands whole in the year that is known for it. */
  show(year:number,years:number){
    const {busy}=this
    busy.length=0
    now.value=year
    for(const tile of this.known.values())for(const h of tile){
      const at=(h.slot*(MOST+1)+h.number)*4,takes=years*(.7+.09*Math.min(h.levels,8)),done=1-(h.year+h.own-year)/takes,part=done<=0?0:done>=1?1:done
      this.table[at]=cutOf(h,part)
      this.table[at+1]=h.storey
      this.table[at+2]=smooth((h.year+h.own-takes-year)/(years*WOODS)-.15)
      this.table[at+3]=part
      if(part>0&&part<1)busy.push({house:h,cut:this.table[at],done:part})
    }
    // Every tile has the same two rows for its trees in the open.
    for(let slot=0;slot<TILES*TILES;slot++)for(const [number,share] of [[STREET,smooth((LAND[1]-year)/(LAND[1]-LAND[0]))],[PLANTED,smooth((year-AVENUES[0])/(AVENUES[1]-AVENUES[0]))]]){
      const at=(slot*(MOST+1)+number)*4
      this.table[at]=1e4;this.table[at+1]=3;this.table[at+2]=share;this.table[at+3]=1
    }
    this.rows.needsUpdate=true
    return busy.length
  }
  begin(){houses.value=this.rows;plots.value=this.map;running.value=1}
  end(){
    houses.value=nothing.houses;plots.value=nothing.plots;running.value=0
    this.rows.dispose();this.map.dispose()
  }
}
