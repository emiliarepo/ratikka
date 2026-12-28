import type {RegionalRelief} from '../../render/land.js'
import {finite,list,record} from '../../core/rc.js'
import {decodeBase64} from './edges/index.js'
import {readFarHeights} from './elevations.js'

/** Metres along a square of the far view, as `compiler/far_view.py` cuts it. */
export const SQUARE=1536
const FILE=/^(land|skyline)-(-?\d+)-(-?\d+)\.rc$/
/** Squares on each side of the picture of the ground. It repeats, so the squares around the player always fit. */
const ACROSS=8
/** Squares that load at the same time, and the milliseconds before the next try at one that failed. */
const ABREAST=4,AGAIN=5000

type Area=readonly [x0:number,z0:number,x1:number,z1:number]
export interface Land {side:number;h:Int16Array<ArrayBuffer>;ground:Uint8Array<ArrayBuffer>}
export interface FarIndex {step:number;relief?:string;raised:Readonly<Record<string,readonly (readonly [first:number,end:number])[]>>}

export function readFarIndex(value:unknown):FarIndex{
  if(!record(value)||value.version!==2)throw Error('horizon.rc is of another version. Run: python -m compiler.far_view CITY')
  const {step,square,raised}=value
  if(!finite(step)||step<=0||SQUARE%step||square!==SQUARE||!record(raised)||
    !Object.values(raised).every(spans=>list(spans)&&spans.every(s=>list(s)&&s.length===2&&s.every(finite))))throw Error('Invalid horizon.rc')
  return {step,raised:raised as FarIndex['raised'],relief:typeof value.relief==='string'?value.relief:undefined}
}

export function readLand(value:unknown):Land{
  if(!record(value)||value.version!==1||typeof value.planes!=='string'||typeof value.ground!=='string'||!finite(value.side)||!finite(value.unit))
    throw Error('Invalid far ground')
  const h=readFarHeights(decodeBase64(value.planes),value.side,value.unit),ground=decodeBase64(value.ground)
  if(h.length!==ground.length)throw Error('Invalid far ground')
  return {side:value.side,h,ground}
}

/** The squares of one kind that a city has, by their number. */
export function squaresOf(names:readonly string[],kind:'land'|'skyline'):ReadonlySet<string>{
  return new Set(names.flatMap(name=>{const at=FILE.exec(name);return at?.[1]===kind?[at[2]+'_'+at[3]]:[]}))
}
export const squareFile=(kind:'land'|'skyline',id:string)=>kind+'-'+id.replace('_','-')+'.rc'

/** The squares of one kind around the player. It loads those within reach and one more on every side, and lets the others go. */
export class Residents<T>{
  readonly here=new Map<string,T>()
  private readonly coming=new Map<string,Promise<void>>()
  /** When to ask again for what could not be loaded. */
  private readonly resting=new Map<string,number>()
  private wanted:readonly string[]=[]
  private near:readonly string[]=[]
  constructor(readonly ids:ReadonlySet<string>,private readonly load:(id:string)=>Promise<T>,private readonly arrived:(id:string,value:T)=>void){}
  /** Returns the squares within `reach` metres, the nearest first. */
  want(x:number,z:number,reach:number){
    const found:{id:string;far:number}[]=[],ring=reach+SQUARE
    for(let i=Math.floor((x-ring)/SQUARE);i<=(x+ring)/SQUARE;i++)for(let k=Math.floor((z-ring)/SQUARE);k<=(z+ring)/SQUARE;k++){
      const id=i+'_'+k
      if(this.ids.has(id))found.push({id,far:Math.max(i*SQUARE-x,x-(i+1)*SQUARE,k*SQUARE-z,z-(k+1)*SQUARE)})
    }
    found.sort((a,b)=>a.far-b.far)
    this.wanted=found.map(({id})=>id)
    this.near=found.filter(({far})=>far<=reach).map(({id})=>id)
    for(const id of this.here.keys())if(!this.wanted.includes(id))this.here.delete(id)
    this.pump()
    return this.near
  }
  private pump(){
    for(const id of this.wanted){
      if(this.coming.size>=ABREAST)return
      if(this.here.has(id)||this.coming.has(id)||(this.resting.get(id)??0)>performance.now())continue
      this.coming.set(id,this.load(id).then(value=>{
        this.resting.delete(id)
        if(!this.wanted.includes(id))return
        this.here.set(id,value)
        this.arrived(id,value)
      }).catch(error=>{
        console.warn('A square of the far view is missing for now',id,error)
        this.resting.set(id,performance.now()+AGAIN)
      }).finally(()=>{this.coming.delete(id);this.pump()}))
    }
  }
  /** Settles when all squares within reach are here or could not be loaded. */
  async ready(){
    while(this.coming.size&&this.near.some(id=>!this.here.has(id)&&!this.resting.has(id)))await Promise.race(this.coming.values())
  }
}

/** The 8 m ground beyond the tiles, as far as the player may soon see. */
export class FarGround implements RegionalRelief{
  readonly columns:number
  readonly rows:number
  /** The first point of the grid, counted in steps from the middle of the city. */
  private readonly left:number
  private readonly top:number
  /** Points along a square. */
  private readonly count:number
  private readonly land:Residents<Land>
  private last?:Land
  private lastId=''
  /** The kind of ground at every point near the player. It repeats every `wrap` points. */
  readonly picture:Uint8Array<ArrayBuffer>
  readonly wrap:number
  /** Height, woodland cover and signed page coordinates at every fourth point. */
  readonly hills:Uint8Array<ArrayBuffer>
  readonly regional:boolean
  /** Goes up with every square that arrives. */
  arrivals=0

  constructor(readonly bounds:Area,readonly step:number,files:ReadonlySet<string>,load:(id:string)=>Promise<Land>,private readonly across=ACROSS,relief?:string){
    this.count=SQUARE/step
    this.left=Math.round(bounds[0]/step)
    this.top=Math.round(bounds[1]/step)
    this.columns=Math.round((bounds[2]-bounds[0])/step)+1
    this.rows=Math.round((bounds[3]-bounds[1])/step)+1
    this.wrap=across*this.count
    this.picture=new Uint8Array(this.wrap**2)
    this.regional=relief!==undefined
    this.hills=relief===undefined?new Uint8Array((this.wrap/4)**2*4):decodeBase64(relief)
    if(this.regional&&this.hills.length!==2*Math.ceil(this.columns/4)*Math.ceil(this.rows/4))throw Error('Invalid regional relief')
    this.land=new Residents(files,load,(id,land)=>this.paint(id,land))
  }
  /** Where the first column and row of the grid are in the picture. */
  get shift():readonly [number,number]{
    return [this.left,this.top].map(v=>(v%this.wrap+this.wrap)%this.wrap) as [number,number]
  }
  private corner(id:string){
    const [i,k]=id.split('_').map(Number)
    return [Math.max(this.left,i*this.count),Math.max(this.top,k*this.count)]
  }
  private paint(id:string,{side,ground,h}:Land){
    const {wrap,picture}=this,[left,top]=this.corner(id),[a,b]=[left,top].map(v=>(v%wrap+wrap)%wrap)
    for(let r=0;r*side<ground.length;r++)picture.set(ground.subarray(r*side,(r+1)*side),(b+r)*wrap+a)
    if(!this.regional)for(let r=0;r*side<ground.length;r+=4)for(let c=0;c<side;c+=4){
      const k=r*side+c,q=(b+r)*wrap/4+a+c
      const water=ground[k]===255||h[k]<=0
      this.hills[q]=water?0:Math.min(255,16+Math.round(h[k]/50))
      this.hills[q+1]=water?0:ground[k]===2?255:ground[k]===3?95:0
      this.hills[q+2]=128+Math.floor((left+c)/wrap)
      this.hills[q+3]=128+Math.floor((top+r)/wrap)
    }
    this.last=undefined
    this.arrivals++
  }
  /** Loads the ground within so many metres. */
  want(x:number,z:number,reach:number){
    // Together with the squares on either side, more would not fit in the picture.
    this.land.want(x,z,Math.min(reach,(this.across-3)*SQUARE/2))
    this.last=undefined
  }
  ready(){return this.land.ready()}
  private square(i:number,k:number){
    const id=Math.floor(i/this.count)+'_'+Math.floor(k/this.count)
    if(!this.last||id!==this.lastId){this.last=this.land.here.get(id);this.lastId=id}
    return this.last
  }
  /** Centimetres at a point of the grid, or undefined where the ground has not loaded. */
  height(column:number,row:number){
    if(column<0||row<0||column>=this.columns||row>=this.rows)return
    const i=column+this.left,k=row+this.top,land=this.square(i,k),{count}=this
    if(!land)return
    return land.h[(k-Math.max(this.top,Math.floor(k/count)*count))*land.side+i-Math.max(this.left,Math.floor(i/count)*count)]
  }
  /** The heights of a part of the grid by row, both ends included, or undefined until all of them have loaded. */
  patch(column:number,row:number,across:number,down:number){
    const h=new Int16Array((across+1)*(down+1))
    let n=0
    for(let r=row;r<=row+down;r++)for(let c=column;c<=column+across;c++){
      const v=this.height(c,r)
      if(v===undefined)return
      h[n++]=v
    }
    return h
  }
  /** Metres above the sea between the points of the grid. */
  relief(x:number,z:number){
    const u=(x-this.bounds[0])/this.step,v=(z-this.bounds[1])/this.step,i=Math.floor(u),j=Math.floor(v)
    if(i<0||j<0||i>=this.columns-1||j>=this.rows-1)return
    const a=this.height(i,j),b=this.height(i+1,j),c=this.height(i,j+1),d=this.height(i+1,j+1)
    if(a===undefined||b===undefined||c===undefined||d===undefined)return
    const s=u-i,t=v-j
    return ((a*(1-s)+b*s)*(1-t)+(c*(1-s)+d*s)*t)*.01
  }
}
