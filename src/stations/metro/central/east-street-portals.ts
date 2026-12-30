import type {Tile} from '../../../town/ground/spatial.js'
import {cutStreetShell} from '../../parts/access/shell-opening.js'
import {Group} from 'three'
import type {Point} from '../../parts/platforms/frame.js'
import {joinStationContact,type StreetPortal} from '../../parts/access/street-portal.js'
import {centralPavilionDoors,centralStreetStation,rememberFittedPavilionDoor} from './street-runtime.js'
import {asemaKApron,asemaKThreshold,asemaKTerrainCut,asemaKSeaCut,asemaNorthBalconySocket,
  asemaLApron,asemaLThreshold,asemaLTerrainCut,asemaJTerrainCut,asemaJRailSocket,asemaStreetHole,createEastAsematunneli} from './asematunneli-east.js'
import {railwayForecourtHeight,railwayForecourtStep} from './railway-hall-frontage.js'
import {railwayHallFrame,railwayStairDoors,railwayWell} from './railway-hall-j.js'
import {westWell,pSill,pCut,centralPId,centralRId,centralQId,centralQFitFrame,centralQFitRun,centralQFitSill,centralQFitStreetHole,centralQFitSurfaceCut,centralQHalfWidth,centralQOutward} from './asematunneli-q-fit.js'
import {createEastNorthBalcony} from './east-north-balcony.js'

export function createCentralEastStreetPortals(quality:'high'|'light',openL=false,openRailway=false,privateQ=false):readonly StreetPortal[]{
  const hall=createEastAsematunneli(quality,openL,openRailway,true,privateQ)
  const link=createEastNorthBalcony(asemaNorthBalconySocket),group=new Group()
  group.name='Rautatientori · one K1 hall and physical A/K1 upper balcony'
  group.add(hall.group,link.group)
  const jStairs=railwayHallFrame(asemaJRailSocket).local
  const contains:StreetPortal['contains']=at=>hall.contains(at)||link.contains(at)
  const contact=joinStationContact(hall.contact,link.contact)
  const terrainCut:StreetPortal['terrainCut']=(x,z,size)=>
    asemaKTerrainCut(x,z,size)+(openL?asemaLTerrainCut(x,z,size):'')+(openRailway?asemaJTerrainCut(x,z,size):'')+(privateQ?centralQFitSurfaceCut(x,z,size)+westWell.surfaceCut(x,z,size)+pCut(x,z,size):'')
  const fitTile=privateQ?(tile:Tile)=>cutStreetShell(tile,{owner:'b740372',tile:'-2_-1',sourceFaces:280,
    sourceSha256:'24a4922c865d228c8c6a19844785d7e683dbab0d9942d03035e14667ec045d9f',
    upright:{faces:397,sha256:'3fec3f70f8241e0cc1235fccd7498ebf10eaad0e26668f3274739f4ebd5dc9b8'},
    boxes:[[[-202,2.77,-41.15],[-188.9,6.12,-37.95]],[[-192.1,2.77,-37.95],[-190,6.12,-35.8]]] }):undefined
  const seaCut=()=>asemaKSeaCut(openL,openRailway,privateQ)+link.water()+hall.water()+(privateQ?
    '{if(vSurface.x > -203.7 && vSurface.x < -188.9 && vSurface.z > -41.15 && vSurface.z < -33.5)discard;}':'')
  const registered=[
    {label:'K',entrance:centralPavilionDoors.K,door:asemaKThreshold,apron:asemaKApron,
      streetName:'Elielinaukio · Railway station west pavilion'},
    ...openL?[{label:'L',entrance:centralPavilionDoors.L,door:asemaLThreshold,apron:asemaLApron,
      streetName:'Rautatientori · Railway station east pavilion'}]:[],
    ...openRailway?railwayStairDoors(asemaJRailSocket).map(({id,side,threshold,start})=>({label:'J',entrance:id,door:threshold,
      apron:start,streetName:'Kaivokatu · Railway main hall ('+side+' stairs)'})):[],
    ...privateQ?[{label:'Q',entrance:centralQId,door:{point:[...centralQFitSill] as [number,number,number],outward:centralQOutward,halfWidth:centralQHalfWidth},
      apron:centralQFitFrame(centralQFitRun+3.92,centralQFitSill[1]),streetName:'Kaivokatu · Citycenter east stair'},
      {label:'R',entrance:centralRId,door:{point:[...westWell.sill] as [number,number,number],outward:westWell.outward,halfWidth:1.08},
       apron:westWell.frame(westWell.run+1.6,4.11),streetName:'Kaivokatu · Citycenter west stair'},
      {label:'P',entrance:centralPId,door:{point:pSill,outward:[1,0] as const,halfWidth:1.46},
       apron:[-187.3,3.05,-39.55] as const,streetName:'Keskuskatu · Centralgatan'}]:[],
  ]
  /** The hall of the railway station shows above the stairs of exit J. */
  const onStairs=(at:Point)=>{
    const [s,h,d]=jStairs([...at])
    return s>railwayWell.foot+1.6&&s<railwayWell.head+1.2&&h>.4&&Math.abs(d)<railwayWell.halfWidth
  }
  const streetSight:StreetPortal['streetSight']=at=>openRailway&&onStairs(at)||registered.some(({door:{point:[x,y,z]}})=>
    Math.abs(at[1]-y)<1.15&&Math.hypot(at[0]-x,at[2]-z)<3.3)
  const streetMove:StreetPortal['streetMove']=(from,x,z)=>{
    if(asemaStreetHole(x,z,from[1],openL))return false
    if(privateQ&&Math.abs(from[1]-4.1095)<.45&&westWell.streetHole(x,z))return false
    if(privateQ&&Math.abs(from[1]-centralQFitSill[1])<.45&&centralQFitStreetHole(x,z))return false
    return openRailway?railwayForecourtStep(x,z,from[1]):undefined
  }
  const streetSurface:StreetPortal['streetSurface']=openRailway?(x,z,near)=>{
    const y=railwayForecourtHeight(x,z,Number.isFinite(near)?near:4.02)
    if(y===undefined)return
    return {x,y,z,blocked:false,kind:'paving',source:'railway-south-forecourt',object:hall}
  }:undefined
  const portals=registered.map(({door,label,entrance,apron,streetName}):StreetPortal=>({
    group,contact,contains,terrainCut,seaCut,fitTile,streetSight,entrance,station:centralStreetStation,
    label,surfaceKey:'12-0',streetName,streetStart:[...apron],streetMove,streetSurface,
    streetStartBearing:label==='J'?Math.atan2(-door.outward[0],door.outward[1]):undefined,
    pavementApron:label==='J'?.62:['P','Q','R'].includes(label)?.30:undefined,
    threshold:{...door,outward:label==='R'?-1.6178204586376432:Math.atan2(door.outward[0],-door.outward[1])},facadeHalfWidth:label==='J'?undefined:1.64,
    update(clock){hall.update(clock);group.updateMatrixWorld(true)},
    dispose(){hall.dispose();link.dispose();group.removeFromParent();group.clear()},
  }))
  for(const p of portals)rememberFittedPavilionDoor(p)
  return portals
}
