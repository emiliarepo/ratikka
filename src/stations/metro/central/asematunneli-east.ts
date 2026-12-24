import {BufferGeometry,CanvasTexture,DoubleSide,Float32BufferAttribute,Group,Mesh,MeshBasicMaterial,ShapeUtils,SRGBColorSpace,Vector2} from 'three'
import {drawnPicture} from '../../../render/drawn.js'
import {concourseSigns} from '../../parts/access/concourse-signs.js'
import {arcadeWindow} from './paving.js'
import {asematunneliColumn} from './kompass-atrium.js'
import {createEastCompass,eastCompassStart} from './compass-side-bank.js'
import {centralBankRun,centralBankWorld} from './mapped-bank.js'
import {joinStationContact} from '../../parts/access/street-portal.js'
import {unit} from '../../parts/access/passage.js'
import {createEscalator,escalatorHeight,escalatorSpeed} from '../../parts/escalator/index.js'
import {eastMeshProbe} from '../admission/mesh-probe.js'
import {Batch,type Point} from '../../parts/platforms/frame.js'
import type {StationContact} from '../../parts/access/walk-surface.js'
import {createRailwayHallJ,railwayHallFrame,railwayWell,type RailHallSocket} from './railway-hall-j.js'
import {createEastNorthBalcony,northBalconySeam,type NorthBalconySocket} from './east-north-balcony.js'
import {westWell,createCitycenterP,centralQFitFloorY,centralQFitLocal,centralQFitRoof,centralQFitRoofContains,createCentralQFit} from './asematunneli-q-fit.js'

type XY=readonly [number,number]
type Quality='light'|'high'
const balcony=-.8
// The two opposed pavilions share the K1 railway passage (OSM 18379209).
// J's external coordinates refer to Railway Station front doors, NOT to a
// separate Metro portal; its internal descent and commercial hours require
// verification. Neither K/L has a mapped step-free route.
export const asemaEastApproaches={
  K:{osm:'n315285956',street:[-281.65,4.255,-94.73],lower:[-270.12,balcony,-95.35],kind:'street pavilion',stepFree:false},
  L:{osm:'n189440704',street:[-212.51,4.216,-98.32],lower:[-226.70,balcony,-97.47],kind:'street pavilion',stepFree:false},
  J:{patterns:['n315279614','n315279616'],surfaceDoors:[[-250.50,-97.80],[-242.70,-98.10]],
    kind:'inside railway hall',stepFree:false},
} as const
type PavilionSide='K'|'L'
function pavilion(code:PavilionSide){
  const place=asemaEastApproaches[code],dx=place.street[0]-place.lower[0],dz=place.street[2]-place.lower[2]
  const run=Math.hypot(dx,dz),tx=dx/run,tz=dz/run,rise=place.street[1]-balcony,half=1.57
  const frame=([s,h,d]:Point):Point=>[place.lower[0]+s*tx-d*tz,balcony+h,place.lower[2]+s*tz+d*tx]
  const local=([x,y,z]:Point):Point=>[(x-place.lower[0])*tx+(z-place.lower[2])*tz,y-balcony,
    -(x-place.lower[0])*tz+(z-place.lower[2])*tx]
  const threshold={point:[...place.street] as Point,outward:[tx,tz] as const,halfWidth:code==='L'?1.13:1.46}
  const forecourtGrade=code==='L'?-.235:0
  return {place,run,tx,tz,rise,half,frame,local,threshold,forecourtGrade,
    apron:frame([run+.61,rise+.61*forecourtGrade,0]),code}
}
const K=pavilion('K'),L=pavilion('L'),escalatorSide=.714
/** Where the glazed pavilion over the stairs begins, behind its doors. */
const capAt=({run,code}:ReturnType<typeof pavilion>)=>run-(code==='L'?5.65:4.62)
/** Whether the glass pavilions over K and L keep people on the street out of this place. */
export function asemaStreetHole(x:number,z:number,y:number,openL:boolean){
  return (openL?[K,L]:[K]).some(door=>{
    const [s,h,d]=door.local([x,y,z])
    return Math.abs(h-door.rise)<.9&&s>capAt(door)-.2&&s<door.run-.06&&Math.abs(d)<door.half+.25
  })
}
export const asemaKThreshold=K.threshold,asemaKApron=K.apron,asemaLThreshold=L.threshold,asemaLApron=L.apron

// Local grid drape of the EXISTING floor, K2S / City ak13011 printed p.97
// 2025-09-30 (nykytilanne), NOT the future layout on p.98. Fit rotation to
// the actual OSM east-belt endpoints and scale to the shown approximately
// 3,278 m² of shop + public area; geometry below is a fit, not a survey.
const roomAnchor=[-259.71,-61.89],anchor=[363,457],planScale=.096,n=Math.hypot(11.75,.53)
const ux=11.75/n,uz=-.53/n
export function asemaPlanWorld([x,y,z]:Point):Point{
  const a=(x-anchor[0])*planScale,b=(z-anchor[1])*planScale
  return [roomAnchor[0]+a*ux-b*uz,balcony+y,roomAnchor[1]+a*uz+b*ux]
}
export function asemaPlanLocal([x,y,z]:Point):Point{
  const a=x-roomAnchor[0],b=z-roomAnchor[1]
  return [anchor[0]+(a*ux+b*uz)/planScale,y-balcony,anchor[1]+(-a*uz+b*ux)/planScale]
}
const xy=(p:Point):XY=>[p[0],p[2]]
const ka=xy(asemaPlanLocal(K.frame([0,0,K.half]))),kb=xy(asemaPlanLocal(K.frame([0,0,-K.half])))
const la=xy(asemaPlanLocal(L.frame([0,0,-L.half]))),lb=xy(asemaPlanLocal(L.frame([0,0,L.half])))
// The plan is a fit. The mouth of J follows the stairs, which photographs show on the axis of the railway hall.
const jMiddle=507,jHalf=railwayWell.halfWidth/planScale,jWest:XY=[jMiddle-jHalf,157],jEast:XY=[jMiddle+jHalf,157],linkSouth:XY=[288,322],linkNorth:XY=[288,283]
export const asemaJRailSocket:RailHallSocket={point:asemaPlanWorld([jMiddle,0,157]),east:[ux,uz]}
export const asemaNorthBalconySocket:NorthBalconySocket={
  north:asemaPlanWorld([linkNorth[0],0,linkNorth[1]]),south:asemaPlanWorld([linkSouth[0],0,linkSouth[1]])
}
const compassNorth:XY=[293,413.1],compassSouth:XY=[293,488.1]
const bNorth:XY=[297,560],bSouth:XY=[297,599]
const southSocket={north:asemaPlanWorld([bNorth[0],0,bNorth[1]]),south:asemaPlanWorld([bSouth[0],0,bSouth[1]])}
const pNorth:XY=[938,690],pSouth:XY=[938,729]
const perimeter=(openL:boolean,openJ=false,openBalcony=false,openCompass=false,openP=false):readonly XY[]=>[
  ka,[302,87.5],[302,123],[397,123],[397,157],...openJ?[jWest,jEast]:[],
  ...openL?([[682,157],[682,la[1]],la,lb,[724,153],[751,157]] as const):[],
  [892,157],[892,196],[940,196],
  [940,486],[966,486],[966,537],[938,537],...openP?[pNorth]:[],pSouth,[297,729],...openP?([[297,681],[246,681],[246,634],[297,634],bSouth,bNorth] as const):[],[297,519],
  [293,519],...openCompass?[compassSouth,compassNorth]:[],[293,376],[288,376],...openBalcony?[linkSouth,linkNorth]:[],[288,164],[269.4,164],kb,
]
const middle:readonly XY[]=[
  [594,220],[726,220],[726,539],[723,568],[714,592],[693,615],[661,624],
  [630,615],[611,599],[599,577],[594,546],
]
const sideShops:readonly (readonly XY[])[]=[
  [[297,161],[357,161],[357,259],[350,275],[336,283],[297,283]],
  [[301,688],[467,688],[488,693],[501,709],[501,721],[301,721]],
  [[816,251],[829,229],[850,226],[934,226],[934,479],[839,479],[820,468],[814,443]],
  [[818,559],[837,539],[932,539],[932,634],[815,634]],
]
const shops=[middle,...sideShops]
const inside=(p:readonly XY[],x:number,z:number)=>{
  let state=false
  for(let i=0,j=p.length-1;i<p.length;j=i++){
    const [a,b]=p[i],[c,d]=p[j]
    if((b>z)!==(d>z)&&x<(c-a)*(z-b)/(d-b)+a)state=!state
  }
  return state
}
function onRoom(outer:readonly XY[],x:number,z:number){return inside(outer,x,z)&&!shops.some(q=>inside(q,x,z))}
function contains(outer:readonly XY[],doors:ReturnType<typeof pavilion>[],p:Point){
  const [x,y,z]=asemaPlanLocal(p)
  if(Math.abs(y)<.27&&onRoom(outer,x,z))return true
  return doors.some(({local,run,rise,half})=>{
    const [s,h,d]=local(p)
    return s>=-.02&&s<=run+1.14&&Math.abs(d)<half+.022&&
      Math.abs(h-(d>0?escalatorHeight(Math.max(0,Math.min(s,run)),run,rise):rise*Math.max(0,Math.min(1,s/run))))<.33
  })
}
export const asemaEastContains=(p:Point)=>contains(perimeter(false),[K],p)
function pavilionCut({place,run,tx,tz,half,code}:ReturnType<typeof pavilion>,x?:number,z?:number,size=0){
  const left=Math.min(place.street[0],place.lower[0])-2,right=Math.max(place.street[0],place.lower[0])+2
  const north=Math.min(place.street[2],place.lower[2])-2.2,south=Math.max(place.street[2],place.lower[2])+2.2
  if(x!==undefined&&z!==undefined&&(x>right||x+size<left||z>south||z+size<north))return ''
  return `{vec2 k=worldPos.xz-vec2(${place.lower[0]},${place.lower[2]});float m=dot(k,vec2(${tx},${tz}));float w=dot(k,vec2(${-tz},${tx}));if(m>${code==='K'?'5.68':'2.65'}&&m<${run-.035}&&abs(w)<${half})discard;}`
}
// Remove only the narrow pavilion well from the terrain pass; neither
// actual threshold needs to erase the neighboring railway station shell.
export const asemaKTerrainCut=(x?:number,z?:number,size=0)=>pavilionCut(K,x,z,size)
export const asemaLTerrainCut=(x?:number,z?:number,size=0)=>pavilionCut(L,x,z,size)
export function asemaKSeaCut(openL=false,openJ=false,city=false){
  // The covered K1 landing is below the sea plane. From the actual
  // pavilion the globally drawn water must not enter that dry stairwell.
  const {place,run,tx,tz,half}=K
  const n=(v:number)=>v.toFixed(7)
  // From street height you can see beyond the first tread into K1.
  // Suppress the sea plane over the dry K1 footprint as well, not the
  // visible city around it. The station floor and railing stay unchanged.
  const ring=perimeter(openL,openJ,true,true,city).map(([x,z])=>asemaPlanWorld([x,0,z]))
  const edges=ring.map(([a,,b],i)=>{
    const [c,,d]=ring[(i+1)%ring.length]
    if(Math.abs(d-b)<1e-6)return ''
    return `if((${n(b)}>vSurface.z)!=(${n(d)}>vSurface.z)&&vSurface.x<${n(a)}+(${n(c-a)})*(vSurface.z-(${n(b)}))/(${n(d-b)}))dry=!dry;`
  }).join('')
  const l=openL?`vec2 l=vSurface.xz-vec2(${n(L.place.lower[0])},${n(L.place.lower[2])});
    if(dot(l,vec2(${n(L.tx)},${n(L.tz)}))>-1.2&&dot(l,vec2(${n(L.tx)},${n(L.tz)}))<${n(L.run+.02)}
        &&abs(dot(l,vec2(${n(-L.tz)},${n(L.tx)})))<${n(L.half+.12)})discard;`:''
  const [jx,,jz]=asemaJRailSocket.point,[ju,jv]=asemaJRailSocket.east
  const rail=openJ?`vec2 j=vSurface.xz-vec2(${n(jx)},${n(jz)});float js=dot(j,vec2(${n(jv)},${n(-ju)}));
    if(js>-.12&&js<${n(railwayWell.rim)}&&abs(dot(j,vec2(${n(ju)},${n(jv)})))<${n(railwayWell.halfWidth)})discard;`:''
  return `{vec2 k=vSurface.xz-vec2(${n(place.lower[0])},${n(place.lower[2])});
    float m=dot(k,vec2(${n(tx)},${n(tz)}));float w=dot(k,vec2(${n(-tz)},${n(tx)}));
    bool dry=false;${edges}
    if(dry||(m>-1.2&&m<${n(run+.02)}&&abs(w)<${n(half+.22)}))discard;
    ${l}
    ${rail}
  }`
}

// Remove only terrain that intersects the documented stair flight and
// bronze well; leave the forecourt, neighbor streets and K/L grades to
// their existing surfaces. It starts under the front of the stone landing
// before the main doors, so the square has no hole beside it.
export function asemaJTerrainCut(x?:number,z?:number,size=0){
  if(x!==undefined&&z!==undefined&&(x>-236||x+size<-257||z>-91||z+size<-110))return ''
  const [a,,b]=asemaJRailSocket.point,[u,v]=asemaJRailSocket.east
  return `{vec2 j=worldPos.xz-vec2(${a},${b});float t=dot(j,vec2(${v},${-u}));
    float w=dot(j,vec2(${u},${v}));if(t>3.25&&t<${(railwayWell.head+.01).toFixed(2)}&&abs(w)<${railwayWell.halfWidth})discard;}`
}

export const asemaKInteriorWaypoints=[[-270.12,balcony,-95.35],
  asemaPlanWorld([285,0,142]),asemaPlanWorld([374,0,142]),asemaPlanWorld([400,0,190])] as const
export const asemaLInteriorWaypoints=([[707,104],[704,132],[707,177]] as const).map(([x,z])=>asemaPlanWorld([x,0,z]))
export const asemaK1Walks={
  west:[[405,196],[413,303],[407,397],[421,530],[530,663],[657,673]],
  east:[[510,178],[755,177],[768,277],[780,375],[775,500],[776,625],[754,668],[657,673]],
} as const satisfies Record<'west'|'east',readonly XY[]>

// Surface-only finish. Repeat the small pale joints seen in the current
// passage photographs and retain one floor for movement, walls and support.
function coreFinish(group:Group,points:readonly XY[],faces:number[][],quality:Quality,columns:XY[],lights:XY[]){
  if(typeof document==='undefined')return
  const grid=quality==='high'?1536:896,gridPitch=3.44,extent=720,step=grid*gridPitch/extent
  const map=drawnPicture(grid,grid,function*(c){
    c.fillStyle='#bab2a7';c.fillRect(0,0,grid,grid)
    for(let i=0;i<extent/gridPitch;i++)for(let j=0;j<extent/gridPitch;j++){
      if(!j&&i%12===11)yield
      const v=199+Math.round(4.5*Math.sin(i*18+j*47)*Math.cos(i*13-j*5))
      c.fillStyle=`rgb(${v+6},${v+2},${v-5})`;c.fillRect(i*step,j*step,step-.38,step-.38)
    }
    c.save()
    c.scale(grid/extent,grid/extent)
    c.translate(-255,-40)
    const pool=([x,z]:XY,r:number,tone:string)=>{
      const gradient=c.createRadialGradient(x,z,0,x,z,r)
      gradient.addColorStop(0,tone)
      gradient.addColorStop(1,tone.slice(0,7)+'00')
      c.fillStyle=gradient
      c.fillRect(x-r,z-r,r*2,r*2)
    }
    for(const center of lights){
      yield
      pool(center,22,'#fff8e861')
      pool(center,5,'#fffdf446')
    }
    for(const ring of shops)for(const [i,[x,z]] of ring.entries()){
      const [u,v]=ring[(i+1)%ring.length],count=Math.ceil(Math.hypot(u-x,v-z)/5)
      yield
      for(let j=0;j<count;j++){
        const center:XY=[x+(u-x)*j/count,z+(v-z)*j/count]
        pool(center,18,'#38333934')
        pool(center,6,'#26212889')
      }
    }
    for(const center of columns){
      pool(center,19,'#2b28334c')
      pool(center,8,'#252128ea')
    }
    c.restore()
  })
  map.colorSpace=SRGBColorSpace;map.anisotropy=quality==='high'?8:2
  const geo=new BufferGeometry(),coords:number[]=[],uv:number[]=[]
  for(const [x,z] of points){
    coords.push(...asemaPlanWorld([x,.002,z]))
    uv.push((x-255)/extent,1-(z-40)/extent)
  }
  geo.setAttribute('position',new Float32BufferAttribute(coords,3))
  geo.setAttribute('uv',new Float32BufferAttribute(uv,2))
  geo.setIndex(faces.flat())
  const material=new MeshBasicMaterial({map,side:DoubleSide,fog:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2})
  const mesh=new Mesh(geo,material);mesh.name='K1 · terrazzo visual surface'
  group.add(mesh)
  return ()=>{mesh.removeFromParent();geo.dispose();material.dispose();map.dispose()}
}

function addPavilion(group:Group,door:ReturnType<typeof pavilion>,quality:Quality){
  const {run:krun,rise:krise,half:khalf,frame:kframe,tx:ktx,tz:ktz,code,forecourtGrade}=door
  const shell=new Batch(kframe),glass=new Batch(kframe)
  const belt=createEscalator({run:krun,rise:krise,width:1.50,quality,lanes:1,singleDirection:1})
  belt.group.position.set(...kframe([0,0,escalatorSide]))
  belt.group.rotation.y=Math.atan2(-ktz,ktx)
  group.add(belt.group)
  const stone=0xbcb4a7,granite=code==='L'?0xa98277:0x9a8175,rail=0x8c9393,light=0xfffefb
  const cap=capAt(door)
  // The K well begins under ordinary paving behind the glazing. Preserve
  // the four sampled pavement heights across the small covered rear join,
  // where the raw city terrain would otherwise intersect the stair roof.
  {
    const grade=(s:number,d:number,y:number):Point=>[s,y-balcony,d]
    const rear=code==='K'?5.663:2.633
    const measured=code==='K'?[
      [-khalf,0,4.554,4.546,4.521,4.469],[0,khalf,4.546,4.585,4.469,4.503],
    ]:[
      [-khalf,0,4.498,4.509,4.485,4.490],[0,khalf,4.509,4.510,4.490,4.481],
    ]
    for(const [a,b,y0,y1,z0,z1] of measured)
      shell.quad(grade(rear,a,y0),grade(cap+.017,a,z0),grade(cap+.017,b,z1),grade(rear,b,y1),0xa7a19a)
  }
  // The packed Rautatientori sill has >18 cm of transverse grade.
  // Fit the top metre of L's stone steps to it, rather than snapping
  // the player by a tenth of a metre across a fictitious flat sill.
  const grade=(s:number,d:number)=>code==='L'?-.107*d*Math.min(1,Math.max(0,(s-krun+1.4)/1.4)):0
  const yAt=(s:number,y:number,d:number):Point=>[s,y+grade(s,d),d]
  const floor=(a:number,b:number,y:number,l=-khalf,r=khalf)=>
    shell.quad(yAt(a,y,l),yAt(b,y,l),yAt(b,y,r),yAt(a,y,r),stone)
  floor(krun-.009,krun,krise)
  shell.quad(yAt(krun,krise,-khalf),yAt(krun+1.05,krise+1.05*forecourtGrade,-khalf),
    yAt(krun+1.05,krise+1.05*forecourtGrade,khalf),yAt(krun,krise,khalf),stone)
  const count=Math.ceil(krise/.169),step=krun/count
  for(let i=0;i<count;i++){
    const s=i*step,t=(i+1)*step,y=krise*(i+1)/count,h=y-krise/count
    floor(s,t,y,-khalf,-.033)
    shell.quad(yAt(s,h,-khalf),yAt(s,h,-.033),yAt(s,y,-.033),yAt(s,y,-khalf),0x746e64)
    shell.quad(yAt(s,y+.0008,-khalf),yAt(s+.024,y+.0008,-khalf),yAt(s+.024,y+.0008,-.035),yAt(s,y+.0008,-.035),0x545450)
  }
  for(const d of [-khalf,khalf]){
    const f=(s:number)=>krise*s/krun
    shell.quad([0,-.076,d],[cap,f(cap)-.15,d],[cap,f(cap)+2.73,d],[0,2.77,d],granite,[.65,.71,.99,.91])
    shell.quad([cap,f(cap)-.15,d],[krun,krise-.14,d],[krun,krise+.28,d],[cap,krise+.28,d],granite)
    // The operator's K photo shows a dark ribbed canopy with a single
    // left-side escalator and wide stone stairs to the right.
    for(let i=0;i<5;i++){
      const a=cap+(krun+.14-cap)*i/5,b=cap+(krun+.14-cap)*(i+1)/5
      glass.quad([a,krise+.31,d],[b,krise+.31,d],[b,krise+2.65,d],[a,krise+2.65,d],0x78949a)
      shell.box(a,krise+.21,d,.087,2.44,.102,0x444746)
      shell.box((a+b)/2,krise+1.16,d,b-a,.055,.059,0x4e5654)
      shell.box((a+b)/2,krise+.28,d,b-a,.064,.089,rail)
    }
    shell.box(krun+.04,krise,d,.138,2.68,.145,0x4c5352)
  }
  for(const d of [-khalf+.055,-.049]){
    shell.quad([0,.91,d],[krun,krise+.91,d],[krun,krise+.956,d],[0,.956,d],rail)
  }
  shell.quad([0,2.78,-khalf],[cap,krise*cap/krun+2.74,-khalf],
    [cap,krise*cap/krun+2.74,khalf],[0,2.78,khalf],0xa69b8a)
  shell.quad([cap,krise+2.73,-khalf-.15],[krun+.28,krise+2.73,-khalf-.15],
    [krun+.28,krise+2.73,khalf+.15],[cap,krise+2.73,khalf+.15],0x3e403d)
  shell.box(krun+.225,krise+2.435,0,.135,.34,2*khalf+.22,0x414442)
  for(let s=cap+.3;s<krun-.14;s+=.144)
    shell.box(s,krise+2.672,0,.018,.048,2*khalf,0x6a695f)
  for(const s of [cap+.46,cap+1.92,cap+3.46])
    shell.box(s,krise+2.648,0,.095,.043,2.35,light)

  if(code==='L'){
    // The separately photographed east pavilion has a glazed wind lobby
    // and pink plinth. Leave the real center doors open, retain the fixed
    // neighboring leaves and return glass rather than mirroring the K lip.
    for(const k of [-1,1]){
      glass.quad([krun+.21,krise+.28,k*1.204],[krun+.21,krise+.28,k*khalf],
        [krun+.21,krise+2.18,k*khalf],[krun+.21,krise+2.18,k*1.204],0x78949a)
      shell.box(krun+.21,krise,k*1.208,.065,2.29,.068,0x454945)
      shell.box(krun+.24,krise+.945,k*1.376,.045,.059,.26,0x8a9694)
      shell.box(krun+.54,krise+.014,k*khalf,.86,.21,.145,granite)
    }
    shell.box(krun+.17,krise+2.18,0,.18,.101,2*khalf,0x484a45)
    shell.box(krun+.49,krise+2.48,0,.63,.084,2*khalf+.08,0x4e504b)
  }
  let map:CanvasTexture|undefined,disposeSign:(()=>void)|undefined
  if(typeof document!=='undefined'){
    const c=document.createElement('canvas');c.width=768;c.height=64
    const p=c.getContext('2d')
    if(p){
      p.fillStyle='#414442';p.fillRect(0,0,768,64);p.fillStyle='#ddd0b6';p.font='600 35px sans-serif';p.textAlign='center'
      p.fillText('ASEMATUNNELI    STATIONSTUNNELN',384,46)
      map=new CanvasTexture(c);map.colorSpace=SRGBColorSpace
      const sign=new Batch(kframe,map)
      sign.quad([krun+.298,krise+2.47,khalf],[krun+.298,krise+2.47,-khalf],
        [krun+.298,krise+2.735,-khalf],[krun+.298,krise+2.735,khalf],0xffffff)
      disposeSign=sign.finish(group)
    }
  }
  const disposers=[shell.finish(group),glass.finish(group)]
  const pm=(group.children.at(-1) as Mesh).material as MeshBasicMaterial
  pm.transparent=true;pm.opacity=.25;pm.depthWrite=false
  function finish(){
    // Dark structural cheek below the physical center handrail, covering
    // the 15 cm visual clearance between the steps and the moving belt.
    // Overlay after the contact probe; the visible steel is not new floor.
    const trim=new Batch(kframe)
    for(let i=0;i<count;i++){
      const a=i*step,b=(i+1)*step,y=krise*i/count-.029
      trim.quad([a,y,-.040],[b,y,-.040],[b,y,.16],[a,y,.16],0x4a4f4d)
    }
    disposers.push(trim.finish(group))
  }
  return {update:belt.update,finish,dispose(){belt.dispose();disposers.forEach(f=>f());disposeSign?.();map?.dispose()}}
}

export function createEastAsematunneli(quality:Quality,openL=false,openJ=false,openBalcony=false,privateQFit=false){
  const group=new Group(),g=new Batch(p=>p),outer=perimeter(openL,openJ,openBalcony,openBalcony,privateQFit),doors=openL?[K,L]:[K]
  group.name='Rautatientori · one existing K1 Asematunneli and its railway-side approaches'
  const pavilions=doors.map(d=>addPavilion(group,d,quality))
  const stone=0xbcb4a7,plaster=0xb4aa9c,granite=0x9a8175,metal=0x4c4943,light=0xfffefb
  const p=([x,z]:XY,h=0)=>asemaPlanWorld([x,h,z]),roomCeiling=3.33
  // Both walkable lanes belong to one public floor pierced by existing
  // solid shop footprints. The island is not a pattern, prop, or room swap.
  const contour=outer.map(([x,z])=>new Vector2(x,z)),holes=shops.map(poly=>poly.map(([x,z])=>new Vector2(x,z)))
  const list=[...outer,...shops.flat()],faces=ShapeUtils.triangulateShape(contour,holes)
  for(const [a,b,c] of faces){
    const l=list[a],m=list[b],r=list[c]
    g.quad(p(l),p(m),p(r),p(r),stone)
    if(!privateQFit)g.quad(p(l,roomCeiling),p(m,roomCeiling),p(r,roomCeiling),p(r,roomCeiling),0x827b71)
  }
  if(privateQFit){
    const rims=[centralQFitRoof,westWell.roof].map(r=>r.map(w=>xy(asemaPlanLocal(w))))
    const vertices=[...list,...rims.flat()]
    const roof=ShapeUtils.triangulateShape(contour,[...holes,...rims.map(rim=>rim.map(([x,z])=>new Vector2(x,z)))])
    for(const [a,b,c] of roof){
      const l=vertices[a],m=vertices[b],r=vertices[c]
      g.quad(p(l,roomCeiling),p(m,roomCeiling),p(r,roomCeiling),p(r,roomCeiling),0x827b71)
    }
  }
  const retail=arcadeWindow(),columns:XY[]=[],lights:XY[]=[]
  const wall=(a:XY,b:XY,i:number,shop=false)=>{
    const face=(a:XY,b:XY,l:number,h:number,color:number,value=[1,1,1,1])=>
      g.quad(p(a,l),p(b,l),p(b,h),p(a,h),color,value)
    face(a,b,-.08,.15,metal)
    if(shop){
      retail.wall(p(a,.15),p(b,.15),2.53,g)
      face(a,b,2.68,2.74,0x535151)
      face(a,b,2.74,2.77,0xf5ebd6)
      face(a,b,2.77,roomCeiling,plaster,[1.15,1.08,.72,.68])
      return
    }
    const n=Math.max(1,Math.round(Math.hypot(b[0]-a[0],b[1]-a[1])*planScale/1.26))
    const q=(t:number):XY=>[a[0]+(b[0]-a[0])*t/n,a[1]+(b[1]-a[1])*t/n]
    for(let j=0;j<n;j++){
      const l=q(j),r=q(j+.993)
      face(l,r,.15,2.56,[0xa89385,0xad9789,granite][i%3],[.58,.63,1.14,.91])
      face(r,q(j+1),.15,2.56,0x625853)
    }
    face(a,b,2.56,2.615,metal)
    face(a,b,2.615,roomCeiling,plaster,[1,1,.59,.63])
  }
  for(const [i,a] of outer.entries()){
    if(privateQFit&&(a===pNorth||a===bSouth)||i===outer.length-1||openL&&a===la||openJ&&a===jWest||openBalcony&&(a===linkSouth||a===compassSouth))continue // only the mounted physical attachments
    wall(a,outer[(i+1)%outer.length],i)
  }
  for(const s of shops)for(const [i,a] of s.entries())wall(a,s[(i+1)%s.length],i,true)
  const lightPanel=(x:number,z:number)=>{
    const a=asemaPlanWorld([x,roomCeiling-.087,z])
    if(privateQFit&&(centralQFitRoofContains(a[0],a[2],.73)||westWell.roofContains(a[0],a[2],.73)))return
    lights.push([x,z])
    const [u,h,v]=a
    g.box(u,h,v,.57,.087,1.24,0x67625d)
    g.box(u,h-.01,v,.52,.011,1.18,0xfaf8f1)
    for(const offset of [-.205,-.068,.068,.205])g.box(u+offset,h-.016,v,.067,.006,1.14,light)
  }
  const column=(x:number,z:number)=>{
    const center=asemaPlanWorld([x,0,z]),n=quality==='high'?16:10
    let roof=roomCeiling
    // The old proxy uses an approximate repeated column grid. Where
    // a grid instance overlaps the measured Q casing, retain it only
    // beneath the new flight, never on an occupied tread or clear aisle.
    // Every column outside this single physical source polygon is unchanged.
    if(privateQFit&&centralQFitRoofContains(center[0],center[2],.39)){
      const [u,d]=centralQFitLocal(center[0],center[2])
      roof=Math.min(roof,centralQFitFloorY(u-.38,d)-balcony-.10)
    }
    if(roof>0)columns.push([x,z])
    asematunneliColumn(g,center,roomCeiling,n,roof)
  }
  for(const x of [307,393,485,575,663,746,838])
    for(const z of [365,461,557,655])if(onRoom(outer,x,z)&&!(openBalcony&&x===307&&z===461)&&!(privateQFit&&z===655&&x<=393))column(x,z)
  for(let x=312;x<933;x+=27)
    for(let z=182;z<720;z+=29)if(onRoom(outer,x,z))lightPanel(x,z)

  const signs=concourseSigns(g,'Rautatientori','Järnvägstorget')
  const east=[ux,uz] as const,southward=[-uz,ux] as const
  if(openBalcony){
    signs.hanging(xy(p([367,450])),east,balcony,4.2,['J K L','Päärautatieasema','Centralstationen','←'],'platform',roomCeiling)
    signs.hanging(xy(p([448,295])),southward,balcony,4.1,['A','Asema-aukio','Stationsplatsen','→'],
      ['J K L','Päärautatieasema','Centralstationen','↑'],roomCeiling)
    signs.hanging(xy(p([331,303])),east,balcony,3.3,['K','Elielinaukio','Elielplatsen','←'],
      ['A','Asema-aukio','Stationsplatsen','↑'],roomCeiling)
    if(privateQFit){
      signs.hanging(xy(p([451,584])),southward,balcony,3.7,['Q R','Kaivokatu','Brunnsgatan','↑'],
        ['B','Kaivopiha','Brunnsgården','←'],roomCeiling)
      signs.hanging(xy(p([632,675])),east,balcony,3.7,['P','Keskuskatu','Centralgatan','↑'],
        ['B R','Kaivokatu','Brunnsgatan','↑'],roomCeiling)
    }
    for(const z of [292,505]){
      const [x,y,v]=p([589,z])
      for(const d of [-.6,.6]){
        g.box(x,y,v+d,.68,1.78,.93,0x69787d)
        g.box(x-.36,y+.78,v+d,.085,.88,.90,0x15689a)
        g.box(x-.412,y+1.16,v+d,.029,.36,.56,0xacc5cd)
        g.box(x-.413,y+.91,v+d,.032,.105,.36,0x303435)
        g.box(x-.369,y+1.69,v+d,.084,.085,.9,0xf3eedc)
      }
      signs.hanging([x-.31,v],east,y,2.4,'tickets','tickets',roomCeiling)
    }
    for(const x of [428,485,575,746]){
      for(const z of [205,292]){
        if(onRoom(outer,x,z))column(x,z)
      }
    }
    for(let d=168;d<720;d+=21.5){
      const a=p([300,d],roomCeiling-.017),b=p([936,d],roomCeiling-.017)
      const stop=privateQFit&&d>630&&d<679
      if(stop)continue
      const edge=([x,y,z]:Point,off:number,h:number):Point=>[x-uz*off,y-h,z+ux*off]
      g.quad(a,b,edge(b,0,.12),edge(a,0,.12),0x726963)
      g.quad(edge(a,0,.12),edge(b,0,.12),edge(b,.16,.12),edge(a,.16,.12),0xcac4bb)
      g.quad(edge(a,.16,.12),edge(b,.16,.12),edge(b,.16,0),edge(a,.16,0),0x67625f)
      for(let k=1;k<14;k++){
        const t=.093+k*.14
        g.quad(edge(a,t,.03),edge(b,t,.03),edge(b,t+.084,.03),edge(a,t+.084,.03),0xa8a297)
      }
    }
  }
  const disposeSigns=signs.finish(group)
  const foot=xy(centralBankWorld([centralBankRun+eastCompassStart,17.8,0]))
  const link=openBalcony?createEastCompass(quality,foot,unit(xy(centralBankWorld([centralBankRun,17.8,0])),foot),
    [xy(p(compassNorth)),xy(p(compassSouth))],privateQFit):undefined
  if(link)group.add(link.group)
  const disposeGeo=g.finish(group),disposeRetail=retail.finish(group)
  const probe=eastMeshProbe(group)
  const q=privateQFit?createCentralQFit():undefined
  const r=privateQFit?westWell.create():undefined
  const south=privateQFit?createEastNorthBalcony(southSocket,true):undefined
  if(south)group.add(south.group)
  const cityP=privateQFit?createCitycenterP(quality,xy(p(pNorth)),xy(p(pSouth))):undefined
  if(q&&r&&cityP)group.add(q.group,r.group,cityP.group)
  pavilions.forEach(p=>p.finish())
  const disposeFinish=coreFinish(group,list,faces,quality,columns,lights)
  const railway=openJ?createRailwayHallJ(asemaJRailSocket,quality):undefined
  const jFrame=railway?railwayHallFrame(asemaJRailSocket):undefined
  if(railway)group.add(railway.group)
  const analytical=(start:Point,x:number,z:number)=>{
    for(const {local,run,rise} of doors){
      const [u,,d]=local([x,start[1],z])
      if(u<-.035||u>run+.025||Math.abs(d-escalatorSide)>.51)continue
      const h=balcony+escalatorHeight(Math.min(run,Math.max(0,u)),run,rise)
      if(Math.abs(h-start[1])<=.199)return h
    }
  }
  const contact:StationContact={
    floor(start,x,z){
      const value=analytical(start,x,z)
      if(value!==undefined)return value
      const onQ=q?.contact.floor(start,x,z)??r?.contact.floor(start,x,z)
      if(onQ!==undefined)return onQ
      const inRailway=railway?.contact.floor(start,x,z)
      if(inRailway!==undefined)return inRailway
      return probe.contact(start,x,z,(a,x,z)=>{
        const h=analytical(a,x,z)
        if(h!==undefined)return h
        if(cityP&&Math.abs(a[1]-balcony)<.2&&cityP.contains([x,a[1],z]))return balcony
        if(openBalcony){
          const [u,,d]=asemaPlanLocal([x,a[1],z])
          if(u>=290.5&&u<=293&&d>413.1&&d<488.1&&Math.abs(a[1]-balcony)<.2)return balcony
          const y=northBalconySeam(x,z,asemaNorthBalconySocket,false)??(south?northBalconySeam(x,z,southSocket,false):undefined)
          if(y!==undefined&&Math.abs(a[1]-y)<.20)return y
        }
        if(jFrame){
          const [s,h,d]=jFrame.local([x,a[1],z])
          if(s>=0&&s<=.24&&Math.abs(h)<.17&&Math.abs(d)<railwayWell.halfWidth)return asemaJRailSocket.point[1]
        }
        for(const {local,run,half,place,forecourtGrade,code} of doors){
          const [u,,d]=local([x,a[1],z])
          const level=place.street[1]+(u-run)*forecourtGrade+(code==='L'?-.107*d:0)
          if(u>=run+1.04&&u<=run+1.29&&Math.abs(d)<half&&Math.abs(a[1]-level)<.17)
            return level
        }
      })
    },
    obstructed(from,to){return probe.body(from,to,false)||railway?.contact.obstructed(from,to)===true||q?.contact.obstructed(from,to)===true||r?.contact.obstructed(from,to)===true},
    carry(p){
      for(const {local,run,rise,tx,tz} of doors){
        const [s,,d]=local(p)
        if(s<=.5||s>=run-.5||Math.abs(d-escalatorSide)>.50)continue
        const v=escalatorSpeed(run,rise)
        return {x:v*tx,z:v*tz}
      }
      return railway?.contact.carry?.(p)
    },
  }
  const shared=[link,south,cityP].reduce((c,p)=>p?joinStationContact(p.contact,c):c,contact)
  return {group,contact:shared,water:()=>(link?.water()??'')+(south?.water()??''),renderedFloor:(p:Point,x:number,z:number)=>probe.renderedFloor(p,x,z)??railway?.renderedFloor(p,x,z),
    contains:(p:Point)=>!!south?.contains(p)||!!cityP?.contains(p)||!!r?.contains(p)||!!link?.contains(p)||contains(outer,doors,p)||railway?.contains(p)===true||q?.contains(p)===true,
    update(clock:number){cityP?.update(clock);link?.update(clock);pavilions.forEach(p=>p.update(clock));railway?.update(clock);group.updateMatrixWorld(true)},
    dispose(){disposeSigns();south?.dispose();cityP?.dispose();r?.dispose();link?.dispose();pavilions.forEach(p=>p.dispose());railway?.dispose();q?.dispose();disposeGeo();disposeRetail();disposeFinish?.();group.removeFromParent();group.clear()}}
}
