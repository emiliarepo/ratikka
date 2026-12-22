import type {Tile} from '../../../town/ground/spatial.js'
import {footprint} from '../../parts/access/footprint.js'
import {subtractShellVolumes} from '../../parts/access/shell-opening.js'
import {alignment} from '../../tunnel/alignment.js'
import type {MetroDirection} from '../../../travel/metro/data.js'

// Keep the city height grid and collision walls. Only remove faces in the train envelope.
const affected=new Set([37087931,37087913,37087918,35473292,27125835,35465573,6269231,35465570,
  35361698,35361697,6269232,179138088,19854816,35323562])
const shells=new Map([[6269231,'bw666255535'],[35465570,'bw666255535'],
  [6269232,'bw8041408'],[179138088,'bw8041408']])

export function branchClearance(directions:readonly MetroDirection[],branch:'mellunmaki'|'vuosaari'='mellunmaki'){
  const cuts:ReturnType<typeof footprint>[]=[]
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
    const {world}=alignment({id:d.id,points:d.points,stops:[]},[])
    for(const {way,fromS,toS,kind} of d.corridorSections??[]){
      if(!way||(branch==='vuosaari'?kind==='covered':!affected.has(way)))continue
      const width=kind==='covered'?2.54:1.84
      for(let s=fromS;s<toS;s+=16){
        const end=Math.min(s+16,toS)
        const points=[world([s,0,-width]),world([end,0,-width]),world([end,0,width]),world([s,0,width])]
        const vertices=points.map(([x,,z]):[number,number]=>[x,z])
        const y:[number,number]=[Math.min(points[0][1],points[1][1])-.49,Math.max(points[0][1],points[1][1])+4.46]
        cuts.push(footprint([vertices],...y))
        const shell=shells.get(way)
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
