import {BufferGeometry,CanvasTexture,DoubleSide,Float32BufferAttribute,Group,Mesh,MeshBasicMaterial,ShapeUtils,SRGBColorSpace,Vector2} from 'three'
import type {Node} from 'three/webgpu'
import {Fn,texture,uv} from 'three/tsl'
import {dress} from '../../../render/dress.js'
import {steady} from '../../../render/gpu/nodes.js'
import {drawnPicture} from '../../../render/drawn.js'
import {concourseSigns} from '../../parts/access/concourse-signs.js'
import {asematunneliColumn} from './kompass-atrium.js'
import {asemaLevel,citycenterDoors,compassMouth,discColumns,edgeWest,galleryA,galleryB,lampRows,lowerCeiling,lowerFloor,mouthP,onAscent,paleTiles,piers,plainColumns,planFrame,ramps,shopRoomsOf,sidesOutline,stepCorner,steps,upperFloor,UPPER,type XY} from './asematunneli-plan.js'
import {hallMirror,hallShade,slatSheet,type HallLights} from './asematunneli-mirror.js'
import {ascentPictures,drawAscent} from './asematunneli-steps.js'
import {createEastCompass,eastCompassStart} from './compass-side-bank.js'
import {centralBankRun,centralBankWorld} from './mapped-bank.js'
import {shopRooms} from '../../parts/passage/shops.js'
import {adverts} from '../../parts/adverts/index.js'
import {complete} from '../../../core/works.js'
import {batchArtwork} from '../../parts/platforms/finishes.js'
import {joinStationContact} from '../../parts/access/street-portal.js'
import {unit} from '../../parts/access/passage.js'
import {createEscalator,escalatorHeight,escalatorSpeed} from '../../parts/escalator/index.js'
import {eastMeshProbe} from '../admission/mesh-probe.js'
import {Batch,type Point} from '../../parts/platforms/frame.js'
import type {StationContact} from '../../parts/access/walk-surface.js'
import {createRailwayHallJ,railwayHallFrame,railwayLamps,railwayLobby,railwayWell,type RailHallSocket} from './railway-hall-j.js'
import {createEastNorthBalcony,northBalconySeam,type NorthBalconySocket} from './east-north-balcony.js'
import {westWell,createCitycenterP,centralQFitFloorY,centralQFitLocal,centralQFitRoof,centralQFitRoofContains,createCentralQFit} from './asematunneli-q-fit.js'

type Quality='light'|'high'
const balcony=planFrame.level
/** The higher north side of the room, where J, K and L arrive. */
const north=balcony+UPPER
// The two opposed pavilions share the K1 railway passage (OSM 18379209).
// J's external coordinates refer to Railway Station front doors, NOT to a
// separate Metro portal; its internal descent and commercial hours require
// verification. Neither K/L has a mapped step-free route.
/** The foot of the stairs where the map has it, for a flight down to the lower floor. It ends at the higher one, at the same slope. */
const footOf=([x,h,z]:Point,[u,w]:XY):Point=>{
  const part=(h-north)/(h-balcony)
  return [x+(u-x)*part,north,z+(w-z)*part]
}
const feet={K:[-270.12,-95.35],L:[-226.70,-97.47]} as const satisfies Record<'K'|'L',XY>
export const asemaEastApproaches={
  K:{osm:'n315285956',street:[-281.65,4.255,-94.73],lower:footOf([-281.65,4.255,-94.73],feet.K),kind:'street pavilion',stepFree:false},
  L:{osm:'n189440704',street:[-212.51,4.216,-98.32],lower:footOf([-212.51,4.216,-98.32],feet.L),kind:'street pavilion',stepFree:false},
  J:{patterns:['n315279614','n315279616'],surfaceDoors:[[-250.50,-97.80],[-242.70,-98.10]],
    kind:'inside railway hall',stepFree:false},
} as const
type PavilionSide='K'|'L'
function pavilion(code:PavilionSide){
  const place=asemaEastApproaches[code],dx=place.street[0]-feet[code][0],dz=place.street[2]-feet[code][1],mapped=Math.hypot(dx,dz)
  const tx=dx/mapped,tz=dz/mapped,run=Math.hypot(place.street[0]-place.lower[0],place.street[2]-place.lower[2]),rise=place.street[1]-place.lower[1],half=1.57
  const frame=([s,h,d]:Point):Point=>[place.lower[0]+s*tx-d*tz,place.lower[1]+h,place.lower[2]+s*tz+d*tx]
  const local=([x,y,z]:Point):Point=>[(x-place.lower[0])*tx+(z-place.lower[2])*tz,y-place.lower[1],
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
const {at:roomAnchor,from:anchor,scale:planScale,east:[ux,uz]}=planFrame
export {asemaK1Walks} from './asematunneli-plan.js'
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
const jMiddle=507,jHalf=railwayLobby.mouth/planScale,jWest:XY=[jMiddle-jHalf,157],jEast:XY=[jMiddle+jHalf,157]
export const asemaJRailSocket:RailHallSocket={point:asemaPlanWorld([jMiddle,UPPER,157]),east:[ux,uz]}
export const asemaNorthBalconySocket:NorthBalconySocket={
  north:asemaPlanWorld([galleryA.north[0],0,galleryA.north[1]]),south:asemaPlanWorld([galleryA.south[0],0,galleryA.south[1]])
}
const southSocket={north:asemaPlanWorld([galleryB.north[0],0,galleryB.north[1]]),south:asemaPlanWorld([galleryB.south[0],0,galleryB.south[1]])}
/** The north side of the room, between the stairs of K and those of L. */
const northSide=(openL:boolean,openJ:boolean):readonly XY[]=>[
  kb,ka,[313,ka[1]],[313,127],[336,152],[336,157],jWest,jEast,
  ...openL?([[682,157],[682,la[1]],la,lb,[lb[0],153],[751,157]] as const):[],
].filter(p=>openJ||p!==jWest&&p!==jEast) as XY[]
interface Room {upper:readonly XY[];lower:readonly XY[]}
const roomOf=(openL:boolean,openJ=false,city=false):Room=>({upper:upperFloor(northSide(openL,openJ)),lower:lowerFloor(city)})
const inside=(p:readonly XY[],x:number,z:number)=>{
  let state=false
  for(let i=0,j=p.length-1;i<p.length;j=i++){
    const [a,b]=p[i],[c,d]=p[j]
    if((b>z)!==(d>z)&&x<(c-a)*(z-b)/(d-b)+a)state=!state
  }
  return state
}
const onRoom=({upper,lower}:Room,x:number,z:number)=>inside(lower,x,z)||inside(upper,x,z)||onAscent(x,z)
/** Whether somebody can stand here, clear of the walls and columns of the whole passage. */
const wholeRoom=roomOf(true,true,true)
export function onAsemaFloor(x:number,z:number){
  const [u,,v]=asemaPlanLocal([x,balcony,z])
  return [-3.5,0,3.5].every(d=>onRoom(wholeRoom,u+d,v)&&onRoom(wholeRoom,u,v+d))&&
    ![...discColumns,...plainColumns].some(([a,b])=>Math.hypot(a-u,b-v)<8.5)
}
/** A place on the floor, at its own height. */
export const asemaStand=([x,z]:XY)=>asemaPlanWorld([x,asemaLevel(x,z),z])
function contains(room:Room,doors:ReturnType<typeof pavilion>[],p:Point){
  const [x,y,z]=asemaPlanLocal(p)
  if(Math.abs(y-asemaLevel(x,z))<.27&&onRoom(room,x,z))return true
  return doors.some(({local,run,rise,half})=>{
    const [s,h,d]=local(p)
    return s>=-.02&&s<=run+1.14&&Math.abs(d)<half+.022&&
      Math.abs(h-(d>0?escalatorHeight(Math.max(0,Math.min(s,run)),run,rise):rise*Math.max(0,Math.min(1,s/run))))<.33
  })
}
export const asemaEastContains=(p:Point)=>contains(roomOf(false),[K],p)
function pavilionCut({place,run,tx,tz,half,code}:ReturnType<typeof pavilion>,x?:number,z?:number,size=0){
  const left=Math.min(place.street[0],place.lower[0])-2,right=Math.max(place.street[0],place.lower[0])+2
  const north=Math.min(place.street[2],place.lower[2])-2.2,south=Math.max(place.street[2],place.lower[2])+2.2
  if(x!==undefined&&z!==undefined&&(x>right||x+size<left||z>south||z+size<north))return ''
  return `{vec2 k=worldPos.xz-vec2(${place.lower[0]},${place.lower[2]});float m=dot(k,vec2(${tx},${tz}));float w=dot(k,vec2(${-tz},${tx}));if(m>${code==='K'?'3.28':'-.33'}&&m<${run-.035}&&abs(w)<${half})discard;}`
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
  const ring=[...northSide(openL,openJ),...sidesOutline(city),[edgeWest,167] as const].map(([x,z])=>asemaPlanWorld([x,0,z]))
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
    if(js>-.12&&js<${n(railwayLobby.shops)}&&abs(dot(j,vec2(${n(ju)},${n(jv)})))<${n(railwayLobby.mouth)})discard;`:''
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

export const asemaKInteriorWaypoints=[[...asemaEastApproaches.K.lower] as Point,...([[285,142],[312,168],[400,184]] as const).map(asemaStand)]
export const asemaLInteriorWaypoints=([[707,104],[704,132],[707,184]] as const).map(asemaStand)
/** Dark terrazzo with the light of the lamps on it, and the older pale tiles before the compass. */
function coreFinish(group:Group,polish:ReturnType<typeof hallMirror>['polish'],points:readonly Point[],faces:number[][],quality:Quality,columns:XY[],lights:XY[]){
  if(typeof document==='undefined')return
  const grid=quality==='high'?1536:768,extent=770,left=200,top=70
  const light=drawnPicture(grid,grid,function*(c){
    c.scale(grid/extent,grid/extent)
    c.translate(-left,-top)
    c.fillStyle='#7d7870'
    c.fillRect(left,top,extent,extent)
    c.fillStyle='#8a857c'
    c.fillRect(left,top,extent,steps.north-top)
    const {x,north,south}=paleTiles
    c.fillStyle='#96908a'
    c.fillRect(left,north,x-left,south-north)
    yield
    c.fillStyle='#857f78'
    for(let u=left;u<x;u+=3.44)c.fillRect(u,north,.3,south-north)
    for(let v=north;v<south;v+=3.44)c.fillRect(left,v,x-left,.3)
    yield
    // Long slabs with a thin joint of brass.
    c.fillStyle='#6d675c'
    for(let u=x+22.5;u<left+extent;u+=45)c.fillRect(u,top,.25,extent)
    const pool=(x:number,z:number,wide:number,long:number,tone:string)=>{
      c.save()
      c.translate(x,z)
      c.scale(wide,long)
      const gradient=c.createRadialGradient(0,0,0,0,0,1)
      gradient.addColorStop(0,tone)
      gradient.addColorStop(1,tone.slice(0,7)+'00')
      c.fillStyle=gradient
      c.fillRect(-1,-1,2,2)
      c.restore()
    }
    for(const [i,[x,z]] of lights.entries()){
      if(i%12===11)yield
      pool(x,z,26,34,'#fff6e238')
      pool(x,z,5,19,'#fffaee6b')
    }
    for(const room of shopRoomsOf(true))for(let i=1;i<room.front.length;i++){
      const [x,z]=room.front[i-1],[u,v]=room.front[i],n=Math.ceil(Math.hypot(u-x,v-z)/8)
      yield
      for(let j=0;j<n;j++)pool(x+(u-x)*(j+.5)/n,z+(v-z)*(j+.5)/n,17,17,'#ffe9c42b')
    }
    for(const [x,z] of columns){
      pool(x,z,17,17,'#1512134a')
      pool(x,z,7.5,7.5,'#0f0c0dc0')
    }
  })
  light.colorSpace=SRGBColorSpace;light.anisotropy=quality==='high'?8:2
  const stone=batchArtwork(512,512,c=>{
    c.fillStyle='#bdb9b4'
    c.fillRect(0,0,512,512)
    let n=7
    for(let i=0;i<(quality==='high'?9000:4500);i++){
      n=n*48271%2147483647
      const x=n%512,y=(n>>9)%512,r=1+(n>>18)%5
      c.fillStyle=['#efeae0','#85817d','#d3cabd','#9a9591'][(n>>21)%4]
      c.fillRect(x,y,r,1+(n>>23)%4)
    }
  })
  const geo=new BufferGeometry(),coords:number[]=[],tiles:number[]=[],pools:number[]=[]
  for(const [x,y,z] of points){
    coords.push(...asemaPlanWorld([x,y+.002,z]))
    tiles.push(x*planScale/1.5,z*planScale/1.5)
    pools.push((x-left)/extent,1-(z-top)/extent)
  }
  geo.setAttribute('position',new Float32BufferAttribute(coords,3))
  geo.setAttribute('uv',new Float32BufferAttribute(tiles,2))
  geo.setAttribute('uv1',new Float32BufferAttribute(pools,2))
  geo.setIndex(faces.flat())
  const material=new MeshBasicMaterial({side:DoubleSide,fog:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2})
  steady(dress(material,{colorNode:Fn(()=>polish(()=>texture(stone,uv()).rgb.mul(texture(light,uv(1)).rgb).mul(1.32)))() as Node<'vec3'>}))
  const mesh=new Mesh(geo,material);mesh.name='K1 · terrazzo visual surface'
  group.add(mesh)
  return ()=>{mesh.removeFromParent();geo.dispose();material.dispose();light.dispose();stone.dispose()}
}

/** A white column under a wide disc, with two bands of brass and a steel rail. */
function discColumn(g:Batch,metal:Batch,[x,y,z]:Point,height:number,sides:number){
  const ring=(low:number,high:number,r:number,q:number,colour:number,a=1,b=a,on=g)=>{
    const n=on===g?sides:sides*3,at=(i:number,s:number,h:number):Point=>[x+s*Math.cos(i*2*Math.PI/n),y+h,z+s*Math.sin(i*2*Math.PI/n)]
    const shade=(i:number)=>.86+.16*Math.cos(i*2*Math.PI/n)+.07*Math.sin(i*4*Math.PI/n)
    for(let i=0;i<n;i++)on.quad(at(i,r,low),at(i+1,r,low),at(i+1,q,high),at(i,q,high),colour,[shade(i)*a,shade(i+1)*a,shade(i+1)*b,shade(i)*b])
  }
  ring(0,.06,.5,.5,0x2c2a29)
  ring(.06,.36,.47,.47,0xe6e2da,.62,.8)
  ring(.36,.52,.49,.49,0xb08544,.95,1.05,metal)
  ring(.52,.55,.49,.47,0x6f5526)
  ring(.55,.6,.47,.47,0xe6e2da,.8)
  ring(.6,.76,.49,.49,0xb08544,.95,1.05,metal)
  ring(.76,.78,.49,.46,0xe4c98a)
  ring(.78,height-.42,.46,.46,0xefece4,.84,1.02)
  for(const h of [.92,1.04])ring(h,h+.035,.55,.55,0xc3c5c4,.7,1.2)
  // The disc hangs just under the slats.
  ring(height-.42,height-.26,.46,1.72,0xe9e5dc,.96,.72)
  ring(height-.26,height-.13,1.86,1.9,0xefebe2,.86,1)
  ring(height-.26,height-.259,1.72,1.86,0xdcd7cd,.74)
  ring(height-.13,height-.129,1.9,.4,0x8d8880,.6)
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
    const grade=(s:number,d:number,y:number):Point=>[s,y-door.place.lower[1],d]
    const rear=code==='K'?3.265:-.342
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
  const group=new Group(),g=new Batch(p=>p),bronze=new Batch(p=>p),slats=new Batch(p=>p),lamps=new Batch(p=>p),room=roomOf(openL,openJ,privateQFit),doors=openL?[K,L]:[K]
  group.name='Rautatientori · one existing K1 Asematunneli and its railway-side approaches'
  const pavilions=doors.map(d=>addPavilion(group,d,quality))
  const stone=0xbcb4a7,plaster=0xb4aa9c,granite=0x9a8175,metal=0x4c4943
  const p=([x,z]:XY,h=0)=>asemaPlanWorld([x,h,z]),roomCeiling=3.33
  const upperCeiling=UPPER+2.86
  const list:Point[]=[],faces:number[][]=[]
  for(const [ring,y] of [[room.lower,0],[room.upper,UPPER]] as const){
    const from=list.length
    list.push(...ring.map(([x,z]):Point=>[x,y,z]))
    faces.push(...ShapeUtils.triangulateShape(ring.map(q=>new Vector2(...q)),[]).map(f=>f.map(i=>i+from)))
  }
  for(const f of faces){
    const [a,b,c]=f.map(i=>asemaPlanWorld(list[i]))
    g.quad(a,b,c,c,stone)
  }
  const rims=privateQFit?[centralQFitRoof,westWell.roof].map(r=>r.map(w=>xy(asemaPlanLocal(w)))):[]
  for(const [ring,holes,y] of [[lowerCeiling(privateQFit),rims,roomCeiling],[room.upper,[],upperCeiling]] as const){
    const all=[...ring,...holes.flat()]
    for(const f of ShapeUtils.triangulateShape(ring.map(q=>new Vector2(...q)),holes.map(h=>h.map(q=>new Vector2(...q))))){
      const [a,b,c]=f.map(i=>p(all[i],y))
      g.quad(a,b,c,c,0x3f3c39)
    }
  }
  const columns:XY[]=[],lights:XY[]=[],shining:HallLights={lamps:[],windows:[]},flatPlan=([x,z]:XY):XY=>xy(p([x,z]))
  const shops=shopRooms(balcony,roomCeiling,quality==='high'),shopsAbove=shopRooms(north,upperCeiling-UPPER,quality==='high',2.3),posters=adverts(q=>q,'1000103')
  const glazed=new Set<string>(),join=(a:XY,b:XY)=>[a,b].map(q=>q.map(v=>v.toFixed(2)).join()).sort().join('|')
  for(const room of shopRoomsOf(privateQFit)){
    (room.upper?shopsAbove:shops).add({...room,front:room.front.map(flatPlan),back:room.back.map(flatPlan)})
    room.front.slice(1).forEach((b,i)=>glazed.add(join(room.front[i],b)))
  }
  /** From the floor at `base` up to the ceiling. */
  const wall=(a:XY,b:XY,i:number,base:number,top:number,plain=false)=>{
    if(glazed.has(join(a,b)))return
    const face=(a:XY,b:XY,l:number,h:number,color:number,value=[1,1,1,1])=>
      g.quad(p(a,base+l),p(b,base+l),p(b,base+h),p(a,base+h),color,value)
    face(a,b,-.08,.15,metal)
    const long=Math.hypot(b[0]-a[0],b[1]-a[1])*planScale,n=Math.max(1,Math.round(long/1.26))
    const q=(t:number):XY=>[a[0]+(b[0]-a[0])*t/n,a[1]+(b[1]-a[1])*t/n]
    for(let j=0;j<n;j++){
      const l=q(j),r=q(j+.993)
      face(l,r,.15,2.56,[0x8a6d5e,0x8e7161,0x80655a][i%3],[.58,.63,1.14,.91])
      face(r,q(j+1),.15,2.56,0x625853)
      // A poster case on every other slab, with the paper just off the stone.
      if(!plain&&long>3&&j%2===1){
        const u=flatPlan(q(j+.16)),v=flatPlan(q(j+.84)),[x,z]=flatPlan(q(j+.5)),[ex,ez]=unit(u,v)
        const side=onRoom(room,...xy(asemaPlanLocal([x-ez*.3,balcony,z+ex*.3])))?1:-1
        const off=([x,z]:XY):Point=>[x-ez*side*.03,balcony+base+.75,z+ex*side*.03]
        if(side>0)posters.frame(off(u),off(v),1.35)
        else posters.frame(off(v),off(u),1.35)
      }
    }
    face(a,b,2.56,2.615,metal)
    face(a,b,2.615,top-base,plaster,[1,1,.59,.63])
  }
  // Nothing stands where the floors meet the steps, the ramps, the stairs and the galleries.
  const beside=(a:XY,b:XY,z:number)=>a[1]===z&&b[1]===z&&a[0]<=703&&b[0]<=703
  const atPier=(a:XY,b:XY)=>[a,b].every(([x,z])=>z>=piers.north&&z<=piers.south&&piers.sides.some(side=>(side as XY).includes(x)))
  const mounted=new Set([...openBalcony?[join(galleryA.south,galleryA.north),join(compassMouth.south,compassMouth.north),join(compassMouth.north,galleryA.south)]:[],
    ...privateQFit?[join(mouthP.north,mouthP.south),join(galleryB.south,galleryB.north),join(galleryB.north,compassMouth.south)]:[],
    ...openL?[join(la,lb)]:[],...openJ?[join(jWest,jEast)]:[],join(kb,ka)])
  for(const [ring,base,top] of [[room.lower,0,roomCeiling],[room.upper,UPPER,upperCeiling]] as const)for(const [i,a] of ring.entries()){
    const b=ring[(i+1)%ring.length]
    if(!mounted.has(join(a,b))&&!beside(a,b,steps.north)&&!beside(a,b,steps.south)&&!beside(a,b,ramps.south)&&!atPier(a,b))wall(a,b,i,base,top)
  }
  const corner:readonly XY[]=[[703,steps.north],...stepCorner]
  for(const [i,b] of corner.slice(1,-1).entries())wall(corner[i],b,i,0,roomCeiling,true)
  wall([683.6,230],[682.6,steps.south],1,0,roomCeiling,true)
  wall([edgeWest,steps.south],[edgeWest,steps.north],0,0,roomCeiling,true)
  wall([ramps.lanes[0][1],ramps.south],[ramps.lanes[0][1],steps.north],0,0,roomCeiling,true)
  wall([ramps.lanes[1][0],steps.north],[ramps.lanes[1][0],ramps.south],0,0,roomCeiling,true)
  drawAscent(g,bronze,p,roomCeiling,upperCeiling)
  const disposePictures=ascentPictures(bronze,group,p)
  if(openBalcony)for(const [a,b] of [[galleryA.north,compassMouth.north],...privateQFit?[[compassMouth.south,galleryB.south]]:[]])
    g.quad(p(a,2.88),p(b,2.88),p(b,roomCeiling),p(a,roomCeiling),plaster,[.7,.7,.6,.6])
  const covered=(x:number,z:number,margin:number)=>{
    const [u,,v]=p([x,z])
    return privateQFit&&(centralQFitRoofContains(u,v,margin)||westWell.roofContains(u,v,margin))
  }
  /** Draws a bar under the ceiling, from one plan point to another. */
  const bar=(a:XY,b:XY,half:number,top:number,h:number,color:number,shade=1)=>{
    const [u,v]=unit(xy(p(a)),xy(p(b)))
    const at=(q:XY,side:number,y:number):Point=>{const [x,,z]=p(q);return [x-v*side*half,balcony+y,z+u*side*half]}
    g.quad(at(a,-1,top-h),at(b,-1,top-h),at(b,1,top-h),at(a,1,top-h),color,[shade,shade,shade,shade])
    if(h>.03)for(const s of [-1,1])g.quad(at(a,s,top-h),at(b,s,top-h),at(b,s,top),at(a,s,top),color,[shade*.7,shade*.7,shade*.55,shade*.55])
  }
  /** A lit lamp under the ceiling. The floor and the metal mirror it. */
  const lamp=(a:XY,b:XY,half:number,top:number)=>{
    const [u,v]=unit(xy(p(a)),xy(p(b))),at=(q:XY,side:number):Point=>{const [x,,z]=p(q);return [x-v*side*half,balcony+top,z+u*side*half]}
    lamps.quad(at(a,-1),at(b,-1),at(b,1),at(a,1),0xffffff)
    shining.lamps.push([a,b])
  }
  // Pale slats from west to east, below a dark ceiling.
  const slat=(z:number,from:number,to:number,top:number)=>slats.quad(p([from,z-1.05],top-.12),p([to,z-1.05],top-.12),p([to,z+1.05],top-.12),p([from,z+1.05],top-.12),0x918779)
  for(let z=steps.north+3;z<729;z+=2.1)
    slat(z,...(z>634&&z<683?[372,677]:z>704?[440,938]:[edgeWest,z>463&&z<514?834:z<238?703:682]) as [number,number],roomCeiling)
  for(let z=88;z<steps.north;z+=2.1){
    if(z>157){slat(z,edgeWest,761,upperCeiling);continue}
    slat(z,edgeWest,z<127?313:313+(z-127)*.92,upperCeiling)
    if(openL&&z>la[1])slat(z,682,lb[0],upperCeiling)
  }
  // Between them, channels with long lamps run from north to south.
  for(const x of lampRows)for(let z=172;z<696;z+=31){
    if(!inside(room.lower,x,z)||!inside(room.lower,x,z+25)||covered(x,z,.9)||covered(x,z+25,.9))continue
    bar([x,z-3],[x,z+28],.2,roomCeiling-.02,.13,0x8f867a,.9)
    lamp([x,z],[x,z+21],.105,roomCeiling-.165)
    lights.push([x,z+10])
  }
  if(privateQFit)for(let x=470;x<930;x+=40){
    lamp([x,717],[x+22,717],.1,roomCeiling-.15)
    lights.push([x+11,717])
  }
  for(let x=712;x<830;x+=40)lamp([x,489],[x+22,489],.1,roomCeiling-.15)
  // On the higher floor the lamps lie across the way to the stairs, in staggered rows.
  for(const [row,z] of [100,132,168,184,200].entries())for(let x=238+row%2*22;x<745;x+=44){
    if(!inside(room.upper,x,z)||!inside(room.upper,x+26,z))continue
    lamp([x,z],[x+26,z],.1,upperCeiling-.15)
    lights.push([x+13,z])
  }
  for(const [a,b] of steps.flights)lamp([a+3,steps.north+6],[Math.min(b,684)-3,steps.north+6],.09,roomCeiling-.15)
  const n=quality==='high'?24:12
  for(const [x,z] of discColumns){
    columns.push([x,z])
    discColumn(g,bronze,p([x,z]),roomCeiling,n)
  }
  for(const [x,z] of plainColumns){
    columns.push([x,z])
    asematunneliColumn(g,p([x,z]),roomCeiling,16)
  }
  // Lit cases stand between the columns, where people pass on both sides.
  const across=unit(flatPlan([300,300]),flatPlan([400,300]))
  for(const [x,z] of [[350,394],[441,394],[441,486],[612,394],[612,578],[484,624],[570,624]] as const){
    const [u,y,v]=p([x,z]),half=.46
    const at=(s:number,h:number,d:number):Point=>[u+across[0]*s-across[1]*d,y+h,v+across[1]*s+across[0]*d]
    for(const d of [-.11,.11])g.quad(at(-half,0,d),at(half,0,d),at(half,2.02,d),at(-half,2.02,d),0x232427)
    for(const s of [-half,half])g.quad(at(s,0,-.11),at(s,0,.11),at(s,2.02,.11),at(s,2.02,-.11),0x17181a)
    g.quad(at(-half,2.02,-.11),at(half,2.02,-.11),at(half,2.02,.11),at(-half,2.02,.11),0x3a3b3e)
    posters.frame(at(-half+.07,.68,.125),at(half-.07,.68,.125),1.24)
    posters.frame(at(half-.07,.68,-.125),at(-half+.07,.68,-.125),1.24)
  }

  const signs=concourseSigns(g,'Rautatientori','Järnvägstorget')
  const east=[ux,uz] as const,southward=[-uz,ux] as const
  if(openBalcony){
    signs.hanging(xy(p([396,450])),east,balcony,4.2,['J K L','Päärautatieasema','Centralstationen','←'],'platform',roomCeiling)
    signs.hanging(xy(p([395,296])),southward,balcony,4.1,['A','Asema-aukio','Stationsplatsen','→'],
      ['J K L','Päärautatieasema','Centralstationen','↑'],roomCeiling)
    signs.hanging(xy(p([331,303])),east,balcony,3.3,['K','Elielinaukio','Elielplatsen','←'],
      ['A','Asema-aukio','Stationsplatsen','↑'],roomCeiling)
    if(privateQFit){
      signs.hanging(xy(p([415,576])),southward,balcony,3.7,['Q R','Kaivokatu','Brunnsgatan','↑'],
        ['B','Kaivopiha','Brunnsgården','←'],roomCeiling)
      signs.hanging(xy(p([524,672])),southward,balcony,3.7,['P','Keskuskatu','Centralgatan','↑'],
        ['B R','Kaivokatu','Brunnsgatan','↑'],roomCeiling)
    }
    // Ticket machines beside the doors to the railway hall.
    for(const x of [361,656]){
      const [u,y,v]=p([x,160.6],UPPER)
      for(const d of [-.52,.52]){
        g.box(u+d,y,v,.9,1.78,.62,0x69787d)
        g.box(u+d,y+.78,v+.31,.86,.88,.06,0x15689a)
        g.box(u+d,y+1.16,v+.345,.52,.36,.02,0xacc5cd)
        g.box(u+d,y+.91,v+.345,.34,.105,.02,0x303435)
        g.box(u+d,y+1.69,v+.31,.86,.085,.07,0xf3eedc)
      }
      signs.hanging([u,v+.4],southward,y,2.2,'tickets','tickets',upperCeiling-UPPER)
    }
    signs.hanging(xy(p([507,171])),southward,north,4.4,['A B','Asema-aukio','Stationsplatsen','↑'],['J','Päärautatieasema','Centralstationen','↑'],upperCeiling-UPPER)
    signs.hanging(xy(p([300,190])),east,north,3.2,['K','Elielinaukio','Elielplatsen','←'],['K','Elielinaukio','Elielplatsen','→'],upperCeiling-UPPER)
    if(privateQFit){
      const [a,b]=citycenterDoors.map(flatPlan),middle:XY=[(a[0]+b[0])/2,(a[1]+b[1])/2]
      signs.hanging(xy(p([800,490])),east,balcony,3.2,['Citycenter','Kauppakeskus','Köpcentrum','↑'],['Citycenter','Kauppakeskus','Köpcentrum','↑'],roomCeiling)
      // Four leaves stand open in the glass before the shopping centre.
      const [ex,ez]=unit(a,b),wide=Math.hypot(b[0]-a[0],b[1]-a[1])
      for(let i=0;i<=8;i++){
        const s=wide*(i/8-.5)
        if(i%4!==2)g.box(middle[0]+ex*s,balcony,middle[1]+ez*s,.07,2.5,.07,0x1b1c1f)
      }
      const at=(s:number,h:number):Point=>[middle[0]+ex*s,balcony+h,middle[1]+ez*s]
      g.quad(at(-wide/2,2.5),at(wide/2,2.5),at(wide/2,roomCeiling),at(-wide/2,roomCeiling),0x1b1c1f)
    }
  }
  const disposeSigns=signs.finish(group)
  const foot=xy(centralBankWorld([centralBankRun+eastCompassStart,17.8,0]))
  const link=openBalcony?createEastCompass(quality,foot,unit(xy(centralBankWorld([centralBankRun,17.8,0])),foot),
    privateQFit):undefined
  if(link)group.add(link.group)
  const disposeGlass=shops.solid(g,group),disposeGlassAbove=shopsAbove.solid(g,group),disposeGeo=g.finish(group)
  // Under the lamps the hall itself is rather dim and warm.
  hallShade(group)
  const mirror=hallMirror(shining),finishes=[slatSheet(slats,group,'east'),mirror.bronze(bronze,group),lamps.finish(group)]
  const probe=eastMeshProbe(group)
  const q=privateQFit?createCentralQFit():undefined
  const r=privateQFit?westWell.create():undefined
  const south=privateQFit?createEastNorthBalcony(southSocket,true):undefined
  if(south)group.add(south.group)
  const cityP=privateQFit?createCitycenterP(quality,xy(p(mouthP.north)),xy(p(mouthP.south))):undefined
  if(q&&r&&cityP)group.add(q.group,r.group,cityP.group)
  pavilions.forEach(p=>p.finish())
  const disposeShops=shops.finish(group),disposeShopsAbove=shopsAbove.finish(group),disposePosters=complete(posters.finishing(group))
  if(openJ)for(const {s,d,length,across} of railwayLamps){
    const at=(s:number,d:number):XY=>[jMiddle+d/planScale,157-s/planScale]
    shining.lamps.push(across?[at(s,d-length/2),at(s,d+length/2)]:[at(s-length/2,d),at(s+length/2,d)])
  }
  for(const {front} of shopRoomsOf(privateQFit))front.slice(1).forEach((b,i)=>shining.windows.push([front[i],b]))
  const disposeFinish=coreFinish(group,mirror.polish,list,faces,quality,columns,lights)
  const railway=openJ?createRailwayHallJ(asemaJRailSocket,quality,mirror):undefined
  const jFrame=railway?railwayHallFrame(asemaJRailSocket):undefined
  if(railway)group.add(railway.group)
  const analytical=(start:Point,x:number,z:number)=>{
    for(const {local,run,rise,place} of doors){
      const [u,,d]=local([x,start[1],z])
      if(u<-.035||u>run+.025||Math.abs(d-escalatorSide)>.51)continue
      const h=place.lower[1]+escalatorHeight(Math.min(run,Math.max(0,u)),run,rise)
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
          // The floors of the galleries and of the landing above the compass meet the room here.
          if(Math.abs(u-edgeWest)<2.6&&d>galleryA.north[1]+1&&d<(south?galleryB.south:compassMouth.south)[1]-1&&Math.abs(a[1]-balcony)<.2)return balcony
          const y=northBalconySeam(x,z,asemaNorthBalconySocket,false)??(south?northBalconySeam(x,z,southSocket,false):undefined)
          if(y!==undefined&&Math.abs(a[1]-y)<.20)return y
        }
        if(jFrame){
          const [s,h,d]=jFrame.local([x,a[1],z])
          if(s>=0&&s<=.24&&Math.abs(h)<.17&&Math.abs(d)<railwayLobby.mouth)return asemaJRailSocket.point[1]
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
    contains:(p:Point)=>!!south?.contains(p)||!!cityP?.contains(p)||!!r?.contains(p)||!!link?.contains(p)||contains(room,doors,p)||railway?.contains(p)===true||q?.contains(p)===true,
    update(clock:number){cityP?.update(clock);link?.update(clock);pavilions.forEach(p=>p.update(clock));railway?.update(clock);group.updateMatrixWorld(true)},
    dispose(){disposeSigns();disposePictures();south?.dispose();cityP?.dispose();r?.dispose();link?.dispose();pavilions.forEach(p=>p.dispose());railway?.dispose();q?.dispose();disposeGeo();disposeGlass();disposeGlassAbove();disposeShops();disposeShopsAbove();disposePosters();disposeFinish?.();finishes.forEach(f=>f());mirror.dispose();group.removeFromParent();group.clear()}}
}
