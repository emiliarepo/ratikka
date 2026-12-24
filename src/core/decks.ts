// How much platform a train has before and after its stopping place, measured on the map.
import {list,numbers,record} from './rc.js'
import type {Route} from './route.js'

/** Metres of platform behind the stopping place and ahead of it, along the track. */
export type Deck=readonly [behind:number,ahead:number]
type Floor=(x:number,z:number)=>boolean

// Doors close to the edge matter. A platform that starts farther out than this is out of reach.
const EDGE=2.8,STEP=2,FARTHEST=240
// The yard of Helsinki Central is drawn in a frame of its own. See docs/commuter-rail.md.
const TURN=.052,YARD=[-200,-100] as const

function island(points:readonly unknown[]):Floor|undefined{
  const ring=points.flatMap(p=>numbers(p)&&p.length>2?[[p[0],p[2]] as const]:[])
  if(ring.length<3)return
  const xs=ring.map(p=>p[0]),zs=ring.map(p=>p[1])
  const west=Math.min(...xs),east=Math.max(...xs),north=Math.min(...zs),south=Math.max(...zs)
  return (x,z)=>{
    if(x<west||x>east||z<north||z>south)return false
    let inside=false
    for(let i=0,j=ring.length-1;i<ring.length;j=i++){
      const [a,b]=ring[i],[c,d]=ring[j]
      if(b>z!==d>z&&x<(c-a)*(z-b)/(d-b)+a)inside=!inside
    }
    return inside
  }
}
function yard(spans:readonly unknown[]):Floor{
  const c=Math.cos(TURN),s=Math.sin(TURN)
  const decks=spans.flatMap(p=>list(p)&&p[0]==='deck'&&numbers(p.slice(1))&&p.length===8?[p.slice(1) as number[]]:[])
  return (x,z)=>{
    const u=(x-YARD[0])*c-(z-YARD[1])*s,v=(x-YARD[0])*s+(z-YARD[1])*c
    return decks.some(([,a,b,l,m,r,t])=>{
      const f=(a-v)/(a-b)
      return f>=0&&f<=1&&u>=l+(m-l)*f&&u<=r+(t-r)*f
    })
  }
}
function floors(paths:unknown):Floor[]{
  if(!record(paths))return []
  const {rata,yard:station}=paths
  const islands=record(rata)&&list(rata.islands)?rata.islands.flatMap(i=>record(i)&&list(i.points)?island(i.points)??[]:[]):[]
  return islands.length&&record(station)&&list(station.spans)?[...islands,yard(station.spans)]:islands
}

/** Tell every stop of a train how long its platform is. Without platforms on the map, the stops stay as they are. */
export function measureDecks(paths:unknown,routes:Readonly<Record<string,Route>>){
  const all=floors(paths)
  if(!all.length)return
  const known=new Map<string,Deck>()
  for(const route of Object.values(routes)){
    if(route.vehicle!=='sm5'||route.far)continue
    route.stops=route.stops.map(stop=>{
      if(stop.edge)return stop
      const {x,z,tx,tz}=route.pose(stop.s),id=[x,z,tx*50,tz*50,stop.side].map(Math.round).join()
      let deck=known.get(id)
      if(!deck){
        const reach=(way:1|-1)=>{
          let end=0
          // One gap of a sample can be a seam between two parts.
          for(let d=0;d<=FARTHEST&&d-end<=2*STEP;d+=STEP){
            const p=route.pose(stop.s+way*d,stop.side*EDGE)
            if(all.some(on=>on(p.x,p.z)))end=d
          }
          return end
        }
        known.set(id,deck=[reach(-1),reach(1)])
      }
      return {...stop,deck}
    })
  }
}
