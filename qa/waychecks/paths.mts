import type {Bridge as RouteBridge} from '../../web/core/route.js'
import type {Crossing} from '../../web/town/ground/spatial.js'
import type {DeckProfile,Lane} from '../../web/town/bridges/profile.js'

// These commands can inspect exported web folders without relying on the
// checked-out client's runtime validators or on its browser import map.
export const record=(value:unknown):value is Record<string,unknown>=>
  typeof value==='object'&&value!==null&&!Array.isArray(value)
const finite=(value:unknown):value is number=>typeof value==='number'&&Number.isFinite(value)
export const list=(value:unknown):value is unknown[]=>Array.isArray(value)
export const numbers=(value:unknown):value is number[]=>list(value)&&value.every(finite)

export type FittableBridge=DeckProfile & Required<Pick<RouteBridge,'s0'|'s1'|'r0'|'r1'>>
type Face=Crossing['faces'][number]
export type AuditCrossing=Pick<Crossing,'way'|'faces'|'outline'> & {depth?:number}
const isLane=(value:unknown):value is Lane=>
  value==='walk'||value==='road'||value==='cycle'||value==='track'||value==='divider'
const isBand=(value:unknown):value is [Lane,number,'grain'|'pave']=>
  list(value)&&value.length===3&&isLane(value[0])&&finite(value[1])&&(value[2]==='grain'||value[2]==='pave')
export const isPair=(value:unknown):value is [number,number]=>numbers(value)&&value.length===2
const isFace=(value:unknown):value is Face=>
  list(value)&&value.length===3&&finite(value[0])&&typeof value[1]==='string'&&numbers(value[2])

function fittableBridge(value:unknown):value is FittableBridge{
  if(!record(value))return false
  const {way,kind,a,b,left,right,s0,s1,r0,r1,points,heights,surface,pylon}=value
  return typeof way==='string'&&typeof kind==='string'&&finite(a)&&finite(b)&&finite(left)&&finite(right)&&
    finite(s0)&&finite(s1)&&finite(r0)&&finite(r1)&&list(points)&&points.every(p=>numbers(p)&&p.length===5)&&
    (pylon===undefined||finite(pylon))&&
    (heights===undefined||(list(heights)&&heights.every(h=>numbers(h)&&h.length===2)))&&
    (surface===undefined||(record(surface)&&list(surface.rows)&&surface.rows.every(numbers)&&
      list(surface.bands)&&surface.bands.every(isBand)))
}

export function bridgeFittings(bridges:unknown){
  if(!list(bridges)||!bridges.every(fittableBridge))throw Error('Invalid audit bridge geometry')
  return bridges
}

export function fittings(paths:unknown){
  if(!record(paths))throw Error('Missing audit paths')
  const {crossings}=paths
  const bridges=bridgeFittings(paths.bridges)
  if(!list(crossings))throw Error('Missing audit crossings')
  const readCrossing=(value:unknown):AuditCrossing=>{
    if(!record(value)||typeof value.way!=='string'||!list(value.faces)||!value.faces.every(isFace)||
      !list(value.outline)||!value.outline.every(isPair)||(value.depth!==undefined&&!finite(value.depth)))
      throw Error('Invalid audit crossing faces')
    return {way:value.way,faces:value.faces,outline:value.outline,depth:value.depth}
  }
  return {bridges,crossings:crossings.map(readCrossing)}
}
