import type {Bridge} from '../ground/spatial.js'
import type {Point} from '../../core/route.js'
import {length} from './profile.js'

// A station is a vertical plane through the compiled axis. Normalise the
// interpolated tangent before offsetting even the widest deck edge.
export function frame(b:Pick<Bridge,'a'|'b'|'points'>,s:number) {
  const p=b.points, u=Math.max(0,Math.min(1,s/length(b)))*(p.length-1)
  const i=Math.min(p.length-2,Math.floor(u))
  const [x,y,z,tx,tz]=p[i].map((v,j)=>v+(p[i+1][j]-v)*(u-i))
  const n=Math.hypot(tx,tz)
  return (r:number,h=0,along=0):Point=>[x+(tx*along-tz*r)/n,y+h,z+(tz*along+tx*r)/n]
}
