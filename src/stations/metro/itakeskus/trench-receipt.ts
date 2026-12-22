import {finite,list,record} from '../../../core/rc.js'
import type {Tile} from '../../../town/ground/spatial.js'

export const itisTrenchTiles=['36_-23','37_-23','37_-24'] as const
const side=193
type Delta=[index:number,old:number,lower:number]
type Trench=ReadonlyMap<string,readonly Delta[]>
const hash=(v:unknown)=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v)

/** Independent local approval and exact original tiles are required. */
export function readItisTrench(v:unknown,serviceSha:string,citySha:string,pins:Readonly<Record<string,string>>):Trench{
  if(!record(v)||v.schema!=='ratikka:itis-open-trench-study:v1'||v.notDeployable!==true||
     v.pack!==serviceSha||v.city!==citySha||!hash(v.terrainSource)||!hash(v.lidarSource)||!record(v.tiles)||
     Object.keys(v.tiles).sort().join()!==itisTrenchTiles.join())throw Error('Missing private Itäkeskus trench witness')
  const original=v.tiles
  return readTrenchRows(itisTrenchTiles.map(cell=>{
    const row=original[cell]
    return record(row)?{cell,baseTileSha256:row.sha,rows:row.rows}:null
  }),pins)
}

/** The companion binds the compact bytes, not the original uncompressed tiles. */
export function readReleasedTrench(v:unknown,pins:Readonly<Record<string,string>>):Trench{
  if(!record(v)||!list(v.tiles))throw Error('Wrong released Itäkeskus trench')
  return readTrenchRows(v.tiles,pins)
}

function readTrenchRows(rows:unknown[],pins:Readonly<Record<string,string>>):Trench{
  if(rows.length!==itisTrenchTiles.length)throw Error('Incomplete Itäkeskus trench')
  const result=new Map<string,Delta[]>()
  let total=0
  for(const [index,key] of itisTrenchTiles.entries()){
    const row=rows[index]
    if(!record(row)||row.cell!==key||!hash(row.baseTileSha256)||
      row.baseTileSha256!==pins['tiles/'+key+'.rc']||!list(row.rows)||!row.rows.length||row.rows.length>640)
      throw Error('Wrong exact Itäkeskus trench source tile')
    let prior=-1
    const a=key.split('_').map(Number)
    const changes:Delta[]=[]
    for(const r of row.rows){
      if(!list(r)||r.length!==3||!r.every(finite)||!r.every(Number.isInteger))throw Error('Incomplete Itäkeskus trench vertex')
      const [i,old,low]=r,x=a[0]*192+i%side,z=a[1]*192+Math.floor(i/side)
      if(i<=prior||i>=side**2||low>=old||old-low>135||low<430||old>680||
         x<7030||x>7168||z< -4427||z> -4340)throw Error('Itäkeskus trench vertex escaped the verified lower strip')
      prior=i;changes.push([i,old,low]);total++
    }
    result.set(key,changes)
  }
  if(total>1100)throw Error('Too many corrections for the local trench')
  return result
}

export function correctItisTrench(tile:Tile,receipt:Trench|undefined):Tile{
  const rows=receipt?.get(tile.key)
  if(!rows)return tile
  const h=new Int16Array(tile.h)
  for(const [i,old,low] of rows){
    if(h[i]!==old)throw Error('Changed Itäkeskus source height at '+tile.key+':'+i)
    h[i]=low
  }
  // Old 2–4 m triangles borrow the raised shoulder across the railway.
  // Only these three exact source cells require the 1 m mesh.
  return {...tile,h,fineTerrain:true}
}
