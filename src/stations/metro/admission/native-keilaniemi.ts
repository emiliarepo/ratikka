import {Group} from 'three'
import type {Tile} from '../../../town/ground/spatial.js'
import type {Point} from '../../parts/platforms/frame.js'
import {fitKeilaAWallTile,keilaAFits,keilaAThreshold,keilaATestedCity} from '../keilaniemi/a-approach.js'
import {fitKeilaFWallTile,keilaFFits,keilaFThreshold} from '../keilaniemi/f-approach.js'
import {fitKeilaGWallTile,keilaGFits,keilaGThreshold} from '../keilaniemi/g-approach.js'
import {KEILA_A,KEILA_B,KEILA_F,KEILA_G,KEILANIEMI,keilaShells,slide} from '../keilaniemi/geometry.js'
import {footprint} from '../../parts/access/footprint.js'
import {vestibuleBay} from '../keilaniemi/vestibule.js'
import {stationDirectory} from '../../parts/platforms/information.js'
import {keilaEnd} from '../keilaniemi/native.js'
import {keilaPavilion} from '../keilaniemi/pavilion.js'
import {joinStationContact,type StreetPortal,type StreetPortalFactory,type StreetThreshold} from '../../parts/access/street-portal.js'
import type {NativeStreetDoor} from './native-activation.js'
import type {NativeStreetFactoryGroup} from './native-release-factory.js'

const mainA:StreetThreshold={...keilaAThreshold,secondOffset:vestibuleBay}
const keilaBThreshold:StreetThreshold={point:[-6458,6.04,-686],outward:keilaShells[KEILA_B]!.outward,halfWidth:1.32,secondOffset:vestibuleBay}
function door(entrance:string,threshold:StreetThreshold):NativeStreetDoor{
  const {label,building}=keilaShells[entrance]!
  return {entrance,threshold,station:KEILANIEMI,surfaceKey:'15-0',label,replaces:[building],
    owner:{kind:'packed',packedId:entrance},renderer:'keilaniemi-g-depth'}
}
export const keilaniemiDoors=[door(KEILA_A,mainA),door(KEILA_B,keilaBThreshold),
  door(KEILA_F,keilaFThreshold),door(KEILA_G,keilaGThreshold)]

const build:StreetPortalFactory=(quality,stations,{deferInteriors})=>{
  const station=stations.find(s=>s.id===KEILANIEMI)
  const b=station?.entrances.find(e=>e.id===KEILA_B)
  if(!station||!keilaAFits(stations)||!keilaFFits(stations,keilaATestedCity)||!keilaGFits(stations,keilaATestedCity)||
    b?.label!=='B'||b.x!==-6458||b.y!==6.04||b.z!==-686)throw Error('Missing reviewed Keilaniemi station')
  const group=new Group(),south=keilaEnd(station,false,mainA,keilaFThreshold,quality,deferInteriors),
    north=keilaEnd(station,true,keilaBThreshold,keilaGThreshold,quality,deferInteriors)
  group.name='Keilaniemi · Kägeludden'
  group.add(north.group,south.group)
  const fronts=keilaniemiDoors.map(({threshold,entrance})=>{
    const end=entrance===KEILA_B||entrance===KEILA_G?north:south
    const site=new Group()
    site.name=entrance;site.position.set(...threshold.point);group.add(site)
    const map=entrance===KEILA_A?stationDirectory(station,stations):undefined
    const side=entrance===KEILA_F||entrance===KEILA_G
    const free=keilaPavilion(site,{...keilaShells[entrance]!,outward:threshold.outward},map,quality==='high',side,
      entrance===KEILA_F,side?end.b:end.m,side?undefined:end.lobby)
    return ()=>{free();map?.dispose()}
  })
  const fitTile=async(tile:Tile)=>{
    const shell=keilaShells[KEILA_B]!
    const rings=tile.walls?.find(([key])=>key===shell.building)?.[1]
    if((rings||tile.key==='-34_-4')&&(rings?.length!==1||rings[0].length!==shell.ring.length||
      rings[0].some(([x,z],i)=>x!==shell.ring[i][0]||z!==shell.ring[i][1])))throw Error('Keilaniemi B footprint changed')
    return fitKeilaAWallTile(fitKeilaFWallTile(fitKeilaGWallTile(tile)))
  }
  const floors=[south.lobby,north.lobby,...keilaniemiDoors.slice(2).map(({entrance,threshold:{point:[,y]}})=>
    footprint([keilaShells[entrance]!.ring],y-.043,y+.76,0))]
  const cells=[...south.volumes,...north.volumes]
  const sea=cells.filter(c=>c.low<.4&&c.high>-.4).map(c=>c.water()).join('')
  const residency:StreetPortal['residency']=deferInteriors?(eye,clock)=>{
    north.residency?.(eye,clock)
    south.residency?.(eye,clock)
  }:undefined
  const common={residency,
    group,contact:joinStationContact(south.contact,north.contact),roomName:group.name,
    fitTile,departureScreens:[...south.departureScreens,...north.departureScreens],
    terrainCut:(x?:number,z?:number,size=0)=>x!==undefined&&z!==undefined&&(x> -6380||x+size< -6540||z> -480||z+size< -755)?
      '':[...floors,...cells].map(f=>f.terrain(x,z,size)).join(''),
    streetMove:(from:Point,x:number,z:number)=>Math.abs(from[1]-mainA.point[1])<.7&&south.lobby.blocksNotice([x,z])?false:undefined,
    seaCut:()=>sea,
    update(clock:number){north.update(clock);south.update(clock)},
    dispose(){fronts.forEach(f=>f());north.dispose();south.dispose();group.removeFromParent();group.clear()},
  }
  return keilaniemiDoors.map(({entrance,label,station,surfaceKey,threshold,replaces},i)=>{
    const [x,y,z]=threshold.point,[u,v]=slide([x,z],threshold.outward,1.6)
    return {...common,station,surfaceKey,entrance,label,threshold,replaces,
      facadeHalfWidth:threshold.secondOffset?vestibuleBay/2+.24:undefined,
      contains:(p:Point)=>south.contains(p)||north.contains(p),streetStart:[u,y,v],streetStartBearing:threshold.outward+Math.PI,
      streetName:['Keilaniementori / Kägeluddstorget','Keilaportti / Kägelporten','Keilasatama / Kägelhamnen','Keilaranta / Kägelstranden'][i]}
  })
}
export const keilaniemiGroup:NativeStreetFactoryGroup={name:'keilaniemi-a-b-f-g',entrances:keilaniemiDoors.map(d=>d.entrance),build}
