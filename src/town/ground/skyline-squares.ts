import {finite,list,numbers} from '../../core/rc.js'
import {registerFacts} from '../buildings/residential/typology.js'
import type {HorizonData} from './distant.js'
import {Residents} from './far-ground.js'

type Rows=HorizonData['skyline'][string]
type Colour=NonNullable<Rows[number][9]>
const text=(value:unknown):value is string=>typeof value==='string'
function colour(value:unknown):value is Colour {
  const tint=(v:unknown)=>v===null||finite(v)||text(v)
  return list(value)&&value.length===4&&tint(value[0])&&finite(value[1])&&tint(value[2])&&finite(value[3])
}
export function skylineRow(row:unknown):row is Rows[number] {
  return list(row)&&finite(row[0])&&finite(row[1])&&text(row[2])&&numbers(row[3])&&text(row[4])&&
    (row[5]===undefined||finite(row[5]))&&(row[6]==null||text(row[6]))&&(row[7]==null||finite(row[7]))&&
    (row[8]==null||text(row[8]))&&(row[9]==null||colour(row[9]))&&(row[10]===undefined||typeof row[10]==='boolean')&&
    (row[11]==null||!!row[8]&&list(row[11])&&row[11].every(numbers))&&(row[12]===undefined||registerFacts(row[12]))
}

const decoder=new TextDecoder()
/** The houses of one tile, as text until somebody comes near. */
export class SkylineCell {
  constructor(private readonly json:Uint8Array<ArrayBuffer>){}
  rows():Rows{
    const rows:unknown=JSON.parse(decoder.decode(this.json))
    if(!list(rows)||!rows.every(skylineRow))throw Error('Invalid skyline')
    return rows
  }
}
export interface SkylineTile {key:string;items?:SkylineCell;payload?:Int16Array<ArrayBuffer>}

/** Reads one square as `compiler/far_view.py` describes it. The tiles look into the same bytes. */
export function readSkyline(data:ArrayBuffer):SkylineTile[]{
  const bytes=new Uint8Array(data)
  if(bytes.length<8||decoder.decode(bytes.subarray(0,4))!=='RCS1')throw Error('Invalid skyline square')
  let tree=8+new DataView(data).getUint32(4,true)
  const entries:unknown=JSON.parse(decoder.decode(bytes.subarray(8,tree)))
  if(!list(entries)||!entries.every((e):e is [string,number,number]=>list(e)&&text(e[0])&&finite(e[1])&&finite(e[2])))throw Error('Invalid skyline square')
  let house=tree+entries.reduce((n,[,,trees])=>n+2*trees,0)
  if(house+entries.reduce((n,[,size])=>n+size,0)!==data.byteLength)throw Error('Invalid skyline square')
  return entries.map(([key,size,trees])=>{
    const tile:SkylineTile={key}
    if(size)tile.items=new SkylineCell(new Uint8Array(data,house,size))
    if(trees)tile.payload=new Int16Array(data,tree,trees)
    house+=size
    tree+=2*trees
    return tile
  })
}

export async function inflate(packed:ArrayBuffer){
  // A host may have decompressed the file already.
  if(new Uint8Array(packed)[0]!==31)return packed
  return new Response(new Blob([packed]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
}

/** The far houses and trees. What the player may see next waits here as it came, and is read when it is needed. */
export class SkylineSquares {
  private readonly packed:Residents<ArrayBuffer>
  /** `load` returns the bytes of a square as they are stored. */
  constructor(readonly ids:ReadonlySet<string>,private readonly load:(id:string)=>Promise<ArrayBuffer>){
    this.packed=new Residents(ids,load,()=>this.arrived())
  }
  /** Called when a square has arrived. */
  arrived=()=>{}
  /** Fetches what lies around the player. Returns the squares within `reach` metres. */
  want(x:number,z:number,reach:number){return this.packed.want(x,z,reach)}
  has(id:string){return this.packed.here.has(id)}
  async read(id:string){return readSkyline(await inflate(this.packed.here.get(id)??await this.load(id)))}
  /** Settles when the squares within reach are here or could not be loaded. */
  ready(){return this.packed.ready()}
}
