import {stationRoom,type GroundCut,type Site} from '../../room.js'
import {Group} from 'three'
import {localSurface,type Tile} from '../../../town/ground/spatial.js'
import {occupied} from '../../../town/buildings/walls.js'
import {footprint} from '../../parts/access/footprint.js'
import {cutStreetShell} from '../../parts/access/shell-opening.js'
import {connectHall,hallView} from '../west/registration.js'
import type {StreetPortal} from '../../parts/access/street-portal.js'
import type {orientedLift} from '../../parts/access/lift-car.js'
import {islandEnd} from '../../parts/hall/axis.js'
import {planTriangles} from '../../parts/hall/deck.js'
import {movingStairs} from '../../parts/hall/flights.js'
import {hallLift,platformLifts,hallRoom,requireStation} from '../../parts/hall/room.js'
import type {MappedStationWalk} from '../../../travel/metro/journey.js'
import {stationFrame,type Point,type Station} from '../../parts/platforms/frame.js'
import {hallContact,insideFloor} from '../west/contact.js'
import {piers,plaza,liftBank,cutOutline,depth,endPlan,foot,hall,head,opening,pavilion,platform,roof,type StreetFit} from './plan.js'
import {endView} from './view.js'

const id='2000110'

export function espoonlahtiRoom(stations:readonly Station[],quality:'light'|'high'){
  const station=requireStation(stations,id,'Espoonlahti')
  return hallRoom(station,espoonlahtiAccess(station,quality))
}

export function espoonlahtiAccess(station:Station,quality:'light'|'high',fits:readonly StreetFit[]=[],defer=false){
  if(station.id!==id||station.platform.some(p=>Math.abs(p[1]-platform)>.01))
    throw Error('Expected Espoonlahti design island')
  const group=new Group()
  const lifts:ReturnType<typeof orientedLift>[]=[]
  const frame=stationFrame(station)
  function end(west:boolean){
    const axis=islandEnd(station,west,west?1:-1),{world,local:plan,dx,dz}=axis
    // Both halves of the mall meet on the same cross-section despite the skewed island.
    function seam(offset:number){
      const [x,,z]=frame.world([frame.length/2,0,offset])
      return plan(x,z)
    }
    const layout=endPlan(west,seam(-8),seam(-13),plan,world,fits)
    const {lift,floors,doors,high}=layout
    const view=hallView(station,defer,()=>endView(west,layout,quality))
    axis.place(view.group)
    group.add(view.group)
    const bank=platformLifts(axis,lift,liftBank)
    const change=hallLift(axis,...layout.change,{width:1.04,depth,door:.75,
      levels:[high.y,hall],travel:5,glazed:true,name:'Espoonlahti · Hissi',cab:'Hissikori',
      destinations:['2 · '+high.label+' '+high.streetName,'1 · Change for Metro M']},west?[dz,-dx]:undefined)
    lifts.push(...bank,change)
    group.add(...bank.map(car=>car.group),change.group)
    const belt=movingStairs(layout.flights.map(flight=>({...flight,axis})))
    function floor([x,y,z]:Point){
      const [u,w]=plan(x,z)
      if(u<0&&u>=-1&&Math.abs(y-platform)<.15&&w> -4.56&&w<4.96)return platform
      const moving=belt([x,y,z])
      if(moving)return moving.height
      for(const door of doors){
        const [d,v]=door.local(u,w)
        if(Math.abs(y-door.height(d))>.2)continue
        if(Math.abs(d+3.5)<.24&&Math.abs(v)>door.halfWidth-.24&&Math.abs(v)<2.75)return
        if(d<-.24||d>3||Math.abs(v)>3)continue
        if(!door.open||Math.abs(v)>door.halfWidth-.24)return
        if(d>=0)return door.height(d)
      }
      for(const f of floors){
        const h=f.height?.(w)??f.y
        if(Math.abs(y-h)<.15&&insideFloor(f,u,w))return h
      }
    }
    return {world,plan,belt,floor,view,layout}
  }
  const west=end(true),east=end(false)
  const floor=(p:Point)=>west.floor(p)??east.floor(p)
  const contains=(p:Point)=>floor(p)!==undefined||lifts.some(l=>l.contains(p))
  const contact=hallContact(lifts,contains,
    (from,x,z)=>floor([x,from[1],z]),p=>west.belt(p)??east.belt(p))
  const walk:MappedStationWalk={contains,contact}
  function portals(surfaceKey:string):StreetPortal[]{
    const opened=[west,east].flatMap(end=>end.layout.doors.filter(d=>d.open).map(door=>({door,end})))
    const streetMove:StreetPortal['streetMove']=(from,x,z)=>{
      for(const {door,end} of opened){
        const [d,v]=door.local(...end.plan(x,z))
        if(door.label==='A'&&d>=0&&(d>.32||Math.abs(v)<=1.26)){
          if(from[1]<door.y-.42&&from[1]>door.y-12&&piers.some(([a,b])=>Math.abs(a-d)<.6&&Math.abs(b-v)<.6))return false
          for(const floor of plaza){
            const y=floor.height(v)
            if(Math.abs(from[1]-y)>.28)continue
            if(insideFloor(floor,d,v))return y
            // At the toe the ground is close enough to step through a rail.
            if(floor===plaza[1]&&v> -14&&v<4){
              const [a,b]=door.local(...end.plan(from[0],from[2]))
              if(insideFloor(floor,a,b))return false
            }
          }
        }
        const y=door.height(d)
        if(Math.abs(from[1]-y)>.2)continue
        if(Math.abs(d)<.3&&Math.abs(v)>door.halfWidth-.24&&Math.abs(v)<2.6)return false
        if(d>=-1e-6&&d<=3&&Math.abs(v)<=door.halfWidth-.24)return y
      }
    }
    const streetSurface:StreetPortal['streetSurface']=(x,z,h)=>{
      const y=streetMove([x,h,z],x,z)
      if(typeof y==='number')return {x,y,z,blocked:false,kind:'metro-access'}
    }
    return opened.map(({door,end})=>{
      const {point,outward,halfWidth,label,entrance,streetName}=door
      const [u,w]=door.at(2.8)
      return {station:station.id,label,entrance,streetName,surfaceKey,roomName:'Espoonlahti · Esboviken',group,
        contact:walk.contact,contains,update,dispose,threshold:{point,outward,halfWidth},
        facadeHalfWidth:label==='A'?32:undefined,streetStart:end.world(u,door.height(2.8),w),streetStartBearing:outward+Math.PI,
        terrainCut:()=>'',streetSurface,streetMove}
    })
  }
  function update(seconds:number){west.view.update(seconds);east.view.update(seconds)}
  function dispose(){
    group.removeFromParent()
    west.view.dispose()
    east.view.dispose()
    for(const lift of lifts)lift.dispose()
  }
  function residency(eye:{x:number;z:number},seconds:number){
    west.view.residency?.(eye,seconds)
    east.view.residency?.(eye,seconds)
  }
  return {group,walk,opening,west,east,portals,residency,update,dispose}
}

const mall='-85_11',owner='bw972283013',tower='-85_10',terminal='n10595932733'

// A is on the Solmutori deck. The packed ground below it is on another level.
const approaches:StreetFit[]=[
  {entrance:'n9620280842',point:[-16087.213,20,2339.537],outward:-2.31536,halfWidth:1.5,clearApron:3},
  {entrance:'n9610710878',point:[-16078.275,12.87,2250.828],outward:.826,halfWidth:1.5,clearApron:3},
  {entrance:'n9620280839',point:[-16299.807,22.37,2172.881],outward:-1.827,halfWidth:1.5,clearApron:3},
  {entrance:'n9610710880',point:[-16195.54,12.27,2123.469],outward:.826,halfWidth:1.5,clearApron:3},
  {entrance:terminal,point:[-16218.897,12.86,2095.749],outward:.826,halfWidth:1.5,clearApron:3},
]

export async function open({stations,quality,ground,reader,onApproach}:Site){
  const station=requireStation(stations,id,'Espoonlahti')
  const tiles=await Promise.all([mall,'-84_11'].map(key=>reader.read(key))).catch(()=>undefined)
  if(!tiles)return stationRoom(espoonlahtiRoom(stations,quality))
  for(const key of ['-84_12',tower]){
    const tile=await reader.read(key).catch(()=>undefined)
    if(tile)tiles.push(tile)
  }
  const fits:StreetFit[]=[],cuts:ReturnType<typeof footprint>[]=[]
  const prisms:{vertices:[number,number][];y:[number,number]}[]=[]
  const terminalCuts:typeof prisms=[]
  const fitTower=(tile:Tile)=>cutStreetShell(tile,{tile:tower,owner:'bw1047713696',sourceFaces:14,
    distinctFacesSha256:'562959ed5111e6e47b81319ba42339fa52c035f970939f33f721676338feea01',prisms:terminalCuts})
  for(const approach of approaches){
    const {point:[x,y,z],outward}=approach
    const tile=tiles.find(t=>t.x<=x&&x<t.x+192&&t.z<=z&&z<t.z+192)
    if(!tile)continue
    const s=Math.sin(outward),c=Math.cos(outward)
    const at=(d:number,v:number):[number,number]=>[x+s*d+c*v,z-c*d+s*v]
    const strip=(a:number,b:number,w:number)=>[at(a,-w),at(a,w),at(b,w),at(b,-w)]
    if(approach.entrance==='n9620280842'){
      const join=at(25.5,14)
      if(!occupied(tile,x,z)||occupied(tile,...at(2,0))||occupied(tile,...join)||
        Math.abs(localSurface(tile,...join).y-plaza[1].height(-14))>.25)continue
      fits.push(approach)
      prisms.push({vertices:strip(-1,1,2.51),y:[y-.3,y+roof]})
      continue
    }
    const pavementY=localSurface(tile,...at(3,0)).y
    if(!(Math.abs(pavementY-y)<1.5)||!occupied(tile,x,z))continue
    let clear=true
    for(let i=1;i<=6;i++)for(let j=-5;j<=5;j++){
      const p=at(i/2,j/4),ground=localSurface(tile,...p)
      if(occupied(tile,...p)||ground.id===255||Math.abs(ground.y-y-(pavementY-y)*i/6)>.38)clear=false
    }
    if(!clear)continue
    if(approach.entrance===terminal){
      // A second shell covers the same pavement. Its return crosses the hall 14.86 m in.
      terminalCuts.push({vertices:strip(-1,1,2.51),y:[y-.3,y+roof]},
        {vertices:strip(-16,-14,2.51),y:[y-.3,hall+roof]})
      if(!await fitTower(tile).catch(()=>undefined)){
        terminalCuts.length=0
        continue
      }
    }
    fits.push({...approach,pavementY})
    // The pavilion replaces the end of the arm. Leave its foundation in the ground.
    prisms.push(approach.entrance==='n9620280839'?
      {vertices:pavilion.outline.map(([d,v])=>at(d?d:.2,v+Math.sign(v)*.05)),y:[y+pavilion.foot,y+pavilion.glass]}:
      {vertices:strip(-1,1,2.51),y:[y-.3,y+roof]})
    cuts.push(footprint([strip(-.1,3,1.5)],y-1,y+2))
  }
  const fitTile=(tile:Tile)=>tile.key===tower&&terminalCuts.length?fitTower(tile):cutStreetShell(tile,{tile:mall,owner,sourceFaces:127,
    sourceSha256:'36f87909dd452ecd0284f49a695020ce388e04ce9f52f44b12575c149fd0501d',prisms})
  if(!fits.length||!await fitTile(tiles[0]).catch(()=>undefined))return stationRoom(espoonlahtiRoom(stations,quality))
  const room=espoonlahtiAccess(station,quality,fits,onApproach)
  for(const {layout,world} of [room.west,room.east]){
    const {bank,lane,lift,high}=layout
    const cut=(plan:[number,number][],low:number,top:number)=>{
      const rim=plan.map(([u,v]):[number,number]=>{
        const [x,,z]=world(u,0,v)
        return [x,z]
      })
      cuts.push(footprint(planTriangles(rim).map(face=>face.map(i=>rim[i])),low,top))
    }
    for(const f of layout.floors)if(f.y!==platform)cut(cutOutline(f,.34),f.y-1,Math.max(hall,f.y)+roof)
    // The hillside also reaches into the banks and lift shafts.
    const half=bank.lanes*.9,[cu,cw]=layout.change
    const box=(a:number,b:number,l:number,r:number):[number,number][]=>[[a,l],[a,r],[b,r],[b,l]]
    cut([lane(-bank.run,-half),lane(-bank.run,half),lane(0,half),lane(0,-half)],hall-1,high.y+roof)
    cut(box(cu-1.2,cu+1.2,cw-1.2,cw+1.2),hall-1,high.y+3)
    cut(box(lift-1.2,lift+1.2,.8,5.2),platform,hall+3)
    cut(box(foot,head,-4.8,.8),platform,hall+roof)
  }
  const cut:GroundCut=(x,z,size)=>cuts.map(c=>c.terrain(x,z,size)).join('')
  return stationRoom({...hallRoom(station,room),street:{cut,fitTile},streetSight:([,y])=>y>10,
    ...connectHall(station,ground,room.portals('15-0'),room.dispose,
      label=>(label==='A'||label==='B'?room.east:room.west).world(-3,platform,3))})
}
