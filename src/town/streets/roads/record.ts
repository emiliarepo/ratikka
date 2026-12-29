import {list,numbers} from '../../../core/rc.js'
import {elevation,type Tile} from '../../ground/spatial.js'

// Written by compiler/roads.py. Codes are append-only.
export const CLASSES=['service','living_street','residential','unclassified','tertiary',
  'secondary','primary','trunk','motorway','busway'] as const
export type RoadClass=(typeof CLASSES)[number]
export const LINK=1,ONEWAY=2,FAST=4,LIT=8,UNMARKED=16,DECK=32
export const CUT_LEFT=1,CUT_RIGHT=2,CUT_LANES=4
export type Cut=readonly [from:number,to:number,bits:number]
export type Mark=readonly [kind:number,at:number,sign:number]
export type Turn=readonly [end:number,length:number,...lanes:number[]]
type Heights=Pick<Tile,'x'|'z'|'h'>

export interface Street {
  kind:RoadClass
  rank:number
  flags:number
  lanes:number
  forward:number
  speed:number
  start:number
  length:number
  bounds:readonly [minX:number,maxX:number,minZ:number,maxZ:number,width:number]
  cuts:Cut[]
  marks:Mark[]
  turns:Turn[]
  at(s:number):Section
}
// Kerb distances run left and right of the drawn line, in the direction of travel.
export interface Section {x:number;z:number;nx:number;nz:number;left:number;right:number;y?:number
  /** Metres from the kerb to the middle of the footway, where it is known. */
  walk?:number}

function triples(flat:unknown):[number,number,number][]{
  if(flat===undefined)return []
  if(!numbers(flat)||flat.length%3)throw Error('Bad RC street list')
  const out:[number,number,number][]=[]
  for(let i=0;i<flat.length;i+=3)out.push([flat[i],flat[i+1],flat[i+2]])
  return out
}

export function readStreet(row:unknown):Street{
  if(!list(row)||!numbers(row.slice(0,6))||row.length<7)throw Error('Bad RC street')
  const head=row.slice(0,6)
  if(!numbers(head))throw Error('Bad RC street')
  const [code,flags,lanes,forward,speed,start]=head
  const kind=CLASSES[code],flat=row[6],turns=row[9],levels=row[10]
  if(!kind||!numbers(flat)||flat.length<8||flat.length%4)throw Error('Bad RC street line')
  const n=flat.length/4,p=new Float64Array(n*7)
  // x, z, left, right, station, then a unit normal.
  const last=[0,0,0,0]
  let minX=Infinity,maxX=-Infinity,minZ=Infinity,maxZ=-Infinity,width=0
  for(let i=0;i<n;i++){
    for(let j=0;j<4;j++)p[i*7+j]=(last[j]+=flat[i*4+j])*.01
    const x=p[i*7],z=p[i*7+1],w=p[i*7+2]+p[i*7+3]
    if(x<minX)minX=x
    if(x>maxX)maxX=x
    if(z<minZ)minZ=z
    if(z>maxZ)maxZ=z
    if(w>width)width=w
    if(i)p[i*7+4]=p[i*7-3]+Math.hypot(x-p[i*7-7],z-p[i*7-6])
  }
  for(let i=0;i<n;i++){
    const a=Math.max(0,i-1)*7,b=Math.min(n-1,i+1)*7
    const d=Math.hypot(p[b]-p[a],p[b+1]-p[a+1])||1
    p[i*7+5]=-(p[b+1]-p[a+1])/d
    p[i*7+6]=(p[b]-p[a])/d
  }
  if(levels!==undefined&&(!numbers(levels)||levels.length&&levels.length!==n))throw Error('Bad RC street deck')
  const y=levels?.length?levels:undefined
  const length=p[n*7-3]
  let k=0
  function at(s:number):Section{
    const t=Math.max(0,Math.min(length,s))
    while(k<n-2&&p[k*7+11]<t)k++
    while(k>0&&p[k*7+4]>t)k--
    const a=k*7,b=a+7,u=(t-p[a+4])/(p[b+4]-p[a+4]||1)
    const mix=(j:number)=>p[a+j]+(p[b+j]-p[a+j])*u
    const nx=mix(5),nz=mix(6),d=Math.hypot(nx,nz)||1
    return {x:mix(0),z:mix(1),nx:nx/d,nz:nz/d,left:mix(2),right:mix(3),
      ...(y&&{y:(y[k]+(y[k+1]-y[k])*u)*.01})}
  }
  const lanesOf=(row:unknown):Turn=>{
    if(!numbers(row)||row.length<3)throw Error('Bad RC street turns')
    return [row[0]*.1,row[1]*.1,...row.slice(2)]
  }
  if(turns!==undefined&&!list(turns))throw Error('Bad RC street turns')
  return {kind,rank:code,flags,lanes,forward,speed,start:start*.1,length,bounds:[minX,maxX,minZ,maxZ,width],at,
    cuts:triples(row[7]).map(([a,b,bits])=>[a*.1,b*.1,bits]),
    marks:triples(row[8]).map(([type,s,sign])=>[type,s*.1,sign]),
    turns:(turns??[]).map(lanesOf)}
}
export function readStreets(rows:unknown):Street[]{
  if(rows===undefined)return []
  if(!list(rows))throw Error('Bad RC streets')
  return rows.map(readStreet)
}
const known=new WeakMap<object,readonly Street[]>()
/** The streets of a tile, read once. */
export function streetsOf(rows:unknown):readonly Street[]{
  if(!list(rows))return []
  let streets=known.get(rows)
  if(!streets)known.set(rows,streets=readStreets(rows))
  return streets
}

export interface Barrier {kind:number;height:number;points:[number,number,number?][]}
export function readBarriers(rows:unknown):Barrier[]{
  if(rows===undefined)return []
  if(!list(rows))throw Error('Bad RC barriers')
  return rows.map(row=>{
    if(!list(row)||typeof row[0]!=='number'||typeof row[1]!=='number'||!numbers(row[2])||row[2].length%2||row[2].length<4)
      throw Error('Bad RC barrier')
    const flat=row[2],y=row[3]
    if(y!==undefined&&(!numbers(y)||y.length*2!==flat.length))throw Error('Bad RC barrier deck')
    const points:Barrier['points']=[]
    let x=0,z=0
    for(let i=0;i<flat.length;i+=2)points.push([(x+=flat[i])*.01,(z+=flat[i+1])*.01,y&&y[i/2]*.01])
    return {kind:row[0],height:row[1]*.01,points}
  })
}

export const ground=(tile:Heights,x:number,z:number)=>
  elevation(tile.h,Math.max(0,Math.min(192,x)),Math.max(0,Math.min(192,z)))

// Stretches of one street where none of the given lines are interrupted.
export function open(street:Street,bits:number,from=0,to=street.length):[number,number][]{
  let out:[number,number][]=[[from,to]]
  for(const [a,b,cut] of street.cuts){
    if(!(cut&bits))continue
    out=out.flatMap(([p,q]):[number,number][]=>b<=p||a>=q?[[p,q]]:[[p,a],[b,q]])
      .filter((r):r is [number,number]=>r[1]-r[0]>.05)
  }
  return out
}
