import {Box3,Group,ShapeUtils,Triangle,Vector2,Vector3} from 'three'
import {localSurface,type Ground,type Tile} from '../../core/spatial.js'
import {occupied} from '../../core/walls.js'
import {footprint} from '../access/footprint.js'
import {cutStreetShell} from '../access/shell-opening.js'
import type {StreetPortal} from '../access/street-portal.js'
import {orientedLift} from '../access/lift-car.js'
import {escalatorHeight,escalatorSpeed} from '../escalator/index.js'
import type {MappedStationWalk} from '../journey.js'
import type {Point,Station} from '../stations/frame.js'
import {connectHall,hallView} from '../west/registration.js'
import {hallContact,insideFloor} from '../west/contact.js'
import {kaitaaView} from './view.js'
import {apronEnd,apronWidth,apronHeight,besideDoor,entrance,halfWidth,normalU,normalV,pavement,
  bank,cars,depth,doorway,floors,hall,liftU,lower,opening,platform,readers,underpass,upper} from './plan.js'

const streetTile='-74_11',shell='bw989146920'

export async function fitKaitaaStreet(station:Station,quality:'light'|'high',surfaceKey:string,tile?:Tile,defer=false){
  const room=buildAccess(station,quality,false,defer)
  try{
    if(tile?.key!==streetTile)throw Error('Missing Kaitaa A street tile')
    const door=room.portal(surfaceKey)
    const fitted=await door.fitTile(tile)
    return {open:true as const,room,door,tile:fitted}
  }catch(error){
    room.dispose()
    return {open:false as const,room:kaitaaRoom([station],quality),reason:String(error)}
  }
}

export function kaitaaAccess(station:Station,quality:'light'|'high'){
  return buildAccess(station,quality,false)
}

export function kaitaaRoom(stations:readonly Station[],quality:'light'|'high'){
  const station=stations.find(s=>s.id==='2000108')
  if(!station)throw Error('Missing Kaitaa platform')
  return localRoom(station,buildAccess(station,quality,true))
}

export async function kaitaaTerrainRoom(stations:readonly Station[],quality:'light'|'high',
  city:{ground:Ground;reader:{read(key:string):Promise<Tile>}},defer=false){
  const station=stations.find(s=>s.id==='2000108')
  if(!station)throw Error('Missing Kaitaa platform')
  const tile=await city.reader.read(streetTile).catch(()=>undefined)
  const fit=await fitKaitaaStreet(station,quality,'15-0',tile,defer)
  if(!fit.open){
    console.warn(fit.reason)
    return {room:fit.room}
  }
  const {room,door}=fit
  return {door,room:{...localRoom(station,room),streetSight:([,y]:Point)=>y>hall-2,
    ...connectHall(station,city.ground,[door],room.dispose,()=>room.world(-5,platform,-3.4))}}
}

function localRoom(station:Station,room:ReturnType<typeof kaitaaAccess>){
  const {group,walk,dispose}=room
  const [x,,z]=station.platform[1]
  return {station:station.id,group,walk,dispose,residency:room.residency,crossing:()=>undefined,streetSight:()=>false,
    update(eye:{x:number;z:number},seconds:number){
      group.visible=Math.hypot(eye.x-x,eye.z-z)<300
      if(group.visible)room.update(seconds)
    }}
}

function buildAccess(station:Station,quality:'light'|'high',closed:boolean,defer=false){
  if(station.id!=='2000108')throw Error('Expected Kaitaa')
  // Positive u leaves the island perpendicular to its actual northeast edge.
  const [,b,c]=station.platform
  const x0=(b[0]+c[0])/2,z0=(b[2]+c[2])/2
  const span=Math.hypot(b[0]-c[0],b[2]-c[2])
  const dx=(b[2]-c[2])/span,dz=(c[0]-b[0])/span
  function world(u:number,y:number,v:number):Point{return [x0+u*dx-v*dz,y,z0+u*dz+v*dx]}
  function plan(x:number,z:number):[number,number]{
    return [(x-x0)*dx+(z-z0)*dz,(z-z0)*dx-(x-x0)*dz]
  }
  const view=hallView(station,defer,()=>kaitaaView(quality,closed))
  view.group.position.set(x0,0,z0)
  view.group.rotation.y=Math.atan2(-dz,dx)
  const lifts=cars.map(v=>{
    const [x,,z]=world(liftU,0,v)
    return orientedLift({cx:0,cz:0,width:1.04,depth,door:.75,upperSide:1,levels:[hall,platform],
      travel:12,atBottom:true,glazed:true,name:'Kaitaa · Hissi',cab:'Hissikori',hint:'Kaitaa · A',
      destinations:['1 · Kaitaantie','M · Metro']},[x,z],[dx,dz])
  })
  const group=new Group()
  group.add(view.group,...lifts.map(l=>l.group))
  const {run,rise,centre,foot,head}=bank
  function belt(u:number,v:number,y:number){
    const direction=v<centre?-1:1
    if(u<foot||u>head||Math.abs(v-centre-direction*.9)>.49)return
    const height=platform+escalatorHeight(u-foot,run,rise)
    if(Math.abs(y-height)<.18)return {height,speed:direction*escalatorSpeed(run,rise)}
  }
  const contains=([x,,z]:Point)=>{
    const [u,v]=plan(x,z)
    return u>-.55&&u<42&&v> -15.4&&v<2.8||
      u>foot-.55&&u<=-.55&&Math.abs(v-centre)<2.15
  }
  const walk:MappedStationWalk={contains,contact:hallContact(lifts,contains,'Kaitaa · A · Kaitaantie',
    (from,x,z)=>{
      const [u,v]=plan(x,z),y=from[1]
      const lane=belt(u,v,y)
      if(lane)return lane.height
      if(u<=0&&u>=foot-2&&Math.abs(v)<span/2-.4&&Math.abs(y-platform)<.15){
        if(u>-.25&&(v<opening.left+.25||v>opening.right-.25))return
        if(u>=foot&&u<underpass+.25&&Math.abs(v-centre)<2.15)return
        return platform
      }
      if(closed&&Math.abs(y-hall)<.15&&doorway(u,v).d>-.24)return
      const outside=pavement(u,v,y)
      if(outside!==undefined)return outside
      if(Math.abs(y-hall)<.15){
        if(besideDoor(u,v))return
        if(Math.abs(u-29)<.34&&readers.some(r=>Math.abs(v-r)<.35))return
        if(Math.abs(u-36)<.31&&((v< -13.29)||(v> -10.56&&v< -8.49)))return
        if(v< -14.46&&Math.abs(u-30)<1.02)return
      }
      for(const floor of floors)if(Math.abs(y-floor.y)<.15&&insideFloor(floor,u,v))return floor.y
    },
    ([x,y,z])=>{
      const lane=belt(...plan(x,z),y)
      if(lane)return {x:dx*lane.speed,z:dz*lane.speed}
    })}
  const liftBlocked=walk.contact.obstructed
  walk.contact.obstructed=(from,to)=>{
    if(liftBlocked(from,to))return true
    if(Math.abs(from[1]-hall)>.5)return false
    const a=doorway(...plan(from[0],from[2])),b=doorway(...plan(to[0],to[2]))
    // Clip the whole step to the jamb depth, including diagonal corner cuts.
    if(Math.min(a.d,b.d)>.32||Math.max(a.d,b.d)<-.32)return false
    const at=(d:number)=>a.lateral+(b.lateral-a.lateral)*Math.max(0,Math.min(1,(d-a.d)/(b.d-a.d)))
    const l=a.d===b.d?a.lateral:at(-.32),r=a.d===b.d?b.lateral:at(.32)
    return Math.min(l,r)<=apronWidth&&Math.max(l,r)>=-apronWidth&&
      (closed||Math.max(Math.abs(l),Math.abs(r))>halfWidth-.32)
  }
  if(closed){
    const interaction=walk.contact.interaction
    walk.contact.interaction=(p,apply)=>{
      const {d,lateral}=doorway(...plan(p[0],p[2]))
      if(Math.abs(p[1]-hall)<.15&&d> -2&&Math.abs(lateral)<halfWidth)
        return {hint:'Street closed · Return to the platform via lift or escalator'}
      return interaction?.(p,apply)
    }
  }
  function dispose(){group.removeFromParent();view.dispose();for(const lift of lifts)lift.dispose()}
  function streetPoint(d:number,lateral=0){
    const [u,v]=entrance(d,lateral)
    return world(u,apronHeight(d),v)
  }
  function checkApproach(tile:Tile){
    const [x,,z]=streetPoint(0)
    if(tile.x!==-14208||tile.z!==2112||!tile.walls||!occupied(tile,x,z)||
       tile.buildings.filter(b=>b.id===shell).length!==1||
       !station.platform.every(p=>Math.abs(p[1]-platform)<.05)||
       !(Math.hypot(x+14137.661,z-2164.509)<.05))throw Error('Unexpected Kaitaa A alignment')
    const [sx,sy,sz]=streetPoint(5.305,-.103)
    if(!(Math.abs(localSurface(tile,sx,sz).y-sy)<.05))throw Error('Kaitaa A shared path level changed')
    const other={walls:tile.walls.filter(([id])=>id!==shell)}
    for(let i=0;i<=28;i++)for(let j=-11;j<=11;j++){
      const d=apronEnd*i/28,[x,y,z]=streetPoint(d,apronWidth*j/11)
      const native=localSurface(tile,x,z)
      if(native.id===255||!(Math.abs(native.y-y)<(i===28?.1:.45)))
        throw Error('Kaitaa A pavement level changed')
      if(occupied(d<.6?other:tile,x,z))throw Error('Blocked Kaitaa A pavement')
    }
  }
  function checkClearance(tile:Tile,owner:boolean){
    // Transform packed triangles into door coordinates. Shear the vertical
    // axis by the apron grade so the clearance box follows the pavement.
    const passage=new Box3(new Vector3(0,.04,-apronWidth+.01),new Vector3(apronEnd,2.1,apronWidth-.01))
    const sill=new Box3(new Vector3(-.45,.04,-halfWidth+.01),new Vector3(.45,2.1,halfWidth-.01))
    const face=new Triangle()
    for(const building of tile.buildings){
      if((building.id===shell)!==owner)continue
      const mesh=building.renderTri??building.tri
      function vertex(p:Vector3,i:number){
        const {d,lateral}=doorway(...plan(tile.x+96+mesh[i]*.01,tile.z+96+mesh[i+2]*.01))
        p.set(d,mesh[i+1]*.01-hall+d*(hall-apronHeight(apronEnd))/apronEnd,lateral)
      }
      for(let i=0;i<mesh.length;i+=9){
        vertex(face.a,i);vertex(face.b,i+3);vertex(face.c,i+6)
        if(sill.intersectsTriangle(face)||passage.intersectsTriangle(face))
          throw Error('Obstructed Kaitaa A passage: '+building.id)
      }
    }
  }
  function portal(surfaceKey:string){
    const outward=Math.atan2(dx*normalU-dz*normalV,-dz*normalU-dx*normalV)
    function corner(d:number,lateral:number):[number,number]{
      const [x,,z]=streetPoint(d,lateral)
      return [x,z]
    }
    const aperture=[corner(-.5,-apronWidth),corner(.5,-apronWidth),corner(.5,apronWidth),corner(-.5,apronWidth)]
    const apron=[corner(0,-apronWidth),corner(apronEnd,-apronWidth),corner(apronEnd,apronWidth),corner(0,apronWidth)]
    function surfacePoint([u,v]:[number,number]):[number,number]{
      const [x,,z]=world(u,hall,v)
      return [x,z]
    }
    const rim=floors[1].plan.map(surfacePoint)
    const triangles=ShapeUtils.triangulateShape(rim.map(p=>new Vector2(...p)),[])
    const liftRim=[surfacePoint([lower,opening.left]),surfacePoint([upper,opening.left]),
      surfacePoint([upper,opening.right]),surfacePoint([lower,opening.right])]
    const shaft=[surfacePoint([head,opening.right]),surfacePoint([head,opening.shaftRight]),
      surfacePoint([head-11,opening.shaftRight]),surfacePoint([head-11,opening.right])]
    const terrainCut=footprint([apron,liftRim,shaft,...triangles.map(face=>face.map(i=>rim[i]))],hall-1,hall+2,.005).terrain
    return {station:station.id,label:'A',entrance:'n10130123192',streetName:'Kaitaantie 14',
      roomName:'Kaitaa · A',surfaceKey,group,contact:walk.contact,contains,update:view.update,dispose,
      threshold:{point:streetPoint(0),outward,halfWidth},streetStart:streetPoint(5.305,-.103),
      streetStartBearing:outward+Math.PI,terrainCut,
      async fitTile(tile){
        if(tile.key!==streetTile)return tile
        checkApproach(tile)
        checkClearance(tile,false)
        const fitted=await cutStreetShell(tile,{tile:streetTile,owner:shell,sourceFaces:25,
          sourceSha256:'32ae41be42cb9aa988c5977efa24968c01b1eef8b11ec010455a170a8d0bcc05',
          prisms:[{vertices:aperture,y:[hall-.25,hall+3.22]}]})
        checkClearance(fitted,true)
        return fitted
      },
      streetSurface(x,z,y){
        const floor=pavement(...plan(x,z),y)
        if(floor!==undefined)return {x,y:floor,z,blocked:false,kind:'metro-access'}
      },
      streetMove(from,x,z){
        const [u,v]=plan(x,z)
        if(walk.contact.obstructed(from,[x,from[1],z]))return false
        return pavement(u,v,from[1])
      }} satisfies StreetPortal
  }
  return {group,walk,opening,world,streetPoint,portal,residency:view.residency,update:view.update,dispose}
}
