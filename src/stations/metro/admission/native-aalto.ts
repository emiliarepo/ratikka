import {Group} from 'three'
import {AALTO,AALTO_CAMPUS,AALTO_TIETOTIE} from '../aalto/layout.js'
import {aaltoAFits,aaltoAThreshold,aaltoAPavement} from '../aalto/a-approach.js'
import {aaltoBThreshold,aaltoBPavement,aaltoTietotieBuilding,fitAaltoBWallTile,tietotiePaving} from '../aalto/b-approach.js'
import {campusRoofs,campusSkylight,fitSkylightTile,skylightCut} from '../aalto/skylight.js'
import {aaltoATerrainCut,aaltoAWaterCut,fitAaltoLandmark} from '../aalto/a-native-clearance.js'
import {aaltoBTerrainCut,aaltoBWaterCut} from '../aalto/b-native-clearance.js'
import {AALTO_SOUTHEAST,aaltoSouthThreshold,aaltoSouthPaving,fitAaltoSouthPassage} from '../aalto/south-approach.js'
import {drawAaltoSouthBranch,aaltoSouthTerrainCut,aaltoSouthWallOpening} from '../aalto/south-render.js'
import {aaltoPortal} from '../aalto/entrances.js'
import {aaltoApron,endBarrier} from '../aalto/apron.js'
import {connectorDoors} from '../aalto/connector.js'
import {liftBank,nativeBank,tietotieLobby} from '../aalto/native-lifts.js'
import {tietotieReveal,createAaltoPassage,hallDeparture,landingCuts,nativeEnvelope,nativePoint,readerRails} from '../aalto/passage.js'
import {passage,type PassageLayout} from '../../parts/passage/layout.js'
import {stationInterior,joinStationContact,type StreetPortal} from '../../parts/access/street-portal.js'
import {passage as floorSpan,inPassage,passageCarry,passageFloor,passageEscalators,type Plan} from '../../parts/access/passage.js'
import type {StationContact} from '../../parts/access/walk-surface.js'
import type {NativeStreetDoor} from './native-activation.js'
import type {NativeStreetFactoryGroup} from './native-release-factory.js'
import type {Point} from '../../parts/platforms/frame.js'

export const aaltoDoors:readonly NativeStreetDoor[]=[
  {station:AALTO,surfaceKey:'12-0',label:'A',entrance:AALTO_CAMPUS,threshold:aaltoAThreshold,
    owner:{kind:'packed',packedId:AALTO_CAMPUS},renderer:'aalto-a-depth',replaces:campusRoofs},
  {station:AALTO,surfaceKey:'12-0',label:'A',entrance:AALTO_SOUTHEAST,threshold:aaltoSouthThreshold,
    owner:{kind:'world'},renderer:'aalto-a-depth'},
  {station:AALTO,surfaceKey:'15-0',label:'B',entrance:AALTO_TIETOTIE,threshold:aaltoBThreshold,
    owner:{kind:'packed',packedId:AALTO_TIETOTIE},renderer:'east-station-native',replaces:[aaltoTietotieBuilding]},
]

function path(route:PassageLayout,end:number,width:(s:number)=>{neg:number;pos:number},cuts:number[]){
  const apron=end===route.length?aaltoApron(route):undefined
  const at=(s:number,d:number):Plan=>{
    const p=apron?nativePoint(route,s,d):route.sample(s,d),extra=Math.min(0,s)
    return [p.x+extra*Math.sin(p.bearing),p.z-extra*Math.cos(p.bearing)]
  }
  const spans=[...new Set([-.94,0,...cuts,...apron?[apron.begin,apron.s]:[],end])].sort((a,b)=>a-b)
  return spans.flatMap((e,i)=>{
    const a=spans[i-1]
    if(!i||route.flights.some(f=>(a+e)/2>=f.s&&(a+e)/2<=f.s+f.run))return []
    const n=Math.ceil((e-a)/.51)
    return Array.from({length:n},(_,j)=>{
      const s=a+(e-a)*j/n,t=a+(e-a)*(j+1)/n,y=route.sample(s).y
      const u=width(s+.00001),v=width(t-.00001)
      return floorSpan([at(s,u.pos-.21),at(s,.21-u.neg)],[at(t,v.pos-.21),at(t,.21-v.neg)],y)
    })
  })
}

function component(route:PassageLayout,quality:'light'|'high',defer=false){
  const plan=route.aalto!,a=plan.door==='A'
  const south=a?fitAaltoSouthPassage(route):undefined
  const opening=south&&aaltoSouthWallOpening(route,south)
  const group=new Group(),site=new Group(),door=a?aaltoAThreshold:aaltoBThreshold
  site.position.set(...door.point);site.rotation.y=-door.outward
  group.add(site)
  const portal=typeof document==='undefined'?undefined:aaltoPortal(site,undefined,a,quality==='high',a,!a)
  const banks=plan.flights.map(f=>nativeBank(route,plan,f))
  banks.forEach(o=>group.add(o.group))
  const cars=banks.flatMap(b=>b.cars)
  const interior=stationInterior(door.point,defer,function*(host){
    const passage=typeof document==='undefined'?undefined:yield* createAaltoPassage(route,plan,quality,true,opening,true)
    const branch=passage&&south?yield* drawAaltoSouthBranch(route,south):undefined
    if(passage)host.add(passage.group)
    if(branch)host.add(branch.group)
    const escalators=passageEscalators(host,banks.map(b=>b.bank),quality)
    return {update:escalators.update,dispose(){escalators.dispose();passage?.dispose();branch?.dispose()}}
  })
  group.add(interior.group)
  const flats=path(route,route.length,s=>nativeEnvelope(route,plan,s),[...route.breaks,...plan.halls,...landingCuts(plan)])
  if(south)flats.push(...path(south.route,south.arc.length-1.08,s=>({neg:south.drawWidth(s),pos:south.drawWidth(s)}),[]))
  const barriers=[...route.hall!.obstacles]
  for(const {s,offset,facing} of readerRails(route))
    barriers.push({s,offset:offset+facing*.47,halfS:.04,halfOffset:.43})
  if(!a){
    barriers.push({...plan.machines[1],halfS:.44,halfOffset:.38})
    for(const door of connectorDoors(route))barriers.push(...door.leaves)
    const [upper,lower]=plan.flights,{edge,end}=liftBank(plan,lower)
    barriers.push({s:upper.s+upper.run,offset:liftBank(plan,upper).end+tietotieReveal/2,halfOffset:tietotieReveal/2,halfS:.12})
    barriers.push({s:lower.s-lower.liftLead+tietotieLobby.overlook,offset:(edge+end)/2,halfOffset:(end-edge)/2,halfS:.064})
  }
  const blocked=barriers.map(({s,offset,halfS,halfOffset})=>{
    const {x,y,z,bearing}=nativePoint(route,s,offset),sin=Math.sin(bearing),cos=Math.cos(bearing)
    return ([u,h,v]:Point)=>Math.abs(y-h)<.34&&Math.abs((u-x)*sin-(v-z)*cos)<halfS+.18&&
      Math.abs((u-x)*cos+(v-z)*sin)<halfOffset+.18
  })
  for(const {corridor,bay} of banks){
    if(corridor)flats.push(corridor)
    if(bay)flats.push(bay)
  }
  function floor([,y]:Point,x:number,z:number){
    for(const {bank} of banks)if(inPassage(bank,[x,z])){
      const h=passageFloor(bank,[x,z])
      if(h!==undefined&&Math.abs(y-h)<.29)return h
    }
    for(const cell of flats)if(Math.abs(y-cell.y)<.22&&inPassage(cell,[x,z]))return cell.y
  }
  const screen=endBarrier(route)
  const base:StationContact={floor,obstructed:(_,p)=>screen(p)||blocked.some(f=>f(p)),
    carry([x,,z]){for(const {bank} of banks)if(inPassage(bank,[x,z]))return passageCarry(bank,[x,z])}}
  const contact=cars.reduce((c,car)=>joinStationContact(car.contact,c),base)
  const roof=a&&campusSkylight(group)
  const fitTile:StreetPortal['fitTile']=a?async tile=>fitSkylightTile(tile):async tile=>tietotiePaving(fitAaltoBWallTile(tile))
  const southCut=south&&aaltoSouthTerrainCut(south)
  const mainCut=a?(x?:number,z?:number,size?:number)=>aaltoATerrainCut(x,z,size)+skylightCut(x,z,size)+southCut!(x,z,size):aaltoBTerrainCut(route)
  const terrainCut=(x?:number,z?:number,size?:number)=>mainCut(x,z,size)+(banks[0].terrain?.(x,z,size)??'')
  const water=(a?aaltoAWaterCut(route):aaltoBWaterCut(route))+banks.map(b=>b.water?.()??'').join('')+cars.map(c=>'water' in c?c.water():'').join('')
  return {group,residency:interior.residency,contact,fitTile,blocksNativePlatformAt:screen,departureScreens:[hallDeparture(route)],terrainCut,seaCut:()=>water,pavementApron:.75,
    fitLandmark:a?fitAaltoLandmark:undefined,
    skylit:a?([x]:Point)=>x>-6760:undefined,
    contains:(p:Point)=>cars.some(c=>c.contains(p))||floor(p,p[0],p[2])!==undefined,
    update(clock:number){interior.update(clock);cars.forEach(c=>c.update())},
    dispose(){group.removeFromParent();banks.forEach(b=>b.dispose());interior.dispose();if(roof)roof();portal?.dispose();group.clear()}}
}

export const aaltoFactory:NativeStreetFactoryGroup={
  name:'aalto-university',entrances:aaltoDoors.map(d=>d.entrance),
  build(quality,stations,artwork){
    const station=stations.find(s=>s.id===AALTO)
    if(!station||!aaltoAFits(stations))throw Error('Missing reviewed Aalto deck')
    const make=({entrance,threshold:{point:[x,y,z],outward}}:NativeStreetDoor)=>
      component(passage(station,{entrance,x,y,z,bearing:outward},0),quality,artwork.deferInteriors)
    const campus=make(aaltoDoors[0]),tietotie=make(aaltoDoors[2])
    return aaltoDoors.map((door,i):StreetPortal=>{
      const {x,z,bearing}=[aaltoAPavement,aaltoSouthPaving,aaltoBPavement][i]
      return {...door,...(i===2?tietotie:campus),streetName:i===2?'Tietotie':'Otaniementie',
        streetStart:[x,door.threshold.point[1],z],streetStartBearing:bearing}
    })
  }
}
