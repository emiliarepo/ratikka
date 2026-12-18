import {Group} from 'three'
import type {Tile} from '../../core/spatial.js'
import type {Point} from '../stations/frame.js'
import {fitKeilaAWallTile,keilaAFits,keilaAThreshold,keilaATestedCity,keilaAVestibuleCut} from '../keilaniemi/a-approach.js'
import {fitKeilaFWallTile,keilaFFits,keilaFThreshold} from '../keilaniemi/f-approach.js'
import {fitKeilaGWallTile,keilaGFits,keilaGThreshold} from '../keilaniemi/g-approach.js'
import {KEILA_A,KEILA_B,KEILA_F,KEILA_G,KEILANIEMI,keilaShells,slide} from '../keilaniemi/geometry.js'
import {keilaEnd} from '../keilaniemi/native.js'
import {keilaPavilion} from '../keilaniemi/pavilion.js'
import {paint} from '../stations/finishes.js'
import {joinStationContact,type StreetPortalFactory,type StreetThreshold} from './street-portal.js'
import type {NativeStreetDoor} from './native-activation.js'
import type {NativeStreetFactoryGroup} from './native-release-factory.js'

const keilaBThreshold:StreetThreshold={point:[-6458,6.04,-686],outward:keilaShells[KEILA_B]!.outward,halfWidth:1.32}
function door(entrance:string,threshold:StreetThreshold):NativeStreetDoor{
  const {label,building}=keilaShells[entrance]!
  return {entrance,threshold,station:KEILANIEMI,surfaceKey:'15-0',label,replaces:[building],
    owner:{kind:'packed',packedId:entrance},renderer:'keilaniemi-g-depth'}
}
export const keilaniemiDoors=[door(KEILA_A,keilaAThreshold),door(KEILA_B,keilaBThreshold),
  door(KEILA_F,keilaFThreshold),door(KEILA_G,keilaGThreshold)]

const build:StreetPortalFactory=(quality,stations)=>{
  const station=stations.find(s=>s.id===KEILANIEMI)
  const b=station?.entrances.find(e=>e.id===KEILA_B)
  if(!station||!keilaAFits(stations)||!keilaFFits(stations,keilaATestedCity)||!keilaGFits(stations,keilaATestedCity)||
    b?.label!=='B'||b.x!==-6458||b.y!==6.04||b.z!==-686)throw Error('Missing reviewed Keilaniemi station')
  const group=new Group(),south=keilaEnd(station,false,keilaAThreshold,keilaFThreshold,quality),
    north=keilaEnd(station,true,keilaBThreshold,keilaGThreshold,quality)
  group.name='Keilaniemi · Kägeludden'
  group.add(north.group,south.group)
  const fronts=keilaniemiDoors.map(({threshold,entrance,label})=>{
    const end=entrance===KEILA_B||entrance===KEILA_G?north:south
    const site=new Group()
    site.name=entrance;site.position.set(...threshold.point);group.add(site)
    const map=paint(512,640,c=>{
      c.fillStyle='#ed351a';c.fillRect(0,0,512,512)
      c.textAlign='center';c.fillStyle='#fff';c.font='bold 474px Arial';c.fillText('M',256,422)
      c.fillStyle='#0077bb';c.fillRect(0,512,512,128)
      c.fillStyle='#fff';c.font='bold 67px Arial';c.fillText('Keilaniemi '+label,256,602,488)
    })
    const side=entrance===KEILA_F||entrance===KEILA_G
    const free=keilaPavilion(site,{...keilaShells[entrance]!,outward:threshold.outward},map,quality==='high',side,
      entrance===KEILA_F,side?end.b:end.m)
    return ()=>{free();map.dispose()}
  })
  const fitTile=async(tile:Tile)=>{
    const shell=keilaShells[KEILA_B]!
    const rings=tile.walls?.find(([key])=>key===shell.building)?.[1]
    if((rings||tile.key==='-34_-4')&&(rings?.length!==1||rings[0].length!==shell.ring.length||
      rings[0].some(([x,z],i)=>x!==shell.ring[i][0]||z!==shell.ring[i][1])))throw Error('Keilaniemi B footprint changed')
    return fitKeilaAWallTile(fitKeilaFWallTile(fitKeilaGWallTile(tile)))
  }
  const common={
    group,contact:joinStationContact(south.contact,north.contact),roomName:group.name,
    fitTile,
    terrainCut:(x?:number,z?:number,size=0)=>x!==undefined&&z!==undefined&&(x> -6380||x+size< -6540||z> -480||z+size< -755)?
      '':keilaAVestibuleCut(x,z,size)+south.terrain+north.terrain,
    seaCut:()=>south.sea+north.sea,
    update(clock:number){north.update(clock);south.update(clock)},
    dispose(){fronts.forEach(f=>f());north.dispose();south.dispose();group.removeFromParent();group.clear()},
  }
  return keilaniemiDoors.map(({entrance,label,station,surfaceKey,threshold,replaces},i)=>{
    const [x,y,z]=threshold.point,[u,v]=slide([x,z],threshold.outward,1.6)
    return {...common,station,surfaceKey,entrance,label,threshold,replaces,
      contains:(p:Point)=>south.contains(p)||north.contains(p),streetStart:[u,y,v],streetStartBearing:threshold.outward+Math.PI,
      streetName:['Keilaniementori / Kägeluddstorget','Keilaportti / Kägelporten','Keilasatama / Kägelhamnen','Keilaranta / Kägelstranden'][i]}
  })
}
export const keilaniemiGroup:NativeStreetFactoryGroup={name:'keilaniemi-a-b-f-g',entrances:keilaniemiDoors.map(d=>d.entrance),build}
