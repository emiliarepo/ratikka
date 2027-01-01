import {Mesh,MeshLambertMaterial,Vector3,type Group} from 'three'
import {Fn,diffuseColor,float,max,mix,normalWorld,output,positionWorld,smoothstep,vec3} from 'three/tsl'
import {dress,ink,painted} from '../../../render/dress.js'
import {stationPower} from '../../../render/current.js'
import type {Shape} from '../../../render/gpu/lit.js'
import {steady} from '../../../render/gpu/nodes.js'
import {PLAIN,lampsOnFloor,lightRooms,roomLights,tracedRooms,withRoom,type LitRoom,type RoomSource,type Triple} from '../../../render/optics/rooms.js'
import {LAMP,type stationFrame} from './frame.js'
import {ribbon} from './illumination.js'
import {trodden} from './surfaces.js'

type Frame=Pick<ReturnType<typeof stationFrame>,'world'|'length'>
/** Metres of a hall that make one box with lamps of its own, metres from its middle to the walls behind the tracks, and how far it reaches below and above the platform. */
const PIECE=10,ACROSS=22.5,BED=1.75,VAULT=8.4
/** How much light a face of a lamp sends for the colour that it is drawn in, and how bright the eye sees it. */
const SENDS=22,SHOWN=1.45
/** Square metres up to which a lamp is a spot, and how much such a one sends to all sides. Its beam lies on the rock overhead. */
const SMALL=.06,SPOT=5
/** Tubes are a little cooler than the eye expects of a room. */
const TUBE:Triple=[.95,1,1.05]
/** Pale stone and painted concrete throw half of the light back. */
const WALLS=.5
/** How rough worn terrazzo is. */
const FLOOR=.3

const corner=new Vector3(),from=new Vector3(),side=new Vector3(),up=new Vector3()
/** The faces of the lamps that hang in a station. A box counts once, by the face that looks down. */
export function lampsOf(group:Group):RoomSource[]{
  const out=new Map<string,RoomSource>()
  for(const mesh of group.children){
    if(!(mesh instanceof Mesh&&mesh.material instanceof MeshLambertMaterial&&mesh.material.userData.ofRoom&&!mesh.material.map))continue
    const {position:p,color:c}=mesh.geometry.attributes
    for(let i=0;i+3<p.count;i+=4){
      if(Math.min(c.getY(i),c.getY(i+2))<LAMP)continue
      from.fromBufferAttribute(p,i)
      const a=side.fromBufferAttribute(p,i+1).sub(from).divideScalar(2).clone(),b=up.fromBufferAttribute(p,i+3).sub(from).divideScalar(2).clone()
      const down=a.clone().cross(b)
      if(Math.abs(down.y)<.8*down.length())continue
      corner.fromBufferAttribute(p,i+2).add(from).divideScalar(2)
      const name=Math.round(corner.x*20)+'/'+Math.round(corner.z*20),known=out.get(name)
      if(known&&known.at[1]<=corner.y)continue
      const [s,t]=down.y<0?[a,b]:[b,a]
      if(4*down.length()<SMALL)out.set(name,{at:corner.toArray() as Triple,ink:[SPOT,SPOT*.96,SPOT*.88],size:.1})
      else out.set(name,{at:[corner.x,corner.y-.02,corner.z],a:s.toArray() as Triple,b:t.toArray() as Triple,ink:[c.getX(i)*SENDS*TUBE[0],c.getY(i)*SENDS*TUBE[1],c.getZ(i)*SENDS*TUBE[2]]})
    }
  }
  return [...out.values()]
}
/** The hall in pieces along its platform, each with the lamps that hang in it. */
export function piecesOf({world,length}:Frame,from:number,lamps:readonly RoomSource[]):LitRoom[]{
  const n=Math.round((length-from)/PIECE),long=(length-from)/n,[ax,y,az]=world([from,0,0]),[bx,,bz]=world([length,0,0])
  const far=Math.hypot(bx-ax,bz-az),cos=(bx-ax)/far,sin=(az-bz)/far
  return Array.from({length:n},(_,i)=>{
    const [x,,z]=world([from+(i+.5)*long,0,0])
    const sources=lamps.filter(({at})=>{
      const u=((at[0]-ax)*cos-(at[2]-az)*sin)/far*n
      return Math.min(n-1,Math.max(0,Math.floor(u)))===i
    })
    return {x,z,cos,sin,u:far/n/2,v:ACROSS,low:y-BED,high:y+VAULT,sources,keeps:WALLS,deep:true}
  })
}

/** Lamps, and the band with the name of the station, which is lit from behind. */
const lamps=smoothstep(LAMP,LAMP+.06,ink.g),glows=max(lamps,ribbon)
/** What falls on a place before any ray has come. */
const waiting=Fn(()=>{
  const {of,guess}=roomLights(),n=normalWorld.toVar(),p=positionWorld
  return guess(p,n,of(p.add(n.mul(.1))).toVar(),()=>vec3(0)).div(Math.PI)
})
const shapeOf=(floor:boolean):Shape=>({directDiffuse,directSpecular,indirectDiffuse,indirectSpecular})=>{
  for(const part of [directDiffuse,directSpecular,indirectSpecular])part.assign(vec3(0))
  indirectDiffuse.assign(diffuseColor.rgb.mul(mix(waiting(),vec3(PLAIN),tracedRooms)).mul(glows.oneMinus()).mul(stationPower()))
  if(floor)directSpecular.assign(lampsOnFloor(float(FLOOR),.25).mul(stationPower()))
}
/** Has the light of a station traced. Its batches hold their plain paint, see `followLight`. */
export function followHall(group:Group,frame:Frame,start=0){
  const plain=shapeOf(false),floor=shapeOf(true)
  for(const mesh of group.children){
    if(!(mesh instanceof Mesh&&mesh.material instanceof MeshLambertMaterial&&mesh.material.userData.ofRoom))continue
    const m=mesh.material,ground=!!m.userData.platformFloor
    steady(dress(m,{...ground?{colorNode:trodden(painted,8,.17)}:{},
      emissiveNode:max(ink,0).mul(mix(1,SHOWN,lamps)).mul(glows),outputNode:withRoom(output,glows.oneMinus())},ground?floor:plain))
    if(ground)Object.assign(m,{polish:float(FLOOR)})
  }
  return lightRooms(piecesOf(frame,start,lampsOf(group)),group)
}
