// The triangles of one tile, made with the code of the game.
import {list,numbers,record} from '../waychecks/paths.mjs'
import {triangles,type World} from '../world/ground.mjs'
import {buildingKit} from '../../web/town/buildings/index.js'
import {createQuays} from '../../web/town/water/quays/index.js'
import {eastShells} from '../../web/stations/metro/admission/masks.js'
import {cellKey,type Tile} from '../../web/town/ground/spatial.js'
import {Kind,LATTICE} from './gpu.mjs'

export const BLOCK=24,BLOCKS=8
/** Triangles in blocks of 24 m, row by row, then those that reach far out of theirs. `starts` counts corners. */
export interface Solid {data:ArrayBuffer;starts:Uint32Array}
/** How far a triangle may stick out of its block. */
export const OUT=4
// Half the width of what stands on a street. Bollards belong in the way.
const THINGS:Record<string,readonly [along:number,across:number,high:number]>={light:[.08,.08,4],signal:[.07,.07,3],bin:[.2,.2,.9],
  seat:[.3,.9,.8],rack:[.35,.8,.8],parked_car:[2.1,.86,1.4]}
const LOW=new Set(['bush','grass','flower'])

/** Collects triangles and sorts them into blocks. */
export class Soup{
  private p=new Float64Array(9*4096)
  private kinds:[kind:number,end:number][]=[]
  private n=0
  add(corners:ArrayLike<number>,kind:number){
    while(this.n+corners.length>this.p.length){
      const wider=new Float64Array(2*this.p.length)
      wider.set(this.p)
      this.p=wider
    }
    this.p.set(corners,this.n)
    this.n+=corners.length
    this.kinds.push([kind,this.n])
  }
  box(x:number,y:number,z:number,ux:number,uz:number,[a,b,high]:readonly [number,number,number],kind:number){
    const at=(i:number)=>{const s=i&1^i>>1&1?a:-a,t=i&2?b:-b;return [x+ux*s-uz*t,z+uz*s+ux*t]}
    for(let i=0;i<4;i++){
      const [p,q]=at(i),[r,s]=at((i+1)%4)
      this.add([p,y,q,p,y+high,q,r,y+high,s,p,y,q,r,y+high,s,r,y,s],kind)
    }
  }
  pack(x0:number,z0:number):Solid|undefined{
    const {p,n}=this,count=n/9
    if(!count)return
    const block=new Uint8Array(count),starts=new Uint32Array(BLOCKS*BLOCKS+2)
    for(let t=0;t<count;t++){
      const i=9*t,x=Math.min(p[i],p[i+3],p[i+6])-x0,X=Math.max(p[i],p[i+3],p[i+6])-x0
      const z=Math.min(p[i+2],p[i+5],p[i+8])-z0,Z=Math.max(p[i+2],p[i+5],p[i+8])-z0
      const a=Math.floor((x+X)/2/BLOCK),b=Math.floor((z+Z)/2/BLOCK)
      const inside=a>=0&&b>=0&&a<BLOCKS&&b<BLOCKS&&x>a*BLOCK-OUT&&X<a*BLOCK+BLOCK+OUT&&z>b*BLOCK-OUT&&Z<b*BLOCK+BLOCK+OUT
      block[t]=inside?a+BLOCKS*b:BLOCKS*BLOCKS
      starts[block[t]+1]+=3
    }
    for(let b=1;b<starts.length;b++)starts[b]+=starts[b-1]
    const data=new ArrayBuffer(count*48),f=new Float32Array(data),u=new Uint32Array(data),next=starts.slice()
    for(let t=0,k=0;t<count;t++){
      while(9*t>=this.kinds[k][1])k++
      const to=next[block[t]]
      next[block[t]]+=3
      for(let v=0;v<3;v++){
        const o=4*(to+v),i=9*t+3*v
        f[o]=p[i];f[o+1]=p[i+1];f[o+2]=p[i+2];u[o+3]=this.kinds[k][0]
      }
    }
    return {data,starts}
  }
}

export class Scene{
  private readonly houses:ReturnType<typeof buildingKit>
  private readonly quays=createQuays()
  private readonly decks=new Map<string,number[]>()
  constructor(readonly world:World){
    // The shell of a Metro hall gives way to a model of its own.
    this.houses=buildingKit({},new Set([...world.own,...eastShells]))
    this.houses.fronts=world.read('fronts.json')
    const rows=world.paths.crossings
    for(const d of list(rows)?rows:[])if(record(d))this.deck(d)
  }
  private deck(d:Record<string,unknown>){
    const {axis,faces,rim,flanks}=d
    if(!numbers(axis)||!list(faces))return
    const depth=typeof d.depth==='number'?d.depth:Math.min(1.35,Math.max(.53,.05*axis[4]))
    const add=(...corners:number[])=>{
      const key=cellKey(corners[0],corners[2]),old=this.decks.get(key)
      if(old)old.push(...corners)
      else this.decks.set(key,corners)
    }
    for(const face of faces)if(list(face)&&numbers(face[2]))for(let i=0,p=face[2];i<p.length;i+=9){
      add(...p.slice(i,i+9))
      if(face[0]!==12)add(p[i+6],p[i+7]-depth,p[i+8],p[i+3],p[i+4]-depth,p[i+5],p[i],p[i+1]-depth,p[i+2])
    }
    for(const row of [rim,...list(flanks)?flanks:[]])if(list(row))for(let i=1;i<row.length;i++){
      const a=row[i-1],b=row[i]
      if(!numbers(a)||!numbers(b))continue
      add(a[0],a[1],a[2],b[0],b[1],b[2],b[0],b[1]-depth,b[2])
      add(a[0],a[1],a[2],b[0],b[1]-depth,b[2],a[0],a[1]-depth,a[2])
    }
  }
  /** Heights in the low half, then the steps sideways that a point beside a wall takes, in centimetres. */
  ground(tile:Tile){
    const out=new Uint32Array(LATTICE)
    for(let i=0;i<LATTICE;i++)out[i]=tile.h[i]&0xffff
    tile.shift?.points.forEach(([x,z],i)=>{out[i]=(out[i]|(Math.round(x*100)&255)<<16|(Math.round(z*100)&255)<<24)>>>0})
    return out
  }
  solids(tile:Tile){
    const soup=new Soup(),house=this.houses.build(tile,new Set())
    // Draw the same replacement faces as the client instead of the original slope.
    tile.shift?.split?.forEach(rows=>{
      const corners:number[]=[]
      for(let j=0;j<rows.length;j+=3)corners.push(tile.x+rows[j],rows[j+2],tile.z+rows[j+1])
      soup.add(corners,Kind.ground)
    })
    if(house){
      soup.add(house.geometry.getAttribute('position').array,Kind.house)
      house.userData.dispose()
    }
    const quays=this.quays.makeTile(tile,1)
    if(quays)triangles(quays,(name,corners)=>soup.add(corners,name==='Quay fittings'?Kind.barrier:Kind.wall))
    quays?.traverse(o=>{if(typeof o.userData.dispose==='function')o.userData.dispose()})
    for(const {kind,a,b,low,high} of this.world.fences(tile.x+96,tile.z+96)?.all??[])if(kind==='road barrier'){
      const p=[a[0],low[0],a[1]],q=[b[0],low[1],b[1]],r=[b[0],high[1],b[1]],s=[a[0],high[0],a[1]]
      soup.add([...p,...q,...r,...p,...r,...s],Kind.barrier)
    }
    const deck=this.decks.get(tile.key)
    if(deck)soup.add(deck,Kind.deck)
    for(const [x,y,z,high,kind] of tile.plants)if(high>=2.2&&!LOW.has(kind))soup.box(x,y-.2,z,1,0,[.1,.1,2.2],Kind.tree)
    for(const [kind,x,y,z,yaw] of tile.props)if(THINGS[kind])soup.box(x,y-.1,z,Math.cos(yaw),Math.sin(yaw),THINGS[kind],Kind.thing)
    return soup.pack(tile.x,tile.z)
  }
}
