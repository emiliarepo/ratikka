import {Box3,ShapeUtils,Triangle,Vector2,Vector3,type Group} from 'three'
import type {Tile} from '../../../town/ground/spatial.js'
import type {MappedStationWalk} from '../../../travel/metro/journey.js'
import {connectHall} from '../../metro/west/registration.js'
import {stationRoom,type Site} from '../../room.js'
import {footprint} from '../access/footprint.js'
import type {StreetPortal} from '../access/street-portal.js'
import type {Point,Station} from '../platforms/frame.js'
import type {HallAxis} from './axis.js'
import {hallRoom,requireStation} from './room.js'

type Corner=[number,number]

/** One door in the slanted glass front of a hall, with paving that slopes to the street. */
export interface GlazedDoor {
  /** A point on the front, in the metres of the hall, and how far along it the middle of the door is. */
  readonly u:number
  readonly v:number
  readonly along?:number
  /** The way out. */
  readonly normal:readonly [number,number]
  /** Levels at the sill and at the far edge of the paving. */
  readonly level:number
  readonly toe:number
  readonly halfWidth:number
  readonly apronWidth:number
  readonly apronEnd:number
}

/** d runs out of the door and lateral along it. */
export function doorFrame({u,v,along=0,normal:[a,b],level,toe,apronEnd}:GlazedDoor){
  const grade=(level-toe)/apronEnd
  const entrance=(d:number,lateral=0):Corner=>[u+d*a-(along+lateral)*b,v+d*b+(along+lateral)*a]
  const [x,z]=entrance(0)
  return {grade,entrance,
    doorway:(p:number,q:number)=>({d:(p-x)*a+(q-z)*b,lateral:(q-z)*a-(p-x)*b}),
    apronHeight:(d:number)=>level-grade*Math.max(0,Math.min(apronEnd,d)),
  }
}

/** Triangles over a floor outline. */
export function planTriangles(plan:readonly Corner[]){
  return ShapeUtils.triangulateShape(plan.map(p=>new Vector2(...p)),[])
}

interface GlazedEntrance {
  readonly station:Station
  readonly name:string
  readonly axis:HallAxis
  readonly door:GlazedDoor
  readonly entrance:string
  readonly streetName:string
  /** Where a visitor starts: out from the door and along it. */
  readonly start:Corner
  /** What the ground must leave free, the outline of the hall apart. */
  readonly openings:readonly (readonly Corner[])[]
  readonly hall:readonly Corner[]
  readonly top:number
  readonly group:Group
  readonly walk:MappedStationWalk
  pavement(u:number,v:number,y:number):number|undefined
  /** Checks the street and opens the map building. */
  fit(tile:Tile):Tile|Promise<Tile>
  update(seconds:number):void
  dispose():void
}

export function glazedEntrance({station,name,axis,door,entrance:id,streetName,start,openings,hall,top,group,walk,
  pavement,fit,update,dispose}:GlazedEntrance){
  const {level,halfWidth,apronWidth,apronEnd,normal:[a,b]}=door
  const {entrance,doorway,apronHeight,grade}=doorFrame(door),{world,local,dx,dz}=axis
  function streetPoint(d:number,lateral=0){
    const [u,v]=entrance(d,lateral)
    return world(u,apronHeight(d),v)
  }
  /** The map building must leave these boxes free. They follow the slope of the paving. */
  function checkClearance(tile:Tile,buildings:Tile['buildings'],boxes:readonly Box3[]){
    const passage=new Box3(new Vector3(0,.04,-apronWidth+.01),new Vector3(apronEnd,2.1,apronWidth-.01))
    const all=[passage,...boxes],face=new Triangle()
    for(const building of buildings){
      const mesh=building.renderTri??building.tri
      function vertex(p:Vector3,i:number){
        const {d,lateral}=doorway(...local(tile.x+96+mesh[i]*.01,tile.z+96+mesh[i+2]*.01))
        p.set(d,mesh[i+1]*.01-level+d*grade,lateral)
      }
      for(let i=0;i<mesh.length;i+=9){
        vertex(face.a,i);vertex(face.b,i+3);vertex(face.c,i+6)
        if(all.some(box=>box.intersectsTriangle(face)))throw Error('Obstructed '+name+' A passage: '+building.id)
      }
    }
  }
  function portal(surfaceKey:string){
    const outward=Math.atan2(dx*a-dz*b,-dz*a-dx*b)
    const flat=([u,v]:Corner):Corner=>{
      const [x,,z]=world(u,level,v)
      return [x,z]
    }
    const apron=[entrance(0,-apronWidth),entrance(apronEnd,-apronWidth),entrance(apronEnd,apronWidth),entrance(0,apronWidth)]
    const rim=hall.map(flat)
    const terrainCut=footprint([...[apron,...openings].map(o=>o.map(flat)),
      ...planTriangles(rim).map(face=>face.map(i=>rim[i]))],level-1,top,.005).terrain
    return {station:station.id,label:'A',entrance:id,streetName,roomName:name+' · A',surfaceKey,group,
      contact:walk.contact,contains:walk.contains,update,dispose,
      threshold:{point:streetPoint(0),outward,halfWidth},streetStart:streetPoint(...start),
      streetStartBearing:outward+Math.PI,terrainCut,
      async fitTile(tile){return fit(tile)},
      streetSurface(x,z,y){
        const floor=pavement(...local(x,z),y)
        if(floor!==undefined)return {x,y:floor,z,blocked:false,kind:'metro-access'}
      },
      streetMove(from,x,z){
        const [u,v]=local(x,z)
        if(walk.contact.obstructed(from,[x,from[1],z]))return false
        return pavement(u,v,from[1])
      }} satisfies StreetPortal
  }
  return {streetPoint,checkClearance,portal}
}

type Access=Parameters<typeof hallRoom>[1]&{portal(surfaceKey:string):StreetPortal&Required<Pick<StreetPortal,'fitTile'>>}

/** A station with one glazed door. It keeps the door shut where the street does not fit. */
export function glazedStation<A extends Access>({id,name,tile:key,shell,landing,sight,centre,build}:{
  readonly id:string
  readonly name:string
  readonly tile:string
  /** The map building whose front the view draws itself. Collision keeps the mapped walls. */
  readonly shell:string
  /** Where the door leads to on the platform. */
  landing(station:Station):Point
  /** The street shows from above this level. */
  readonly sight:number
  readonly centre?:(station:Station)=>Point
  build(station:Station,quality:'light'|'high',closed:boolean,defer?:boolean):A
}){
  const near=(station:Station,room:A)=>hallRoom(station,room,centre?.(station))
  function closedRoom(stations:readonly Station[],quality:'light'|'high'){
    const station=requireStation(stations,id,name)
    return near(station,build(station,quality,true))
  }
  async function fitStreet(station:Station,quality:'light'|'high',surfaceKey:string,tile?:Tile,defer=false){
    const room=build(station,quality,false,defer)
    try{
      if(tile?.key!==key)throw Error('Missing '+name+' A street tile')
      const door=room.portal(surfaceKey),fitted=await door.fitTile(tile)
      return {open:true as const,room,door,tile:fitted}
    }catch(error){
      room.dispose()
      return {open:false as const,room:closedRoom([station],quality),reason:String(error)}
    }
  }
  async function open({stations,quality,ground,reader,suppressed,onApproach}:Site){
    if(!ground.keys.has(key))return stationRoom(closedRoom(stations,quality))
    const station=requireStation(stations,id,name)
    const fit=await fitStreet(station,quality,'15-0',await reader.read(key).catch(()=>undefined),onApproach)
    if(!fit.open){
      console.warn(fit.reason)
      return stationRoom(fit.room)
    }
    const {room,door}=fit,replaced=!suppressed.has(shell)
    if(replaced)suppressed.add(shell)
    function dispose(){
      if(replaced)suppressed.delete(shell)
      room.dispose()
    }
    return stationRoom({...near(station,room),street:{cut:door.terrainCut,fitTile:door.fitTile},streetSight:([,y])=>y>sight,
      ...connectHall(station,ground,[door],dispose,()=>landing(station))})
  }
  return {closedRoom,fitStreet,open}
}
