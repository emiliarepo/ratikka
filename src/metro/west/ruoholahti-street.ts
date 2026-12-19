import {CanvasTexture,Group,Mesh,MeshBasicMaterial,Plane,RepeatWrapping,ShapeUtils,SRGBColorSpace,Vector2,Vector3} from 'three'
import {Batch,stationFrame,type Station,type Point} from '../stations/frame.js'
import {paint} from '../stations/finishes.js'
import {createEscalator,escalatorHeight,escalatorSpeed} from '../escalator/index.js'
import {eastMeshProbe} from '../east-access/mesh-probe.js'
import {cutStreetShell} from '../access/shell-opening.js'
import type {StreetPortal,StreetThreshold} from '../access/street-portal.js'
import type {StationContact} from '../access/walk-surface.js'
import {concourseSigns} from '../access/concourse-signs.js'
import {shotcrete} from './harbour-vault.js'
import {furnishTicketHall} from '../passage/hall.js'
import {harbourFrieze,landingBoard} from './harbour-ceramic.js'
import {ticketHall,lightHall} from './harbour-hall.js'
import {harbourClock} from './clock.js'
import {westPanels} from './panels.js'
import {HARBOUR_A,HARBOUR_B} from './junction.js'
import {createHarbourLifts,harbourLiftBack,harbourLiftCarHalfWidth,harbourLiftDoors,harbourLiftFront} from './ruoholahti-lifts.js'

export const ruoholahtiStreetStation='1000101'
const shell={
  owner:'b745638',tile:'-10_3',sourceFaces:10,
  sourceSha256:'ae899f097a1cec78304cb4c55cb1250f20d21473b19ea58f45731718d7ad5079',
  // The packed planes are one opaque office block. This cuts the three
  // small lower faces crossing the actual Metro hall, not the upper façade.
  boxes:[
    [[-1764.63,3.48,741.85],[-1763.02,7.46,750.41]],
    [[-1764.44,3.48,741.22],[-1750.02,7.46,743.82]],
    // Same northern wall, through the foyer-to-escalator bulkhead only.
    [[-1750.06,3.52,741.13],[-1745.07,7.42,743.12]],
    // Source rows 6/7 are a horizontal cap 57mm above our hall floor.
    // Keep the rest of the plinth and remove only the cap over the new room.
    [[-1764.44,3.73,741.52],[-1751.48,3.91,749.81]],
    [[-1753.03,3.73,741.62],[-1745.18,3.92,747.95]],
  ],
} as const
export const upper:Point=[-1751.624,3.733,745.469]
const survey:Point=[-1692.751,-22,741.534]
const rise=upper[1]-survey[1],run=Math.hypot(survey[0]-upper[0],survey[2]-upper[2])
const u=(survey[0]-upper[0])/run,v=(survey[2]-upper[2])/run
const nx=-v,nz=u
const world=([s,y,d]:Point):Point=>[upper[0]+u*s+nx*d,y,upper[2]+v*s+nz*d]
const local=([x,y,z]:Point):Point=>[(x-upper[0])*u+(z-upper[2])*v,y,(x-upper[0])*nx+(z-upper[2])*nz]
const hallOffset=-1.52,deckOffset=2.756
const head=world([0,upper[1],hallOffset])
export const foot=world([Math.sqrt(run*run-(deckOffset-hallOffset)**2),survey[1],deckOffset])
const tx=(foot[0]-head[0])/run,tz=(foot[2]-head[2])/run
const flight=([s,y,d]:Point):Point=>[head[0]+tx*s-tz*d,y,head[2]+tz*s+tx*d]
const onFlight=([x,y,z]:Point):Point=>[(x-head[0])*tx+(z-head[2])*tz,y,(z-head[2])*tx-(x-head[0])*tz]
const k=(s:number)=>foot[1]+escalatorHeight(run-s,run,rise)
export const harbourTravel=run
export const harbourLaneCenters=[-2.7,-.9,.9] as const
export const harbourFlight=(s:number,d=0):Point=>flight([s,k(s),d])
// Positions deliberately follow the physical nodes, not map-spawn offsets.
export const harbourA:StreetThreshold={point:world([-17.48,3.732,-.7]),outward:Math.atan2(-u,v),halfWidth:2.235}
export const harbourB:StreetThreshold={point:world([-14.168,3.846,6.45]),outward:Math.atan2(nx,-nz),halfWidth:1.18}
export const harbourDoorJoin=world([-14.08,3.733,-.68])
type XY=[number,number]
const west=-17.48,south=6.45,stripe=-3.77,other=2.12,cap=6.47
const tubeCrown=(s:number,d:number)=>{
  const f=k(s),arch=.30*Math.sin(Math.PI*(d-stripe)/(other-stripe))
  return Math.max(f+2.18+arch,Math.min(upper[1]-.21,f+4.74+arch))
}
const springHeight=2.29,haunch=.91
const curveSpan=(s:number)=>Math.max(0,Math.min(haunch,tubeCrown(s,stripe)-k(s)-springHeight))
function tubeRoof(s:number,d:number){
  const width=curveSpan(s),inset=Math.min(d-stripe,other-d)
  const crown=tubeCrown(s,d)
  if(inset>=width)return crown
  const start=k(s)+springHeight
  return start+(crown-start)*Math.sqrt(1-(1-inset/width)**2)
}
// The existing city water is +.20 m. Cover only the two actual lift air
// rectangles and the narrow part of the covered bank between treads and
// the existing roof. No new terrain, floor, doorway or travel geometry.
const seaY=.20,shaftEdge=harbourLiftCarHalfWidth+.048
const seaLinearLo=7,seaLinearHi=24
const seaSlope=k(12)-k(11),seaIntercept=k(11)-11*seaSlope
export function harbourNativeSeaContains(x:number,z:number){
  const [a,,b]=local([x,seaY,z]),[s,,d]=onFlight([x,seaY,z])
  return harbourLiftDoors.some(m=>Math.abs(m-a)<shaftEdge&&b>harbourLiftFront-.033&&b<harbourLiftBack+.033)||
    s>seaLinearLo&&s<seaLinearHi&&d>stripe&&d<other&&
      k(s)<seaY+.045&&tubeRoof(s,d)>seaY-.045
}
export function harbourNativeSeaCut(){
  const n=(v:number)=>v.toFixed(9)
  const shafts=harbourLiftDoors.map(m=>`abs(rh.x-(${n(m)}))<${n(shaftEdge)}`).join('||')
  return `{vec2 rhP=vSurface.xz-vec2(${n(upper[0])},${n(upper[2])});
    vec2 rh=vec2(dot(rhP,vec2(${n(u)},${n(v)})),dot(rhP,vec2(${n(nx)},${n(nz)})));
    if((${shafts})&&rh.y>${n(harbourLiftFront-.033)}&&rh.y<${n(harbourLiftBack+.033)})discard;
    rhP=vSurface.xz-vec2(${n(head[0])},${n(head[2])});
    rh=vec2(dot(rhP,vec2(${n(tx)},${n(tz)})),dot(rhP,vec2(${n(-tz)},${n(tx)})));
    if(rh.x>${n(seaLinearLo)}&&rh.x<${n(seaLinearHi)}&&rh.y>${n(stripe)}&&rh.y<${n(other)}){
      float rhFloor=${n(seaIntercept)}+(${n(seaSlope)})*rh.x;
      float rhArch=.30*sin(3.141592654*(rh.y-(${n(stripe)}))/${n(other-stripe)});
      float rhRoof=max(rhFloor+2.18+rhArch,min(${n(upper[1]-.21)},rhFloor+4.74+rhArch));
      float rhSpring=rhFloor+${n(springHeight)};
      float rhSpan=min(${n(haunch)},${n(upper[1]-.21)}-rhSpring);
      float rhInset=min(rh.y-(${n(stripe)}),${n(other)}-rh.y);
      if(rhInset<rhSpan){
        float shift=1.-rhInset/rhSpan;
        rhRoof=mix(rhSpring,rhRoof,sqrt(1.-shift*shift));
      }
      if(rhFloor<${n(seaY+.045)}&&rhRoof>${n(seaY-.045)})discard;
    }}`
}
const edge=(s:number,d:number):XY=>{
  const [x,,z]=local(flight([s,0,d]))
  return [x,z]
}
const left=edge(0,stripe),right=edge(0,other),rail=edge(cap,other)
const streetHall:XY[]=[
  [west,-3.22],[-15.55,-4.12],[-10.8,-5.192],[-5.48,-5.76],[-1.85,-5.43],left,right,
  [-1.1,3.88],[-3.19,4.48],[-8.9,4.48],[-12.8,2.74],[-12.92,south],[-15.43,south],
  [-15.5,1.49],[west,1.82],
]
const h=(s:number,d:number)=>{
  if(s>-12.78||s< -15.52)return upper[1]
  const f=Math.max(0,Math.min(1,(d-2.80)/(south-2.80)))
  return upper[1]+(harbourB.point[1]-upper[1])*f*f*(3-2*f)
}
export const harbourHallPoint=(s:number,d=0):Point=>world([s,h(s,d),d])
const planContains=(p:XY,poly:XY[]=streetHall)=>poly.reduce((inside,[i,j],idx)=>{
  const [k,l]=poly[(idx+1)%poly.length];return inside!==((j>p[1])!==(l>p[1])&&p[0]<(k-i)*(p[1]-j)/(l-j)+i)
},false)
const vector=(yaw:number)=>[Math.sin(yaw),-Math.cos(yaw)] as XY
const walkStart=(d:StreetThreshold):Point=>{
  const [x,z]=vector(d.outward);return [d.point[0]+2.08*x,d.point[1],d.point[2]+2.08*z]
}
const pt=([s,d]:XY,y:number):Point=>[s,y,d]
const triangleFloor=(batch:Batch,poly:XY[],y:(p:XY)=>number,tint:number)=>{
  const light=([s,h,d]:Point)=>Math.abs(h-upper[1])>.2?1:.89+.4*Math.max(0,1-(s-west)/7,1-(d+4.4)/4)
  for(const [a,b,c] of ShapeUtils.triangulateShape(poly.map(p=>new Vector2(...p)),[])){
    const A=pt(poly[a],y(poly[a])), B=pt(poly[b],y(poly[b])), C=pt(poly[c],y(poly[c]))
    batch.quad(A,B,C,C,tint,[light(A),light(B),light(C),light(C)])
  }
}
const sides=[-1,1] as const

function hallStone(){
  if(typeof document==='undefined')return
  const n=256,canvas=document.createElement('canvas');canvas.width=canvas.height=n
  const c=canvas.getContext('2d')!,image=c.createImageData(n,n)
  let seed=163
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const tiles=Array.from({length:16},()=>random())
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const i=4*(y*n+x),j=(x>>6)+4*(y>>6),join=x%64===0||y%64===0,noise=random()
    const tone=join?168:221+17*tiles[j]+19*(random()-.5)-(noise>.97?55:noise>.71?19:0)
    image.data[i]=tone;image.data[i+1]=tone;image.data[i+2]=tone-4;image.data[i+3]=255
  }
  c.putImageData(image,0,0)
  const tex=new CanvasTexture(canvas);tex.colorSpace=SRGBColorSpace;tex.wrapS=tex.wrapT=RepeatWrapping;tex.anisotropy=4
  return tex
}

export function createRuoholahtiStreet(quality:'high'|'light',station:Station,withLifts=false){
  if(station.id!==ruoholahtiStreetStation||station.platforms||station.platform.some(p=>Math.abs(p[1]-foot[1])>.027))
    throw Error('Ruoholahti requires the packed shared platform anchor')
  const island=stationFrame(station),model=new Group()
  const lifts=withLifts?createHarbourLifts({world,local,levels:[upper[1],foot[1]]},station):undefined
  if(lifts)model.add(lifts.group)
  const plan:XY[]=lifts?[...streetHall.slice(0,7),rail,[8.05,1.15],
    [8.05,harbourLiftFront],[.66,harbourLiftFront],[-1.13,4.13],...streetHall.slice(8)]:streetHall
  const inHall=(p:XY)=>planContains(p,plan)
  const ceilingPlan=[...plan.slice(0,6),edge(cap,stripe),rail,...plan.slice(lifts?8:6)]
  const covered=(p:XY)=>planContains(p,ceilingPlan)
  model.name='Ruoholahti: Itämerenkatu and Itämerenkuja into one hall'
  const stone=hallStone(),wall=new Batch(world),glass=new Batch(world),fixtures=new Batch(world)
  const floor=new Batch(world,stone,undefined,([s,,d])=>[s/2.1,d/2.1])
  const relative=([s,y,d]:Point)=>world([s,y+upper[1],d])
  const skin=typeof document==='undefined'?undefined:westPanels(relative,station,'A',quality==='high')
  const dark=0x303435,pale=0xe6e5db,steel=0xa4a4a1,rock=0x616061,granite=0xdedbd1
  const body=wall.box.bind(wall),trim=fixtures.box.bind(fixtures)
  const sidesWall=new Batch(flight),detail=new Batch(flight)
  const bankBox=sidesWall.box.bind(sidesWall),bankTrim=detail.box.bind(detail)
  const ceil=upper[1]+3.63
  const meshLevels=[2.80,3.075,3.35,3.69,4.06,4.44,4.82,5.2,5.57,5.95,6.23,6.45]
  const apronA:XY[]=[[west-1.2,-2.935],[west,-2.935],[west,1.535],[west-1.2,1.535]]
  const apronB:XY[]=[[-15.348,south],[-12.988,south],[-12.988,south+1.2],[-15.348,south+1.2]]
  // Split B's short grade into actual rendered cuts; the rest of the hall is
  // flat. No floor correction moves the player off either original pavement.
  const gradeIndex=plan.findIndex(p=>p[1]===south)
  const flatPlan:XY[]=[...plan.slice(0,gradeIndex),[-12.80,2.8],[-15.47,2.8],...plan.slice(gradeIndex+2)]
  triangleFloor(floor,flatPlan,()=>upper[1],0xbdb9b2)
  for(let i=1;i<meshLevels.length;i++){
    const a=meshLevels[i-1],b=meshLevels[i]
    const l=(d:number)=>-15.47+(d-2.80)*.04/(south-2.80)
    const r=(d:number)=>-12.80-(d-2.80)*.12/(south-2.80)
    triangleFloor(floor,[[l(a),a],[r(a),a],[r(b),b],[l(b),b]],p=>h(...p),granite)
  }
  for(const apron of [apronA,apronB]){
    triangleFloor(floor,apron,q=>h(...q),0x959797)
    for(let i=0;i<apron.length;i++){
      const a=apron[i],b=apron[(i+1)%apron.length],ay=h(...a),by=h(...b)
      wall.quad(pt(a,ay-.117),pt(b,by-.117),pt(b,by),pt(a,ay),0x6a6867)
    }
  }
  triangleFloor(wall,ceilingPlan,()=>ceil,0x32383d)
  const outline=(a:XY,b:XY,tint:number,openings:{a:number;b:number;axis:0|1;height?:number}[]=[],view=false)=>{
    const n=Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/1.18),points=[0,1]
    for(const open of openings)for(const d of [open.a,open.b]){
      const t=(d-a[open.axis])/(b[open.axis]-a[open.axis]);if(t>0&&t<1)points.push(t)
    }
    for(let i=1;i<n;i++)points.push(i/n)
    points.sort((a,b)=>a-b)
    const p=(t:number):XY=>[a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])]
    for(let i=1;i<points.length;i++){
      const a=p(points[i-1]),b=p(points[i]),m=p((points[i-1]+points[i])/2),ay=h(...a),by=h(...b)
      const face=(batch:Batch,low:number,high:number,c:number)=>batch.quad(pt(a,ay+low),pt(b,by+low),pt(b,by+high),pt(a,ay+high),c)
      const open=openings.find(o=>m[o.axis]>o.a&&m[o.axis]<o.b)
      if(open){
        const top=open.height??2.84
        wall.quad(pt(a,ay+top),pt(b,by+top),pt(b,ceil),pt(a,ceil),dark)
        continue
      }
      if(view){
        face(wall,0,.48,0xa9a8a2)
        face(glass,.48,3.09,0x889da7)
        wall.quad(pt(a,ay+3.09),pt(b,by+3.09),pt(b,ceil),pt(a,ceil),dark)
        for(const y of [.45,1.03,2.63,3.075])face(fixtures,y,y+.047,steel)
        body(a[0],ay,a[1],.07,ceil-ay,.064,dark)
      }else{
        face(wall,0,.14,0x676866)
        const w=Math.hypot(b[0]-a[0],b[1]-a[1])
        for(const [lo,hi,l,r] of [[.14,1.71,.56,.98],[1.71,3.64,.98,.46]]){
          const offset=skin?upper[1]:0
          const p=pt(a,ay+lo-offset),q=pt(b,by+lo-offset)
          const t=pt(b,Math.min(by+hi,ceil)-offset),u=pt(a,Math.min(ay+hi,ceil)-offset)
          if(skin)skin.panel('tile',p,q,t,u,0xf5f4ed,[l,l,r,r],[0,w/3.35,0,(hi-lo)/1.94])
          else wall.quad(p,q,t,u,tint)
        }
      }
    }
  }
  for(let i=0;i<plan.length;i++){
    const a=plan[i],b=plan[(i+1)%plan.length]
    if(a===left||a===right&&b===rail)continue
    const A=a[0]===west&&b[0]===west,B=a[1]===south&&b[1]===south
    const cabin=withLifts&&a[1]===harbourLiftFront&&b[1]===harbourLiftFront
    outline(a,b,0xd6d4cc,A?[{axis:1,a:-2.935,b:1.535}]:B?[{axis:0,a:-15.348,b:-12.988}]:
      cabin?harbourLiftDoors.map(s=>({axis:0,a:s-.64,b:s+.64,height:2.16})):[],A||B||i<5)
  }
  const textures:(()=>void)[]=[]
  const hardware=new Batch(p=>p),signs=concourseSigns(hardware,station.fi,station.sv)
  const along:XY=[u,v],back:XY=[-u,-v],north:XY=[-nx,-nz],out:XY=[nx,nz]
  const xy=(s:number,d:number):XY=>{const [x,,z]=world([s,0,d]);return [x,z]}
  signs.face(xy(west-.152,-.7),along,6.22,3.82,.5,{letter:'A',fascia:true})
  signs.face(xy(west-.16,-2.74),along,6.47,.247,.25,'metro')
  signs.face(xy(-14.18,south+.122),north,6.29,2.58,.385,{letter:'B',fascia:true})
  signs.face(xy(west+.109,-.7),back,6.26,2.83,.4,['A','Itämerenkatu','Östersjögatan','↑'])
  signs.face(xy(-14.18,south-.12),out,6.31,2.48,.36,['B','Itämerenkuja','Östersjögränden','↑'])
  signs.face(xy(-6.02,4.381),out,upper[1]+2.567,3.54,.224,'name')
  signs.hanging(xy(-12.1,.15),along,upper[1],2.36,'platform',['B','Itämerenkuja','Östersjögränden','←'],3.63)
  if(lifts){
    signs.face(xy(1.86,harbourLiftFront-.147),out,upper[1]+2.35,1.52,.211,'liftPair')
    signs.hanging(xy(7.84,12.65),back,foot[1],2.42,['A-B','Hissit','Hissar','→'],'platform',4.12)
  }
  let dial:ReturnType<typeof harbourClock>|undefined
  if(skin){
    const plain=new Batch(relative)
    const hall=furnishTicketHall(station,'A',-11.35,2.28)
    hall.ceiling=ceil-upper[1]
    dial=harbourClock(hall,plain,skin,relative,model)
    skin.panel('map',[-5.20,.85,4.38],[-6.84,.85,4.38],[-6.84,2.05,4.38],[-5.20,2.05,4.38])
    plain.box(-6.02,.81,4.431,1.72,1.28,.074,dark)
    for(let s=-17.27;s<8.05;s+=.65)for(let d=-5.74;d<6.32;d+=.65){
      if(!covered([s,d])||!covered([s+.65,d+.65])||!covered([s+.65,d])||!covered([s,d+.65]))continue
      const y=hall.ceiling-.009
      skin.panel('grid',[s,y,d],[s+.65,y,d],[s+.65,y,d+.65],[s,y,d+.65],0xffffff,undefined,[0,1/7,0,.25])
    }
    textures.push(skin.finish(model),plain.finish(model))
  }
  for(const z of [-3.04,1.63])body(west-.036,upper[1],z,.091,2.83,.093,dark)
  body(west-.017,6.178,-.7,.236,.588,5.65,dark)
  for(const k of sides){
    const d=-.7+k*2.35
    trim(west-.142,6.22,d,.01,.25,.881,pale)
    trim(west-.142,6.47,d,.01,.25,.881,0xd91f20)
    const end=-.7+k*2.847
    body(west-.063,upper[1]-.042,end,.31,3.682,.256,dark)
    body(west-.19,upper[1],d,.089,.51,.55,0x44494c)
    body(west-.12,upper[1]+.5,end-k*.269,.21,.062,.357,steel)
    trim(west-.125,upper[1],d,.102,2.43,.052,steel)
    trim(west-.164,upper[1]+1.07,d,.054,.047,.523,steel)
    trim(west-.48,upper[1]+3.512,d,.531,.036,.71,0xfffcf4)
  }
  for(let i=0;i<8;i++)trim(west-.145,6.84+i*.059,-.7,.138,.027,5.23,0x5d6062)
  body(west+.45,upper[1]+3.59,-.73,4.36,.225,6.26,dark)
  for(let x=west-1.51;x<west+2.55;x+=.21)trim(x,upper[1]+3.568,-.73,.037,.054,6.22,0x677372)
  for(const z of [-3.59,2.31])body(west-1.42,upper[1]-.045,z,.194,3.7,.194,0x484b4b)
  for(const s of [-15.42,-12.91])body(s,harbourB.point[1],south+.033,.073,2.71,.096,dark)
  body(-14.18,6.25,south,2.69,.46,.17,dark)
  for(let i=0;i<5;i++)trim(-14.18,6.72+i*.046,south+.048,2.54,.022,.094,steel)
  for(const s of [-15.435,-12.89]){
    body(s,harbourB.point[1]-.052,south,.172,3.23,.166,dark)
    trim(s,harbourB.point[1],south+.095,.093,.51,.051,steel)
  }
  for(let j=0;j<19;j++)trim(-15.27+j*.122,harbourB.point[1]+.002,south+.386,.069,.004,.719,0x4f5659)
  body(-14.18,harbourB.point[1]+3.13,south-.12,2.76,.17,1.65,dark)
  textures.push(ticketHall(model,relative,covered,([s,y,d])=>pt(edge(s,d),y)))
  for(const y of [.04,.27,2.06,2.21])trim(-3.87,upper[1]+y,4.42,1.15,.036,.035,steel)
  body(-3.87,upper[1],4.45,1.14,2.21,.06,dark)
  trim(-3.87,upper[1]+.045,4.41,1.06,2.124,.043,0xa7a9a8)
  trim(-3.48,upper[1]+1,4.365,.174,.043,.071,steel)
  body(-7.74,upper[1],3.37,.43,.91,.43,0x254338)
  trim(-7.74,upper[1]+.91,3.37,.46,.042,.46,steel)
  trim(-7.74,upper[1]+.953,3.37,.395,.01,.395,0x171f20)
  for(const d of [-2.86,1.46]){
    trim(west+.01,upper[1],d,.121,2.704,.063,steel)
    trim(west-.091,upper[1]+.84,d,.066,.38,.032,dark)
  }
  for(let i=0;i<32;i++)trim(west-.29,upper[1]+.002,-2.83+.137*i,.53,.005,.076,0x797977)
  for(const d of [-3.57,-1.81,-.02,1.78]){
    bankBox(-1.37,upper[1]+.92,d,2.34,.043,.049,dark)
    bankTrim(-1.37,upper[1]+.958,d,2.34,.015,.049,0xd4d8da)
    bankBox(-.33,upper[1],d,.054,.926,.051,steel)
    bankBox(-2.51,upper[1],d,.082,.92,.085,steel)
  }
  for(const d of [-3.714,1.963])bankTrim(-1.21,upper[1]+.003,d,2.43,.009,.12,0xcfac68)
  for(const s of [-8.3,-5.06,-2.03])for(const d of [-4.94,3.22]){
    if(!inHall([s,d]))continue
    const n=quality==='high'?32:16,r=.188
    const light=(a:number)=>.22+.58*Math.cos(a)**6+.92*Math.sin(a*3+1)**16
    for(let j=0;j<n;j++){
      const a=j/n*2*Math.PI,b=(j+1)/n*2*Math.PI
      const p=(t:number,y:number):Point=>[s+r*Math.cos(t),y,d+r*Math.sin(t)]
      for(const [low,high,tint] of [[0,.81,0xa9a5a1],[.81,.85,0xcacccd],[.85,2.24,0x73787f],[2.24,2.28,0xb6b8b8],[2.28,3.63,0x868589]]){
        wall.quad(p(a,upper[1]+low),p(b,upper[1]+low),p(b,upper[1]+high),p(a,upper[1]+high),tint,
          [light(a),light(b),light(b)*1.23,light(a)*1.23])
      }
    }
  }
  // Stored as distinct, closed modeled lift doors, not fake interactive
  // transfers or an invented east exit through the opposite tunnel.
  if(!withLifts)for(const s of [-3.2,-1.83]){
    body(s,upper[1]+.018,3.89,1.16,2.55,.18,0x646c6c)
    trim(s,upper[1]+.05,3.78,1.06,2.28,.04,0x8a918e)
    trim(s,upper[1]+.05,3.752,.015,2.28,.022,dark)
    trim(s-.62,upper[1]+1.02,3.73,.087,.23,.04,0x176583)
  }
  if(lifts){
    trim(4.33,upper[1]+2.566,harbourLiftFront-.115,7.34,.226,.052,0xce241a)
    trim(4.33,upper[1]+2.34,harbourLiftFront-.115,7.34,.226,.052,pale)
    signs.face(xy(5.35,harbourLiftFront-.145),out,upper[1]+2.567,3.8,.224,'name')
  }
  outline(left,edge(cap,stripe),pale,[],true)
  if(lifts){
    const base=upper[1]
    bankBox(cap/2,base-.027,other,cap,.179,.037,steel)
    bankBox(cap/2,base+.944,other,cap,.061,.061,steel)
    bankTrim(cap/2,base+.979,other,cap,.024,.062,0xf5f2ea)
    for(let i=0;i<6;i++)bankBox(i*cap/5,base,other,.058,.965,.052,steel)
    const panel=(s:number,y:number)=>pt(edge(s,other),base+y)
    glass.quad(panel(0,.15),panel(cap,.15),panel(cap,.943),panel(0,.943),0x92b0b4)
  }else outline(right,rail,pale)
  const lintel=tubeCrown(cap,stripe)
  // Match the lower covered roof to the head bulkhead. An elevated tunnel
  // crown let the baked road plane run across the first escalator flight.
  for(let j=0;j<12;j++){
    const a=stripe+(other-stripe)*j/12,b=stripe+(other-stripe)*(j+1)/12
    sidesWall.quad([cap,tubeCrown(cap,a),a],[cap,tubeCrown(cap,b),b],[cap,ceil,b],[cap,ceil,a],0xd7d8d0)
  }
  harbourFrieze(detail,cap-.015,lintel+.053,(stripe+other)/2,other-stripe-.067,ceil-lintel-.105,-1)
  const belt=createEscalator({run,rise,width:5.4,lanes:3,quality,skirt:'metal'})
  belt.group.position.set(...foot);belt.group.rotation.y=Math.atan2(tz,-tx);model.add(belt.group)
  const finish=typeof document!=='undefined'?shotcrete(quality==='high'?256:128):undefined
  const concrete=new Batch(flight,finish,undefined,([s,y,d])=>[s/6,(d+Math.sign(d+.825)*(tubeCrown(s,d)-y))/6])
  const N=Math.ceil(run/(quality==='high'?1.19:1.49))
  const stations=[cap,...Array.from({length:N+1},(_,i)=>i*run/N)].sort((a,b)=>a-b)
  for(let i=1;i<stations.length;i++){
    const a=stations[i-1],b=stations[i],f=k(a),g=k(b),sideL=stripe,sideR=other
    const light=(s:number)=>.67+.34*Math.cos(s*Math.PI/4.72)**8
    for(const d of [sideL,sideR]){
      const inset=d===sideL?1:-1,l=light(a),r=light(b),z=d+.009*inset
      const top=(s:number)=>s<cap?upper[1]+.067:tubeCrown(s,d)
      const A=top(a),B=top(b),h=Math.min(1.05,A-f),t=Math.min(1.05,B-g)
      sidesWall.quad([a,f-.2,d],[b,g-.2,d],[b,g+t,d],[a,f+h,d],0x9ca5a6,[.19,.25,r,l])
      const y=(s:number)=>Math.min(top(s),k(s)+springHeight)
      concrete.quad([a,f+h,d],[b,g+t,d],[b,y(b),d],[a,y(a),d],0xb9b4a9,[l,r,r*1.35,l*1.35])
      detail.quad([a,f+h-.097,z],[b,g+t-.097,z],[b,g+t,z],[a,f+h,z],0x55514f)
      detail.quad([a,f,z],[a+.018,f,z],[a+.018,f+h,z],[a,f+h,z],0x494945)
      if(a>=cap){
        const edge=(s:number,j:number):Point=>{
          const offset=d+inset*curveSpan(s)*(1-Math.cos(j*Math.PI/16))
          return [s,tubeRoof(s,offset),offset]
        }
        for(let j=0;j<8;j++){
          const side=.38+.84*(1-j/8)
          concrete.quad(edge(a,j),edge(b,j),edge(b,j+1),edge(a,j+1),0xb5b0a7,
            [l*side,r*side,r*(side-.08),l*(side-.08)])
        }
      }
    }
    if(a>=cap){
      const roof=(s:number,t:number):Point=>{
        const z=sideL+curveSpan(s)+(sideR-sideL-2*curveSpan(s))*t
        return [s,tubeCrown(s,z),z]
      }
      for(let j=0;j<12;j++){
        const t=j/12,d=(j+1)/12
        concrete.quad(roof(a,t),roof(b,t),roof(b,d),roof(a,d),0x999590,[.44,.44,.49,.49])
      }
      if(i%4===1&&a>cap+1)for(const d of [-2.04,.61]){
        const p=tubeCrown(a,d)-.27,q=tubeCrown(b,d)-.27
        const strip=(w:number,y:number,tint:number)=>detail.quad([a,p+y,d-w],[b,q+y,d-w],[b,q+y,d+w],[a,p+y,d+w],tint)
        strip(.142,0,0x292a30)
        strip(.095,-.021,0xfffcf3)
        for(const z of [a,b])bankTrim(z,tubeCrown(z,d)-.26,d,.038,.27,.044,steel)
      }
    }
  }
  textures.push(concrete.finish(model),()=>finish?.dispose())
  const haze=quality==='high'&&typeof document!=='undefined'?paint(96,96,c=>{
    const glow=c.createRadialGradient(48,48,0,48,48,48)
    glow.addColorStop(0,'#ffffffff')
    glow.addColorStop(.2,'#ffffffa6')
    glow.addColorStop(.45,'#ffffff37')
    glow.addColorStop(1,'#ffffff00')
    c.fillStyle=glow
    c.fillRect(0,0,96,96)
  }):undefined
  const halos=new Batch(flight,haze)
  for(const [s,y] of [[.28,upper[1]],[run-.28,foot[1]]]){
    for(const [index,d] of harbourLaneCenters.entries()){
      bankTrim(s,y+2.18,d,.109,.21,.56,0x525354)
      for(const side of sides){
        bankTrim(s,y+2.39,d+side*.21,.018,s<1?1.24:.51,.018,steel)
        const lensX=s+(s<1?-.06:.06),lensZ=d+side*.15
        const go=(s<1)===(index===2)
        const lens=(j:number):Point=>[lensX,y+2.284+.048*Math.cos(j*Math.PI/6),lensZ+.048*Math.sin(j*Math.PI/6)]
        const centre:Point=[lensX,y+2.284,lensZ]
        const colour=go?0x29ff9d:0xff332d
        for(let j=0;j<12;j++)detail.quad(lens(j),lens(j+1),centre,centre,colour,[1,1,11,11])
        if(haze){
          const x=lensX+(s<1?-.012:.012),z=lensZ,t=y+2.284,r=.29
          halos.quad([x,t-r,z-r],[x,t-r,z+r],[x,t+r,z+r],[x,t+r,z-r],colour)
          if(s<1)halos.quad([s-2.22,ceil-.023,z-.124],[s,ceil-.023,z-.124],
            [s,ceil-.023,z+.124],[s-2.22,ceil-.023,z+.124],colour,[.28,.28,.28,.28])
        }
      }
    }
  }
  const lower:XY[]=[[run,stripe],[run,other],[run+1.8,2.05],[run+4.35,1.41],[run+4.35,-1.49],[run+1.75,-3.65]]
  const centre=(stripe+other)/2
  for(const d of [stripe,other]){
    for(const [y,h,c] of [[0,.22,steel],[.22,2.1,0xd1d7d4],[2.32,.22,pale],[2.54,.23,0xcd231f],[2.77,3.98,rock]])
      bankBox(run+.61,foot[1]+y,d,1.23,h,.105,c)
    const panel=(s:number,y:number):Point=>[run+s,foot[1]+y,d+Math.sign(centre-d)*.055]
    for(const s of [.04,.625]){
      const a=s+.585
      detail.quad(panel(s,.22),panel(a,.22),panel(a,2.32),panel(s,2.32),
        [0x818b8e,0x939d9d,0xdae7dc,0xc0d7d1],[.74,.62,1.29,.94])
    }
    for(const s of [.04,.625,1.21])bankTrim(run+s,foot[1]+.22,d,.029,2.1,.138,steel)
    for(let j=0;j<7;j++)bankTrim(run+.084+.17*j,foot[1]+2.77,d,.068,.71,.12,0x242931)
  }
  bankBox(run+.61,foot[1]+4.64,centre,1.26,.48,other-stripe,rock)
  bankBox(run+.574,foot[1]+3.61,centre,1.29,1.14,other-stripe,dark)
  for(const s of [.23,.61,.99])bankTrim(run+s,foot[1]+3.59,centre,.093,.017,other-stripe-.55,0xdedbc8)
  bankBox(run+1.23,foot[1]+3.57,centre,.14,3.35,other-stripe+.18,0x35343a)
  harbourFrieze(detail,run+1.312,foot[1]+3.625,centre,other-stripe+.12,2.45,1)
  for(let i=0;i<19;i++)bankTrim(run+.06+i*.059,foot[1]+3.53,centre,.035,.057,other-stripe-.105,0x545353)
  for(const s of [.22,.89])bankTrim(run+s,foot[1]+3.51,centre,.057,.024,other-stripe-.35,0xfffcf5)
  bankBox(run-.28,foot[1]+2.90,centre,.13,.69,4.38,dark)
  for(const d of [-2.45,.82])bankTrim(run-.28,foot[1]+3.59,d,.033,1.45,.033,steel)
  if(typeof document!=='undefined')textures.push(landingBoard(model,flight,station,run-.28,foot[1]+2.922,centre))
  textures.push(signs.finish(model),hardware.finish(model))
  const floorOff=floor.finish(model)
  const paving=model.children.at(-1)
  if(paving instanceof Mesh&&paving.material instanceof MeshBasicMaterial){
    paving.material.setValues({polygonOffset:true,polygonOffsetUnits:-1})
    if(quality==='high'&&stone)lightHall(paving.material,along)
  }
  textures.push(sidesWall.finish(model))
  const wallOff=wall.finish(model),glassOff=glass.finish(model,.17)
  // Dynamic cabins and their doors have analytic world-space contact; the
  // ordinary hall ray mesh must never cache a moving car at its spawn floor.
  lifts?.group.removeFromParent()
  const probe=eastMeshProbe(model),fixturesOff=fixtures.finish(model)
  textures.push(detail.finish(model))
  if(haze)textures.push(halos.finish(model,.54),()=>haze.dispose())
  if(lifts)model.add(lifts.group)
  const nearDeck=(q:Point)=>{
    const [s,,d]=onFlight(q)
    return s>=run+2.64&&s<=run+5.62&&Math.abs(d)<1.69&&Math.abs(q[1]-foot[1])<.207
  }
  function deckFloor(p:Point,x:number,z:number){
    const q:Point=[x,p[1],z],f=island.local([x,foot[1],z])
    const [s,y,d]=onFlight(q)
    if(!nearDeck(q)&&!(Math.abs(y-foot[1])<.207&&planContains([s,d],lower)))return
    if(f[0]<.55||f[0]>island.length-.55||Math.abs(f[2])>island.half(f[0])-.52)return
    const rendered=island.world(f)
    if(Math.hypot(rendered[0]-x,rendered[2]-z)<.025)return foot[1]
  }
  const lane=(d:number)=>harbourLaneCenters.findIndex(m=>Math.abs(m-d)<.435)
  const contact:StationContact={
    floor(p,x,z){
      const fromLift=lifts?.contact.floor(p,x,z)
      if(fromLift!==undefined)return fromLift
      const [s,y,d]=onFlight([x,p[1],z]),[a,,b]=onFlight(p)
      if(s>.01&&s<run-.01&&d>stripe-.025&&d<other+.025&&Math.abs(y-k(s))<1.12){
        const n=lane(d),m=lane(b)
        if(n<0||m>=0&&m!==n&&a>.29&&a<run-.29||Math.abs(y-k(s))>.204)return
        return k(s)
      }
      return probe.contact(p,x,z,deckFloor)
    },
    obstructed(a,b){return !!lifts?.contact.obstructed(a,b)||probe.body(a,b,false)},
    advanceSupport:lifts?.contact.advanceSupport,interaction:lifts?.contact.interaction,
    canSave:lifts?.contact.canSave,ownsFloor:lifts?.contact.ownsFloor,
    carry(p){const [s,y,d]=onFlight(p),i=lane(d);if(i<0||s<.58||s>run-.58||Math.abs(y-k(s))>.19)return
      const k0=escalatorSpeed(run,rise)*(i===2?1:-1);return {x:tx*k0,z:tz*k0}},
  }
  function stationRoomCut(){
    const U=new Vector3(tx,0,tz),A=new Vector3(-tz,0,tx),p=new Vector3(...head),s=U.dot(p),d=A.dot(p)
    return [new Plane(U.clone().negate(),s+run-12.6),new Plane(U,-s-run-1.19),
      new Plane(A.clone().negate(),d+stripe-.05),new Plane(A,-d-other-.05),
      new Plane(new Vector3(0,-1,0),foot[1]+.028),new Plane(new Vector3(0,1,0),-foot[1]-5.75)]
  }
  function terrainCut(x?:number,z?:number,size=0){
    if(x!==undefined&&z!==undefined&&(x> -1742||x+size< -1771||z>755||z+size<739))return ''
    const f=(n:number)=>n.toFixed(7)
    const poly=plan.map(([s,d],i)=>{
      const [a,b]=plan[(i+1)%plan.length]
      return d===b?'':`if((${f(d)}>z)!=(${f(b)}>z)&&s<${f(s)}+(${f(a-s)})*(z-(${f(d)}))/(${f(b-d)})) inside=!inside;`
    }).join('')
    const shafts=lifts?harbourLiftDoors.map(a=>`||(abs(s-(${f(a)}))<.88&&z>${f(harbourLiftFront-.03)}&&z<${f(harbourLiftBack+.04)})`).join(''):''
    const aprons=[apronA,apronB].map(([[x,z],,[u,v]])=>`||(s>${f(x)}&&s<${f(u)}&&z>${f(z)}&&z<${f(v)})`).join('')
    const mouth=`vec2 m=worldPos.xz-vec2(${f(head[0])},${f(head[2])});float t=dot(m,vec2(${f(tx)},${f(tz)})),w=dot(m,vec2(${f(-tz)},${f(tx)}));`
    return `{vec2 q=worldPos.xz-vec2(${f(upper[0])},${f(upper[2])});float s=dot(q,vec2(${f(u)},${f(v)})),z=dot(q,vec2(${f(nx)},${f(nz)}));bool inside=false;${poly}${mouth}if(inside||(t>-.01&&t<8.7&&w> -3.79&&w<2.14)${aprons}${shafts})discard;}`
  }
  const belongs=(p:Point)=>{
    const [x,,z]=local(p),q:XY=[x,z],[s,y,d]=onFlight(p)
    return !!lifts?.contains(p)||(inHall(q)||planContains(q,apronA)||planContains(q,apronB))&&Math.abs(y-h(x,z))<.28||
      s>=-.083&&s<=run+.089&&d>=stripe-.035&&d<=other+.035&&Math.abs(y-k(s))<.29||
      s>=run-.036&&s<=run+4.36&&Math.abs(y-foot[1])<.14&&(planContains([s,d],lower)||nearDeck(p)&&Math.abs(d)<1.40)
  }
  const common={group:model,station:station.id,surfaceKey:'12-0',roomName:'Ruoholahti ticket hall',contact,pavementApron:.74,
    terrainCut,stationRoomCut,contains:belongs,
    additionalStationRoomCuts:lifts?()=>[lifts.roomCut()]:undefined,
    fitTile:(tile:Parameters<typeof cutStreetShell>[0])=>cutStreetShell(tile,{...shell,prisms:[
      {vertices:ceilingPlan.map(([s,d])=>xy(s,d)),y:[upper[1]-.02,ceil+.04]},
    ]}),
    streetSight(p:Point){const [s,y,d]=local(p);return (s<4.37||!!lifts&&d>=2.43&&d<harbourLiftFront+.03)&&y>upper[1]-1.92},
    update(clock:number){belt.update(clock);dial?.update(clock);lifts?.update();model.updateMatrixWorld(true)},
    dispose(){dial?.dispose();floorOff();stone?.dispose();wallOff();glassOff();fixturesOff();for(const d of textures)d();belt.dispose();lifts?.dispose();model.removeFromParent();model.clear()},
  }
  const a:StreetPortal={...common,entrance:HARBOUR_A,label:'A',threshold:harbourA,streetStart:walkStart(harbourA),streetName:'Itämerenkatu 14'}
  const b:StreetPortal={...common,entrance:HARBOUR_B,label:'B',threshold:harbourB,streetStart:walkStart(harbourB),streetName:'Itämerenkuja'}
  return {doors:[a,b] as const,probe,lifts,join:flight([run+4.17,foot[1],0])}
}
