import {bankLift} from '../access/inclined-lift.js'
import {Group} from 'three'
import type {Ground,Tile} from '../../core/spatial.js'
import {crossedStreetPortal,type StreetPortal,type StreetThreshold} from '../access/street-portal.js'
import {add,unit as V,normal,section,passage,passageEscalators,passageFloor,inPassage,point,type Plan as XZ,type Section} from '../access/passage.js'
import type {Point} from '../stations/frame.js'
import {longTop,lobbyWidth,bankHalf,bankLanes,type SornainenNorthApron} from './north-apron.js'
import {kurviLifts,kurviPassages,kurviStreets,stairPartition,westJunction} from './kurvi.js'
import {kurviOpenings} from './openings.js'
import {kurviWalk} from './walk.js'
import {kurviHall} from './hall.js'

type SourceRow=readonly [x:number,z:number,half:number,y:number]
const entry=[814.634,-1995.628] as const // n12045265830; OSM w31817122
const shortTop=[818.535,-1995.948] as const // w1300430622
const shortFoot=[832.047,-1997.197] as const // independent HMT p3 tie
const head=2.97
const outward=V(shortTop,entry)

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
  const measuredAxis=V(longTop,longToe)
  const fitted:SourceRow[]=[
    [...outside,1.24,pave.y],[...entry,1.24,sky],[...shortTop,2.04,sky],[...shortFoot,2.04,hall],
    [834.60,-1997.41,2.10,hall],[836.01,-1998.97,2.06,hall],
    [835.35,-2003.50,3.16,hall],[830.15,-2005.34,3.81,hall],
    [824.962,-2005.666,3.72,hall],[816.60,-2002.92,3.69,hall],[810.07,-2000.24,lobbyWidth,hall],
    [...add(longTop,measuredAxis,-1.72),lobbyWidth,hall],[...longTop,lobbyWidth,hall],
    [...longToe,bankHalf,apron.floorY],
  ]
  const endOutside=add(outside,outward,.20)
  const points=fitted.map(([x,z])=>[x,z] as XZ)
  const at=(i:number)=>points[i]
  const miter=(i:number)=>{
    if(i===0)return normal(V(at(i),at(i+1)))
    if(i===points.length-1)return normal(measuredAxis)
    // Fix the comb normals to the actual fitted straight bank. Other
    // mitres meet on their exact shared line.
    if(i===2||i===3)return normal(V(shortTop,shortFoot))
    if(i>=11)return normal(measuredAxis)
    const a=V(at(i-1),at(i)),b=V(at(i),at(i+1))
    return normal(V([0,0],[a[0]+b[0],a[1]+b[1]]))
  }
  const sides=fitted.map((p,i):Section=>{
    if(i===points.length-1)return [apron.toeSection.left,apron.toeSection.right]
    const v=miter(i)
    return [i===5?westJunction[0]:i===6?westJunction[1]:add(at(i),v,p[2]),add(at(i),v,-p[2])]
  })
  const flight=V(shortTop,shortFoot),left=sides[3][1]
  sides[4]=[sides[4][0],add(left,flight,.12)]
  sides[5]=[sides[5][0],add(sides[4][1],normal(flight),-.15)]
  sides[6]=[sides[6][0],add(left,normal(flight),-stairPartition)]
  sides[7]=[sides[7][0],add(sides[6][1],flight,-4.24)]
  const strips=points.slice(1).map((_,i)=>({
    ...passage(i===12?section(longTop,measuredAxis,bankHalf):sides[i],sides[i+1],fitted[i][3],fitted[i+1][3],{
      kind:i===0?'street':i===2||i===12?'bank':'hall',
      skirt:i===12?'metal':'glass',lanes:i===12?bankLanes:i===2?[-1,0,1]:[0],walls:[i!==5&&i!==12,i!==2&&i!==6&&i!==12],
    }),i,
  }))
  const east=kurviPassages(hall,ground)
  const {fitTile,tile,nearTerrainFragment,seaCut:bankCut,cutsTerrain}=await kurviOpenings(strips,east,original)
  const group=new Group(),cars=kurviLifts(hall,east.entrances[0])
  group.name='Sörnäinen · Vaasanpuistikko, Kurvi and ticket hall'
  const inclines=([-1,1] as const).map((k,i)=>bankLift(strips[12],k*(bankHalf+lobbyWidth)/2,{
    glazedSide:k===1?-1:1,name:'Sörnäinen '+(i+1),hint:'Sörnäinen · Hissi '+(i+1),upper:'Lippuhalli · Biljetthall',
  }))
  const seaCut=()=>[bankCut(),...inclines.map(c=>c.water())].join('\n')
  group.add(...cars.map(c=>c.group),...inclines.map(c=>c.group))
  const all=[...strips,...east.sections]
  const ramps=passageEscalators(group,all,'high')
  const finish=kurviHall(group,strips,east,head,threshold,original)
  const {contact,streetMove}=kurviWalk(all,apron,cars,inclines,east.entrances,finish.obstacles)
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
    station:'1000106',roomName:'Sörnäinen · Lippuhalli',nearTerrainFragment,seaCut,terrainCut:()=>'',
    fitTile,streetMove,update,dispose:free}
  function privatePortal(surfaceKey:string):StreetPortal|undefined{
    if(surfaceKey!=='8-0'&&surfaceKey!=='8-1')return
    return Object.freeze({...room,entrance:'n12045265830',label:'A',surfaceKey,streetName:kurviStreets.A[0],
      streetStart:point(endOutside,pave.y),streetStartBearing:threshold.outward+Math.PI,threshold,facadeHalfWidth:1.26})
  }
  const doors=east.entrances.map(({door,street,at},i):StreetPortal=>Object.freeze({...room,
    streetLift:door.label==='B',label:door.label,entrance:door.entrance,threshold:door.threshold,surfaceKey:door.surfaceKey,
    streetName:kurviStreets[door.label][0],
    streetStart:point(i===0?add(at(-.91),normal(street.axis),1.04):at(-.91),street.y),streetStartBearing:door.threshold.outward+Math.PI,
  }))
  return Object.freeze({group,apron,threshold,contact,contains:contact.ownsFloor!,tile,privatePortal,doors,
    crossed:(a:Point,b:Point,inbound:boolean)=>crossedStreetPortal(threshold,a,b,inbound),
    nearTerrainFragment,cutsTerrain,dispose:free,anchor:{outside,endOutside,entry,shortTop,shortFoot,longTop,longToe},
    hall,stairFit:strips,wallHalf:1.24,head,points,landings:fitted,outerFloor:pave.y,
    floorAt:(x:number,z:number)=>{const s=all.find(s=>inPassage(s,[x,z]));if(s)return passageFloor(s,[x,z])},
    maxRiser:Math.max(...all.filter(a=>a.step).map(a=>Math.abs(a.rise)/a.n))})
}
