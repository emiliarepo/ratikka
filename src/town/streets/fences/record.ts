import {list,numbers} from '../../../core/rc.js'
import type {Polygon} from '../../buildings/walls.js'

/** Written by scripts/fences.py. Codes are append-only. */
export const UNSEEN=0,PANEL=1,IRON=2,BARS=3,MESH=4,WOOD=5,RAILS=6,RENDER=7,STONE=8,BRICK=9,CONCRETE=10,PORTAL=11
export const masonry=(kind:number)=>kind>=RENDER&&kind<=CONCRETE
/** Half a garden wall. */
export const THICK=.15
/** Outlines of fences start with this. */
export const FENCE='fe'

/** `tone` is the same along the whole of a mapped fence, and picks its colour. */
export interface Enclosure {kind:number;height:number;tone:number;points:[x:number,z:number][]}
type FencedTile={x:number;z:number;enclosures?:unknown}

/** The fences and garden walls of a tile, in metres of the world. */
export function readEnclosures({x:west,z:north,enclosures}:FencedTile):Enclosure[]{
  if(enclosures===undefined)return []
  if(!list(enclosures))throw Error('Bad RC fences')
  return enclosures.map(row=>{
    if(!list(row)||row.length<4||!numbers(row.slice(0,3))||!numbers(row[3])||row[3].length%2||row[3].length<4)throw Error('Bad RC fence')
    const [kind,height,tone,flat]=row as [number,number,number,number[]],points:Enclosure['points']=[]
    let x=0,z=0
    for(let i=0;i<flat.length;i+=2)points.push([west+(x+=flat[i])*.01,north+(z+=flat[i+1])*.01])
    return {kind,height:height*.01,tone,points}
  })
}

/** What stops people at the fences of a tile: the lines that are drawn. Nobody meets the beam of a portal. */
export function fenceWalls(tile:FencedTile):[id:string,poly:Polygon][]{
  return readEnclosures(tile).flatMap(({kind,points},n)=>kind===PORTAL?[]:points.slice(1).map(([c,d],i):[string,Polygon]=>{
    const [a,b]=points[i],l=Math.hypot(c-a,d-b)||1,r=masonry(kind)?THICK:0,u=(b-d)/l*r,v=(c-a)/l*r
    return [FENCE+n+'/'+i,[r?[[a+u,b+v],[c+u,d+v],[c-u,d-v],[a-u,b-v]]:[[a,b],[c,d]]]]
  }))
}
