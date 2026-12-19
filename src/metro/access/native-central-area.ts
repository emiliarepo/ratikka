import type {Scene} from 'three'
import type {MetroData} from '../data.js'
import {kaivotaloDoorId} from '../central/kaivotalo-access.js'
import {centralOId} from '../central/tram-island-access.js'
import {createCentralStreetPortals} from '../central/street-portals.js'
import {centralCompassNativeOrigin,centralQNativeOrigin,centralRailwayNativeOrigin} from '../central/railway-native-depth.js'
import {createUniversityPublicPortals} from '../central/university-public-portal.js'
import {universityNativeOwner} from '../central/university-native-frame.js'
import {universityBThreshold,universityStation} from '../central/university-public-fit.js'
import {hakaniemiNativeFrame,hakaniemiNativeStation} from '../east/hakaniemi-native-frame.js'
import {createHakaniemiNorthPortals} from '../east/hakaniemi-north-portal.js'
import {makeKamppiPublicD} from './native-kamppi-d.js'
import {ownsNativeStreetRenderer,stagedNativeStreetRenderer} from './native-renderer.js'
import type {NativeStreetDoor,NativeStreetRendererRole} from './native-activation.js'
import type {NativeStreetFactoryGroup} from './native-release-factory.js'
import type {StreetPortal,StreetPortals} from './street-portal.js'
import type {Point} from '../stations/frame.js'

export interface CentralAreaFactory extends NativeStreetFactoryGroup {
  readonly doors:readonly NativeStreetDoor[]
  readonly staged:(registry:StreetPortals|undefined,scene:Scene,data:MetroData)=>StreetPortal|undefined
  readonly mounted:(registry:StreetPortals,scene:Scene,data:MetroData,portal:StreetPortal)=>boolean
}

/** Independent, archived threshold fits. These rows don't grant any role
 * unless selected by the aggregate, bound to its exact data, and mounted. */
export function centralAreaLeaf(station:string,surfaceKey:string,entrance:string,label:string,
    point:Point,outward:number,halfWidth:number,packed:boolean,
    renderer?:NativeStreetRendererRole,entry?:NativeStreetDoor['entry']):NativeStreetDoor{
  return {station,surfaceKey,entrance,label,threshold:{point,outward,halfWidth},
    owner:packed?{kind:'packed',packedId:entrance}:{kind:'world'},renderer,entry}
}

export function centralAreaFamily(name:string,role:NativeStreetRendererRole,doors:readonly NativeStreetDoor[],
    build:NativeStreetFactoryGroup['build'],
    shape:(doors:readonly StreetPortal[])=>StreetPortal|undefined):CentralAreaFactory{
  const [station]=doors.map(d=>d.station),entrances=doors.map(d=>d.entrance)
  const fit=(registry:StreetPortals|undefined,scene:Scene,data:MetroData,mounted:boolean)=>{
    const leaves=registry?.atStation(station)??[]
    const owner=shape(leaves)
    const check=mounted?ownsNativeStreetRenderer:stagedNativeStreetRenderer
    if(!owner||leaves.length!==doors.length||!leaves.every(p=>entrances.includes(p.entrance)&&check(registry,scene,data,p,role)))return
    return owner
  }
  return {name,doors,entrances,build,
    staged:(registry,scene,data)=>fit(registry,scene,data,false),
    mounted:(registry,scene,data,portal)=>{
      const owner=fit(registry,scene,data,true)
      return !!owner&&entrances.includes(portal.entrance)&&portal.group===owner.group&&portal.contact===owner.contact&&
        registry.canEnter(portal.entrance)&&registry.atStation(station).includes(portal)
    }}
}

const hakaniemiRole='hakaniemi-north-depth'
const haka=(entrance:string,label:string,p:Point,yaw:number,half:number,packed:boolean)=>
  centralAreaLeaf(hakaniemiNativeStation,'12-0',entrance,label,p,yaw,half,packed,hakaniemiRole)
export const hakaniemiNorthPublic=centralAreaFamily('hakaniemi-north-a-b',hakaniemiRole,[
    haka('n189412266','A',[195.82,5.66,-1273.48],-2.475286375441511,1.1,true),
    haka('n10719145719','B',[217.13,5.92,-1272.98],2.234911008584097,1.19,false),
  ],quality=>createHakaniemiNorthPortals(quality,true,true),leaves=>{
    const [a,b]=leaves
    if(a&&b&&a.group===b.group&&a.contact===b.contact&&a.contact.advanceSupport&&
      a.additionalStationRoomCuts&&b.additionalStationRoomCuts)return a
  })
/** Existing Hakaniemi room renderer, with the exact same scene and owner
 * checked again when a public stage draws after a street crossing. */
export function nativeHakaniemiFrame(registry:StreetPortals|undefined,scene:Scene,data:MetroData,walking:boolean,station:string){
  const components=registry?.componentsAt(station)??[]
  return !!registry&&components.length===1&&
    hakaniemiNorthPublic.mounted(registry,scene,data,components[0])&&
    hakaniemiNativeFrame(true,true,walking,station,scene,components)
}

const universityRole='university-shared-depth'
const yli=(entrance:string,label:string,p:Point,yaw:number,half:number,packed:boolean)=>({
  ...centralAreaLeaf(universityStation,'3-0',entrance,label,p,yaw,half,packed,universityRole),replaces:['b832798'],
})
export const universitySharedPublic=centralAreaFamily('university-a-b-c-d-e-f-g',universityRole,[
    {...yli('n2246154380','B',universityBThreshold.point,universityBThreshold.outward,universityBThreshold.halfWidth,true),threshold:universityBThreshold},
    yli('n4435014124','A',[87.42025,6.34,-155.05499999999998],-.049958395721942765,.786,true),
    yli('n3083184147','F',[88.412,11.203,-131.418],3.0959713523749812,1.319,false),
    yli('n189427137','D',[97.96,5.315,-5.812],3.0780171986911626,1.052,false),
    yli('n1110723793','E',[117.73,5.952,-240.816],-1.0803855250059415,1.089,false),
    yli('n176233847','C',[74.20803839581886,6.166,-198.06992967587206],1.4963150284897533,1.18,false),
    yli('n317565814','G',[-31.628520206221033,2.334,-178.4740857452721],-1.6397333647255967,1.043,false),
  ],(quality,stations,artwork)=>{
    const station=stations.find(s=>s.id===universityStation)
    if(!station||!artwork.vuorikatuCover)throw Error('University C/G/F needs the exact retained platform and existing Vuorikatu cover')
    return createUniversityPublicPortals(quality,station,true,true,true,true,true,true)
  },universityNativeOwner)

export const kamppiDPublic=makeKamppiPublicD()
export const centralAreaFactories=[hakaniemiNorthPublic,universitySharedPublic,kamppiDPublic] as const

const central=(id:string,label:string,p:Point,yaw:number,half:number,renderer?:NativeStreetRendererRole,entry?:NativeStreetDoor['entry'])=>
  centralAreaLeaf('1000103','12-0',id,label,p,yaw,half,false,renderer,entry)
/** Extend the already selected A/B/O/K/L factory once. Neither C nor a
 * building-side alias is made public by enabling these K1 shapes. */
export const centralWesternDoors=[
  central('n1110731829','E',[-406.63,6.444,-28.45],-2.2063492671461145,1.04,'central-west-depth'),
  central('n664317439','S',[-399.96,6.208,-29.9],2.4778135134536914,1.04,'central-west-depth'),
  {...central('n189438734','F',[-431.54,6.905,-15.65],-.6336595420664243,.96,'central-west-depth'),replaces:['b832738']},
  {...central('n4642650077','D',[-457.46,8.273,9.15],-.6366786025642908,.93,'central-west-depth'),replaces:['b784838']},
  {...central('n296044102','D',[-456.17,8.541667999999998,12.65],-2.2072318840056235,.88,'central-west-depth'),replaces:['b784838']},
  central('n256258041','G',[-431.23,7.875,22.57],-.6525814494575605,1.08,'central-west-depth'),
  central('n316414443','G',[-425.63,7.633,23.81],.9753144311506421,1.01,'central-west-depth'),
  central('n256203377','H',[-367.72,6.916,31.36],2.447528458854866,1.125,'central-west-depth'),
] as const
export const centralK1AdditionalDoors=[
  ...centralWesternDoors,
  central('n315279614','J',[-250.507029382238,4.15,-98.05218507507816],3.089592653589793,.77,'central-railway-depth'),
  central('n315279616','J',[-242.71757260617696,4.15,-98.45760230938983],3.089592653589793,.77,'central-railway-depth'),
  central('central-citycenter-r','R',[-269.2,4.1095,-42.25],-1.6178204586376432,1.08,'central-west-depth'),
  central('central-citycenter-p','P',[-188.9,3.08,-39.55],Math.PI/2,1.46,'central-west-depth'),
  central('n4733960685','Q',[-217.48,3.707,-44.22],1.5238570278840915,1.08,'central-west-depth'),
] as const
export function centralExpandedK1(doors:readonly NativeStreetDoor[]):NativeStreetFactoryGroup{
  return {name:'central-compass-and-k1',entrances:[...doors,...centralK1AdditionalDoors].map(d=>d.entrance),
    build:quality=>createCentralStreetPortals(quality,true,true,true,true,true,true,true,true,true,true)}
}
export function mountedCentralK1Additional(registry:StreetPortals,scene:Scene,data:MetroData,portal:StreetPortal){
  if(!registry.canEnter(portal.entrance))return false
  const doors=registry.atStation('1000103')
  if(centralWesternDoors.some(d=>d.entrance===portal.entrance)){
    return !!centralCompassNativeOrigin(scene,doors,'n189437356',true)&&doors.includes(portal)&&
      centralWesternDoors.every(d=>ownsNativeStreetRenderer(registry,scene,data,doors.find(p=>p.entrance===d.entrance),'central-west-depth'))
  }
  if(portal.entrance===kaivotaloDoorId||portal.entrance===centralOId){
    const a=centralCompassNativeOrigin(scene,doors,'n189437356',true)
    const b=doors.find(d=>d.entrance===kaivotaloDoorId)
    const o=doors.find(d=>d.entrance===centralOId&&d.label==='O')
    return !!a&&!!b&&!!o&&(portal===b||portal===o)&&o.group!==a.group&&o.group!==b.group&&
      o.contact!==a.contact&&o.contact!==b.contact&&[a,b,o].every(d=>
        ownsNativeStreetRenderer(registry,scene,data,d,'central-west-depth'))
  }
  if(portal.label==='J')return centralRailwayNativeOrigin(scene,doors,portal.entrance,true)===portal&&
    doors.filter(d=>d.label==='J').every(d=>ownsNativeStreetRenderer(registry,scene,data,d,'central-railway-depth'))
  return centralQNativeOrigin(scene,doors,portal.entrance,true)===portal&&
    ownsNativeStreetRenderer(registry,scene,data,portal,'central-west-depth')
}
