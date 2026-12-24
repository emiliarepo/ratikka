import type {Object3D} from 'three'
import {works,type Work} from '../../../core/works.js'
import {MeshSolids} from '../../../town/ground/drawn-solids.js'
import type {Ground} from '../../../town/ground/spatial.js'
import type {StationHall,StationRoom,StationScenery} from '../../room.js'
import type {Point} from '../platforms/frame.js'
import {hitsDoorFrame,inDoorway,openingPoints,type StreetPortals,type StreetThreshold} from './street-portal.js'

/** Metres round a door within which what the stations draw is solid. */
const REACH=14,HEIGHT=2.5
/** Reading a big hall takes many frames, so it begins on the way there, with a few tenths of a millisecond a step. */
const BEGIN=30,SLICE=.3
const CELL=32
const cell=(x:number,z:number)=>Math.floor(x/CELL)+65536*Math.floor(z/CELL)

interface Place {readonly door:StreetThreshold,readonly at:Point,solids?:MeshSolids,reading?:Work<MeshSolids>,asked:boolean}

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
  const before=ground.passageContact,cells=new Map<number,Place[]>()
  const places=doors.flatMap(door=>openingPoints(door).map((at):Place=>({door,at,asked:false})))
  for(const place of places){
    const [x,,z]=place.at,at=(v:number)=>Math.floor(v/CELL)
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
      place.reading=MeshSolids.read(models,place.at,REACH+1)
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
    const [,y]=from
    let to:Point|undefined,frame=false,solids:MeshSolids|undefined
    for(const place of row){
      const {door,at:[a,b,c]}=place,far=Math.max(Math.abs(x-a),Math.abs(z-c))
      if(far>BEGIN)continue
      const here=far<REACH&&Math.abs(y-b)<HEIGHT
      if(!place.asked||place.reading)read(place,here&&!place.solids?Infinity:performance.now()+SLICE)
      if(!here)continue
      to??=[x,y,z]
      if(inDoorway(door,from,to))return false
      frame||=hitsDoorFrame(door,from,to)
      // Every close door has read all that is drawn here.
      solids??=place.solids
    }
    return frame||!!solids?.stops(from,x,z)
  }
  ground.passageContact=(from,x,z)=>{
    const row=cells.get(cell(x,z))
    return row&&blocked(from,x,z,row)?false:before?.(from,x,z)
  }
}
