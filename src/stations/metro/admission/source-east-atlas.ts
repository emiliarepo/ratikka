import type {Group,Object3D,Scene} from 'three'
import type {Deck,Ground} from '../../../town/ground/spatial.js'
import type {MetroData} from '../../../travel/metro/data.js'
import type {StationPart} from '../../../town/landmarks/station-parts.js'
import type {StreetFit} from '../../room.js'
import {siiliBCabinTerrainFragment} from '../siilitie/b-floor-cut.js'
import {eastAccess,eastPortal,nativeStreetPair} from './contract.js'
import {HERTSI,type AccessRoute} from './geometry.js'
import {releasedEast,type MetroReleaseFiles,type RegionalTerrain} from './release.js'
import type {EasternScene} from './scene.js'
import {easternRooms} from './rooms.js'
import {hertsiGlassC} from '../hertsi/access.js'
import {meetsWall,type StreetWalls} from '../../parts/access/street-walls.js'
import {itisDLeaves} from '../itakeskus/d-native.js'
import {doors,ITAKESKUS,itisLocal,itisWorld} from '../itakeskus/layout.js'
import {itisStreetRoute} from '../itakeskus/street-proof.js'
import {siiliMainBank,siiliLocal,SIILITIE,SIILI_A,SIILI_B,siiliThresholds} from '../siilitie/survey.js'
import {aVestibule,bApron} from '../siilitie/surface.js'
import type {Point} from '../../parts/platforms/frame.js'
import {prepareSourceHertsiWalk} from './local-hertsi-walk.js'
import {prepareSourceItisWest} from './local-itis-west.js'

type ItisDoor='A'|'B'|'C'|'D'
export type SourceEastPlan=Readonly<{hertsi?:true;siili?:true;itis?:readonly ('AB'|'C'|'D')[]}>
const everyDoor:SourceEastPlan={hertsi:true,siili:true,itis:['AB','C','D']}
const pinItis=['37_-24','38_-24']
const pinSiili=['28_-21','28_-22']
function distance(x:number,z:number,a:Point,b:Point){
  const dx=b[0]-a[0],dz=b[2]-a[2],n=dx*dx+dz*dz
  const p=n?Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[2])*dz)/n)):0
  return Math.hypot(x-a[0]-dx*p,z-a[2]-dz*p)
}
function includes(way:readonly Point[],x:number,z:number,limit:number){
  return way.slice(1).some((b,i)=>distance(x,z,way[i],b)<=limit)
}

/** Prepare only the already-modelled published public mouths. The release
 * source selects these existing route families before build; the caller
 * binds the checked result to its single CityView atlas after construction.
 * No private flag, no fake generic door, collision outside the scoped
 * authored approaches untouched, and no permission to bypass the normal
 * finite threshold/boarding/egress handlers. */
export async function prepareSourceEastAccess(files:MetroReleaseFiles,data:MetroData,
  scene:Scene,terrain?:RegionalTerrain,plan:SourceEastPlan=everyDoor){
  const pair=nativeStreetPair(data),source=eastAccess(data)
  if(!source||!pair||pair.revision!==files.revision||pair.appSource!==files.appSource||
     pair.companion!==files.hashMap['metro-world.rc']||pair.world.inventory!==releasedEast.world||
     pair.world.metro!==releasedEast.metro||pair.world.manifest!==releasedEast.manifest)
    throw Error('East station routes require the approved original Stage data')
  const want=new Set(plan.itis??[])
  if([...want].some(r=>r!=='AB'&&r!=='C'&&r!=='D')||want.size!==(plan.itis?.length??0))
    throw Error('Unrecognised or duplicate Itäkeskus public ownership')
  const selected=Object.freeze({hertsi:!!plan.hertsi,siili:!!plan.siili,
    itisA:want.has('AB'),itisB:want.has('AB'),itisC:want.has('C'),itisD:want.has('D')})
  if(!Object.values(selected).some(Boolean))return
  const expected=(id:string,station:string,deck:0|1,lift=false)=>{
    const r=eastPortal(data,id,deck)
    if(r?.station!==station||!!r.lift!==lift)throw Error('Missing exact public east route: '+id)
    return r
  }
  const siili=selected.siili&&Object.freeze([expected(SIILI_A,SIILITIE,0),expected(SIILI_B,SIILITIE,0,true)])
  const itis=new Map<ItisDoor,AccessRoute>()
  if(selected.itisA){itis.set('A',expected(doors.A.id,ITAKESKUS,1));itis.set('B',expected(doors.B.id,ITAKESKUS,0))}
  if(selected.itisC)itis.set('C',expected(doors.C.id,ITAKESKUS,1))
  if(selected.itisD)itis.set('D',expected(doors.D.id,ITAKESKUS,0))
  const d=itis.get('D'),dMouths=d&&itisDLeaves(d)
  if(d&&!dMouths)throw Error('Itäkeskus public plaza requires both exact waypoint leaves')
  const paths:{way:readonly Point[];minX:number;maxX:number;minZ:number;maxZ:number}[]=[]
  for(const [door,r] of itis){
    const w=[...itisStreetRoute(door).map(itisWorld),r.street,r.outside]
    if(w.length<3||w.some(p=>!p.every(Number.isFinite)))throw Error('Original paved public approach missing: '+door)
    paths.push({way:w,minX:Math.min(...w.map(p=>p[0]))-2.7,maxX:Math.max(...w.map(p=>p[0]))+2.7,
      minZ:Math.min(...w.map(p=>p[2]))-2.7,maxZ:Math.max(...w.map(p=>p[2]))+2.7})
  }
  // Reuse the current approved index and exact original award-bearing tiles.
  // The returned bytes are not required by streaming, but these edge sources
  // are verified before granting a doorway.
  await Promise.all([...(siili?pinSiili:[]),...(itis.size?pinItis:[])].map(k=>files.checked('tiles/'+k+'.rc')))
  const hertsi=selected.hertsi?await prepareSourceHertsiWalk(files,data,scene):undefined
  let bound:{atlas:EasternScene;ground:Ground;landmarks:Group}|undefined
  const inWorld=(atlas:EasternScene,landmarks:Group)=>
    landmarks.parent===scene&&atlas.group.parent===landmarks
  const nested=(atlas:EasternScene,part:Group|undefined)=>part?.parent===atlas.group
  const surface=Object.freeze({surface(x:number,z:number,y:number):Deck|null{
    const b=bound
    if(!b||!inWorld(b.atlas,b.landmarks)||!Number.isFinite(y))return null
    const [i,,j]=itisLocal([x,y,z])
    // C and D's proven traversal uses the connected, real authored raised
    // plaza. The source contact still clips by its mesh triangles, measured
    // foot radius and matching level; the box is not geometry or permission.
    const plaza=selected.itisC&&selected.itisD&&i>=-108.2&&i<=114.2&&j>=-8.3&&j<=24
    const hasItis=itis.size&&nested(b.atlas,b.atlas.itisArtwork)&&
      (plaza||paths.some(({way,minX,maxX,minZ,maxZ})=>x>=minX&&x<=maxX&&z>=minZ&&z<=maxZ&&includes(way,x,z,2.7)))
    let hasSiili=false
    if(siili&&nested(b.atlas,b.atlas.siiliArtwork)){
      const [p,,q]=siiliLocal([x,y,z])
      hasSiili=p>=siiliMainBank.lower&&p<=aVestibule.end&&q>=aVestibule.left&&q<=aVestibule.right||
        p>=siiliThresholds.b.s&&p<=bApron.end&&q>=bApron.left&&q<=bApron.right
    }
    if(!hasItis&&!hasSiili)return null
    return b.atlas.street.surface(x,z,y)
  }})
  const itisWest=selected.itisA?await prepareSourceItisWest(files,data,scene,
    (g,a)=>bound?.atlas===a&&bound?.ground===g&&g.eastAccess===surface):undefined
  function mount(atlas:EasternScene,ground:Ground,landmarks:Group){
    if(bound||!inWorld(atlas,landmarks))throw Error('East access must use its original nested City Stage atlas once')
    if(itis.size&&(!nested(atlas,atlas.itisArtwork)||
       [...itis.values()].some(r=>!atlas.walker(ITAKESKUS,r,ground)||!atlas.platform(ITAKESKUS,r.deck,r.landing))))
      throw Error('Exact Itäkeskus platform and hall contact required')
    if(siili&&(!nested(atlas,atlas.siiliArtwork)||
       siili.some(r=>!atlas.walker(SIILITIE,r,ground)||!atlas.platform(SIILITIE,r.deck,r.landing))))
      throw Error('Exact Siilitie platform and hall contact required')
    const hertsiMounted=hertsi?.mounted(data,atlas,ground,scene,landmarks)
    if(hertsi&&!hertsiMounted?.leaves.every(r=>r.route.station===HERTSI&&r.active()))
      throw Error('Original Herttoniemi entrances require their real Station Hall contact')
    const access=easternRooms(atlas,ground,[
      ...hertsiMounted?.leaves.map(x=>x.route)??[],...(siili||[]),...itis.values(),
    ])
    const admitted=new Set(access.gates.map(g=>g.route.id))
    // The door frames overlap the usable width a little, so that nobody slips in between the two.
    const walls:StreetWalls[]=access.gates.map(({threshold:{point,outward,halfWidth:w}})=>
      ({door:point,outward,walls:[[[0,w],[0,w+.6]],[[0,-w],[0,-w-.6]]]}))
    if(hertsiMounted)walls.push(hertsiGlassC())
    const live=()=>inWorld(atlas,landmarks)&&ground.eastAccess===surface
    const mounted=(station:string)=>live()&&nested(atlas,station===ITAKESKUS?atlas.itisArtwork:
      station===SIILITIE?atlas.siiliArtwork:atlas.hertsiArtwork)
    bound={atlas,ground,landmarks}
    return Object.freeze({selected,surface,gates:access.gates,
      room:(id:string)=>mounted(id)?access.rooms.get(id):undefined,
      crossing(from:Point,to:Point,entering:boolean,station?:string){
        if(!live())return
        if(entering){
          const leaf=hertsiMounted?.crossed(from,to)
          if(leaf)return leaf.route
        }else if(station===HERTSI)return hertsiMounted?.leaves.find(p=>p.returns(from,to))?.route
        const route=access.crossing(from,to,entering,station)?.route
        if(route&&route.station!==HERTSI&&mounted(route.station))return route
      },
      canEnter:(id:string)=>admitted.has(id)&&live(),
      /** Whether somebody on the street walks into a door frame or the glass of a hall. */
      blocks:(from:Point,x:number,z:number)=>live()&&meetsWall(walls,from,x,z),
      hasSiiliOwner:(stage:Object3D|null,group:Group)=>selected.siili&&stage===scene&&group===atlas.siiliArtwork&&
        nested(atlas,group)&&inWorld(atlas,landmarks)&&ground.eastAccess===surface,
      hertsi:hertsiMounted,
      itisWest:()=>!!itisWest?.mounted(data,atlas,ground,scene,landmarks),
      live,
      itisDLeaves:dMouths,
    })
  }
  const street:StreetFit=siili?{near:siiliBCabinTerrainFragment}:{}
  const parts:readonly StationPart[]=selected.itisA?['itakeskus-ballast']:[]
  return Object.freeze({street,parts,mount})
}
