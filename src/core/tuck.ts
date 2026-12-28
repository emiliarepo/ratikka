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

/** Lists of many records in one block, which can move to another thread. */
export interface Packed {
  fields:readonly string[]
  /** For every record in turn, where the list of each field begins, or -1. */
  at:Int32Array<ArrayBuffer>
  whole:Uint8Array<ArrayBuffer>
  exact:Float64Array<ArrayBuffer>
  others:unknown[]
}

/** A growing block of whole numbers of 32 bits, and what is not a list of numbers beside it. Most of them are small, as
 * tables keep only the step from one row to the next, so a number takes one byte for every seven bits that it needs. */
class Store {
  private whole:Uint8Array<ArrayBuffer>=new Uint8Array(4096)
  private length=0
  private doubles:number[]=[]
  private exact:Float64Array<ArrayBuffer>=new Float64Array()
  private others:unknown[]=[]
  private readonly known=new Map<unknown,number>()

  static of({whole,exact,others}:Pick<Packed,'whole'|'exact'|'others'>){
    const store=new Store()
    store.whole=whole
    store.exact=exact
    store.others=others
    return store
  }

  private put(v:number){
    if(this.length+5>this.whole.length){
      const wider=new Uint8Array(this.whole.length*2)
      wider.set(this.whole)
      this.whole=wider
    }
    // The sign goes last, so that small negative numbers are short too.
    let rest=(v<<1^v>>31)>>>0
    for(;rest>127;rest>>>=7)this.whole[this.length++]=rest&127|128
    this.whole[this.length++]=rest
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
      const last=new Int32Array(rows[0].length)
      for(const row of rows)for(let k=0;k<row.length;k++){
        const value=Math.round(row[k]*UNITS[unit])
        // Both ways the step may run over 32 bits, and comes out right.
        this.put(value-last[k]|0)
        last[k]=value
      }
    }
  }
  /** Nothing is added after this. */
  close(){
    return {whole:this.whole.slice(0,this.length),exact:Float64Array.from(this.doubles),others:this.others}
  }
  read(at:number):unknown{return this.take({at})}
  private next(cursor:{at:number}){
    let value=0
    for(let shift=0;;shift+=7){
      const byte=this.whole[cursor.at++]
      value|=(byte&127)<<shift
      if(byte<128)return value>>>1^-(value&1)
    }
  }
  private take(cursor:{at:number}):unknown{
    let kind=this.next(cursor)
    if(kind===OTHER)return this.others[this.next(cursor)]
    if(kind===LIST){
      const list=new Array<unknown>(this.next(cursor))
      for(let k=0;k<list.length;k++)list[k]=this.take(cursor)
      return list
    }
    const doubled=kind===DOUBLES
    if(doubled)kind=this.next(cursor)
    const count=this.next(cursor),width=this.next(cursor),head=this.next(cursor)
    const last=new Int32Array(doubled?0:width),rows=new Array<number[]>(count)
    let from=head
    for(let i=0;i<count;i++){
      const row=new Array<number>(width)
      for(let k=0;k<width;k++)row[k]=doubled?this.exact[from++]:(last[k]=last[k]+this.next(cursor)|0)/UNITS[head]
      rows[i]=row
    }
    return kind===FLAT?rows[0]:rows
  }
}

const homes=new WeakMap<object,object>()
/** The same object for every list that one field gives back, to remember something about it. */
export const homeOf=(list:object)=>homes.get(list)??list

/** Where the lists of one record rest. There are tens of thousands of fields, so a field has nothing of its own until it is read. */
class Rest {
  private readonly lasts:(WeakRef<object>|undefined)[]=[]
  private readonly homes:object[]=[]
  constructor(private readonly store:Store,private readonly places:ReadonlyMap<string,number>,private readonly at:Int32Array,
    private readonly before:Rest|undefined){}
  read(field:string):unknown{
    const k=this.places.get(field),at=k===undefined?-1:this.at[k]
    if(k===undefined||at<0)return this.before?.read(field)
    const held=this.lasts[k]?.deref()
    if(held)return held
    const value=this.store.read(at)
    if(typeof value==='object'&&value){
      this.lasts[k]=new WeakRef(value)
      homes.set(value,this.homes[k]??={})
    }
    return value
  }
}
const rests=new WeakMap<object,Rest>()

const accessors=new Map<string,PropertyDescriptor>()
function accessor(field:string){
  let found=accessors.get(field)
  if(!found)accessors.set(field,found={
    configurable:true,enumerable:true,
    get(this:object){return rests.get(this)?.read(field)},
    set(this:object,value:unknown){Object.defineProperty(this,field,{value,configurable:true,enumerable:true,writable:true})},
  })
  return found
}

/**
 * Put the lists in these fields away. A field gives back a new, equal list when it is read,
 * and the same one as long as somebody holds it. Changes made inside such a list are lost.
 */
export function tuckAway(records:readonly object[],fields:readonly string[]){
  restIn(records,packLists(records,fields))
}

/** The lists in these fields as one block. The records stay as they are. */
export function packLists(records:readonly object[],fields:readonly string[]):Packed{
  const store=new Store(),width=fields.length,at=new Int32Array(records.length*width).fill(-1)
  for(const [i,record] of records.entries())for(const [k,field] of fields.entries()){
    // Reading a list that was put away would unpack it.
    if(isTucked(record,field))continue
    const list:unknown=Reflect.get(record,field)
    if(plain(list))at[i*width+k]=store.add(list)
  }
  return {fields,at,...store.close()}
}

/** Give these records the lists of a block that was packed from them, or from their equals. */
export function restIn(records:readonly object[],packed:Packed){
  const {fields}=packed,store=Store.of(packed),width=fields.length,places=new Map(fields.map((field,k)=>[field,k]))
  for(const [i,record] of records.entries()){
    const at=packed.at.slice(i*width,(i+1)*width)
    if(at.every(from=>from<0))continue
    rests.set(record,new Rest(store,places,at,rests.get(record)))
    for(const [k,field] of fields.entries())if(at[k]>=0)Object.defineProperty(record,field,accessor(field))
  }
}

/** Whether the lists in this field were put away. Those do not change, unless others take their place. */
export const isTucked=(record:object,field:string)=>!!Object.getOwnPropertyDescriptor(record,field)?.get

/** A copy with other values in some fields. The lists that were put away stay so, unlike in a plain copy. */
export function altered<T extends object>(record:T,changes:Partial<T>):T{
  const copy=Object.defineProperties({},Object.getOwnPropertyDescriptors(record)) as T,rest=rests.get(record)
  if(rest)rests.set(copy,rest)
  return Object.assign(copy,changes)
}
