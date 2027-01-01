import {snowIn,type Year} from '../render/year.js'
import {galeAt,type Storm} from '../core/storm.js'
import {movers} from '../life/winter/movers.js'
import type {Markets} from './market.js'
import {saloonLoad} from '../vehicles/saloon/glass.js'
import {passengerLoad} from '../vehicles/saloon/layout.js'
import type {Node} from 'three/webgpu'
import {materialOpacity,max,smoothstep} from 'three/tsl'
import {shareShaders} from '../render/gpu/forget.js'
import {initialLevel} from '../render/levels.js'
import {lampLit,streetLight} from '../render/lamplight.js'
import {plainPiece} from '../render/packed.js'
import {contactShade,glowHead,lampHead,painted} from '../render/dress.js'
import {rimed} from '../render/rime.js'
import type {Midnight} from '../core/midnight.js'
import type {Session} from '../travel/session.js'
import type {Routes} from '../core/route.js'
import type {Ground,Tile} from '../town/ground/spatial.js'
import type {Shine} from '../render/optics/lamp-places.js'
import type {Lamp} from '../render/optics/lamps.js'
import type {StreetPerson,StreetVehicle} from '../life/people/index.js'

type Point=Pick<T.Vector3,'x'|'y'|'z'>
type WalkingTram=NonNullable<Parameters<ReturnType<typeof createWalkers>['update']>[0]['trams']>[number]
type RoadUser=ReturnType<ReturnType<typeof createTraffic>['update']>[number]
type StreetGame=Pick<Session,'clock'|'traffic'|'others'|'controlled'|'displaced'|'mode'|'work'|'train'|'car'|'unit'|'table'|'key'|'stock'|'number'|'walker'|'view'|'walking'|'pace'> &
  {boardingSeats?:Session['boardingSeats'];seat?:number;rider?:Session['rider'];hire?:Session['hire'];bicycle?:Session['bicycle'];lastBellTime?:number;showAvatar?:boolean;fined?:boolean;bystanders?:Session['bystanders'];solids?:Session['solids'];aside?:Session['aside']}
import type {AtPlatform} from '../vehicles/long-distance/spec.js'
interface StreetTime {night:number;mains?:(x:number,z:number)=>number;date?:Date;storm?:Storm;/** Only while rockets fly over the town. */midnight?:Midnight;wet?:number;weather?:string;season?:string;year?:Year;far?:readonly AtPlatform[]}
import {createItavayla} from '../town/places/itavayla/index.js'
import {kaarlenkatu} from '../town/places/kaarlenkatu/index.js'
import {leonkatu,parkedBike} from '../town/places/leonkatu/index.js'
import * as T from 'three'
import {Batch,footprint,group,xyz,paint,linePose,type LinePose,type Point as Vertex} from '../render/mesh.js'
import type {Hold} from '../render/hold.js'
import {hangingLamp,hangingLamps,hangingLight,hangingLights} from '../town/streets/hanging-lamps.js'
import {createSwinging,type Hung} from '../town/streets/swing.js'
import {needsWipers} from '../core/rounds.js'
import {carRain,falling,muddy,roofSnow,wiperClock} from '../vehicles/cars/paintwork.js'
import {parkedCars} from '../town/streets/parked.js'
import {createLamps} from '../town/streets/signals/lamps.js'
import {lampTint} from '../town/streets/lamp-colour.js'
import {Lights,shown,type Tram as LitTram} from '../life/traffic/lights.js'
import {drawSign,drawSignals} from '../town/streets/signals/posts.js'
import {crosswalks} from '../town/streets/crosswalks/index.js'
import {fenceSteps} from '../town/streets/fences/index.js'
import {roads} from '../town/streets/roads/index.js'
import {kerbstones} from '../town/streets/roads/stone.js'
import {markSetts,roadPaint} from '../town/streets/paint.js'
import {WireRibbons} from '../town/track/wires/index.js'
import {drawYards,seasonalYards} from '../town/yards/draw.js'
import {railSteps} from '../town/track/points/index.js'
import {complete,type Work} from '../core/works.js'
import {localSurface} from '../town/ground/spatial.js'
import {drainMouth} from '../town/ground/lie.js'
import type {createTraffic,Foreign} from '../life/traffic/index.js'
import {clearsSnow} from '../life/winter/plough.js'
import {besideOf,createFade} from '../life/walkers/fade.js'
import {createWalkers,createWalkersSteps} from '../life/walkers/index.js'
import {createWindows} from '../life/walkers/windows.js'
import {playerId} from '../town/ground/solids.js'
import {createLife} from '../life/people/index.js'
import {createAttention,type Scene as Goings} from '../life/people/attention.js'
import {playerPose} from '../life/people/steps.js'
import {createYourself} from './yourself.js'
import type {Gait} from '../core/gait.js'
import {Glide} from '../life/people/glide.js'
import {wildlifeSteps,type Wildlife,type WildlifeThreat} from '../life/wildlife/index.js'
import type {Line} from '../life/wildlife/tracks.js'
import type {Streets} from '../life/traffic/flow/streets.js'
import {shopNear} from '../town/buildings/shopfronts/spots.js'
import {createFleet} from '../life/traffic/flow/fleet.js'
import {underfoot} from '../life/traffic/flow/underfoot.js'
import {createVaihto} from '../life/tripla/index.js'
import {unitId,unitsOf} from '../vehicles/commuter/coupling.js'
import {createWaiting} from '../stations/rail/waiting.js'
import {createTrainWheels} from '../life/walkers/train-wheels.js'
const rural=0x5c6564,dark=0x25363b,steel=0x778383,wood=[0xac7348,0xc58b57,0xb3794b,0xad7040,0xbe8855],trim=0x152022
/** What is quite black is a hole, and gives back no sky. */
const pore=initialLevel.compact?lampLit():lampLit({},({directSpecular,indirectSpecular})=>{
  const solid=smoothstep(0,.0008,max(painted.r,painted.g,painted.b))
  directSpecular.mulAssign(solid)
  indirectSpecular.mulAssign(solid)
}),contact=contactShade()
if(!initialLevel.compact)Object.assign(pore,{colorNode:rimed(painted,.8),vertexColors:false})
let markings:ReturnType<typeof roadPaint>|undefined
const lamp=lampHead(0xffdd9d)
/** The lamps over the streets around the eye. */
export const swingingLamps=()=>createSwinging(hangingLamp,pore,lamp)

function seat(p:LinePose,m:Batch){
  for(const z of [-.691,.691]){
    m.axis(p,.057,.037,z,.418,.074,.095,dark)
    for(const x of [-.094,.208])m.beam(xyz(p,x,.053,z),xyz(p,.057,.372,z),.063,.062,dark)
    m.axis(p,.047,.374,z,.543,.039,.08,trim)
    m.beam(xyz(p,-.194,.337,z),xyz(p,-.264,.81,z),.045,.055,dark)
    m.beam(xyz(p,-.204,.591,z),xyz(p,.19,.59,z),.052,.043,steel)
    m.beam(xyz(p,.19,.591,z),xyz(p,.21,.376,z),.039,.042,dark)
  }
  for(let i=0;i<5;i++){
    const x=-.17+i*.102,y=.426+.002*(i-1)**2
    m.axis(p,x,y,0,.088,.055,1.844,wood[i])
    for(const z of [-.691,.691])m.post(xyz(p,x,y+.027,z),.009,.004,steel,.008,5)
  }
  for(let i=0;i<3;i++)m.axis(p,-.184-i*.019,.563+i*.116,0,.061,.101,1.844,wood[4-i])
}
function rack(p:LinePose,m:Batch){
  // Steel tube, bent round at the shoulders. `turn` is the way the tube goes, from straight up to straight down.
  const bends:readonly (readonly [x:number,y:number,turn:number])[]=[[-.31,-.07,0],[-.31,.55,0],[-.272,.672,.25],[-.16,.74,.5],
    [.16,.74,.5],[.272,.672,.75],[.31,.55,1],[.31,-.07,1]]
  for(const z of [-.8,0,.8]){
    const rings=bends.map(([x,y,turn])=>Array.from({length:6},(_,k)=>{
      const out=.025*Math.cos(k*Math.PI/3),d=.025*Math.sin(k*Math.PI/3)
      return xyz(p,x-out*Math.cos(turn*Math.PI),y+out*Math.sin(turn*Math.PI),z+d)
    }))
    for(let i=1;i<rings.length;i++)for(let k=0;k<6;k++){
      const n=(k+1)%6
      m.quad(rings[i-1][n],rings[i][n],rings[i][k],rings[i-1][k],0x8c9698)
    }
  }
}

function cap(p:LinePose,m:Batch,y:number,r:number,rise:number,n:number,color:number){
  const rim=(i:number):Vertex=>[p.x+r*Math.cos(i*2*Math.PI/n),p.y+y,p.z+r*Math.sin(i*2*Math.PI/n)]
  const centre=xyz(p,0,y+rise)
  for(let i=0;i<n;i+=2)m.quad(centre,rim(i+2),rim(i+1),rim(i),color)
}

function bin(p:LinePose,m:Batch){
  const high=initialLevel.detail===2,n=high?16:12
  m.post(xyz(p,0,-.08),.126,.31,trim)
  m.post(xyz(p,0,.15),.194,.61,0x203330,.207,12)
  for(let i=0;i<n;i++){
    const edge=(a:number,h:number,r:number)=>xyz(p,r*Math.cos(a),h,r*Math.sin(a))
    const a=i*2*Math.PI/n,b=a+.82*2*Math.PI/n
    m.quad(edge(a,.169,.205),edge(b,.169,.205),edge(b,.751,.222),edge(a,.751,.222),0x46665d)
  }
  m.post(xyz(p,0,.134),.208,.037,0x38504c,.208,n)
  if(high){
    // Roll the rim back into the dark liner. The opening is visible
    // both from the pavement and through a tram's side window.
    m.post(xyz(p,0,.749),.225,.032,0x445850,.225,16)
    m.post(xyz(p,0,.781),.225,.016,0x93a299,.217,16)
    m.post(xyz(p,0,.797),.217,.002,0x6a8077,.172,16)
    m.post(xyz(p,0,.799),.172,-.153,0x16201f,.158,16)
    m.post(xyz(p,0,.646),.158,-.03,trim,0,16)
    for(const x of [-.187,.187])m.axis(p,x,.852,0,.041,.148,.062,steel)
    m.post(xyz(p,0,.913),0,.009,trim,.233,16)
    m.post(xyz(p,0,.922),.233,.019,0x5b7469,.233,16)
    m.post(xyz(p,0,.941),.233,.043,0x314b48,.133,16)
    m.post(xyz(p,0,.984),.133,.015,0x486558,0,16)
  }else{
    m.post(xyz(p,0,.749),.225,.046,0xaab7ac,.177,n)
    cap(p,m,.795,.177,-.16,n,trim)
    for(const x of [-.187,.187])m.post(xyz(p,x,.759),.031,.163,steel,.031,4)
    cap(p,m,.921,.233,0,n,trim)
    m.post(xyz(p,0,.921),.233,.024,0x809589,.233,n)
    cap(p,m,.945,.233,.054,n,0x314b48)
  }
}
function cabinet(p:LinePose,m:Batch){
  m.axis(p,0,.065,0,.38,.27,.8,0x535857)
  m.axis(p,0,.62,0,.36,1,.84,0x788079)
  m.axis(p,0,1.14,0,.4,.06,.88,0x59645f)
  for(const side of [-1,1]){
    for(const door of [-1,1]){
      m.axis(p,.185*side,.62,.205*door,.018,.93,.394,0x92998d)
      m.axis(p,.2*side,.69,.048*door,.018,.074,.026,0x383c39)
      for(let i=0;i<3;i++)m.axis(p,.196*side,.24+.034*i,.205*door,.01,.014,.254,0x555d56)
    }
    m.axis(p,.198*side,.92,.208,.012,.08,.113,0xe2c05b)
    // Stickers, and what is left of older ones.
    const n=Math.abs(Math.round(p.x*17+p.z*29+side*5))
    for(let i=0;i<n%5;i++){
      const y=.72+(n*7+i*31)%37*.011,z=-.34+(n*3+i*47)%67*.0102,w=.055+(n+i*13)%5*.012,h=.05+(n+i*7)%4*.017,tilt=((n+i*11)%9-4)*.02,out=.198*side+side*.003*(i+1)
      m.quad(xyz(p,out,y-h,z-w+tilt),xyz(p,out,y-h,z+w+tilt),xyz(p,out,y+h,z+w-tilt),xyz(p,out,y+h,z-w-tilt),[0xd8d4c8,0x24282b,0xb8412f,0xd9b53a,0x3d6d86,0x6d9a5a,0xc9c4b6][(n+i*5)%7])
    }
  }
}

/** A drain with its mouth in the kerbstone: water runs along the kerb and falls in there. Its iron lid lies on the pavement behind, closed, with
 * a rim, rows of studs and two holes to lift it by. */
function mouthed({x,z,wx,wz,off}:NonNullable<ReturnType<typeof drainMouth>>,m:Batch,tile:Tile){
  const iron=0x313433,worn=0x3f4240,dark=0,half=.27,lid=Math.max(off,.2+half*.8)
  const at=(back:number,along:number,h:number):Vertex=>{
    const u=x+wx*back-wz*along,v=z+wz*back+wx*along
    return [u,localSurface(tile,u,v).y+h,v]
  }
  const strip=(back:number,along:number,b:number,a:number,h:number,color:number)=>
    m.quad(at(back-b,along-a,h),at(back-b,along+a,h),at(back+b,along+a,h),at(back+b,along-a,h),color)
  // The mouth in the front of the stone, below an iron lip.
  strip(.028,0,.03,.25,.017,dark)
  strip(.072,0,.014,.29,.02,worn)
  for(const e of [-1,1])strip(.036,e*.27,.038,.02,.02,iron)
  strip(lid,0,half,.3,.014,iron)
  for(const e of [-1,1]){
    strip(lid,e*.285,half,.012,.019,worn)
    strip(lid+e*(half-.012),0,.012,.297,.019,worn)
    strip(lid,e*.2,.022,.022,.021,dark)
  }
  for(let i=-2;i<=2;i++)for(let k=-3;k<=3;k++)if(i||Math.abs(k)!==3&&Math.abs(k)!==2)strip(lid+i*.09+(k%2?.02:-.02),k*.072,.018,.018,.018,worn)
}

/** Seat each edge on the pavement, including the slots on the high side of a cambered road. */
function drain(p:LinePose,m:Batch,tile:Tile,gully:boolean){
  const at=(x:number,z:number,h=.014):Vertex=>{
    const [u,,v]=xyz(p,x,0,z)
    return [u,localSurface(tile,u,v).y+h,v]
  }
  const iron=0x4f524f,dark=0x282e2e
  const strip=(x:number,z:number,w:number,d:number,h:number,color:number)=>
    m.quad(at(x-w,z-d,h),at(x+w,z-d,h),at(x+w,z+d,h),at(x-w,z+d,h),color)
  const mouth=gully&&!initialLevel.compact?drainMouth(tile,p.x,p.z):undefined
  if(mouth){
    mouthed(mouth,m,tile)
    return
  }
  if(gully){
    strip(0,0,.19,.34,.014,iron)
    for(let i=-4;i<=4;i++)strip(0,i*.063,.144,.017,.019,dark)
    strip(0,0,.012,.305,.022,iron)
    return
  }
  const point=(r:number,i:number)=>at(r*Math.sin(Math.PI*i/8),r*Math.cos(Math.PI*i/8))
  for(let i=0;i<16;i++){
    m.quad(point(.35,i),point(.298,i),point(.298,i+1),point(.35,i+1),dark)
    if(i%2===0)m.quad(at(0,0),point(.298,i+2),point(.298,i+1),point(.298,i),iron)
  }
  for(let i=-3;i<=3;i++){
    const length=Math.sqrt(.26**2-(i*.064)**2)
    for(const side of [-1,1])strip(i*.064,side*(length+.021)/2,.016,(length-.021)/2,.02,dark)
  }
}

function bollard(p:LinePose,m:Batch){
  m.post(xyz(p,0,-.08),.089,.797,dark,.073)
  m.post(xyz(p,0,.717),.073,.148,0xe9e6dc)
  cap(p,m,.865,.073,.055,8,steel)
}
function light(p:LinePose,m:Batch,l:Batch,classic:boolean,size=1){
  const h=classic?5.06:7.91*size
  m.post(xyz(p,0,-.18),.098,h+.19,classic?dark:rural,.046,8)
  m.post(xyz(p,0,-.09),.13,.53,dark,.124,8)
  m.post(xyz(p,0,.43),.128,.07,steel)
  if(classic){
    m.post(xyz(p,0,h-.097),.115,.194,dark,.297,10)
    l.post(xyz(p,0,h+.09),.276,.282,0xfffaea,.192,10)
    m.post(xyz(p,0,h+.369),.328,.173,0x263839,.024,10)
  }else{
    m.beam(xyz(p,0,h-.133),xyz(p,.84,h+.078),.08,.087,rural)
    m.axis(p,1.035,h+.075,0,.739,.146,.323,0x535f5d)
    l.axis(p,1.035,h+.002,0,.534,.03,.254,0xe6e1d5)
  }
}
const stripeGrounds=new Set([7,8,11,13,18,19,22,24,25])
function stripes(p:LinePose,m:Batch,size:number,tile:Tile){
  const gap=.94,n=Math.round(size/gap)
  // Paint discrete strips in the carriageway, subdivided to lie on the grade.
  const at=(d:number,k:number):Vertex|null=>{
    const a=xyz(p,d,0,k)
    const s=localSurface(tile,a[0],a[2])
    if(!stripeGrounds.has(s.id)||Math.abs(s.y-p.y)>.32)return null
    return [a[0],s.y+.025,a[2]]
  }
  for(let i=0;i<n;++i){
    const l=(i-n*.5)*gap+.167,r=l+.46
    for(let k=-1.52;k<1.516;k+=.76){
      const [a,b,c,d]=[at(l,k),at(r,k),at(r,k+.76),at(l,k+.76)]
      if(!a||!b||!c||!d)continue
      const lo=Math.min(a[1],b[1],c[1],d[1]),hi=Math.max(a[1],b[1],c[1],d[1])
      if(hi-lo<.14)m.quad(a,b,c,d,0xe2dfd1)
    }
  }
}

function hasCrosswalks(tile:Tile):tile is Tile & {crosswalks:unknown}{return !!tile.crosswalks}

// The lamp register marks path lights with a 5 m post (PARK_SIZE).
/** The sodium lamp of a path. With the warm tint that all lamps get its green is half of the red, a dull yellow. With less of it grass and leaves glowed like embers. */
const OLD=[1,.62,.24] as const
const isClassic=(size:number)=>size===.62
const poleLight=(p:LinePose,size:number):Lamp=>isClassic(size)?[p.x,p.y+5.04,p.z,9.7,53,...OLD]:
  [...xyz(p,1.035,7.89*size),15*size,123*size*size,...lampTint(p.x,p.z)]
const lobby=(x:number,z:number)=>x>81.5&&x<94.5&&z> -165&&z< -150
/** The street lamps of a tile, without anything to draw. They light the street far beyond where posts are drawn. */
export const streetLights=(tile:Tile):Lamp[]=>[...tile.props.flatMap(([type,x,y,z,yaw,size])=>
  type==='light'&&!lobby(x,z)?[poleLight(linePose(x,y,z,yaw),size)]:[]),...hangingLights(tile.lamps)]
/** The same for a lamp in `lamps.rc`. */
export const shine:Shine=(mount,size,x,y,z,yaw)=>mount!=='post'?hangingLight(mount,x,y,z):lobby(x,z)?undefined:poleLight(linePose(x,y,z,yaw),size)

export const streetScene=(tile:Tile,level:number)=>complete(streetSteps(tile,level))
/** The same in steps. */
export function* streetSteps(tile:Tile,level:number):Work<T.Group|null>{
  const stripe=markings??=roadPaint()
  const props=new Batch(),lanterns=new Batch(),paint=new Batch()
  if(level>1){
    // Distant tiles keep only motorway edge lines and noise walls.
    if(!tile.streets&&!tile.barriers)return null
    roads(tile,level,paint,props)
    if(!paint.i.length&&!props.i.length)return null
    const far=group('street '+tile.key)
    props.add(far,pore,'street furniture')
    markSetts(paint,tile)
    paint.add(far,stripe,'road markings')
    return far
  }
  const root=group('street '+tile.key)
  const shade=new Batch()
  const lamps:Lamp[]=root.userData.lamps=[]
  const junctions=yield* railSteps({rails:tile.rails},level)
  if(junctions)root.add(junctions)
  for(const [type,x,y,z,yaw,size,id] of tile.props){
    if(lobby(x,z))continue // Vuorikatu lobby and stairs
    const p=linePose(x,y,z,yaw)
    if(type==='light'){
      light(p,props,lanterns,isClassic(size),size)
      lamps.push(poleLight(p,size))
      if(level===0)footprint(shade,new T.Matrix4().makeTranslation(x,y,z),.88,.88,.18)
    }
    else if(type==='zebra'&&!tile.crosswalks)stripes(p,paint,size,tile)
    else if(level===0){
      if(type==='seat')seat(p,props)
      if(type==='rack'){
        rack(p,props)
        parkedBike(p,props,id)
      }
      if(type==='bin')bin(p,props)
      if(type==='cabinet')cabinet(p,props)
      if(type==='cover'||type==='gully')drain(p,props,tile,type==='gully')
      if(type==='bollard')bollard(p,props)
    }
  }
  yield* drawYards(tile,level,props,paint,shade)
  for(const row of tile.roadside?.signals??[])drawSignals(row,props,level)
  for(const sign of tile.roadside?.signs??[])drawSign(sign,props,level)
  yield
  if(level===0&&tile.props.some(p=>p[0]==='parked_car')){
    // Traffic may arrive after the street. Rebuild the shared contact shade
    // only when the set of occupied bays changes, keeping the lamp footprints.
    const lamps={p:shade.p.slice(),c:shade.c.slice(),i:shade.i.slice()}
    const missing=()=>[...new Set([...tile.emptyBays??[],...tile.liveBays??[]])].sort().join()
    let empty=tile.emptyBays,live=tile.liveBays,without=missing(),parked=parkedCars(tile,shade),shadow=shade.add(root,contact,'contact shade')
    function install(){
      if(parked){
        parked.userData.dispose=parked.dispose
        root.add(parked)
      }
      root.userData.parked=parked?.standing
    }
    install()
    root.userData.parking=true
    root.userData.approach=(...args:Parameters<NonNullable<typeof parked>['approach']>)=>{
      const changed=empty!==tile.emptyBays||live!==tile.liveBays,now=changed?missing():without
      empty=tile.emptyBays;live=tile.liveBays
      if(now!==without){
        without=now
        parked?.removeFromParent();parked?.dispose()
        shadow?.removeFromParent();shadow?.userData.dispose()
        shade.p=lamps.p.slice();shade.c=lamps.c.slice();shade.i=lamps.i.slice()
        parked=parkedCars(tile,shade)
        shadow=shade.add(root,contact,'contact shade')
        install()
      }
      parked?.approach(...args)
    }
  }else shade.add(root,contact,'contact shade')
  yield
  const spans=!initialLevel.compact&&tile.lamps?new WireRibbons():undefined
  // Close by they swing in the wind, and one draw has them all.
  const hung:Hung[]|undefined=initialLevel.detail===2&&level===0&&tile.lamps?[]:undefined
  hangingLamps(tile.lamps,level,props,lanterns,lamps,spans,hung)
  root.userData.hung=hung
  const cables=spans?.finish('lamp wires')
  if(cables)root.add(cables)
  leonkatu(tile,level,root,props,paint)
  if(hasCrosswalks(tile))crosswalks(tile,level,paint)
  yield
  roads(tile,level,paint,props)
  const stones=initialLevel.passes===3?kerbstones(tile):undefined
  if(stones)root.add(stones)
  kaarlenkatu(tile,level,props)
  if(!level&&!initialLevel.compact)seasonalYards(tile,root,pore)
  yield
  const fenced=yield* fenceSteps(tile,level,props)
  if(fenced)root.add(fenced)
  markSetts(paint,tile)
  for(const steps of [props.meshing(pore,'street furniture',level===0),lanterns.meshing(lamp,'lamp heads'),paint.meshing(stripe,'crosswalks')]){
    yield
    const mesh=yield* steps
    if(mesh)root.add(mesh.material===lamp?plainPiece(mesh):mesh)
  }
  return root
}

type Street=T.Object3D|null|undefined

// A tile can share paint with other streets and even moving cars. Keep the
// shader nodes and maps, but give this pass its own blend state and lifetime.
// Material.clone() drops the nodes added by dress() to plain Three materials.
const fadedOpacity=new WeakMap<Node<'float'>,Node<'float'>>()
function overlay(base:T.Material){
  const copy=new T.Material(),id=copy.uuid
  Object.assign(copy,base,{uuid:id,transparent:true,forceSinglePass:true,blendColor:new T.Color()})
  Reflect.deleteProperty(copy,'_listeners')
  Object.setPrototypeOf(copy,Object.getPrototypeOf(base))
  if(base.transparent){
    // Contact shadows have their own opacity node instead of materialOpacity.
    const {opacityNode}=base as {opacityNode?:Node<'float'>}
    if(opacityNode){
      let faded=fadedOpacity.get(opacityNode)
      if(!faded)fadedOpacity.set(opacityNode,faded=materialOpacity.mul(opacityNode))
      Object.assign(copy,{opacityNode:faded})
    }
  }else{
    // Apply coverage after cutouts and lighting, leaving alpha tests intact.
    // Three includes enumerable numbers in the shader key as zero or nonzero.
    // Blend alpha is a draw-time constant. The first and last frame use the same shader.
    Object.defineProperty(copy,'blendAlpha',{enumerable:false})
    copy.blending=T.CustomBlending
    copy.blendSrc=T.ConstantColorFactor
    copy.blendDst=T.OneMinusConstantColorFactor
  }
  shareShaders(copy,base)
  return copy
}

// Keep the simpler street solid. Only the extra detail fades, in either
// direction, so coincident surfaces never expose sky or bare ground.
function detail(group:Street){
  const paints=new Map<T.Material,T.Material>(),originals=new Map<T.Mesh,T.Material|T.Material[]>()
  function paint(base:T.Material){
    let copy=paints.get(base)
    if(!copy)paints.set(base,copy=overlay(base))
    return copy
  }
  group?.traverse(o=>{
    if(!(o instanceof T.Mesh))return
    originals.set(o,o.material)
    o.material=Array.isArray(o.material)?o.material.map(paint):paint(o.material)
  })
  return {
    show(share:number){
      for(const [base,copy] of paints){
        if(base.transparent)copy.opacity=base.opacity*share
        else{copy.blendColor.setScalar(share);copy.blendAlpha=share}
      }
    },
    restore(){
      for(const [mesh,material] of originals)mesh.material=material
      for(const copy of paints.values())copy.dispose()
    },
  }
}

interface StreetChange {
  start:number
  old:Street
  entering:boolean
  waiting?:()=>boolean
  layer?:ReturnType<typeof detail>
  reveal:()=>void
}

/** A fade draws the finer street in shaders of its own. A phone builds each of those with a pause, up to two seconds for the stone
 * houses, so there one form takes the place of the other at once when it can be drawn. */
export class StreetChanges{
  private readonly changes=new Map<string,StreetChange>()
  constructor(private readonly release:(group:Street)=>void,private readonly fades=true){}
  get active(){return this.changes.size>0}
  replace(key:string,old:Street,next:Street,entering:boolean,ready?:(parts:T.Object3D[])=>boolean){
    const visible=next?.visible
    const reveal=()=>{if(next&&visible)next.visible=true}
    const pair:StreetChange={start:performance.now(),old,entering,reveal}
    // Prepare the final paint first. Otherwise a phone can lose the signs
    // again when the last blended frame gives way to the opaque street.
    const rich=entering?next:old
    const prepared=()=>{
      if(!pair.layer){
        if(next&&ready&&!ready([next])){next.visible=false;return false}
        reveal()
        if(!this.fades)return true
        pair.layer=detail(rich)
        pair.layer.show(entering?0:1)
      }
      return !rich||!ready||ready([rich])
    }
    if(!prepared())pair.waiting=prepared
    this.changes.set(key,pair)
    if(!this.fades&&!pair.waiting)this.finish(key)
  }
  finish(key:string){
    const pair=this.changes.get(key)
    if(!pair)return
    pair.reveal()
    pair.layer?.restore()
    this.release(pair.old)
    this.changes.delete(key)
  }
  update(now:number){
    for(const [key,pair] of this.changes){
      // A phone can still be uploading signs. Give them a full fade once ready.
      if(pair.waiting){
        if(!pair.waiting())continue
        pair.waiting=undefined
        pair.start=now
      }
      if(!this.fades){this.finish(key);continue}
      const {start,entering,layer}=pair
      // About eight pictures even at 15 Hz. A stopped tram still finishes the change.
      const t=Math.max(0,(now-start)/550)
      if(t>=1)this.finish(key)
      else{
        const share=t*t*(3-2*t)
        layer?.show(entering?share:1-share)
      }
    }
  }
}

/** The tracks that animals keep off. */
export const wildlifeLines=(rata:{tracks:readonly Line[]}|null|undefined,routes:Routes,metro:readonly Line[])=>
  [...Object.values(routes).map(r=>r.points),...rata?.tracks??[],...metro]

export class Neighbours{
  readonly routes:Routes
  traffic?:Streets|null
  walkers:ReturnType<typeof createWalkers>
  private readonly fade=createFade<StreetPerson&{d:number}>()
  readonly vaihto:ReturnType<typeof createVaihto>
  readonly waiting:ReturnType<typeof createWaiting>
  readonly wheels:ReturnType<typeof createTrainWheels>
  readonly life:ReturnType<typeof createLife>
  /** Whoever plays, on the steps that draw a shadow for each body. */
  readonly yourself?:ReturnType<typeof createYourself>
  /** Whether the picture is seen with their own eyes. */
  ownEyes=false
  stories?:import('../life/stories.js').Stories
  lastGeese?:Point
  lastFamily?:Point
  private readonly movers:ReturnType<typeof movers>
  lastMovers?:Point
  lastSofa?:Point
  readonly wildlife:Wildlife
  readonly group:T.Group
  readonly motorway:ReturnType<typeof createItavayla>
  people:(StreetPerson&{d:number})[]=[]
  cars:(StreetVehicle&{d:number})[]=[]
  /** Everybody on the roads, with round bodies for the nearest. */
  readonly fleet:ReturnType<typeof createFleet>
  declare roadUsers?:RoadUser[]
  detail=1
  mobile=false
  /** Receives the people who stand in the player's tram. */
  board:(people:readonly StreetPerson[])=>void=()=>{}
  /** What the winter adds to the street: a badly parked car and its owner. */
  extra:{cars:StreetVehicle[];people:StreetPerson[];boxes:Foreign[]}={cars:[],people:[],boxes:[]}
  /** The cast of a street scene. */
  guests:readonly StreetPerson[]=[]
  /** Named shops by building, for people who look into their windows, and the metro entrances to keep free. */
  shops?:{fronts:unknown;entrances:readonly {x:number;z:number}[]}
  /** Stalls on the squares, with their sellers and the places in front of them. */
  market?:Pick<Markets,'spots'|'sellers'>
  freeWindow?:(spot:{x:number;y:number;z:number})=>boolean
  /** While time runs for the camera alone: the share of all who are too fast to be seen, and the seconds that the others are ahead of where they are. */
  blur?:{gone:number;seconds:number}
  private readonly stays=({id}:{id:number})=>Math.abs(Math.sin(id*12.9898)*43758.5453)%1>=(this.blur?.gone??0)
  private windows?:ReturnType<typeof createWindows>
  private glide=new Glide()
  private readonly attend=createAttention()
  private bell:Goings['bell']
  private rang:number|undefined
  private previous=NaN
  private stepTick=0
  private lastClock=NaN
  private threats:WildlifeThreat[]=[]
  /** What the traffic signals show, which is what everybody here does. */
  readonly lights=new Lights()
  private readonly lamps=createLamps()
  /** Their lenses, which stand at the kerb and move with nobody. */
  get lenses(){return this.lamps.mesh}
  /** The signals that are lit now, as lamps. */
  get signalled(){return this.lamps.glows}

  /** How often a drawn shoe of this person has come down, once the crowd tells. Nothing before they are drawn. */
  footfalls(id:number){return this.life.footfalls(id)}
  feet(id:number){return this.life.feet(id)}

  // Standalone stock inspection supplies only paths and still gets stop groups.
  constructor(private city:{ground:Ground;active?:ReadonlyMap<string,{tile:Tile;level:number}>;rata?:{tracks:readonly Line[];approach?(x:number,z:number,y:number):void}|null;hold?:Pick<Hold,'able'>},routes:Routes,paths:Parameters<typeof createWalkers>[3],
    traffic?:Streets|null,walkers:Parameters<typeof createWalkers>[0]={version:1,loops:[]},
    metro:readonly Line[]=[],wildlife:Wildlife=complete(wildlifeSteps(city.ground,wildlifeLines(city.rata,routes,metro)))){
    this.routes=routes
    this.traffic=traffic
    if(traffic)this.join(traffic)
    this.walkers=createWalkers(walkers,city.ground,routes,paths)
    this.vaihto=createVaihto(paths,city.ground)
    const surface=(x:number,z:number,y:number)=>city.ground.surface(x,z,y)
    this.wheels=createTrainWheels(paths,surface)
    this.waiting=createWaiting(paths,surface,this.wheels.roomAt,routes)
    this.life=createLife(this.glide,streetLight())
    this.life.setShadows(true)
    this.wildlife=wildlife
    this.group=this.life.group
    if(!initialLevel.compact)this.yourself=createYourself(this.group)
    this.movers=movers(paths.platforms,routes,city.ground)
    this.fleet=createFleet(this.glide,parts=>this.city.hold?.able(parts)??true,initialLevel.compact?undefined:underfoot(city.ground.tiles,routes))
    this.group.add(this.fleet.group,this.lamps.mesh)
    this.group.add(this.wildlife.group)
    this.motorway=createItavayla(city.ground.junatie)
    if(this.motorway)this.group.add(this.motorway.group)
  }
  private join(traffic:Streets){traffic.kerb.shop=(tile,x,z,reach)=>shopNear(this.shops?.fronts,tile,x,z,reach)}
  installTraffic(traffic:Streets){
    this.traffic=traffic
    this.join(traffic)
    this.windows=undefined
    this.lastClock=NaN
    return traffic
  }
  *installWalkersSteps(ground:Ground,paths:Parameters<typeof createWalkers>[3],walkers:Parameters<typeof createWalkers>[0]):Work{
    this.walkers=yield* createWalkersSteps(walkers,ground,this.routes,paths)
    this.windows=undefined
    this.lastClock=NaN
  }
  update(game:StreetGame,ctx:StreetTime,eye:T.Camera,fwd:Point,gait?:Gait){
    glowHead(lamp,ctx.night*2.7)
    const focus=eye.position,clock=game.clock
    saloonLoad.value=passengerLoad(clock)
    this.motorway?.update(clock,ctx.night,focus)
    // On Light mode or mobile (outside third-person walk), update pedestrians
    // and cars in every second frame. The frame between moves what is drawn.
    const paceLife=(this.detail===0||(this.mobile&&this.detail<=1))&&!(game.mode==='walk'&&(game.bicycle||(game.showAvatar??game.view==='follow')))
    const tick=this.stepTick++
    if(paceLife&&(tick&1)===1&&Number.isFinite(this.lastClock)){
      this.life.step()
      this.fleet.step()
      return
    }
    const elapsed=clock-(Number.isFinite(this.lastClock)?this.lastClock:this.previous)
    this.previous=this.lastClock=clock
    this.glide.begin(elapsed,paceLife&&(tick&1)===0)
    const trams:WalkingTram[]=[]
    if(game.boardingSeats?.size)game.boardingSeats.clear()
    const corridors:({uid:string;key:string;s:number;flip?:boolean;speed:number;doors?:number;units?:number;stock?:WalkingTram['stock']} & ReturnType<Routes[string]['pose']>)[]=[]
    for(let i=0;i<game.traffic.length;i++){
      const t=game.traffic[i]
      if(t.uid===game.controlled||t.uid===game.displaced)continue
      const route=this.routes[t.key]
      if(route.beyond(t.s,focus.x,focus.z,340))continue
      const pose=route.pose(t.s)
      const dx=pose.x-focus.x,dz=pose.z-focus.z
      if(dx*dx+dz*dz<340*340)corridors.push({...pose,uid:t.uid,key:t.key,s:t.s,flip:t.flip,speed:t.speed,doors:t.doors,units:unitsOf(t),stock:t.stock})
    }
    for(const t of game.others)trams.push(t.unit?{...t,uid:unitId(t.uid,t.unit)}:t)
    if(game.mode!=='walk'){
      const {speed,doors,doorSide,flip,open}=game.train,{car}=game
      const until='until' in game.train?game.train.until:undefined
      const saloon=initialLevel.deep&&game.stock==='x54'&&!this.mobile&&game.boardingSeats?
        {selected:game.seat??-1,reserved:game.boardingSeats,season:ctx.season??'summer',walker:game.view==='aisle'?game.rider:null}:undefined
      if(!game.work)trams.push({saloon,uid:unitId(game.controlled??'own',game.unit),key:game.key,stock:game.stock,number:game.number,s:car.s,at:car.at,speed,doors,doorSide,flip,open,until,player:true})
      const {s}=game.train
      corridors.push({...this.routes[game.key].pose(s),uid:'own',key:game.key,s,flip,speed,doors,units:unitsOf(game.train),stock:game.stock})
    }
    const {traffic,extra}=this
    if(traffic){
      const others:Array<Streets['others'][number]>=[...extra.boxes]
      for(const a of this.people)if((!game.hire?.active||a.id!==playerId)&&!a.aboard&&a.pose!=='cycle')
        others.push({x:a.x,y:a.y,z:a.z,tx:-Math.sin(a.yaw),tz:-Math.cos(a.yaw),h:.4,w:.4,speed:a.speed,crossing:a.crossing})
      if(game.mode==='walk'&&game.walker){
        const heading=game.bicycle?.heading??game.walker.bearing
        const rider={...game.walker,tx:Math.sin(heading),tz:-Math.cos(heading),speed:game.bicycle?.speed??game.pace}
        others.push(game.hire?.active?{...rider,id:playerId,cycle:true,h:.93,w:.38}:{...rider,h:.5,w:.5})
      }
      if(this.roadUsers)this.wildlife.family.update(clock,ctx.season,focus,this.roadUsers,others,this.lastGeese,this.people,this.stories)
      if(this.wildlife.family.birds.length)this.lastFamily=this.wildlife.family.birds[0]
      traffic.scale(this.detail,this.mobile)
      traffic.others=others
      if(game.mode==='menu')traffic.advance(elapsed>0&&elapsed<=1?elapsed:0,[],focus,clock)
    }
    let actors:RoadUser[]=traffic?.visible(clock,focus)??[]
    if(this.blur)actors=actors.filter(this.stays).map(a=>{
      const way=a.speed*this.blur!.seconds
      return {...a,x:a.x-Math.sin(a.yaw)*way,z:a.z-Math.cos(a.yaw)*way}
    })
    this.roadUsers=actors.filter(a=>a.d<320**2)
    if(game.bicycle&&game.walker)this.roadUsers.push({...game.walker,id:playerId,kind:'cycle',pose:'cycle',
      yaw:-game.bicycle.heading,speed:game.bicycle.speed,d:0})
    const cars:Neighbours['cars']=[],cycles=[],large:RoadUser[]=[]
    for(const a of actors){
      const along=(a.x-focus.x)*fwd.x+(a.z-focus.z)*fwd.z
      if(along<-.25*Math.sqrt(a.d)-12)continue
      if(a.kind==='cycle')cycles.push(a)
      else if(a.type==='lorry'||a.type==='artic')large.push(a)
      else cars.push(ctx.season==='winter'&&clearsSnow(a)?{...a,plough:true}:a)
    }
    const most=[12,21,30][this.detail]
    cars.sort((a,b)=>a.d-b.d||a.id-b.id)
    this.cars=cars.slice(0,most)
    // Only snow ploughs and the car under a blanket of snow have bodies of their own.
    const own=cars.filter(a=>a.plough)
    roofSnow.value=snowIn(ctx)
    // It builds up from September, and is worst in November.
    muddy.value=ctx.season==='autumn'&&!ctx.year?T.MathUtils.clamp(((ctx.date?.getMonth()??10)-7)/3,0,1):0
    carRain.value=(1-snowIn(ctx))*(ctx.wet??(ctx.weather==='rain'?1:0))
    falling.value=needsWipers(ctx.weather)?1:0
    // A shader keeps no more than seven figures, and the hour would leave the blades hundredths of a second.
    wiperClock.value=clock%1200
    this.fleet.reset(clock,this.mobile||this.detail===0?35:undefined)
    for(const a of [...cars,...large])if(!('plough' in a))this.fleet.add(a,focus,ctx.night)
    if(!this.blur)for(const a of traffic?.kerb.visible(clock,focus)??[])
      if((a.x-focus.x)*fwd.x+(a.z-focus.z)*fwd.z>-.25*Math.sqrt(a.d)-12)this.fleet.add(a,focus,ctx.night)
    this.fleet.flush()
    // The walking routes can load after the journey starts, and nobody may stand on them.
    if(this.shops&&this.traffic)this.windows??=createWindows(this.city.ground,this.shops.fronts,this.walkers.ways,this.shops.entrances)
    const limit=[22,38,50][this.detail]
    const beside=besideOf(focus,fwd,1/eye.projectionMatrix.elements[0])
    const windows=[...this.windows?.near(focus)??[],...this.market?.spots()??[]],sky=ctx.midnight&&{midnight:ctx.midnight}
    this.people=this.fade(this.walkers.update({...sky,clock,waitForBirds:this.wildlife.family.birds.length?this.wildlife.family.wait:undefined,season:ctx.season,weather:ctx.weather,roads:traffic?.flow,windows:this.freeWindow?windows.filter(this.freeWindow):windows,focus,forward:fwd,trams,cars:this.roadUsers,walking:game.mode==='walk',
      aside:game.solids&&((p,y,dx,dz)=>{
        const step=game.bicycle?.detour(p,y,clock,this.city.ground)??p
        return game.solids?.aside(step,y,dx,dz)??step
      }),
      upright:game.solids&&((p,dx,dz)=>game.solids?.ahead(p,dx,dz)??[]),
      walker:game.walker,limit,rush:this.detail>0,beside}),clock,limit,beside,focus)
    this.people.push(...cycles.slice(0,4+this.detail*3))
    if(gait&&game.walker&&game.mode==='walk'&&(game.bicycle||(game.showAvatar??game.view==='follow'))){
      const pose=playerPose(gait,game.walker),{hop=0,lean=0}=game.aside?.stumble??{}
      const bike=game.bicycle
      if(bike)this.people.push({id:playerId,x:pose.x,y:pose.y,z:pose.z,yaw:-bike.heading,pose:'cycle',
        speed:bike.speed,bank:bike.lean,steer:bike.bar,wheel:-bike.wheel,footing:{phase:-bike.crank,effort:0},cityBike:(game.showAvatar??game.view==='follow')?'follow':'saddle',d:0})
      else this.people.push({id:playerId,...pose,cityBike:game.hire?.pushing?'pushing':undefined,y:pose.y+hop*.16,fined:game.fined,d:0,...lean?{bow:lean*.75}:{}})
    }
    const you=this.ownEyes&&gait&&game.walker&&game.mode==='walk'&&!(game.showAvatar??game.view==='follow')?playerPose(gait,game.walker):undefined,bike=game.bicycle
    this.yourself?.update(you&&{id:playerId,...you,...bike?{yaw:-bike.heading,pose:'cycle',speed:bike.speed,bank:bike.lean,steer:bike.bar,wheel:-bike.wheel,footing:{phase:-bike.crank,effort:0},cityBike:'follow'}:
      {cityBike:game.hire?.pushing?'pushing':undefined}},{time:clock,night:ctx.night,season:ctx.season,rain:ctx.weather==='rain'})
    this.vaihto?.update({dt:elapsed,clock,hour:clock/3600%24,share:[.45,.75,1][this.detail],camera:eye,trams:corridors,
      walker:game.walking?game.walker:null,people:this.people,cars:this.cars,join:this.waiting.join,far:ctx.far,approach:this.city.rata?.approach})
    this.waiting.update({dt:elapsed>0&&elapsed<=1?elapsed:0,clock,camera:eye,trains:corridors,
      people:this.people,share:[.45,.75,1][this.detail],far:ctx.far,next:(key,index)=>game.table.next(key,index,clock,1)[0]})
    this.wheels.update({clock,eye:focus,trams,routes:this.routes,walking:game.mode==='walk',people:this.people})
    for(const a of extra.cars)this.cars.push({...a,d:0})
    for(const p of extra.people)this.people.push({...p,d:0})
    for(const p of this.guests)this.people.push({...p,d:0})
    for(const p of this.market?.sellers(clock,this.detail)??[])this.people.push({...p,d:0})
    if(this.blur)this.people=this.people.filter(this.stays)
    const sofa=this.movers(clock,focus,this.people,corridors,this.lastMovers,this.stories)
    if(sofa)this.lastSofa=sofa
    game.bystanders=this.people
    if(game.lastBellTime!==this.rang){
      this.rang=game.lastBellTime
      if(game.mode==='drive'&&this.rang!==undefined)this.bell={...this.routes[game.key].pose(game.train.s),rung:clock}
    }
    this.attend(this.people,{...sky,trams:corridors,walker:game.mode==='walk'?game.walker:null,bell:this.bell},focus,clock)
    // On board, the fleet draws the riders, in step with the tram.
    const inside=game.mode==='drive'||game.mode==='ride'
    this.board(inside?this.people.filter(p=>p.aboard):[])
    this.life.update({...sky,sofa,eye:focus,camera:eye,time:clock,night:ctx.night,season:ctx.season,rain:ctx.weather==='rain',
      people:inside?this.people.filter(p=>!p.aboard):this.people,cars:[...own,...extra.cars]})
    this.light(game,ctx.night,eye.position,trams,ctx.mains)
    this.threats.length=0
    for(let i=0;i<corridors.length;i++){
      const c=corridors[i]
      this.threats.push({x:c.x,y:c.y,z:c.z,speed:c.speed,radius:5.5})
    }
    if(game.walker&&game.mode==='walk'){
      this.threats.push({x:game.walker.x,y:game.walker.y,z:game.walker.z,speed:game.pace,radius:1.4})
    }
    for(const a of this.cars)if(a.speed>1)this.threats.push({x:a.x,y:a.y,z:a.z,speed:a.speed,radius:2.4})
    for(const p of this.people)if(p.speed>.3&&!p.aboard)this.threats.push({x:p.x,y:p.y,z:p.z,speed:p.speed,radius:.9})
    this.wildlife.update({
      dt:elapsed>0&&elapsed<=1?elapsed:0,
      clock,
      focus,
      forward:fwd,
      season:ctx.season??'summer',
      gale:ctx.storm&&galeAt(ctx.storm,focus),
      detail:this.detail,
      mobile:this.mobile,
      fronts:this.shops?.fronts,
      threats:this.threats,
    })
  }
  /** Lights the signals where their posts are drawn. */
  private light(game:StreetGame,night:number,eye:T.Vector3,trams:readonly WalkingTram[],mains?:StreetTime['mains']){
    if(!this.lights.due(game.clock))return
    const {traffic}=this,near=[...this.city.active?.values()??[]].flatMap(({tile,level})=>level<2?tile.roadside?.signals??[]:[])
    this.lights.place(near)
    const ways=!traffic||!near.length?[]:trams.flatMap((t):LitTram[]=>{
      const route=this.routes[t.key]
      if(!/^\d/.test(t.key)||!route||route.beyond(t.s,eye.x,eye.z,340))return []
      return [{half:traffic.half(t),speed:t.speed,doors:t.doors??0,room:traffic.room(t),along:d=>route.pose(t.s+d)}]
    })
    const {walker}=game,walkers=game.mode==='walk'&&walker?[...this.people,{...walker,yaw:-walker.bearing,speed:game.pace}]:this.people
    this.lights.update(game.clock,this.roadUsers??[],walkers,ways)
    this.lamps.update(shown(this.lights.rows),game.clock,night,eye,mains)
  }
}
