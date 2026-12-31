import {BufferAttribute,type BufferGeometry} from 'three'
import {initialLevel} from './levels.js'

// Four samples look at each point of a picture. What is thinner than their distance falls between them, so a bar, a cable or a mast
// breaks into dots that crawl when the eye moves. Whoever builds something long and thin tells it here, with the line through
// its middle, and `gpu/slender.ts` draws it. On High and Ultra it is then never drawn thinner than a line that the samples cannot miss. In a row of bars as many drop
// out as the others get wider, so as much of what lies behind still shows.

type Spot=readonly [x:number,y:number,z:number,...rest:number[]]
/** Metres from the middle to the corners up to which something is thin, and how much longer than that it has to be. */
export const THICK=.125,LONG=6
/** A row has so many at least, no farther apart than this. */
const ROW=5,APART=.6
/** The numbers of a corner are sixteen bits long. With eight a tube that has given up its width would still be a millimetre wide, and leave dots. */
const WHOLE=32767
const GOLDEN=.6180339887

export const holdsThin=()=>initialLevel.passes>=2&&!initialLevel.compact

interface Member {from:number;to:number;radius:number;way:[number,number,number];middle:[number,number,number];reach:number;row:number;given:boolean}
/** Collects the thin parts of one shape while it is built. */
export class Slim {
  private members:Member[]=[]
  private offsets:number[]=[]
  private last=new Map<number,Member>()
  private rows:number[]=[]
  /** The corners `from` to `to` of `p` lie around the line from `a` to `b`. With `given` somebody else draws it where it is thin. */
  note(p:ArrayLike<number>,from:number,to:number,a:Spot,b:Spot,given=false){
    if(!holdsThin()||to<=from)return
    const x=b[0]-a[0],y=b[1]-a[1],z=b[2]-a[2],l=Math.hypot(x,y,z)
    if(!l)return
    const way:[number,number,number]=[x/l,y/l,z/l],offsets:number[]=[]
    let radius=0
    for(let i=from*3;i<to*3;i+=3){
      const u=p[i]-a[0],v=p[i+1]-a[1],w=p[i+2]-a[2],s=u*way[0]+v*way[1]+w*way[2]
      const o=[u-way[0]*s,v-way[1]*s,w-way[2]*s]
      radius=Math.max(radius,Math.hypot(...o))
      if(radius>THICK||radius*LONG>l)return
      offsets.push(...o)
    }
    const member:Member={from,to,radius,way,middle:[a[0]+x/2,a[1]+y/2,a[2]+z/2],reach:l,row:-1,given},key=Math.round(radius*500),before=this.last.get(key)
    if(!given&&before&&this.beside(before,member)){
      if(before.row<0){before.row=this.rows.length;this.rows.push(1)}
      member.row=before.row
      this.rows[member.row]++
    }
    this.last.set(key,member)
    this.members.push(member)
    for(const o of offsets)this.offsets.push(o)
  }
  /** Bars next to each other, as in a railing, but not two pieces of one line. */
  private beside({way,middle,reach,radius}:Member,{way:own,middle:at,reach:long}:Member){
    if(Math.abs(way[0]*own[0]+way[1]*own[1]+way[2]*own[2])<.98||Math.abs(reach-long)>.3*reach)return false
    const d=[at[0]-middle[0],at[1]-middle[1],at[2]-middle[2]],s=d[0]*way[0]+d[1]*way[1]+d[2]*way[2],apart=Math.hypot(...d.map((v,i)=>v-way[i]*s))
    return apart>2.5*radius&&apart<APART
  }
  /** Eight numbers for each corner, or nothing where nothing is thin: to the corner from the middle, the place in the row, and the way it runs. */
  corners(count:number){
    if(!this.members.length)return
    const out=new Int16Array(count*8),nth=this.rows.map(()=>0)
    let k=0
    for(const {from,to,way,row,given} of this.members){
      const many=row>=0&&this.rows[row]>=ROW,rank=given?-1:many?.04+.96*((++nth[row]*GOLDEN)%1):0
      for(let i=from;i<to;i++){
        for(let j=0;j<3;j++){
          out[i*8+j]=Math.round(this.offsets[k++]/THICK*WHOLE)
          out[i*8+4+j]=Math.round(way[j]*WHOLE)
        }
        out[i*8+3]=Math.round(rank*WHOLE)
      }
    }
    return out
  }
  clear(){this.members=[];this.offsets=[];this.rows=[];this.last.clear()}
}

/** Gives a shape what `corners` made. */
export function slimmed<G extends BufferGeometry>(geometry:G,corners?:Int16Array){
  if(!corners)return geometry
  const count=corners.length/8,thin=new Int16Array(count*4),run=new Int16Array(count*4)
  for(let i=0;i<count;i++){
    thin.set(corners.subarray(i*8,i*8+4),i*4)
    run.set(corners.subarray(i*8+4,i*8+8),i*4)
  }
  geometry.setAttribute('thin',new BufferAttribute(thin,4,true))
  geometry.setAttribute('run',new BufferAttribute(run,4,true))
  return geometry
}

/** The same for a block along Y that many instances share. Those with corners less than `lots` metres from their middle are bars of a row, and
 * drop out by where they stand. */
export function slimBlock<G extends BufferGeometry>(block:G,lots=0){
  const {position:{array,count}}=block.attributes,slim=new Slim()
  slim.note(array,0,count,[0,-LONG,0],[0,LONG,0])
  const corners=slim.corners(count)
  if(corners)for(let i=0;i<count;i++)corners[i*8+3]=-Math.round(lots/THICK*WHOLE)
  return slimmed(block,corners)
}
