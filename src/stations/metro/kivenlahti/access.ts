import {Box3,Group,Vector3} from 'three'
import {localSurface,type Tile} from '../../../town/ground/spatial.js'
import {occupied} from '../../../town/buildings/walls.js'
import {footprint} from '../../parts/access/footprint.js'
import {islandEnd} from '../../parts/hall/axis.js'
import {movingStairs} from '../../parts/hall/flights.js'
import {planTriangles} from '../../parts/hall/deck.js'
import {glazedEntrance,glazedStation} from '../../parts/hall/glazed-door.js'
import {hallLift} from '../../parts/hall/room.js'
import {hallView} from '../west/registration.js'
import type {MappedStationWalk} from '../../../travel/metro/journey.js'
import type {Point,Station} from '../../parts/platforms/frame.js'
import {hallContact,insideFloor} from '../west/contact.js'
import {apronEnd,apronHeight,apronWidth,canopyDepth,door,entrance,facade,doorway,halfWidth,vestibule,
  back,banks,barriers,cars,columns,columnV,depth,floors,front,hall,liftU,middle,opening,platform,readers,readerV} from './plan.js'
import {kivenlahtiView} from './view.js'

const id='2000111',streetTile='-90_8',shell='bw925828083',canopy='bw1125017139'

const canopyTip=[2745,-1021]
const shellCorners=[[3111,-1748],[4579,-100],[6875,-4654],[5679,-5255],
  [5963.5,-5819],[4904.5,-6352],[3719,-4001],[4140,-3789]]

export const {open,fitStreet:fitKivenlahtiStreet,closedRoom:kivenlahtiRoom}=glazedStation({
  id,name:'Kivenlahti',tile:streetTile,shell,sight:3,build:buildAccess,
  centre:station=>stationAxis(station).world(0,0,0),
  landing:station=>stationAxis(station).world(-5,platform,4.6),
})

/** The escalators and lifts pass below the sea before they reach the hall. */
export function sea(stations:readonly Station[]){
  const station=stations.find(s=>s.id===id)
  if(!station)return ''
  const {world}=stationAxis(station)
  const rims=[[[31.6,1.45],[37.4,1.45],[37.4,30],[31.6,30]],liftShaft].map(rim=>rim.map(([u,v]):[number,number]=>{
    const [x,,z]=world(u,hall,v)
    return [x,z]
  }))
  return footprint(rims,middle,hall).water()
}
export function kivenlahtiAccess(station:Station,quality:'light'|'high'){
  return buildAccess(station,quality,true)
}

const liftShaft:[number,number][]=[[front,-1.2],[back,-1.2],[back,6.2],[front,6.2]]

function stationAxis(station:Station){
  if(station.id!==id||station.platform.some(p=>Math.abs(p[1]-platform)>.01))
    throw Error('Expected Kivenlahti design platform')
  return islandEnd(station)
}

function buildAccess(station:Station,quality:'light'|'high',closed:boolean,defer=false){
  const axis=stationAxis(station),{world,local:plan,span}=axis
  const local=([x,z]:number[])=>plan(-17184+x/100,1632+z/100)
  const exterior=closed?undefined:{outline:shellCorners.map(local),tip:local(canopyTip)}
  const view=hallView(station,defer,()=>kivenlahtiView(quality,exterior)),group=new Group()
  group.add(view.group)
  axis.place(group)
  const lifts=cars.map(v=>{
    const car=hallLift(axis,liftU,v,{width:1.23,depth,door:.8,levels:[hall,platform],
      travel:20,glazed:true,name:'Kivenlahti · Hissi',cab:'Hissikori',
      destinations:['1 · Kivenlahdentori','M · Metro']})
    group.attach(car.group)
    return car
  })
  const belt=movingStairs(banks.map(bank=>({...bank,axis})))
  function pavement(u:number,v:number,y:number){
    const {d,lateral}=doorway(u,v)
    const atGlass=d<=canopyDepth&&lateral>=facade[0]&&lateral<=facade[1]
    if(!closed&&d>=0&&d<=apronEnd&&(atGlass||Math.abs(lateral)<=apronWidth)&&Math.abs(y-apronHeight(d))<.15)
      return apronHeight(d)
  }
  const contains=([x,y,z]:Point)=>{
    const [u,v]=plan(x,z)
    return pavement(u,v,y)!==undefined||u>-.55&&u<44&&v> -8&&v<44
  }
  const obstacles=[...columns.map(u=>[u,columnV]),...readers.map(u=>[u,readerV]),
    ...barriers.flatMap(([a,b])=>[[a,readerV],[(a+b)/2,readerV],[b,readerV]])]
  const contact=hallContact(lifts,contains,
    (from,x,z)=>{
      const [u,v]=plan(x,z),y=from[1]
      const lane=belt([x,y,z])
      if(lane)return lane.height
      if(u<=0&&u>=-6&&Math.abs(v)<span/2-.4&&Math.abs(y-platform)<.15){
        // Keep the walker clear of the screen and centre pier on the island side too.
        if(u>-.3&&(v<opening.left+.24||v>opening.right-.24||Math.abs(v+1.65)<.69))return
        return platform
      }
      const outside=pavement(u,v,y)
      if(outside!==undefined)return outside
      if(Math.abs(y-hall)<.15&&obstacles.some(([a,b])=>Math.hypot(u-a,v-b)<.46))return
      for(const floor of floors)if(Math.abs(y-floor.y)<.15&&insideFloor(floor,u,v))return floor.y
    },
    belt)
  // Check the jambs before the lift sill can supply a floor outside the car.
  const walk:MappedStationWalk={contains,contact:{...contact,floor(from,x,z){
    const [u,v]=plan(x,z)
    if(closed&&Math.abs(from[1]-hall)<.15&&doorway(u,v).d>-.32)return
    const atHall=Math.abs(from[1]-hall)<.15&&u>=back&&u<back+.28&&v<6.2
    const atPlatform=Math.abs(from[1]-platform)<.15&&u<=front&&u>front-.28&&v> -1.2
    if((atHall||atPlatform)&&!cars.some(c=>Math.abs(v-c)<.58))return
    return contact.floor(from,x,z)
  }}}
  // Sweep a body through both door planes and along the glazed returns.
  walk.contact.obstructed=(from,to)=>{
    if(contact.obstructed(from,to))return true
    if(Math.abs(from[1]-hall)>.5)return false
    const a=doorway(...plan(from[0],from[2])),b=doorway(...plan(to[0],to[2]))
    function hits(start:number,end:number,left:number,right:number){
      let lo=0,hi=1
      function clip(x:number,y:number,min:number,max:number){
        if(x===y)return x>=min&&x<=max
        const l=(min-x)/(y-x),r=(max-x)/(y-x)
        lo=Math.max(lo,Math.min(l,r));hi=Math.min(hi,Math.max(l,r))
        return lo<=hi
      }
      return clip(a.d,b.d,start-.32,end+.32)&&clip(a.lateral,b.lateral,left-.32,right+.32)
    }
    if(closed&&hits(0,0,-halfWidth,halfWidth))return true
    for(const side of [-1,1]){
      const [l,r]=side<0?[-apronWidth,-halfWidth]:[halfWidth,apronWidth]
      if(hits(0,0,side<0?facade[0]:l,side>0?facade[1]:r)||hits(-vestibule,-vestibule,l,r)||
        hits(-vestibule,0,side*apronWidth,side*apronWidth))return true
    }
    return false
  }
  function dispose(){group.removeFromParent();view.dispose();for(const lift of lifts)lift.dispose()}
  function fit(tile:Tile){
    if(tile.key!==streetTile)return tile
    const [x,,z]=streetPoint(0)
    const owners=tile.buildings.filter(b=>b.id===shell),owner=owners[0]
    if(tile.x!==-17280||tile.z!==1536||!tile.walls||owners.length!==1||
       !occupied({walls:tile.walls.filter(([id])=>id===shell)},x,z)||
       !(Math.hypot(x+17145.859,z-1622.346)<.03))throw Error('Unexpected Kivenlahti A alignment')
    // The packed hall stops above the triangular canopy. Only the canopy is open underneath.
    const corners=new Set<number>(),levels=new Set<number>()
    for(let i=0;i<owner.tri.length;i+=3){
      levels.add(owner.tri[i+1])
      corners.add(shellCorners.findIndex(([x,z])=>Math.abs(owner.tri[i]-x)<=.5&&owner.tri[i+2]===z))
    }
    if(owner.tri.length!==22*9||corners.size!==shellCorners.length||corners.has(-1)||
       levels.size!==3||!levels.has(933)||!levels.has(1505)||!levels.has(2193))
      throw Error('Kivenlahti A shell revision changed')
    const awnings=tile.buildings.filter(b=>b.id===canopy),awning=awnings[0]
    const rim=[canopyTip,shellCorners[1],shellCorners[0]]
    if(awnings.length!==1||awning.tri.length!==63||tile.walls.filter(([id])=>id===canopy).length!==1)
      throw Error('Missing Kivenlahti A canopy')
    const mesh=awning.tri,vertices=new Set<number>()
    for(let i=0;i<mesh.length;i+=3){
      const corner=rim.findIndex(([x,z])=>mesh[i]===x&&mesh[i+2]===z)
      if(corner<0||![872,1505].includes(mesh[i+1]))
        throw Error('Kivenlahti A canopy revision changed')
      vertices.add(corner+(mesh[i+1]===872?0:3))
    }
    if(vertices.size!==6)throw Error('Incomplete Kivenlahti A canopy')
    const fitted={...tile,walls:tile.walls.filter(([id])=>id!==canopy),buildings:tile.buildings.filter(b=>b!==awning)}
    const other={walls:fitted.walls.filter(([id])=>id!==shell)}
    // The first two metres include DEM cells shared with the hillside behind the glass.
    const steps=Math.round(apronEnd/.2),sideSteps=Math.round(apronWidth/.2)
    for(let i=-Math.ceil(vestibule/.2);i<=steps;i++)for(let j=-sideSteps;j<=sideSteps;j++){
      const d=i*.2,[x,y,z]=streetPoint(d,j*.2)
      if(occupied(d<.6?other:fitted,x,z))throw Error('Blocked Kivenlahti A pavement')
      if(i<0)continue
      const native=localSurface(tile,x,z)
      const tolerance=i===steps?.09:d<2?7:d<4?1:.4
      if(native.id===255||!(Math.abs(native.y-y)<tolerance)||native.y<hall-.65)
        throw Error('Kivenlahti A pavement level changed')
    }
    for(const edge of facade){
      for(let j=apronWidth;j<=Math.abs(edge);j+=.2)for(let i=0;i<=canopyDepth;i+=.2){
        const [x,y,z]=streetPoint(i,j*Math.sign(edge))
        const native=localSurface(tile,x,z)
        if(occupied(i<.6?other:fitted,x,z)||native.id===255||native.y<y-1||native.y>y+(i<2?7:1))
          throw Error('Blocked Kivenlahti A canopy')
      }
    }
    checkClearance(fitted,fitted.buildings,[
      new Box3(new Vector3(-vestibule-.4,.04,-apronWidth+.01),new Vector3(.45,2.1,apronWidth-.01)),
      new Box3(new Vector3(.35,.04,facade[0]),new Vector3(canopyDepth,2.1,facade[1])),
    ])
    return fitted
  }
  const {streetPoint,checkClearance,portal:doorPortal}=glazedEntrance({station,name:'Kivenlahti',axis,door,
    entrance:'n8592065117',streetName:'Meriusva 7',start:[17.39,-2.43],group,walk,pavement,fit,update:view.update,dispose,
    hall:floors[2].plan,top:18,openings:[
      [entrance(0,facade[0]),entrance(canopyDepth,facade[0]),entrance(canopyDepth,facade[1]),entrance(0,facade[1])],
      liftShaft,[[31.6,18],[37.4,18],[37.4,30],[31.6,30]],
    ]})
  function portal(surfaceKey:string){
    const door=doorPortal(surfaceKey)
    // The packed hillside still rises through the built hall. Keep it out of the whole shell.
    const rim=shellCorners.map(([x,z]):[number,number]=>[-17184+x/100,1632+z/100])
    const shellCut=footprint(planTriangles(rim).map(face=>face.map(i=>rim[i])),hall,21.8,.005).terrain
    return {...door,terrainCut:(x?:number,z?:number,size?:number)=>door.terrainCut(x,z,size)+shellCut(x,z,size)}
  }
  return {group,walk,opening,world,streetPoint,portal,residency:view.residency,update:view.update,dispose}
}
