// The survey is thousands of small lists that a scene builder reads once or twice in a ride.
// Kept as lists they take far more memory than their numbers, so they rest in one block.

const LIST=0,ROWS=1,FLAT=2,DOUBLES=3,OTHER=4
const UNITS=[1,1e2,1e3,1e4] as const

const plain=(value:unknown):value is unknown[]=>Array.isArray(value)
const numeric=(value:unknown):value is number[]=>plain(value)&&value.length>0&&value.every(v=>typeof v==='number')

function unitOf(rows:readonly (readonly number[])[]){
  return UNITS.findIndex(unit=>rows.every(row=>row.every(v=>{
    // As a whole number of 32 bits, which has no negative zero.
    const whole=Math.round(v*unit)|0
    return Object.is(whole/unit,v)
  })))
}

/** A growing block of whole numbers, and what is not a list of numbers beside it. */
class Store {
  private whole=new Int32Array(4096)
  private length=0
  private doubles:number[]=[]
  private exact=new Float64Array()
  private readonly others:unknown[]=[]
  private readonly known=new Map<unknown,number>()

  private put(v:number){
    if(this.length===this.whole.length){
      const wider=new Int32Array(this.length*2)
      wider.set(this.whole)
      this.whole=wider
    }
    this.whole[this.length++]=v
  }
  add(value:unknown):number{
    const at=this.length
    this.write(value)
    return at
  }
  private write(value:unknown){
    if(numeric(value))this.numbers(FLAT,[value])
    else if(plain(value)&&value.length>0&&value.every(numeric)&&value.every(row=>row.length===value[0].length))this.numbers(ROWS,value)
    else if(plain(value)){
      this.put(LIST)
      this.put(value.length)
      for(const item of value)this.write(item)
    }else{
      let at=this.known.get(value)
      if(at===undefined){
        this.known.set(value,at=this.others.length)
        this.others.push(value)
      }
      this.put(OTHER)
      this.put(at)
    }
  }
  private numbers(kind:number,rows:readonly number[][]){
    const unit=unitOf(rows)
    if(unit<0)this.put(DOUBLES)
    this.put(kind)
    this.put(rows.length)
    this.put(rows[0].length)
    if(unit<0){
      this.put(this.doubles.length)
      for(const row of rows)for(const v of row)this.doubles.push(v)
    }else{
      this.put(unit)
      for(const row of rows)for(const v of row)this.put(Math.round(v*UNITS[unit]))
    }
  }
  /** Nothing is added after this. */
  close(){
    this.whole=this.whole.slice(0,this.length)
    this.exact=Float64Array.from(this.doubles)
    this.doubles=[]
    this.known.clear()
  }
  read(at:number):unknown{return this.take({at})}
  private take(cursor:{at:number}):unknown{
    const {whole}=this
    let kind=whole[cursor.at++]
    if(kind===OTHER)return this.others[whole[cursor.at++]]
    if(kind===LIST){
      const list:unknown[]=[]
      for(let n=whole[cursor.at++];n>0;n--)list.push(this.take(cursor))
      return list
    }
    const doubled=kind===DOUBLES
    if(doubled)kind=whole[cursor.at++]
    const count=whole[cursor.at++],width=whole[cursor.at++],head=whole[cursor.at++]
    const source=doubled?this.exact:whole,unit=doubled?1:UNITS[head]
    let from=doubled?head:cursor.at
    if(!doubled)cursor.at+=count*width
    const rows:number[][]=[]
    for(let i=0;i<count;i++){
      const row:number[]=[]
      for(let k=0;k<width;k++)row.push(source[from++]/unit)
      rows.push(row)
    }
    return kind===FLAT?rows[0]:rows
  }
}

const homes=new WeakMap<object,object>()
/** The same object for every list that one field gives back, to remember something about it. */
export const homeOf=(list:object)=>homes.get(list)??list

/**
 * Put the lists in these fields away. A field gives back a new, equal list when it is read,
 * and the same one as long as somebody holds it. Changes made inside such a list are lost.
 */
export function tuckAway(records:readonly object[],fields:readonly string[]){
  const store=new Store()
  for(const record of records)for(const field of fields){
    const list:unknown=Reflect.get(record,field)
    if(!plain(list)||Object.getOwnPropertyDescriptor(record,field)?.get)continue
    const at=store.add(list)
    const home={}
    let last:WeakRef<object>|undefined
    Object.defineProperty(record,field,{
      configurable:true,enumerable:true,
      get(){
        const held=last?.deref()
        if(held)return held
        const value=store.read(at)
        if(typeof value==='object'&&value){
          last=new WeakRef(value)
          homes.set(value,home)
        }
        return value
      },
      set(value:unknown){Object.defineProperty(record,field,{value,configurable:true,enumerable:true,writable:true})},
    })
  }
  store.close()
}

/** A copy with other values in some fields. The lists that were put away stay so, unlike in a plain copy. */
export function altered<T extends object>(record:T,changes:Partial<T>):T{
  const copy=Object.defineProperties({},Object.getOwnPropertyDescriptors(record)) as T
  return Object.assign(copy,changes)
}
