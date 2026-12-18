import {Group} from 'three'
import {joinStationContact,type StreetPortal} from '../access/street-portal.js'
import {centralPavilionDoors,centralStreetStation,rememberFittedPavilionDoor} from './street-runtime.js'
import {asemaKApron,asemaKThreshold,asemaKTerrainCut,asemaKSeaCut,asemaNorthBalconySocket,
  asemaLApron,asemaLThreshold,asemaLTerrainCut,asemaJTerrainCut,createEastAsematunneli} from './asematunneli-east.js'
import {createRailwayFrontage,railwayForecourtHeight,railwayStreetDoors} from './railway-hall-frontage.js'
import {centralQId,centralQFitFrame,centralQFitRun,centralQFitSill,centralQFitStreetHole,centralQFitSurfaceCut,centralQHalfWidth,centralQOutward} from './asematunneli-q-fit.js'
import {createEastNorthBalcony} from './east-north-balcony.js'

export function createCentralEastStreetPortals(quality:'high'|'light',openL=false,openRailway=false,privateQ=false):readonly StreetPortal[]{
  const hall=createEastAsematunneli(quality,openL,openRailway,true,openRailway,privateQ)
  const link=createEastNorthBalcony(asemaNorthBalconySocket),group=new Group()
  group.name='Rautatientori · one K1 hall and physical A/K1 upper balcony'
  group.add(hall.group,link.group)
  const front=openRailway?createRailwayFrontage():undefined
  if(front)group.add(front.group)
  const contains:StreetPortal['contains']=at=>hall.contains(at)||link.contains(at)||front?.contains(at)===true
  const concourse=joinStationContact(hall.contact,link.contact)
  const contact=front?joinStationContact(concourse,front.contact):concourse
  const terrainCut:StreetPortal['terrainCut']=(x,z,size)=>
    asemaKTerrainCut(x,z,size)+(openL?asemaLTerrainCut(x,z,size):'')+(openRailway?asemaJTerrainCut(x,z,size):'')+(privateQ?centralQFitSurfaceCut(x,z,size):'')
  const seaCut=()=>asemaKSeaCut(openL,openRailway)
  const registered=[
    {label:'K',entrance:centralPavilionDoors.K,door:asemaKThreshold,apron:asemaKApron,
      streetName:'Elielinaukio · Railway station west pavilion'},
    ...openL?[{label:'L',entrance:centralPavilionDoors.L,door:asemaLThreshold,apron:asemaLApron,
      streetName:'Rautatientori · Railway station east pavilion'}]:[],
    ...openRailway?railwayStreetDoors.map(({id,side,threshold,start})=>({label:'J',entrance:id,door:threshold,
      apron:start,streetName:'Kaivokatu · Railway main hall ('+side+' doors)'})):[],
    ...privateQ?[{label:'Q',entrance:centralQId,door:{point:[...centralQFitSill] as [number,number,number],outward:centralQOutward,halfWidth:centralQHalfWidth},
      apron:centralQFitFrame(centralQFitRun+3.92,centralQFitSill[1]),streetName:'Kaivokatu · Citycenter east stair'}]:[],
  ]
  const streetSight:StreetPortal['streetSight']=at=>registered.some(({door:{point:[x,y,z]}})=>
    Math.abs(at[1]-y)<1.15&&Math.hypot(at[0]-x,at[2]-z)<3.3)
  const streetMove:StreetPortal['streetMove']=front||privateQ?(from,x,z)=>{
    if(privateQ&&Math.abs(from[1]-centralQFitSill[1])<.45&&centralQFitStreetHole(x,z))return false
    return front?railwayForecourtHeight(x,z,from[1]):undefined
  }:undefined
  const streetSurface:StreetPortal['streetSurface']=front?(x,z,near)=>{
    const y=railwayForecourtHeight(x,z,Number.isFinite(near)?near:4.02)
    if(y===undefined)return
    return {x,y,z,blocked:false,kind:'paving',source:'railway-south-forecourt',object:front}
  }:undefined
  const portals=registered.map(({door,label,entrance,apron,streetName}):StreetPortal=>({
    group,contact,contains,terrainCut,seaCut,streetSight,entrance,station:centralStreetStation,
    label,surfaceKey:'12-0',streetName,streetStart:[...apron],streetMove,streetSurface,
    pavementApron:label==='J'?.62:label==='Q'?.30:undefined,
    threshold:{...door,outward:Math.atan2(door.outward[0],-door.outward[1])},facadeHalfWidth:1.64,
    update(clock){hall.update(clock);group.updateMatrixWorld(true)},
    dispose(){hall.dispose();link.dispose();front?.dispose();group.removeFromParent();group.clear()},
  }))
  for(const p of portals)rememberFittedPavilionDoor(p)
  return portals
}
