import type {AccessRoute} from '../east-access/geometry.js'
import {SIILI_A,SIILITIE,siiliLocal,siiliMainBank,siiliWorld} from './survey.js'

// These are the outer lanes that OSM traces and the current station's
// rendered green indicators agree on. Middle retains its original stop
// display and is never used in the route-owned test.
export const siiliASignedLanes={inbound:{way:1255031416,lateral:.066},outbound:{way:1255031415,lateral:2.226}} as const
const saturate=(x:number)=>Math.min(1,Math.max(0,x))
const smooth=(x:number)=>{const v=saturate(x);return v*v*(3-2*v)}
const signedUp=new WeakMap<AccessRoute,AccessRoute>(),signedDown=new WeakMap<AccessRoute,AccessRoute>()
export function siiliASignedRoute(route:AccessRoute,inbound:boolean):AccessRoute{
  if(route.id!==SIILI_A||route.station!==SIILITIE||route.lift||route.legs.length!==1)
    throw Error('Signed Siilitie A path requires the original escalator route')
  const cache=inbound?signedUp:signedDown,prior=cache.get(route)
  if(prior)return prior
  const direction=inbound?siiliASignedLanes.inbound:siiliASignedLanes.outbound
  const b=siiliMainBank,delta=direction.lateral-b.centre
  const fitted={...route,legs:[route.legs[0].map(point=>{
    const [u,y,z]=siiliLocal(point)
    // Fan out only on the level slabs, before the actual handrails.
    const width=smooth((45.12-u)/(45.12-b.lower-.38))*
      smooth((u-25.35)/(b.upper-.41-25.35))
    return width?siiliWorld([u,y,z+delta*width]):point
  })]} satisfies AccessRoute
  cache.set(route,fitted)
  return fitted
}
