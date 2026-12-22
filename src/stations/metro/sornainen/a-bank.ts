import {bankLift} from '../../parts/access/inclined-lift.js'
import {Group} from 'three'
import type {Ground,Tile} from '../../../town/ground/spatial.js'
import {crossedStreetPortal,type StreetPortal,type StreetThreshold} from '../../parts/access/street-portal.js'
import {add,unit,normal,section,passage,passageEscalators,passageFloor,inPassage,point,type Section} from '../../parts/access/passage.js'
import type {Point} from '../../parts/platforms/frame.js'
import {longTop,lobbyWidth,bankHalf,bankLanes,type SornainenNorthApron} from './north-apron.js'
import {streetLiftOffset,kurviLifts,kurviPassages,kurviStreets,stairPartition,westJunction} from './kurvi.js'
import {kurviOpenings} from './openings.js'
import {kurviWalk} from './walk.js'
import {kurviHall} from './hall.js'

const entry=[814.634,-1995.628] as const // n12045265830; OSM w31817122
const shortTop=[818.535,-1995.948] as const // w1300430622
const shortFoot=[832.047,-1997.197] as const // independent HMT p3 tie
const head=2.97
const outward=unit(shortTop,entry)

export function canonicalSornainenSill(calculated:StreetThreshold,reviewed:StreetThreshold){
  const delta=calculated.point.map((v,i)=>v-reviewed.point[i])
  const yaw=calculated.outward-reviewed.outward
  if(![...calculated.point,calculated.outward,calculated.halfWidth,
       ...reviewed.point,reviewed.outward,reviewed.halfWidth].every(Number.isFinite)||
     Math.hypot(...delta)>1e-8||Math.abs(yaw)>1e-10||calculated.halfWidth!==reviewed.halfWidth)
    throw Error('Sörnäinen A physical sill drifted: '+JSON.stringify({calculated,reviewed,delta,yaw}))
  return reviewed
}
export async function createSornainenABank(apron:SornainenNorthApron,ground:Pick<Ground,'surface'>,original:Tile,reviewed?:StreetThreshold){
  if(original.key!=='4_-11'||apron.floorY!==-6)return
  const longToe=apron.stations[0]
  const outside=add(entry,outward,.70),pave=ground.surface(...outside)
  if(pave.blocked||pave.missing||!Number.isFinite(pave.y)||pave.y<19.6||pave.y>20.2)return
  const calculated:StreetThreshold={point:[entry[0],pave.y+.029,entry[1]],
    outward:Math.atan2(outward[0],-outward[1]),halfWidth:1.24}
  const threshold=reviewed?canonicalSornainenSill(calculated,reviewed):calculated
  const sky=threshold.point[1]
  // The ticket hall stays at its HMT section estimate even where the packed island is farther south.
  const hall=apron.floorY+17.7201
  const bank=unit(longTop,longToe),approach=unit(entry,shortTop),flight=unit(shortTop,shortFoot)
  const endOutside=add(outside,outward,.20)
  const foot=section(shortFoot,flight,2.04)
  const corner=add(foot[1],flight,.12),partition=add(foot[1],normal(flight),-stairPartition)
  const stairWall=(d:number)=>add(partition,flight,-d)
  const sides:Section[]=[
    section(outside,approach,1.24),section(entry,approach,1.24),section(shortTop,flight,2.04),foot,
    [[835.53,-1995.53],corner],
    [westJunction[0],add(corner,normal(flight),-.15)],
    [westJunction[1],partition],
    [[830.26,-2009.60],stairWall(4.24)],
    [[824.49,-2009.07],stairWall(9.50)],
    [[817.05,-2008.38],stairWall(16.24)],
    [[808.22,-2007.56],[814.28,-1997.84]],
    section(add(longTop,bank,-5.20),bank,lobbyWidth),section(longTop,bank,lobbyWidth),
    [apron.toeSection.left,apron.toeSection.right],
  ]
  const height=(i:number)=>i===0?pave.y:i<=2?sky:i===13?apron.floorY:hall
  const strips=sides.slice(1).map((end,i)=>passage(i===12?section(longTop,bank,bankHalf):sides[i],end,height(i),height(i+1),{
    kind:i===0?'street':i===2||i===12?'bank':'hall',
    skirt:i===12?'metal':'glass',lanes:i===12?bankLanes:i===2?[-1,0,1]:[0],walls:[i!==5&&i!==12,i!==2&&i!==6&&i!==12],
  }))
  const east=kurviPassages(hall,ground)
  const {fitTile,tile,terrainCut,nearTerrainFragment,seaCut:bankCut,cutsTerrain}=await kurviOpenings(strips,east,original)
  const group=new Group(),cars=kurviLifts(hall,east.entrances[0])
  group.name='Sörnäinen · Vaasanpuistikko, Kurvi and ticket hall'
  const inclines=([-1,1] as const).map((k,i)=>bankLift(strips[12],k*(bankHalf+lobbyWidth)/2,{
    glazedDoors:true,glazedSide:k===1?-1:1,name:'Sörnäinen '+(i+1),upper:'Lippuhalli · Biljetthall',
  }))
  const seaCut=()=>[bankCut(),...inclines.map(c=>c.water())].join('\n')
  group.add(...cars.map(c=>c.group),...inclines.map(c=>c.group))
  const all=[...strips,...east.sections]
  const ramps=passageEscalators(group,all,'high')
  const finish=kurviHall(group,strips,east,head,threshold,original)
  const {contact,streetMove}=kurviWalk(all,apron,cars,inclines,east.entrances,finish.blocked)
  function update(clock:number){
    ramps.update(clock)
    finish.update(clock)
    for(const c of cars)c.update()
  }
  function free(){
    group.removeFromParent()
    finish.dispose()
    ramps.dispose()
    for(const c of [...cars,...inclines])c.dispose()
  }
  const room={group,contact,contains:contact.ownsFloor!,pavementApron:.60,
    station:'1000106',roomName:'Sörnäinen · Lippuhalli',nearTerrainFragment,seaCut,terrainCut,
    departureScreens:finish.departureScreens,
    fitTile,streetMove,update,dispose:free}
  function privatePortal(surfaceKey:string):StreetPortal|undefined{
    if(surfaceKey!=='8-0'&&surfaceKey!=='8-1')return
    return Object.freeze({...room,entrance:'n12045265830',label:'A',surfaceKey,streetName:kurviStreets.A[0],
      streetStart:point(endOutside,pave.y),streetStartBearing:threshold.outward+Math.PI,threshold,facadeHalfWidth:1.26})
  }
  const doors=east.entrances.map(({door,street,at},i):StreetPortal=>Object.freeze({...room,
    streetLift:door.label==='B',label:door.label,entrance:door.entrance,threshold:door.threshold,surfaceKey:door.surfaceKey,
    streetName:kurviStreets[door.label][0],
    streetStart:point(i===0?add(at(-.91),normal(street.axis),streetLiftOffset):at(-.91),street.y),streetStartBearing:door.threshold.outward+Math.PI,
  }))
  return Object.freeze({group,apron,threshold,contact,contains:contact.ownsFloor!,tile,privatePortal,doors,
    crossed:(a:Point,b:Point,inbound:boolean)=>crossedStreetPortal(threshold,a,b,inbound),
    nearTerrainFragment,cutsTerrain,dispose:free,anchor:{outside,endOutside,entry,shortTop,shortFoot,longTop,longToe},
    hall,stairFit:strips,wallHalf:1.24,head,outerFloor:pave.y,
    floorAt:(x:number,z:number)=>{const s=all.find(s=>inPassage(s,[x,z]));if(s)return passageFloor(s,[x,z])},
    maxRiser:Math.max(...all.filter(a=>a.step).map(a=>Math.abs(a.rise)/a.n))})
}
