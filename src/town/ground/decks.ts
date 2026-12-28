import {finite,list,numbers,record} from '../../core/rc.js'
import {isTucked} from '../../core/tuck.js'
import type {Mesh} from '../../core/triangles.js'

export interface Crossing extends Mesh {
  way:string; meshLevels?:boolean; axis:number[]; outline:[number,number][]
  rim:number[][]; flanks?:number[][][]
}

// Bucket loops must advance by one even for a malformed coordinate.
export function coordinate(n:unknown):n is number {
  return finite(n)&&Number.isSafeInteger(Math.floor(n))
}
function rim(value:unknown):value is number[][] {
  return list(value)&&value.every(p=>numbers(p)&&p.length===4)
}
export function checkCrossing(value:unknown):value is Crossing {
  return record(value)&&typeof value.way==='string'&&numbers(value.axis)&&value.axis.length===8&&value.axis[4]>0&&
    list(value.outline)&&value.outline.length>=3&&value.outline.every(p=>list(p)&&p.length===2&&coordinate(p[0])&&coordinate(p[1]))&&
    rim(value.rim)&&(value.flanks===undefined||list(value.flanks)&&value.flanks.every(rim))&&
    (value.meshLevels===undefined||typeof value.meshLevels==='boolean')&&
    list(value.faces)&&value.faces.every(f=>list(f)&&finite(f[0])&&typeof f[1]==='string'&&
      list(f[2])&&f[2].length%9===0&&f[2].every(coordinate))
}

const sound=new WeakSet<object>()
/** Every ground asks for the same decks. Those that rest in one block do not change, and looking at them again would
 * unpack thousands of lists. */
export const soundDeck=(value:object)=>sound.has(value)
/** These passed the check before they came here. */
export const vouchFor=(decks:readonly object[])=>{for(const deck of decks)if(isTucked(deck,'outline'))sound.add(deck)}
export function crossing(value:unknown):value is Crossing {
  if(record(value)&&sound.has(value))return true
  const good=checkCrossing(value)
  if(good&&isTucked(value,'outline'))sound.add(value)
  return good
}
