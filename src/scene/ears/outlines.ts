import type {Tile} from '../../town/ground/spatial.js'
import type {Spot} from './survey.js'

/** Metres around the ears within which walls are kept, the squares they are sorted into, and how far one may go until they are gathered again. */
const REACH=168,CELL=8,SIDE=2*REACH/CELL,AGAIN=24
/** What is lower than this above its foot throws nothing back. */
const LOW=2.5
/** The numbers of one wall: its ends, the height of its top, and the way it faces. */
const ROW=7
type Tiles=ReadonlyMap<string,Pick<Tile,'buildings'>>
interface Town {x:number;z:number;walls:Float32Array;first:Int32Array;next:Int32Array;of:Int32Array}

/** The walls of the houses around the ears as the map has them, to the centimetre. They are gathered in slices, and the last ones stay until the new ones are complete. */
export class Outlines{
  private town?:Town
  private work?:Generator<undefined,Town>
  private from={x:Infinity,z:Infinity}
  private loaded=-1
  /** The wall that the last ray met. */
  wall=-1
  /** Counts how often the walls were gathered. A number of a wall holds for one count. */
  count=0
  constructor(private readonly tiles:Tiles){}
  get ready(){return !!this.town}
  /** Goes on for some milliseconds. */
  gather({x,z}:Spot,budget:number){
    if(!this.work&&(Math.hypot(x-this.from.x,z-this.from.z)>AGAIN||this.tiles.size!==this.loaded)){
      this.from={x,z}
      this.loaded=this.tiles.size
      this.work=this.sort(x,z)
    }
    const until=performance.now()+budget
    while(this.work){
      const step=this.work.next()
      if(step.done){this.town=step.value;this.work=undefined;this.count++;this.wall=-1}
      if(performance.now()>=until)break
    }
  }
  private *sort(x:number,z:number):Generator<undefined,Town>{
    const west=x-REACH,north=z-REACH,rows:number[]=[],cells:number[]=[],of:number[]=[]
    for(let i=Math.floor((x-REACH)/192)-1;i<=Math.floor((x+REACH)/192)+1;i++)for(let k=Math.floor((z-REACH)/192)-1;k<=Math.floor((z+REACH)/192)+1;k++)
      for(const b of this.tiles.get(i+'_'+k)?.buildings??[]){
        yield
        const {base,top}=b as {base?:unknown;top?:unknown}
        if(typeof top!=='number'||typeof base==='number'&&top-base<LOW)continue
        for(const [ring] of b.rings)for(const [j,[ax,az]] of ring.entries()){
          const [bx,bz]=ring[(j+1)%ring.length],long=Math.hypot(bx-ax,bz-az)
          if(long<.3||Math.max(ax,bx)<west||Math.min(ax,bx)>west+2*REACH||Math.max(az,bz)<north||Math.min(az,bz)>north+2*REACH)continue
          const n=rows.length/ROW
          rows.push(ax,az,bx,bz,top,(bz-az)/long,(ax-bx)/long)
          const put=(from:number,to:number)=>[Math.max(0,Math.floor(Math.min(from,to)/CELL)),Math.min(SIDE-1,Math.floor(Math.max(from,to)/CELL))]
          const [i0,i1]=put(ax-west,bx-west),[k0,k1]=put(az-north,bz-north)
          for(let u=i0;u<=i1;u++)for(let v=k0;v<=k1;v++){
            // Whether the line of the wall passes this square.
            const cx=west+(u+.5)*CELL-ax,cz=north+(v+.5)*CELL-az,nx=(bz-az)/long,nz=(ax-bx)/long
            if(Math.abs(cx*nx+cz*nz)<=CELL/2*(Math.abs(nx)+Math.abs(nz))+.01){cells.push(v*SIDE+u);of.push(n)}
          }
        }
      }
    const first=new Int32Array(SIDE*SIDE).fill(-1),next=new Int32Array(cells.length)
    for(const [i,cell] of cells.entries()){next[i]=first[cell];first[cell]=i}
    return {x:west,z:north,walls:Float32Array.from(rows),first,next,of:Int32Array.from(of)}
  }
  /** Metres from a place to the first wall that is higher than `high`, or `far`. The height of a sound may climb by `rise` for each metre. */
  cast(x:number,z:number,ux:number,uz:number,far:number,high:number,rise=0){
    const {town}=this
    this.wall=-1
    if(!town)return far
    const {walls,first,next,of}=town,px=x-town.x,pz=z-town.z
    let i=Math.floor(px/CELL),k=Math.floor(pz/CELL),best=far
    const di=ux>0?1:-1,dk=uz>0?1:-1,sx=Math.abs(CELL/ux),sz=Math.abs(CELL/uz)
    let tx=ux?((i+(ux>0?1:0))*CELL-px)/ux:Infinity,tz=uz?((k+(uz>0?1:0))*CELL-pz)/uz:Infinity
    while(i>=0&&k>=0&&i<SIDE&&k<SIDE){
      for(let at=first[k*SIDE+i];at>=0;at=next[at]){
        const o=of[at]*ROW,ax=walls[o]-x,az=walls[o+1]-z,ex=walls[o+2]-walls[o],ez=walls[o+3]-walls[o+1],det=ux*ez-uz*ex
        if(Math.abs(det)<1e-9)continue
        const t=(ax*ez-az*ex)/det,u=(ax*uz-az*ux)/det
        if(t>.02&&t<best&&u>=0&&u<=1&&walls[o+4]>high+rise*t){best=t;this.wall=of[at]}
      }
      const until=Math.min(tx,tz)
      if(best<=until||until>=far)break
      if(tx<tz){i+=di;tx+=sx}else{k+=dk;tz+=sz}
    }
    return best
  }
  /** Whether no wall stands between two places. The line climbs from one to the other. */
  clear(ax:number,ay:number,az:number,bx:number,by:number,bz:number){
    const dx=bx-ax,dz=bz-az,far=Math.hypot(dx,dz)
    if(far<.1)return true
    this.cast(ax,az,dx/far,dz/far,far-.05,ay,(by-ay)/far)
    return this.wall<0
  }
  /** One of the numbers of a wall: its ends as x, z, x, z, its top, and its way out as x, z. */
  side(wall:number,k:number){return this.town!.walls[wall*ROW+k]}
}
