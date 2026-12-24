// How many people a place draws, from 0 to 1: the shops and cafés around it, and how much its stops are used.
export type Draw=readonly [x: number,z: number,weight: number]
/** How far a shop or a stop is felt, in metres. */
const reach=160
const bin=(x: number,z: number)=>Math.floor(x/reach)+4096*Math.floor(z/reach)

/** Weights are shops: a shop counts as one. */
export function busyness(places: readonly Draw[]){
  const cells=new Map<number,Draw[]>()
  for(const p of places){
    const key=bin(p[0],p[1]),cell=cells.get(key)
    if(cell)cell.push(p)
    else cells.set(key,[p])
  }
  return (x: number,z: number)=>{
    let sum=0
    for(let i=-1;i<=1;i++)for(let k=-1;k<=1;k++)for(const [u,v,weight] of cells.get(bin(x,z)+i+4096*k)??[])
      sum+=weight*Math.max(0,1-Math.hypot(u-x,v-z)/reach)
    return 1-Math.exp(-sum/30)
  }
}

interface Trip {date: string; departures: number[]}
interface Stopping {stops: {s: number}[]; pose(s: number): {x: number;z: number}}
/** Departures an hour in the evening rush on the first day of the week. A train brings more people than a tram. */
export function calls(routes: Readonly<Record<string,Stopping>>,timetable: {week: string; routes: Record<string,Trip[]>}): Draw[]{
  const found: Draw[]=[]
  for(const [key,trips] of Object.entries(timetable.routes)){
    const route=routes[key],day=trips.filter(t=>t.date===timetable.week)
    route?.stops.forEach(({s},i)=>{
      const hourly=day.filter(t=>t.departures[i]>=16*3600&&t.departures[i]<18*3600).length/2
      const {x,z}=route.pose(s)
      if(hourly)found.push([x,z,hourly*(/^[A-Z]/.test(key)?1.5:.5)])
    })
  }
  return found
}
