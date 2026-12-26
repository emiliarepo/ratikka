import {Box3,Group,Vector3} from 'three'
import {localSurface,type Tile} from '../../../town/ground/spatial.js'
import {occupied} from '../../../town/buildings/walls.js'
import {cutStreetShell} from '../../parts/access/shell-opening.js'
import {islandEnd} from '../../parts/hall/axis.js'
import {movingStairs} from '../../parts/hall/flights.js'
import {glazedEntrance,glazedStation} from '../../parts/hall/glazed-door.js'
import {platformLifts} from '../../parts/hall/room.js'
import type {MappedStationWalk} from '../../../travel/metro/journey.js'
import type {Point,Station} from '../../parts/platforms/frame.js'
import {hallView} from '../west/registration.js'
import {hallContact,insideFloor} from '../west/contact.js'
import {cycleShelters} from './facade.js'
import {kaitaaView} from './view.js'
import {apronEnd,apronWidth,besideDoor,door,flight,halfWidth,pavement,
  bank,liftBank,doorway,floors,hall,liftU,lower,opening,platform,readers,underpass,upper} from './plan.js'

const streetTile='-74_11',shell='bw989146920'

export const {open,fitStreet:fitKaitaaStreet,closedRoom:kaitaaRoom}=glazedStation({
  id:'2000108',name:'Kaitaa',tile:streetTile,shell,sight:hall-2,build:buildAccess,
  landing:station=>islandEnd(station).world(-5,platform,-3.4),
})

export function kaitaaAccess(station:Station,quality:'light'|'high'){
  return buildAccess(station,quality,false)
}

function buildAccess(station:Station,quality:'light'|'high',closed:boolean,defer=false){
  if(station.id!=='2000108')throw Error('Expected Kaitaa')
  const axis=islandEnd(station),{world,local:plan,span}=axis
  const view=hallView(station,defer,()=>kaitaaView(quality,closed))
  axis.place(view.group)
  const lifts=platformLifts(axis,liftU,liftBank)
  const group=new Group()
  group.add(view.group,...lifts.map(l=>l.group))
  const {centre,foot,head}=bank,belt=movingStairs([{...flight,axis}])
  const contains=([x,,z]:Point)=>{
    const [u,v]=plan(x,z)
    return u>-.55&&u<42&&v> -15.4&&v<2.8||
      u>foot-.55&&u<=-.55&&Math.abs(v-centre)<2.15
  }
  const walk:MappedStationWalk={contains,contact:hallContact(lifts,contains,
    (from,x,z)=>{
      const [u,v]=plan(x,z),y=from[1]
      const lane=belt([x,y,z])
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
    belt)}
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
  let shelters:ReturnType<typeof cycleShelters>|undefined
  function dispose(){group.removeFromParent();shelters?.dispose();view.dispose();for(const lift of lifts)lift.dispose()}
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
  const {streetPoint,checkClearance,portal}=glazedEntrance({station,name:'Kaitaa',axis,door,entrance:'n10130123192',
    streetName:'Kaitaantie 14',start:[5.305,-.103],group,walk,pavement,update:view.update,dispose,
    hall:floors[1].plan,top:hall+3.6,openings:[
      [[lower,opening.left],[upper,opening.left],[upper,opening.right],[lower,opening.right]],
      [[head,opening.right],[head,opening.shaftRight],[head-11,opening.shaftRight],[head-11,opening.right]],
    ],
    async fit(tile){
      if(tile.key!==streetTile)return tile
      checkApproach(tile)
      const sill=[new Box3(new Vector3(-.45,.04,-halfWidth+.01),new Vector3(.45,2.1,halfWidth-.01))]
      const only=({buildings}:Tile,owner:boolean)=>buildings.filter(b=>b.id===shell===owner)
      checkClearance(tile,only(tile,false),sill)
      const aperture=[[-.5,-apronWidth],[.5,-apronWidth],[.5,apronWidth],[-.5,apronWidth]].map(([d,l]):[number,number]=>{
        const [x,,z]=streetPoint(d,l)
        return [x,z]
      })
      const fitted=await cutStreetShell(tile,{tile:streetTile,owner:shell,sourceFaces:25,
        sourceSha256:'32ae41be42cb9aa988c5977efa24968c01b1eef8b11ec010455a170a8d0bcc05',
        prisms:[{vertices:aperture,y:[hall-.25,hall+3.22]}]})
      checkClearance(fitted,only(fitted,true),sill)
      shelters??=cycleShelters(group,(x,z)=>localSurface(tile,x,z).y)
      return {...fitted,walls:[...fitted.walls!,...shelters.walls]}
    }})
  return {group,walk,opening,world,streetPoint,portal,residency:view.residency,update:view.update,dispose}
}
