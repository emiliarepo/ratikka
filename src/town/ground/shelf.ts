import type {Node} from 'three/webgpu'
import {Break,If,Loop,float,floor,int,ivec2,max,min,mod,select,vec2} from 'three/tsl'
import {CELL_MARKS,MARKS,MARK_CELL,MARK_SIDE,MARK_TEXELS,listTexels,rutCentre,rutSide,wheelMarks} from '../../render/ruts.js'

type F=Node<'float'>
type V2=Node<'vec2'>
type V4=Node<'vec4'>

/** A box on the ground, in metres: its middle, the way it lies, and how far it reaches along that way and across it. */
export interface Box {x:number;z:number;tx:number;tz:number;long:number;wide:number}
/** Metres round an eye that the lists cover. */
export const SPREAD=MARK_CELL*MARK_SIDE
/** Write things below the picture of the wheel tracks, where a shader finds them by the square of the ground. First comes a list for every square,
 * with room for a few numbers, and then the things themselves. `first` is the texel where all that begins, `x` and `z` are the eye. */
export function shelf(data:Uint8Array,first:number,x:number,z:number){
  const west=x-SPREAD/2,north=z-SPREAD/2,lists=(rutSide*rutSide+first)*4,rows=lists+listTexels*4,room=CELL_MARKS/3*4
  const taken=new Uint8Array(MARK_SIDE*MARK_SIDE)
  let count=0
  data.fill(0,lists,rows+MARKS*MARK_TEXELS*4)
  /** Two bytes for a number from 0 to 65535. */
  const word=(at:number,value:number)=>{
    const whole=Math.max(0,Math.min(65535,Math.round(value)))
    data[at]=whole&255
    data[at+1]=whole>>8
  }
  return {word,
    /** The squares that a box touches, a little too many rather than too few. */
    squares({x,z,tx,tz,long,wide}:Box){
      const u=(x-west)/MARK_CELL,v=(z-north)/MARK_CELL,l=long/MARK_CELL,w=wide/MARK_CELL,cells:number[]=[]
      const across=Math.abs(tx)*l+Math.abs(tz)*w,down=Math.abs(tz)*l+Math.abs(tx)*w,corner=(Math.abs(tx)+Math.abs(tz))/2
      for(let j=Math.max(0,Math.floor(v-down));j<=Math.min(MARK_SIDE-1,v+down);j++)for(let i=Math.max(0,Math.floor(u-across));i<=Math.min(MARK_SIDE-1,u+across);i++){
        const dx=i+.5-u,dz=j+.5-v
        if(Math.abs(dx*tx+dz*tz)<l+corner&&Math.abs(dz*tx-dx*tz)<w+corner)cells.push(j*MARK_SIDE+i)
      }
      return cells
    },
    free:(cell:number)=>taken[cell]<CELL_MARKS,
    /** Name the next thing in the lists of these squares and hand back where its bytes begin. Nothing comes back once the shelf is full. */
    put(cells:readonly number[]){
      if(count>=MARKS)return
      count++
      for(const cell of cells){
        const n=taken[cell]++,k=n%3,texel=lists+cell*room+(n-k)/3*4
        data[texel+k]=count&255
        data[texel+3]|=count>>8<<k*2
      }
      return rows+(count-1)*MARK_TEXELS*4
    },
    /** Four bytes for a place, to 4 mm. */
    place(at:number,px:number,pz:number){
      word(at,(px-west)*256)
      word(at+2,(pz-north)*256)
    }
  }
}
/** Two bytes for the way of a line. */
export const turned=(tx:number,tz:number)=>{
  const turn=Math.atan2(tz,tx)/(2*Math.PI)
  return (turn-Math.floor(turn))*65535
}

/** The four bytes of a texel below the wheel tracks. */
export const row=(n:F)=>floor((wheelMarks.load(ivec2(int(mod(n,rutSide)),int(floor(n.div(rutSide)).add(rutSide)))) as unknown as V4).mul(255).add(.5))
export const two=(low:F,high:F)=>low.add(high.mul(256))
/** A place from the middle of the map, as `place` wrote it. */
export const placed=(at:V4)=>vec2(two(at.x,at.y),two(at.z,at.w)).div(256).sub(SPREAD/2)
/** Go through what a shelf holds for the square of a place. `visit` learns at which texel each thing begins. */
export function listed(p:V2,first:number,visit:(texel:F)=>void){
  const cell=floor(p.sub(rutCentre).div(MARK_CELL).add(MARK_SIDE/2)).toVar()
  If(min(cell.x,cell.y).greaterThanEqual(0).and(max(cell.x,cell.y).lessThan(MARK_SIDE)),()=>{
    const square=cell.y.mul(MARK_SIDE).add(cell.x).mul(CELL_MARKS/3).add(first).toVar(),list=row(square).toVar()
    Loop(CELL_MARKS,({i}:{i:Node<'int'>})=>{
      const n=mod(float(i),3).toVar()
      If(i.equal(3),()=>{list.assign(row(square.add(1)))})
      // Not `exp2`: on a graphics card its 4 is a hair too much, and a number above 255 was read as a smaller one.
      const own=(a:F,b:F,c:F)=>select(n.equal(0),a,select(n.equal(1),b,c))
      const id=two(own(list.x,list.y,list.z),mod(floor(own(list.w,list.w.mul(1/4),list.w.mul(1/16))),4)).toVar()
      If(id.lessThan(.5),()=>{Break()})
      visit(id.sub(1).mul(MARK_TEXELS).add(first+listTexels).toVar())
    })
  })
}
