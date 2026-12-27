// The survey is thousands of small lists that a scene builder reads once or twice in a ride.
// Kept as lists they take far more memory than their numbers, so they rest in one block.

const LIST=0,ROWS=1,FLAT=2,DOUBLES=3,OTHER=4
const UNITS=[1,1e2,1e3,1e4] as const

const plain=(value:unknown):value is unknown[]=>Array.isArray(value)
function numeric(value:unknown):value is number[]{
  if(!plain(value)||!value.length)return false
  for(let i=0;i<value.length;i++)if(typeof value[i]!=='number')return false
  return true
}
/** Lists of numbers that are all as long as the first. */
function table(value:unknown):value is number[][]{
  if(!plain(value)||!value.length)return false
  for(let i=0;i<value.length;i++){
    const row=value[i]
    if(!numeric(row)||row.length!==(value[0] as unknown[]).length)return false
  }
  return true
}
/** Whether these numbers are whole ones of 32 bits over the unit. Those have no negative zero. */
function fits(row:readonly number[],unit:number){
  for(let i=0;i<row.length;i++)if(!Object.is((Math.round(row[i]*unit)|0)/unit,row[i]))return false
  return true
}
function unitOf(rows:readonly (readonly number[])[]){
  let at=0
  // What did not fit a coarse unit is tried again from the start, as a finer one need not hold the rows before.
  for(let i=0;i<rows.length&&at<UNITS.length;)if(fits(rows[i],UNITS[at]))i++
  else{at++;i=0}
  return at<UNITS.length?at:-1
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
    else if(table(value))this.numbers(ROWS,value)
    else if(plain(value)){
      this.put(LIST)
      this.put(value.length)
      for(let k=0;k<value.length;k++)this.write(value[k])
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
      for(const row of rows)for(let k=0;k<row.length;k++)this.doubles.push(row[k])
    }else{
      this.put(unit)
      for(const row of rows)for(let k=0;k<row.length;k++)this.put(Math.round(row[k]*UNITS[unit]))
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
      const list=new Array<unknown>(whole[cursor.at++])
      for(let k=0;k<list.length;k++)list[k]=this.take(cursor)
      return list
    }
    const doubled=kind===DOUBLES
    if(doubled)kind=whole[cursor.at++]
    const count=whole[cursor.at++],width=whole[cursor.at++],head=whole[cursor.at++]
    const source=doubled?this.exact:whole,unit=doubled?1:UNITS[head]
    let from=doubled?head:cursor.at
    if(!doubled)cursor.at+=count*width
    const rows=new Array<number[]>(count)
    for(let i=0;i<count;i++){
      const row=new Array<number>(width)
      for(let k=0;k<width;k++)row[k]=source[from++]/unit
      rows[i]=row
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
    if(!plain(list)||isTucked(record,field))continue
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

/** Whether the lists in this field were put away. Those do not change, unless others take their place. */
export const isTucked=(record:object,field:string)=>!!Object.getOwnPropertyDescriptor(record,field)?.get

/** A copy with other values in some fields. The lists that were put away stay so, unlike in a plain copy. */
export function altered<T extends object>(record:T,changes:Partial<T>):T{
  const copy=Object.defineProperties({},Object.getOwnPropertyDescriptors(record)) as T
  return Object.assign(copy,changes)
}
