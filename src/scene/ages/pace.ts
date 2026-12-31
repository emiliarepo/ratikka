import {clamp,smooth} from '../../core/route.js'

/** Seconds of the film. */
export const FILM=30
/** The year in which nothing is left of the houses that the city knows by year, and today. */
export const FIRST=1750,TODAY=2026
/** Moments of the film and their years. The way back is slow where most is taken down, and the way home runs faster and faster. */
const WAY:readonly (readonly [t:number,year:number])[]=[[0,TODAY],[1.2,TODAY],[5.6,1962],[8.6,1928],[12.4,1892],[14.2,1820],[15.6,FIRST],[19.6,FIRST],[22.4,1800],[24.6,1893],[26.2,1950],[27.8,TODAY],[FILM,TODAY]]
/** Slopes that never carry the curve beyond a knot, so that no year comes twice on one way. */
const slopes=WAY.map((_,i)=>{
  if(!i||i===WAY.length-1)return 0
  const [a,b,c]=WAY.slice(i-1,i+2),before=(b[1]-a[1])/(b[0]-a[0]),after=(c[1]-b[1])/(c[0]-b[0])
  return before*after<=0?0:2*before*after/(before+after)
})
/** The year that a moment of the film shows. */
export function yearAt(t:number){
  const i=clamp(WAY.findLastIndex(([at])=>at<=t),0,WAY.length-2),[a,from]=WAY[i],[b,to]=WAY[i+1],d=b-a,u=clamp((t-a)/d,0,1),v=1-u
  return from*v*v*(1+2*u)+to*u*u*(3-2*u)+d*(slopes[i]*u*v*v-slopes[i+1]*u*u*v)
}
/** Years that a house takes to go up. At a standstill it is a real building site, and while the years fly by the eye still gets more than a second of it. */
const LEAST=1.5,MOST=46,SEEN=1.25
export const takesAt=(t:number)=>clamp(Math.abs(yearAt(t+.25)-yearAt(t-.25))/.5*SEEN,LEAST,MOST)
/** Years that a hand on the slider covers in a second, as the same measure. */
export const takesBy=(speed:number)=>clamp(Math.abs(speed)*SEEN,LEAST,MOST)
/** The share of people and cars of today that have gone from the street. They leave one by one before 1990. */
export const goneIn=(year:number)=>smooth((TODAY-1-year)/26)
