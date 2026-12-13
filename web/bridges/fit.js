import {frame} from './frame.js'
import {length} from './profile.js'

// Intersect the actual path segments with a deck station plane. Start near
// the linearly estimated station, then follow the path to the bracketing pair.
// This avoids any assumption that the two rails have equal arc lengths.
function railHeight(route,guess,p,dir) {
  const [x,y,z]=p(0), [X,,Z]=p(0,0,1)
  const q=route.points
  const distance=i=>dir*((q[i][0]-x)*(X-x)+(q[i][2]-z)*(Z-z))
  let i=Math.floor(guess*(q.length-1)/route.length)
  while(i>0 && distance(i)>0)i--
  while(i<q.length-2 && distance(i+1)<0)i++
  const a=distance(i),b=distance(i+1)
  if(a>0 || b<0 || b<=a)throw new Error('Bridge outside route')
  return q[i][1]-y+(q[i+1][1]-q[i][1])*a/(a-b)
}

export function fitBridges(bridges,routes) {
  return bridges.map(b=>{
    if(b.heights)return b
    const n=Math.ceil(length(b)*4)
    const heights=Array.from({length:n+1},(_,i)=>{
      const f=i/n,p=frame(b,f*length(b))
      return [railHeight(routes['12-1'],b.r1+(b.r0-b.r1)*f,p,-1),
              railHeight(routes['12-0'],b.s0+(b.s1-b.s0)*f,p,1)]
    })
    return {...b,heights}
  })
}
