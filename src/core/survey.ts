import type {Point} from './route.js'

type Numbers=Uint8Array|Int32Array|Float64Array
/** A run of rows that somebody stored. Routes that share a track share the store. */
interface Part {store:Numbers;unit:number;from:number;count:number}

const UNITS=[1,1e3,1e4] as const

/** Whole numbers that give back exactly the same values when divided by the unit, or the values themselves. */
function pack(count:number,width:number,value:(row:number,column:number)=>number):Part{
  for(const unit of UNITS){
    const store=new Int32Array(count*width)
    let exact=true
    for(let i=0;exact&&i<count;i++)for(let k=0;k<width;k++){
      const v=value(i,k)
      store[i*width+k]=Math.round(v*unit)
      if(!Object.is(store[i*width+k]/unit,v)){exact=false;break}
    }
    if(exact)return {store,unit,from:0,count}
  }
  const store=new Float64Array(count*width)
  for(let i=0;i<count;i++)for(let k=0;k<width;k++)store[i*width+k]=value(i,k)
  return {store,unit:1,from:0,count}
}

/** Rows of numbers in a few shared blocks of memory, instead of a list of small lists. */
abstract class Rows {
  readonly length:number
  /** The part that was read last, as the next question is nearly always about the same one: its rows, and where row 0 would lie. */
  private low=0
  private high=0
  private origin=0
  private store:Numbers
  private unit:number
  protected constructor(protected readonly parts:readonly Part[],protected readonly width:number){
    this.length=parts.reduce((n,p)=>n+p.count,0)
    this.store=parts[0]?.store??new Float64Array()
    this.unit=1
  }
  protected value(i:number,k:number){
    if(!(i>=this.low&&i<this.high)&&!this.turnTo(i))return NaN
    return this.store[(this.origin+i)*this.width+k]/this.unit
  }
  private turnTo(i:number){
    let at=0
    for(const {store,unit,from,count} of this.parts){
      if(i<at+count){
        this.low=at
        this.high=at+count
        this.origin=from-at
        this.store=store
        this.unit=unit
        return true
      }
      at+=count
    }
    return false
  }
  /** The values of the rows from here on, as many as `out` has room for. */
  read(from:number,out:Float64Array){
    const {width}=this
    let at=0
    for(const part of this.parts){
      if(from>=part.count){from-=part.count;continue}
      const {store,unit}=part
      for(let i=(part.from+from)*width,end=(part.from+part.count)*width;i<end&&at<out.length;)out[at++]=store[i++]/unit
      if(at===out.length)return
      from=0
    }
  }
  /** Whether both runs of rows are the very same stored numbers. */
  shares(from:number,count:number,other:Rows,at:number){
    const a=this.home(from,count),b=other.home(at,count)
    return !!a&&!!b&&a.store===b.store&&a.row===b.row
  }
  private home(row:number,count:number){
    for(const {store,from,count:rows} of this.parts){
      if(row<rows)return row+count<=rows?{store,row:from+row}:undefined
      row-=rows
    }
  }
  protected cut(from:number,to:number):Part[]{
    const out:Part[]=[]
    let at=0
    for(const part of this.parts){
      const a=Math.max(0,from-at),b=Math.min(part.count,to-at)
      if(b>a)out.push({...part,from:part.from+a,count:b-a})
      at+=part.count
    }
    return out
  }
}

/** The middle of a track: x, y and z of every point. */
export class Points extends Rows {
  private constructor(parts:readonly Part[]){super(parts,3)}
  /** Any further columns are left out. */
  static of(points:readonly (readonly number[])[]|Points){
    return points instanceof Points?points:new Points([pack(points.length,3,(i,k)=>points[i][k])])
  }
  /** Points whose coordinates, times `unit`, are these whole numbers. */
  static whole(store:Int32Array,unit:number){return new Points([{store,unit,from:0,count:store.length/3}])}
  static join(lists:readonly Points[]){return new Points(lists.flatMap(p=>p.parts))}
  x(i:number){return this.value(i,0)}
  y(i:number){return this.value(i,1)}
  z(i:number){return this.value(i,2)}
  at(i:number):Point{return [this.value(i,0),this.value(i,1),this.value(i,2)]}
  slice(from=0,to=this.length){return new Points(this.cut(from,to))}
  *[Symbol.iterator](){for(let i=0;i<this.length;i++)yield this.at(i)}
}

/** One number for every point of a track. */
export class Column extends Rows {
  private constructor(parts:readonly Part[]){super(parts,1)}
  static of(values:readonly number[]|Column){
    if(values instanceof Column)return values
    const store=new Uint8Array(values)
    if(store.every((v,i)=>Object.is(v,values[i])))return new Column([{store,unit:1,from:0,count:store.length}])
    return new Column([pack(values.length,1,i=>values[i])])
  }
  static join(lists:readonly Column[]){return new Column(lists.flatMap(p=>p.parts))}
  at(i:number){return this.value(i,0)}
  slice(from=0,to=this.length){return new Column(this.cut(from,to))}
  *[Symbol.iterator](){for(let i=0;i<this.length;i++)yield this.at(i)}
}
