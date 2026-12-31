const mix=(cell:number)=>Math.imul(cell,0x9e3779b1)>>>0

/** Short lists of numbers by the number of a cell. A city has a hundred thousand of them. As a Map of arrays each takes about a
 * hundred bytes beside its numbers, here a few. Add everything first, then seal it. */
export class Cells {
  private cells=new Int32Array(1024)
  private values=new Float64Array(1024)
  private count=0
  add(cell:number,value:number){
    if(this.count===this.cells.length){
      const cells=new Int32Array(this.count*2),values=new Float64Array(this.count*2)
      cells.set(this.cells)
      values.set(this.values)
      this.cells=cells
      this.values=values
    }
    this.cells[this.count]=cell
    this.values[this.count++]=value
  }
  /** From here on the lists can be read. Each keeps the order in which its numbers came. Nothing can be added any more. */
  seal():Sealed{
    const {cells,values,count}=this
    this.cells=new Int32Array
    this.values=new Float64Array
    this.count=0
    // Every cell could be another one, and a table that is half empty is quick to search. It grows with the cells.
    let size=16,table=new Int32Array(size).fill(-1),names=new Int32Array(1024),rows=0
    const own=new Int32Array(count)
    for(let i=0;i<count;i++){
      const cell=cells[i]
      let at=mix(cell)&size-1
      while(table[at]>=0&&names[table[at]]!==cell)at=at+1&size-1
      if(table[at]<0){
        if(rows===names.length){
          const more=new Int32Array(rows*2)
          more.set(names)
          names=more
        }
        names[rows]=cell
        table[at]=rows++
        if(size<rows*2){
          size*=2
          table=new Int32Array(size).fill(-1)
          for(let row=0;row<rows;row++){
            let to=mix(names[row])&size-1
            while(table[to]>=0)to=to+1&size-1
            table[to]=row
          }
        }
        own[i]=rows-1
      }else own[i]=table[at]
    }
    names=names.slice(0,rows)
    const starts=new Int32Array(rows+1)
    for(let i=0;i<count;i++)starts[own[i]+1]++
    for(let i=0;i<rows;i++)starts[i+1]+=starts[i]
    const next=starts.slice(),whole=values.subarray(0,count).every(v=>v===(v|0))
    const list=whole?new Int32Array(count):new Float64Array(count)
    for(let i=0;i<count;i++)list[next[own[i]]++]=values[i]
    return new Sealed(table,names,starts,list)
  }
}

/** The same lists as in a map, for those that have to read them while they grow. */
export function packed(map:ReadonlyMap<number,readonly number[]>){
  const cells=new Cells
  for(const [cell,row] of map)for(const value of row)cells.add(cell,value)
  return cells.seal()
}

export class Sealed {
  constructor(private readonly table:Int32Array,private readonly names:Int32Array,
    private readonly starts:Int32Array,readonly list:Int32Array|Float64Array){}
  /** The row of a cell, or -1. */
  row(cell:number){
    const {table,names}=this,last=table.length-1
    for(let at=mix(cell)&last;;at=at+1&last){
      const row=table[at]
      if(row<0||names[row]===cell)return row
    }
  }
  /** Where the list of a row starts and ends. That of row -1 is empty. */
  from(row:number){return row<0?0:this.starts[row]}
  to(row:number){return row<0?0:this.starts[row+1]}
  /** The numbers of a cell, for those who do not ask in every frame. */
  get(cell:number){
    const row=this.row(cell)
    return row<0?undefined:this.list.subarray(this.starts[row],this.starts[row+1])
  }
}

const sets=new WeakMap<readonly string[],ReadonlySet<string>>()
/** The names of a list as a set, which is the same one for everybody who asks. */
export function namesOf(list:readonly string[]){
  let names=sets.get(list)
  if(!names)sets.set(list,names=new Set(list))
  return names
}
