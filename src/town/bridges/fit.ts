import {Points,type RouteData} from '../../core/route.js'
import type {DeckProfile} from './profile.js'
import {frame} from './frame.js'
import {length} from './profile.js'

type Rail=Pick<RouteData,'length'|'points'>
type Span=Pick<DeckProfile,'points'|'a'|'b'|'heights'> & {
  s0:number; s1:number; r0:number; r1:number
}

// Intersect the actual path segments with a deck station plane. Start near
// the linearly estimated station, then follow the path to the bracketing pair.
// This avoids any assumption that the two rails have equal arc lengths.
function railHeight(route:Rail,guess:number,p:ReturnType<typeof frame>,dir:-1|1) {
  const [x,y,z]=p(0), [X,,Z]=p(0,0,1)
  const q=Points.of(route.points)
  const distance=(i:number)=>dir*((q.x(i)-x)*(X-x)+(q.z(i)-z)*(Z-z))
  let i=Math.floor(guess*(q.length-1)/route.length)
  while(i>0 && distance(i)>0)i--
  while(i<q.length-2 && distance(i+1)<0)i++
  const a=distance(i),b=distance(i+1)
  if(a>0 || b<0 || b<=a)throw new Error('Bridge outside route')
  return q.y(i)-y+(q.y(i+1)-q.y(i))*a/(a-b)
}

type Fitted<B extends Span>=Omit<B,'heights'> & {heights:[number,number][]}

function fitted(b:Span):b is Span & {heights:[number,number][]}{
  return Array.isArray(b.heights)
}

export function fitBridges<B extends Span>(bridges:readonly B[],routes:Record<string,Rail>):Fitted<B>[] {
  return bridges.map(b=>{
    if(fitted(b))return b
    const n=Math.ceil(length(b)*4)
    const heights=Array.from({length:n+1},(_,i):[number,number]=>{
      const f=i/n,p=frame(b,f*length(b))
      return [railHeight(routes['12-1'],b.r1+(b.r0-b.r1)*f,p,-1),
              railHeight(routes['12-0'],b.s0+(b.s1-b.s0)*f,p,1)]
    })
    return {...b,heights}
  })
}
