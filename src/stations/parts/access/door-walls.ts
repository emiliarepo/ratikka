import type {Object3D} from 'three'
import {works,type Work} from '../../../core/works.js'
import {MeshSolids} from '../../../town/ground/drawn-solids.js'
import type {Ground} from '../../../town/ground/spatial.js'
import type {StationHall,StationRoom,StationScenery} from '../../room.js'
import type {Point} from '../platforms/frame.js'
import {hitsDoorFrame,inDoorway,type StreetPortals,type StreetThreshold} from './street-portal.js'

/** Metres round a door within which what the stations draw is solid. */
const REACH=14,HEIGHT=2.5
/** Reading a big hall takes many frames, so it begins on the way there, with a few tenths of a millisecond a step. */
const BEGIN=30,SLICE=.3
const CELL=32
const cell=(x:number,z:number)=>Math.floor(x/CELL)+65536*Math.floor(z/CELL)

interface Place {readonly door:StreetThreshold,solids?:MeshSolids,reading?:Work<MeshSolids>,asked:boolean}

/** The openings of all street doors: those of the trunk line, of the western rooms and of the original eastern halls. */
export const streetDoors=(portals:StreetPortals|undefined,rooms:readonly StationRoom[],
  gates:readonly {readonly threshold:StreetThreshold}[]=[]):StreetThreshold[]=>
  [...portals?.doors.map(d=>d.threshold)??[],...rooms.flatMap(r=>r.thresholds),...gates.map(g=>g.threshold)]

/** Every model that a station draws at the street. */
export const stationModels=({portals,halls,westRooms,scenery,groups}:{portals?:StreetPortals,halls:readonly StationHall[],
  westRooms:readonly StationRoom[],scenery:readonly StationScenery[],groups:readonly (Object3D|undefined)[]}):Object3D[]=>
  [...new Set([...portals?.components.map(d=>d.group)??[],...halls.map(h=>h.group),...westRooms.map(r=>r.group),
    ...scenery.flatMap(s=>[s.group,s.room]),...groups])].filter(g=>!!g)

/** Lets the walls and the glass that the stations draw at their street doors stop people on the street. The doorways
 * themselves stay open, whichever station or door drew what stands in them. */
export function doorWalls(ground:Ground,doors:readonly StreetThreshold[],models:readonly Object3D[]){
  const before=ground.passageContact,places=doors.map((door):Place=>({door,asked:false})),cells=new Map<number,Place[]>()
  for(const place of places){
    const [x,,z]=place.door.point,at=(v:number)=>Math.floor(v/CELL)
    for(let i=at(x-BEGIN);i<=at(x+BEGIN);i++)for(let j=at(z-BEGIN);j<=at(z+BEGIN);j++){
      const key=i+65536*j,row=cells.get(key)
      if(row)row.push(place)
      else cells.set(key,[place])
    }
  }
  // A room that is built later draws more walls. The old ones stay until all are read again.
  works.built.add(()=>{for(const place of places)place.asked=false})
  function read(place:Place,until:number){
    if(!place.asked){
      place.asked=true
      place.reading=MeshSolids.read(models,place.door.point,REACH+1)
    }
    while(place.reading){
      const step=place.reading.next()
      if(step.done){
        place.solids=step.value
        place.reading=undefined
      }else if(performance.now()>until)return
    }
  }
  function blocked(from:Point,x:number,z:number,row:readonly Place[]){
    const to:Point=[x,from[1],z]
    let close=false,free=false
    for(const place of row){
      const {door}=place,[a,b,c]=door.point,far=Math.max(Math.abs(x-a),Math.abs(z-c))
      if(far>BEGIN)continue
      const here=far<REACH&&Math.abs(from[1]-b)<HEIGHT
      if(!place.asked||place.reading)read(place,here&&!place.solids?Infinity:performance.now()+SLICE)
      close||=here
      free||=here&&inDoorway(door,to)
    }
    if(!close||free)return false
    return row.some(({door,solids})=>{
      const [a,b,c]=door.point
      return Math.abs(x-a)<REACH&&Math.abs(z-c)<REACH&&Math.abs(from[1]-b)<HEIGHT&&
        (hitsDoorFrame(door,from,to)||solids?.stops(from,x,z))
    })
  }
  ground.passageContact=(from,x,z)=>{
    const row=cells.get(cell(x,z))
    return row&&blocked(from,x,z,row)?false:before?.(from,x,z)
  }
}
