import {Plane,Vector3} from 'three'
import {point} from '../../parts/access/passage.js'
import type {StreetPortal} from '../../parts/access/street-portal.js'
import {cutStreetShell} from '../../parts/access/shell-opening.js'
import {stationStep} from '../../parts/access/walk-surface.js'
import type {Point,Station} from '../../parts/platforms/frame.js'
import type {Tile} from '../../../town/ground/spatial.js'
import {opintoputkiDoorHalf,opintoputkiExteriorArea,opintoputkiOutward,opintoputkiReplaces,opintoputkiStairToe,opintoputkiStreet,
  opintoputkiStreetSight,opintoputkiTerrainCut,verifyOpintoputkiPavilion} from './opintoputki.js'
export {opintoputkiArchive} from './opintoputki.js'
import {fitUniversityEastThreshold,universityEast as e,universityEastPaving,universityEastSight,universityEastTerrainCut} from './east.js'
import {universityNearTerrain,fenniaPublic,fenniaPaving,fenniaSight,fenniaTerrainCut,fitFenniaThresholds} from './fennia.js'
import {createUniversityPublicGeometry,universityLiftTerrain,universityNativeSeaCut,vilhonkatuCut} from './public-geometry.js'
import {hallPoint,hallAxis,universityPublicLevels,universityA as a,universityB as b,universityBThreshold,universityF as f,universityFBearing as fBearing,universityBank as bank,universityEntranceEvidence as doors,universityStation as station,universityPublicPackMatches} from './public-fit.js'

const vestibule=[
  [[69.99,5.94,-255.79],[72.33,8.84,-255.03]],
  [[73.66,5.94,-261.68],[74.38,8.91,-259.30]],
] as const
const vilhonkatuShell={owner:b.recessOwner,tile:b.shellTile,sourceFaces:b.faces,sourceSha256:b.sha256,upright:b.upright}
async function fitVilhonkatuThreshold(tile:Tile){
  const openings=await cutStreetShell(tile,{...vilhonkatuShell,boxes:vestibule})
  return cutStreetShell(openings,{...vilhonkatuShell,faceIds:[57,58,59],upright:{...b.upright,faceIds:[79,80]},boxes:[[[66.21,5.94,-267.75],[74.06,6.47,-255.56]]]})
}
const roomCut=()=>{
  const [x,,z]=bank.to,[u,y,v]=bank.landing,r=Math.hypot(u-x,v-z),dx=(u-x)/r,dz=(v-z)/r
  const right=-dz,back=dx
  const atAlong=x*dx+z*dz,atAcross=x*right+z*back
  return [new Plane(new Vector3(-dx,0,-dz),atAlong-.72),
    new Plane(new Vector3(dx,0,dz),-atAlong-bank.mouth-.015),
    new Plane(new Vector3(-right,0,-back),atAcross+bank.apronCentre-bank.apronHalf),
    new Plane(new Vector3(right,0,back),-atAcross-bank.apronCentre-bank.apronHalf),
    new Plane(new Vector3(0,-1,0),y+.071)]
}

export function createUniversityPublicPortals(quality:'high'|'light',packed:Station,kaisa=false,vuori=false,opintoputki=false,east=false,fennia=false,nativeDepth=false):StreetPortal[]{
  if(!universityPublicPackMatches(packed))return []
  if(kaisa&&!packed.entrances.some(d=>d.id===doors.A.id&&d.landing.every((v,i)=>Math.abs(v-bank.landing[i])<.011)))kaisa=false
  vuori=vuori&&kaisa
  opintoputki=kaisa&&opintoputki
  fennia=fennia&&kaisa
  const sharedDepth=nativeDepth&&kaisa&&vuori&&fennia&&opintoputki===east
  const geometry=createUniversityPublicGeometry(quality,kaisa,vuori,opintoputki,east,fennia)
  const fPaving=(from:Point,x:number,z:number)=>{
    const [ax,ay,az]=f.door,dx=Math.sin(fBearing),dz=Math.cos(fBearing)
    const side=(x:number,z:number)=>(x-ax)*dx-(z-az)*dz
    if(Math.abs(from[1]-ay)>.137||side(from[0],from[2])>1.52||
      side(x,z)<.88||side(x,z)>1.51||Math.abs((x-ax)*dz+(z-az)*dx)>f.half-.22)return
    const move=stationStep(geometry.contact,{x:from[0],y:from[1],z:from[2],bearing:0,pitch:0},x,z)
    return move?.[1]
  }
  const fitTile=opintoputki||east||fennia?async(tile:Tile)=>{
    const original=opintoputki?await verifyOpintoputkiPavilion(tile):tile
    const fitted=await fitVilhonkatuThreshold(original)
    const e=east?await fitUniversityEastThreshold(fitted):fitted
    return fennia?fitFenniaThresholds(e,sharedDepth):e
  }:fitVilhonkatuThreshold
  const streetMove=(from:Point,x:number,z:number)=>{
    if(opintoputki&&opintoputkiExteriorArea([x,from[1],z])||east&&universityEastPaving([x,from[1],z])||fennia&&fenniaPaving([x,from[1],z])){
      const m=stationStep(geometry.contact,{x:from[0],y:from[1],z:from[2],bearing:0,pitch:0},x,z)
      if(m)return m[1]
    }
    if(vuori)return fPaving(from,x,z)
  }
  const common={
    station,roomName:'Helsingin yliopisto shared hall',surfaceKey:'3-0',
    departureScreens:[{at:point(hallPoint(-.67,-.805),universityPublicLevels.hall+2.275),
      bearing:Math.atan2(hallAxis[0],-hallAxis[1]),width:1.02}],
    group:geometry.group,contact:geometry.contact,contains:geometry.contains,dispose:geometry.dispose,
    seaCut:sharedDepth?()=>universityNativeSeaCut(opintoputki):undefined,
    nearTerrainFragment:sharedDepth?universityNearTerrain:undefined,
    parts:[...kaisa?['university-a'] as const:[],...vuori?['university-f'] as const:[]],
    update:geometry.update,fitTile,streetMove:vuori||opintoputki||east||fennia?streetMove:undefined,stationRoomCut:roomCut,
    replaces:opintoputki?[opintoputkiReplaces]:undefined,streetSight:(at:Point)=>at[1]>4.65||opintoputki&&opintoputkiStreetSight(at)||east&&universityEastSight(at)||fennia&&fenniaSight(at),
    // The B and A openings affect only their occupied heads. In A the
    // terrain climbs through the real corridor behind the old glass;
    // suppress its occluding triangles only below the bridge's soffit.
    terrainCut:(x?:number,z?:number,size=0)=>{
      const tile=(x0:number,x1:number,z0:number,z1:number)=>x===undefined||z===undefined||
        !(x>x1||x+size<x0||z>z1||z+size<z0)
      let glsl=vilhonkatuCut.terrain(x,z,size)
      if(kaisa&&tile(85.83,88.76,-155.10,-149.8)){
        glsl+='{float uvx=worldPos.x-87.16,uvz=worldPos.z+160.26;'
        glsl+='float au=(uvx-.05*uvz)/1.0025,av=(uvz+.05*uvx)/1.0025;'
        glsl+='if(abs(au)<1.08&&av>5.19&&av<10.62&&worldPos.y<9.16)discard;}'
      }
      if(vuori&&tile(86.35,89.94,-144.52,-131.39)){
        const dx=Math.sin(fBearing).toFixed(8),dz=Math.cos(fBearing).toFixed(8)
        glsl+=`{vec2 fp=worldPos.xz-vec2(88.412,-131.418);
          float fw=dot(fp,vec2(${dz},${dx})),fs=dot(fp,vec2(-(${dx}),${dz}));
          if(abs(fw)<1.345&&fs>.15&&fs<13.18&&worldPos.y<11.46)discard;}`
      }
      return glsl+universityLiftTerrain(kaisa,x,z,size)+(opintoputki?opintoputkiTerrainCut(x,z,size):'')+(east?universityEastTerrainCut(x,z,size):'')+(fennia?fenniaTerrainCut(x,z,size):'')
    },
  }
  const physical:StreetPortal[]=[{
    ...common,label:'B',entrance:doors.B.id,streetName:doors.B.place,
    threshold:universityBThreshold,
    streetStart:b.sidewalk,streetStartBearing:0,facadeHalfWidth:1.17,pavementApron:.89,
  }]
  if(kaisa)physical.push({
    ...common,label:'A',entrance:doors.A.id,streetName:'Kaisaniemenkatu / Vuorikatu',
    threshold:{point:a.door,halfWidth:a.half,outward:a.outward},
    streetStart:a.sidewalk,streetStartBearing:a.outward+Math.PI,facadeHalfWidth:.835,pavementApron:.94,
  })
  if(vuori)physical.push({
    ...common,label:'F',entrance:doors.F.id,streetName:'Vuorikatu · upper stairs',
    threshold:{point:f.door,halfWidth:f.half,outward:fBearing},
    streetStart:f.sidewalk,streetStartBearing:Math.atan2(f.door[0]-f.sidewalk[0],f.sidewalk[2]-f.door[2]),
    facadeHalfWidth:1.37,pavementApron:.9,
  })
  if(opintoputki)physical.push({
    ...common,label:'D',entrance:doors.D.id,streetName:'Yliopistonkatu · Opintoputki',
    threshold:{point:opintoputkiStreet.threshold,halfWidth:opintoputkiDoorHalf,outward:opintoputkiOutward},
    streetStart:opintoputkiStairToe,streetStartBearing:opintoputkiOutward+Math.PI,
    facadeHalfWidth:1.39,pavementApron:.93,
  })
  if(east)physical.push({
    ...common,label:'E',entrance:doors.E.id,streetName:'Kaisaniemenkatu · east stair',
    threshold:{point:e.door,halfWidth:e.half,outward:e.outward},
    streetStart:e.sidewalk,streetStartBearing:e.outward+Math.PI,
    facadeHalfWidth:1.26,pavementApron:.93,
  })
  if(fennia)for(const label of ['C','G'] as const){
    const d=fenniaPublic[label]
    physical.push({...common,label,entrance:d.id,streetName:d.addr,
      threshold:{point:d.door,halfWidth:d.half,outward:d.outward},
      streetStart:d.sidewalk,streetStartBearing:d.outward+Math.PI,
      facadeHalfWidth:label==='C'?1.48:1.20,pavementApron:label==='C'?.83:.92,
    })
  }
  return physical
}
