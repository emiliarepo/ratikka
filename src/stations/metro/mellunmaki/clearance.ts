import type {Tile} from '../../../town/ground/spatial.js'
import {footprint} from '../../parts/access/footprint.js'
import {subtractShellVolumes} from '../../parts/access/shell-opening.js'
import {alignment} from '../../tunnel/alignment.js'
import type {MetroDirection} from '../../../travel/metro/data.js'

// Keep the city height grid and collision walls. Only remove faces in the train envelope.
const affected=new Set([37087931,37087913,37087918,35473292,6269231,35465570,
  6269232,179138088,19854816,35323562])
// The mall belongs to the pinned D entrance tile. Keep its exact doorway and clear both branches beneath it.
const mall='bw6188896'
const shells=new Map([[37087931,mall],[37087913,mall],[37087918,mall],[35473292,mall],
  [37087914,mall],[37087912,mall],[35473293,mall],[52203583,mall],[183802460,mall],
  [6269231,'bw666255535'],[35465570,'bw666255535'],
  [6269232,'bw8041408'],[179138088,'bw8041408']])

// The ground beside a mouth reaches this far into the tunnel before it is above the roof.
const MOUTH=30
// The survey reaches 2.2 m beyond a portal on the Vuosaari branch. Allow the half-width of the compiled bed.
// The bed in front of a mouth stays, or the hole beside the ballast would show.
const LEAN=2.4,FLOOR=-.3
// Inside the lining of a tunnel, from below the sleepers to its roof.
const BORE=2.27

type Way=Pick<MetroDirection,'id'|'points'|'corridorSections'>
const wayOf=({id,points}:Way)=>alignment({id,points,stops:[]},[]).world

/** The ground cannot stand upright, so a slope of it fills every tunnel mouth. Opens the first metres of each tunnel. */
export function tunnelMouths(directions:readonly Way[]){
  return directions.flatMap(d=>{
    const world=wayOf(d),sections=d.corridorSections??[]
    return sections.flatMap(({kind,fromS,toS},i)=>{
      if(kind!=='covered')return []
      const reach=Math.min(MOUTH,toS-fromS),open=(at:number)=>sections[at]&&sections[at].kind!=='covered'
      return [...open(i-1)?[[fromS,fromS+reach,fromS-LEAN,fromS]]:[],...open(i+1)?[[toS-reach,toS,toS,toS+LEAN]]:[]].flatMap(([from,to,a,b])=>
        // A bend stays inside the lining with short pieces.
        [slab(world,a,b,BORE,FLOOR),...[0,1,2,3].map(n=>slab(world,from+n*(to-from)/4,from+(n+1)*(to-from)/4,BORE))])
    })
  }).map(({vertices,y})=>footprint([vertices],...y))
}
function slab(world:ReturnType<typeof wayOf>,from:number,to:number,half:number,low=-.49){
  const points=[world([from,0,-half]),world([to,0,-half]),world([to,0,half]),world([from,0,half])]
  return {vertices:points.map(([x,,z]):[number,number]=>[x,z]),
    y:[Math.min(points[0][1],points[1][1])+low,Math.max(points[0][1],points[1][1])+4.46] as [number,number]}
}

/** `mouths` are lines whose tunnels open too, beside those of this branch. */
export function branchClearance(directions:readonly MetroDirection[],branch:'mellunmaki'|'vuosaari'='mellunmaki',mouths:readonly Way[]=[]){
  const cuts:ReturnType<typeof footprint>[]=tunnelMouths(mouths)
  // Puotila's two halls extend past the island cut. Clip only inside their
  // walls, from the buried stair feet to the ticket floors at 7.8 and 7 m.
  if(branch==='vuosaari'&&directions.some(d=>d.stops.some(s=>s.station==='1000115'))){
    cuts.push(footprint([[
      [8086.14,-5014.66],[8084.35,-5000.78],[8060.51,-5004.05],[8062.30,-5017.93],
    ],[
      [8233.27,-4993.50],[8231.21,-4977.53],[8262.32,-4973.27],[8264.38,-4989.24],
    ]],-1.6,9))
  }
  const openings=new Map<string,{vertices:[number,number][];y:[number,number]}[]>()
  for(const d of directions){
    const world=wayOf(d)
    for(const {way,fromS,toS,kind} of d.corridorSections??[]){
      if(!way)continue
      const shell=shells.get(way)
      // metro_room fits open ground below the rails. Cutting it again exposes the sea when the ballast is hidden.
      const terrain=kind!=='open'&&(branch==='vuosaari'?kind!=='covered':affected.has(way))
      if(!terrain&&!shell)continue
      const width=kind==='covered'?2.54:1.84
      for(let s=fromS;s<toS;s+=16){
        const {vertices,y}=slab(world,s,Math.min(s+16,toS),width)
        if(terrain)cuts.push(footprint([vertices],...y))
        if(shell){
          if(!openings.has(shell))openings.set(shell,[])
          openings.get(shell)!.push({vertices,y})
        }
      }
    }
  }
  return {
    nearTerrainFragment:(x:number,z:number,size:number)=>cuts.map(c=>c.terrain(x,z,size)).join(''),
    async fitTile(tile:Tile){
      if(!tile.buildings.some(b=>openings.has(b.id)))return tile
      const buildings=tile.buildings.map(b=>{
        // Where the street covers the line, the building stands clear above it.
        let foot=Infinity
        for(let i=1;i<b.tri.length;i+=3)foot=Math.min(foot,b.tri[i]*.01)
        const volumes=openings.get(b.id)?.filter(v=>v.y[1]>foot)
        return volumes?.length?subtractShellVolumes(b,[],tile.x+96,tile.z+96,volumes):b
      })
      return {...tile,buildings}
    },
  }
}
