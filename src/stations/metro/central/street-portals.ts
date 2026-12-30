import {Group} from 'three'
import {joinStationContact,type StreetPortal} from '../../parts/access/street-portal.js'
import {centralStreetDoor,centralStreetStation} from './street-runtime.js'
import {
  createCentralUpperAccess,centralStreetThreshold,centralUpperContains,centralTerrainCut,centralSeaCut,
} from './upper-access.js'
import {
  createCentralKaivotaloAccess,centralKaivotaloThreshold,centralKaivotaloContains,
  centralKaivotaloTerrainCut,centralKaivotaloSeaCut,kaivotaloDoorId,
} from './kaivotalo-access.js'
import {cutKaivotaloArcade} from './kaivotalo-opening.js'
import {cutStreetShell} from '../../parts/access/shell-opening.js'
import type {Tile} from '../../../town/ground/spatial.js'
import {createSokosWestAccess,sokosEntrances,sokosBuilding,sokosApertures,sokosSlab,sokosContains,
  sokosTerrainCut,sokosSeaCut,sokosStreetSight} from './sokos-access.js'
import {
  createKaivotaloArcade,centralKaivotaloArcadeContains,kaivotaloArcadeHeight,kaivotaloArcadeStart,
} from './kaivotalo-arcade.js'
import {createCentralTramIslandAccess,centralOId,centralOThreshold,centralOApron,
  centralOContains,centralOTerrainCut,centralOSeaCut,centralOStreetHole} from './tram-island-access.js'

import {createLasipalatsiFAccess,lasipalatsiF,lasipalatsiFContains,
  lasipalatsiFTerrainCut,lasipalatsiFStreetSight,lasipalatsiFStreetApron,lasipalatsiPackedPavilion,
  lasipalatsiSokosFootprints,verifyLasipalatsiPavilion} from './lasipalatsi-access.js'

import {createForumCrossingStreetPortals} from './forum-crossing-street-portals.js'
import {createSimonkatuDStreetPortals} from './forum-simonkatu-street-portals.js'

import {createCentralEastStreetPortals} from './east-street-portals.js'
import {centralCompassSeaCut,compassDepartures,compassScreen} from './mapped-bank.js'

export function createCentralStreetPortals(quality:'light'|'high',includeKaivotalo:boolean,includeTramIsland=false,includeSokos=false,includeLasipalatsi=false,includeSimonkatu=false,includeEast=false,includeForumCrossing=false,includeEastL=false,includeEastJ=false,includeEastQ=false):readonly StreetPortal[]{
  const station=centralStreetStation,a=centralStreetThreshold
  const openBalcony=includeKaivotalo&&includeTramIsland
  const first:StreetPortal={...createCentralUpperAccess(quality,openBalcony,includeEast),station,entrance:centralStreetDoor,
    label:'A',surfaceKey:'12-0',streetName:'Asema-aukio / Stationsplatsen',
    threshold:{...a,outward:Math.atan2(a.outward[0],-a.outward[1])},
    departureScreens:includeEast?compassDepartures:undefined,
    wideScreen:includeEast?compassScreen:undefined,
    contains:centralUpperContains,terrainCut:centralTerrainCut,
    seaCut:()=>centralSeaCut()+(includeKaivotalo?centralCompassSeaCut():''),facadeHalfWidth:4.07,replaces:['b774580']}
  const withEast=(p:readonly StreetPortal[])=>includeEast?[...p,...createCentralEastStreetPortals(quality,includeEastL,includeEastJ,includeEastQ)]:p
  if(!includeKaivotalo)return withEast([first])
  const b=centralKaivotaloThreshold,upper=createCentralKaivotaloAccess(quality,openBalcony,includeEastQ,openBalcony&&includeEast),arcade=createKaivotaloArcade(),group=new Group()
  group.name='Kaivokatu · real Metro B and recessed public arcade'
  group.add(upper.group,arcade.group)
  const contact=joinStationContact(upper.contact,arcade.contact)
  const second:StreetPortal={group,contact,station,entrance:kaivotaloDoorId,label:'B',surfaceKey:'12-0',
    streetName:'Kaivokatu / Brunnsgatan',streetStart:[...kaivotaloArcadeStart],streetStartBearing:Math.PI,
    threshold:{...b,outward:Math.atan2(b.outward[0],-b.outward[1])},facadeHalfWidth:2.6,
    contains:p=>centralKaivotaloContains(p,openBalcony)||centralKaivotaloArcadeContains(p),
    terrainCut:centralKaivotaloTerrainCut,seaCut:()=>centralKaivotaloSeaCut(openBalcony),fitTile:cutKaivotaloArcade,
    update(clock){upper.update(clock);group.updateMatrixWorld(true)},
    dispose(){upper.dispose();arcade.dispose();group.removeFromParent();group.clear()},
    streetSurface(x,z,near){
      const y=kaivotaloArcadeHeight(z)
      if(!centralKaivotaloArcadeContains([x,Number.isFinite(near)?near:y,z]))return
      return {x,y,z,blocked:false,kind:'paving',source:kaivotaloDoorId,object:arcade}
    },
    streetMove(from,x,z){
      const to:[number,number,number]=[x,from[1],z]
      const within=centralKaivotaloArcadeContains(to)
      if(!within&&!centralKaivotaloArcadeContains(from))return
      const floor=arcade.contact.floor(from,x,z)
      if(arcade.contact.obstructed(from,to)||within&&floor===undefined)return false
      return floor
    },
  }
  if(!openBalcony)return withEast([first,second])
  const o=centralOThreshold,stairs=createCentralTramIslandAccess(includeSokos,includeEast)
  const third:StreetPortal={...stairs,station,entrance:centralOId,label:'O',surfaceKey:'12-0',
    streetName:'Kaivokatu tram island',streetStart:[...centralOApron],streetStartBearing:Math.atan2(-o.outward[0],o.outward[1]),
    threshold:{...o,outward:Math.atan2(o.outward[0],-o.outward[1])},
    contains:centralOContains,terrainCut:centralOTerrainCut,seaCut:centralOSeaCut,
    facadeHalfWidth:1.28,update(){},
    streetMove(from,x,z){if(centralOStreetHole(x,z,from[1]))return false},
  }
  if(!includeSokos)return withEast([first,second,third])
  const sokos=createSokosWestAccess(includeLasipalatsi)
  const fitTile=(tile:Tile)=>cutStreetShell(tile,{
    owner:sokosBuilding,tile:'-3_-1',sourceFaces:292,
    sourceSha256:'941944c96c59ba91af6e0b1e9ebcf4a96925f38bd225bbd91b370cb4c22ffa0a',
    upright:{faces:569,sha256:'e0eb935a04da1c91b981c1741da7f678bb2e3f998cfe0f15652b838aef370e7b'},
    prisms:includeLasipalatsi?[...sokosApertures,...lasipalatsiSokosFootprints.map(sokosSlab)]:sokosApertures,
  })
  const doors=(['E','S'] as const).map((label):StreetPortal=>{
    const door=sokosEntrances[label],[x,y,z]=door.point,[u,v]=door.outward
    return {...sokos,station,entrance:door.id,label,surfaceKey:'12-0',
      streetName:label==='E'?'Mannerheimintie · Sokos':'Kaivokatu · Sokos',roomName:'Sokos',
      streetStart:[x+u*1.72,y,z+v*1.72],
      threshold:{...door,outward:label==='E'?-2.2063492671461145:2.4778135134536914},facadeHalfWidth:1.32,
      // S's old shell footprint crosses the real sill by ~10cm. Its
      // authored supported apron only overrides this small part.
      pavementApron:label==='S'?.68:0,
      contains:sokosContains,streetSight:sokosStreetSight,
      terrainCut:sokosTerrainCut,seaCut:sokosSeaCut,fitTile,update(){},
    }
  })
  if(includeLasipalatsi){
    const openGH=includeSimonkatu&&includeForumCrossing
    const access=createLasipalatsiFAccess(includeSimonkatu,openGH)
    const [x,y,z]=lasipalatsiF.point,[dx,dz]=lasipalatsiF.outward
    doors.push({...access,station,entrance:lasipalatsiF.id,label:'F',surfaceKey:'12-0',
      streetName:'Mannerheimintie · Lasipalatsi',streetStart:[x+dx*1.12,y,z+dz*1.12],
      threshold:{...lasipalatsiF,outward:Math.atan2(lasipalatsiF.outward[0],-lasipalatsiF.outward[1])},
      pavementApron:.95,facadeHalfWidth:1.35,contains:lasipalatsiFContains,streetSight:lasipalatsiFStreetSight,
      terrainCut:lasipalatsiFTerrainCut,replaces:[lasipalatsiPackedPavilion],fitTile:verifyLasipalatsiPavilion,update(){},
      streetSurface(x,z,near){
        const y=lasipalatsiFStreetApron(x,z,near)
        if(y!==undefined)return {x,y,z,blocked:false,kind:'paving',source:lasipalatsiF.id,object:access}
      }})
    if(includeSimonkatu)doors.push(...createSimonkatuDStreetPortals())
    if(openGH)doors.push(...createForumCrossingStreetPortals(quality))
  }
  return withEast([first,second,third,...doors])
}
