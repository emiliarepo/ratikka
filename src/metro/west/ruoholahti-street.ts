import {CanvasTexture,Float32BufferAttribute,Group,Mesh,MeshBasicMaterial,Plane,RepeatWrapping,ShapeUtils,SRGBColorSpace,Vector2,Vector3} from 'three'
import {Batch,stationFrame,type Station,type Point} from '../stations/frame.js'
import {createEscalator,escalatorHeight,escalatorSpeed} from '../escalator/index.js'
import {eastMeshProbe} from '../east-access/mesh-probe.js'
import {cutStreetShell} from '../access/shell-opening.js'
import type {StreetPortal,StreetThreshold} from '../access/street-portal.js'
import type {StationContact} from '../access/walk-surface.js'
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
export const foot:Point=[-1692.751,-22,741.534]
const rise=upper[1]-foot[1],run=Math.hypot(foot[0]-upper[0],foot[2]-upper[2])
const u=(foot[0]-upper[0])/run,v=(foot[2]-upper[2])/run
const nx=-v,nz=u
const world=([s,y,d]:Point):Point=>[upper[0]+u*s+nx*d,y,upper[2]+v*s+nz*d]
const local=([x,y,z]:Point):Point=>[(x-upper[0])*u+(z-upper[2])*v,y,(x-upper[0])*nx+(z-upper[2])*nz]
const k=(s:number)=>foot[1]+escalatorHeight(run-s,run,rise)
export const harbourTravel=run
export const harbourLaneCenters=[-2.7,-.9,.9] as const
export const harbourFlight=(s:number,d=0):Point=>world([s,k(s),d])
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
// The existing city water is +.20 m. Cover only the two actual lift air
// rectangles and the narrow part of the covered bank between treads and
// the existing roof. No new terrain, floor, doorway or travel geometry.
const seaY=.20,shaftEdge=harbourLiftCarHalfWidth+.048
const seaLinearLo=7,seaLinearHi=24
const seaSlope=k(12)-k(11),seaIntercept=k(11)-11*seaSlope
export function harbourNativeSeaContains(x:number,z:number){
  const [s,,d]=local([x,seaY,z])
  return harbourLiftDoors.some(m=>Math.abs(m-s)<shaftEdge&&d>harbourLiftFront-.033&&d<harbourLiftBack+.033)||
    s>seaLinearLo&&s<seaLinearHi&&d>stripe&&d<other&&
      k(s)<seaY+.045&&tubeCrown(s,d)>seaY-.045
}
export function harbourNativeSeaCut(){
  const n=(v:number)=>v.toFixed(9)
  const shafts=harbourLiftDoors.map(m=>`abs(rh.x-(${n(m)}))<${n(shaftEdge)}`).join('||')
  return `{vec2 rhP=vSurface.xz-vec2(${n(upper[0])},${n(upper[2])});
    vec2 rh=vec2(dot(rhP,vec2(${n(u)},${n(v)})),dot(rhP,vec2(${n(nx)},${n(nz)})));
    if((${shafts})&&rh.y>${n(harbourLiftFront-.033)}&&rh.y<${n(harbourLiftBack+.033)})discard;
    if(rh.x>${n(seaLinearLo)}&&rh.x<${n(seaLinearHi)}&&rh.y>${n(stripe)}&&rh.y<${n(other)}){
      float rhFloor=${n(seaIntercept)}+(${n(seaSlope)})*rh.x;
      float rhArch=.30*sin(3.141592654*(rh.y-(${n(stripe)}))/${n(other-stripe)});
      float rhRoof=max(rhFloor+2.18+rhArch,min(${n(upper[1]-.21)},rhFloor+4.74+rhArch));
      if(rhFloor<${n(seaY+.045)}&&rhRoof>${n(seaY-.045)})discard;
    }}`
}
const streetHall:XY[]=[
  [west,-3.22],[-15.55,-3.22],[-10.8,-3.36],[-6.63,-4.39],[-1.85,-4.39],[0,-3.77],[0,2.12],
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
  for(const [a,b,c] of ShapeUtils.triangulateShape(poly.map(p=>new Vector2(...p)),[])){
    const A=pt(poly[a],y(poly[a])), B=pt(poly[b],y(poly[b])), C=pt(poly[c],y(poly[c]))
    batch.quad(A,B,C,C,tint)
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
  const lifts=withLifts?createHarbourLifts({world,local,levels:[upper[1],foot[1]]}):undefined
  if(lifts)model.add(lifts.group)
  const plan:XY[]=lifts?[...streetHall.slice(0,7),[0,2.28],[7.56,2.26],[8.05,2.74],
    [8.05,harbourLiftFront],[.66,harbourLiftFront],[-1.13,4.13],...streetHall.slice(8)]:streetHall
  const inHall=(p:XY)=>planContains(p,plan)
  model.name='Ruoholahti: Itämerenkatu and Itämerenkuja into one hall'
  const stone=hallStone(),wall=new Batch(world),floor=new Batch(world,stone),glass=new Batch(world),fixtures=new Batch(world)
  const dark=0x3b4649, pale=0xe6e5db,steel=0x879193,rock=0x54595a,granite=0xbdbbb2
  const body=wall.box.bind(wall),trim=fixtures.box.bind(fixtures)
  const ceil=upper[1]+3.63
  const meshLevels=[2.80,3.075,3.35,3.69,4.06,4.44,4.82,5.2,5.57,5.95,6.23,6.45]
  const apronA:XY[]=[[west-1.2,-2.935],[west,-2.935],[west,1.535],[west-1.2,1.535]]
  const apronB:XY[]=[[-15.348,south],[-12.988,south],[-12.988,south+1.2],[-15.348,south+1.2]]
  // Split B's short grade into actual rendered cuts; the rest of the hall is
  // flat. No floor correction moves the player off either original pavement.
  const gradeIndex=plan.findIndex(p=>p[1]===south)
  const flatPlan:XY[]=[...plan.slice(0,gradeIndex),[-12.80,2.8],[-15.47,2.8],...plan.slice(gradeIndex+2)]
  triangleFloor(floor,flatPlan,()=>upper[1],granite)
  for(let i=1;i<meshLevels.length;i++){
    const a=meshLevels[i-1],b=meshLevels[i]
    const l=(d:number)=>-15.47+(d-2.80)*.04/(south-2.80)
    const r=(d:number)=>-12.80-(d-2.80)*.12/(south-2.80)
    triangleFloor(floor,[[l(a),a],[r(a),a],[r(b),b],[l(b),b]],p=>h(...p),granite)
  }
  for(const p of [apronA,apronB])triangleFloor(floor,p,q=>h(...q),granite)
  triangleFloor(wall,plan,()=>ceil,0x32383d)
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
        face(wall,0,.17,0x798080);face(glass,.17,2.71,0x9eb5bc);face(wall,2.71,3.55,dark)
        for(const y of [.16,1.03,2.63])face(fixtures,y,y+.055,steel)
        body(a[0],ay,a[1],.07,ceil-ay,.064,dark)
      }else{
        face(wall,0,.14,0x676866);face(wall,.14,1.73,tint)
        wall.quad(pt(a,ay+1.739),pt(b,by+1.739),pt(b,ceil),pt(a,ceil),tint,[.8,.83,.95,.96])
        for(const y of [.485,.86,1.28,2.15,2.57,3.02])face(fixtures,y,y+.009,0x9b9d97)
      }
    }
  }
  for(let i=0;i<plan.length;i++){
    const a=plan[i],b=plan[(i+1)%plan.length]
    if(a[0]===0&&b[0]===0)continue
    const A=a[0]===west&&b[0]===west,B=a[1]===south&&b[1]===south
    const cabin=withLifts&&a[1]===harbourLiftFront&&b[1]===harbourLiftFront
    outline(a,b,0xb8bab2,A?[{axis:1,a:-2.935,b:1.535}]:B?[{axis:0,a:-15.348,b:-12.988}]:
      cabin?harbourLiftDoors.map(s=>({axis:0,a:s-.64,b:s+.64,height:2.16})):[],A||B||i<5)
  }
  const textures:(()=>void)[]=[]
  function sign(a:Point,b:Point,caption:string,note:string,height=.46){
    if(typeof document==='undefined')return
    const canvas=document.createElement('canvas');canvas.width=768;canvas.height=100
    const c=canvas.getContext('2d')!
    c.fillStyle='#ca2b21';c.fillRect(0,0,768,62);c.fillStyle='#f2f1e6';c.fillRect(0,62,768,38)
    c.font='700 38px sans-serif';c.fillStyle='#fff';c.fillText(caption,22,45,730)
    c.font='700 26px sans-serif';c.fillStyle='#174453';c.fillText(note,22,90,730)
    const t=new CanvasTexture(canvas);t.colorSpace=SRGBColorSpace;const bch=new Batch(world,t)
    bch.quad(a,b,[b[0],b[1]+height,b[2]],[a[0],a[1]+height,a[2]],0xffffff)
    const d=bch.finish(model);textures.push(()=>{d();t.dispose()})
  }
  // The street-facing spread is broad and recessed; the side door is not
  // a cloned station. Frames, awnings and outside posts are at real heights.
  sign([west-.034,6.45,-3.09],[west-.034,6.45,1.63],'M  Ruoholahti · Gräsviken','A   Itämerenkatu · Östersjögatan')
  sign([-15.47,6.48,south+.039],[-12.86,6.48,south+.039],'M  Ruoholahti','B   Itämerenkuja · Östersjögränden',.37)
  for(const z of [-3.04,1.63])body(west-.036,upper[1],z,.091,2.83,.093,dark)
  body(west-.047,upper[1]+2.71,-.72,.173,.14,4.77,steel)
  body(west+.45,upper[1]+3.59,-.73,4.36,.225,6.26,dark)
  for(let x=west-1.51;x<west+2.55;x+=.21)trim(x,upper[1]+3.568,-.73,.037,.054,6.22,0x677372)
  for(const z of [-3.59,2.31])body(west-1.42,upper[1]-.045,z,.194,3.7,.194,0x484b4b)
  for(const s of [-15.42,-12.91])body(s,harbourB.point[1],south+.033,.073,2.71,.096,dark)
  body(-14.18,6.46,south,.2,.078,2.57,steel)
  body(-14.18,harbourB.point[1]+3.13,south-.12,2.76,.17,1.65,dark)
  for(let s=-16.55;s<-.82;s+=.65)for(let d=-3.14;d<3.24;d+=.65){
    if(!inHall([s,d])||!inHall([s+.57,d+.52]))continue
    trim(s+.28,ceil-.027,d,.56,.026,.014,0x8f9290)
    trim(s,ceil-.026,d+.27,.014,.026,.54,0x8f9290)
    if(Math.round((s+16.55)/.65)%4===0&&d<2.65)trim(s+.28,ceil-.042,d+.277,.209,.033,.445,0xf7f6e9)
  }
  for(const s of [-8.3,-5.06,-2.03])for(const d of [-3.01,3.22]){
    if(!inHall([s,d]))continue
    const n=quality==='high'?22:12,r=.16
    for(let j=0;j<n;j++){
      const a=j/n*2*Math.PI,b=(j+1)/n*2*Math.PI
      const p=(t:number,y:number):Point=>[s+r*Math.cos(t),y,d+r*Math.sin(t)]
      wall.quad(p(a,upper[1]),p(b,upper[1]),p(b,ceil),p(a,ceil),0x8b979a,
        [.5+Math.cos(a)**4*.36,.5+Math.cos(b)**4*.36,.71+Math.cos(b)**4*.28,.71+Math.cos(a)**4*.28])
    }
  }
  for(const d of [-2.14,0,1.76]){
    trim(-2.48,upper[1],d,.159,.9,.151,0x798682)
    trim(-2.52,upper[1]+.84,d,.22,.22,.24,0x0872ab)
    trim(-2.635,upper[1]+.94,d,.034,.036,.138,0xe0eef0)
  }
  // Stored as distinct, closed modeled lift doors, not fake interactive
  // transfers or an invented east exit through the opposite tunnel.
  if(!withLifts)for(const s of [-3.2,-1.83]){
    body(s,upper[1]+.018,3.89,1.16,2.55,.18,0x646c6c)
    trim(s,upper[1]+.05,3.78,1.06,2.28,.04,0x8a918e)
    trim(s,upper[1]+.05,3.752,.015,2.28,.022,dark)
    trim(s-.62,upper[1]+1.02,3.73,.087,.23,.04,0x176583)
  }
  sign([-1.8,6.25,-1.46],[-1.8,6.25,1.35],'Ruoholahti · Gräsviken','Itään · Österut     Länteen · Västerut')
  // The glazed hall stops at the actual bank bulkhead: the street and
  // office façades may be visible to the left through real glazing but not
  // through an invented opening above the stairs.
  const lintel=5.16
  wall.quad([0,ceil,stripe],[cap,ceil,stripe],[cap,ceil,other],[0,ceil,other],0x454a4d)
  // Match the lower covered roof to the head bulkhead. An elevated tunnel
  // crown let the baked road plane run across the first escalator flight.
  for(let j=0;j<12;j++){
    const a=stripe+(other-stripe)*j/12,b=stripe+(other-stripe)*(j+1)/12
    wall.quad([cap,tubeCrown(cap,a),a],[cap,tubeCrown(cap,b),b],[cap,ceil,b],[cap,ceil,a],0xd7d8d0)
    fixtures.quad([cap-.023,4.74,a],[cap-.023,4.74,b],[cap-.023,5.12,b],[cap-.023,5.12,a],0x455a64)
  }
  for(const d of [stripe,other])wall.quad([0,upper[1],d],[cap,k(cap)+1.13,d],[cap,ceil,d],[0,ceil,d],0xc2c8c7)
  // Original stepping blocks in the maritime blue/white palette, not a
  // reproduction of the protected installation's full maze design.
  const tiles=.144
  for(let i=0;i<39;i++)for(let j=0;j<14;j++){
    const x=stripe+.14+i*tiles,y=lintel+.11+j*tiles
    const band=(i*2+Math.abs(i-18)+j*3)%23
    const tint=band<5&&j>1&&j<12?0x204868:band<8?0xa0b3b9:0xe2e5dc
    fixtures.quad([cap-.012,y,x],[cap-.012,y,x+tiles-.003],[cap-.012,y+tiles-.003,x+tiles-.003],
      [cap-.012,y+tiles-.003,x],tint)
  }
  const belt=createEscalator({run,rise,width:5.4,lanes:3,quality})
  belt.group.position.set(...foot);belt.group.rotation.y=Math.atan2(v,-u);model.add(belt.group)
  const N=Math.ceil(run/(quality==='high'?1.19:1.49))
  const stations=[cap,...Array.from({length:N+1},(_,i)=>i*run/N)].sort((a,b)=>a-b)
  for(let i=1;i<stations.length;i++){
    const a=stations[i-1],b=stations[i],f=k(a),g=k(b),sideL=stripe,sideR=other
    const lining=(s:number)=>upper[1]-k(s)<.85?Math.max(1,upper[1]+.85-k(s)):Math.min(5.0,upper[1]+1.52-k(s))
    for(const d of [sideL,sideR]){
      const A=lining(a),B=lining(b)
      wall.quad([a,f-.2,d],[b,g-.2,d],[b,g+B,d],[a,f+A,d],d<0?0xc4cdd0:0x9aadaf,[.85,.91,.81,.78])
      for(let j=0;j<5;j++){
        const t=.37+j*.69
        if(t+.36<Math.min(A,B))fixtures.quad([a,f+t,d*.998],[b,g+t+.13,d*.998],
          [b,g+t+.48,d*.998],[a,f+t+.34,d*.998],(i+3*j)%7<=1?0x254a6b:(i+j)%4===1?0x9eb6c0:0xc0c8c9)
      }
      const e=Math.min(2.26,A-.013),l=Math.min(2.26,B-.013)
      fixtures.quad([a,f+e-.057,d*.995],[b,g+l-.057,d*.995],[b,g+l,d*.995],[a,f+e,d*.995],0xf3f4ea)
    }
    if(a>=cap){
      for(let j=0;j<12;j++){
        const z=sideL+(sideR-sideL)*j/12,d=sideL+(sideR-sideL)*(j+1)/12
        wall.quad([a,tubeCrown(a,z),z],[b,tubeCrown(b,z),z],[b,tubeCrown(b,d),d],[a,tubeCrown(a,d),d],rock)
      }
      if(i%4===1)for(const d of [-2.04,.61]){
        const p=tubeCrown(a,d)-.035,q=tubeCrown(b,d)-.035
        fixtures.quad([a,p,d-.054],[b,q,d-.054],[b,q,d+.054],[a,p,d+.054],0xe9efed)
      }
    }
  }
  // Photo-matched transverse fluorescent strips sharpen the suspended grid
  // without introducing fake lamps floating in the doorway void.
  for(const s of [-14.8,-12.16,-9.51,-6.9,-4.27,-1.66])
    for(const d of [-1.27,.21])trim(s,ceil-.048,d,.13,.034,1.41,0xf8f4e7)
  if(lifts){
    // Continue the red enamel band and ceiling fixture scale seen on the
    // real lift flank, while the physically narrow corridor stays readable.
    fixtures.quad([.015,6.38,2.297],[7.52,6.38,2.281],[7.52,6.525,2.281],[.015,6.525,2.297],0xbc2b24)
    for(const s of [.64,2.07,3.50,4.93,6.36,7.62])trim(s,ceil-.052,2.958,.126,.045,1.08,0xf9f6ef)
  }
  const lower:XY[]=[[run,stripe],[run,other],[run+1.8,2.05],[run+4.35,1.41],[run+4.35,-1.49],[run+1.75,-3.65]]
  triangleFloor(floor,lower,()=>foot[1],granite)
  for(const s of sides){
    const u=s<0?stripe:other,v=s<0?-1.49:1.41
    wall.quad([run,foot[1],u],[run+4.33,foot[1],v],[run+4.33,foot[1]+4.62,v],[run,foot[1]+4.92,u],0x647583)
  }
  const floorOff=floor.finish(model)
  if(stone){
    const tile=(model.children.at(-1) as Mesh).geometry,pos=tile.getAttribute('position'),uv:number[]=[]
    for(let i=0;i<pos.count;i++){
      const [s,,d]=local([pos.getX(i),pos.getY(i),pos.getZ(i)]);uv.push(s/2.10,d/2.10)
    }
    tile.setAttribute('uv',new Float32BufferAttribute(uv,2))
  }
  const wallOff=wall.finish(model),glassOff=glass.finish(model)
  const pane=model.children.at(-1) as Mesh<never,MeshBasicMaterial>
  pane.material.transparent=true;pane.material.opacity=.2;pane.material.depthWrite=false
  // Dynamic cabins and their doors have analytic world-space contact; the
  // ordinary hall ray mesh must never cache a moving car at its spawn floor.
  lifts?.group.removeFromParent()
  const probe=eastMeshProbe(model),fixturesOff=fixtures.finish(model)
  if(lifts)model.add(lifts.group)
  const nearDeck=(q:Point)=>{
    const [s,,d]=local(q)
    return s>=run+2.64&&s<=run+5.62&&Math.abs(d)<1.69&&Math.abs(q[1]-foot[1])<.207
  }
  function deckFloor(p:Point,x:number,z:number){
    const q:Point=[x,p[1],z],f=island.local([x,foot[1],z])
    if(!nearDeck(q)||f[0]<.55||f[0]>island.length-.55||Math.abs(f[2])>island.half(f[0])-.52)return
    const rendered=island.world(f)
    if(Math.hypot(rendered[0]-x,rendered[2]-z)<.025)return foot[1]
  }
  const lane=(d:number)=>harbourLaneCenters.findIndex(m=>Math.abs(m-d)<.435)
  const contact:StationContact={
    floor(p,x,z){
      const fromLift=lifts?.contact.floor(p,x,z)
      if(fromLift!==undefined)return fromLift
      const [s,y,d]=local([x,p[1],z]),[a,,b]=local(p)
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
    carry(p){const [s,y,d]=local(p),i=lane(d);if(i<0||s<.58||s>run-.58||Math.abs(y-k(s))>.19)return
      const k0=escalatorSpeed(run,rise)*(i===2?1:-1);return {x:u*k0,z:v*k0}},
  }
  function stationRoomCut(){
    const U=new Vector3(u,0,v),A=new Vector3(nx,0,nz),p=new Vector3(...upper),s=U.dot(p),d=A.dot(p)
    return [new Plane(U.clone().negate(),s+run-10.5),new Plane(U,-s-run-4.44),
      new Plane(A.clone().negate(),d+stripe-.05),new Plane(A,-d-other-.05),
      new Plane(new Vector3(0,-1,0),foot[1]+.028),new Plane(new Vector3(0,1,0),-foot[1]-5.42)]
  }
  function terrainCut(x?:number,z?:number,size=0){
    if(x!==undefined&&z!==undefined&&(x> -1742||x+size< -1771||z>755||z+size<740))return ''
    const f=(n:number)=>n.toFixed(7)
    const poly=plan.map(([s,d],i)=>{
      const [a,b]=plan[(i+1)%plan.length]
      return d===b?'':`if((${f(d)}>z)!=(${f(b)}>z)&&s<${f(s)}+(${f(a-s)})*(z-(${f(d)}))/(${f(b-d)})) inside=!inside;`
    }).join('')
    const shafts=lifts?harbourLiftDoors.map(a=>`||(abs(s-(${f(a)}))<.88&&z>${f(harbourLiftFront-.03)}&&z<${f(harbourLiftBack+.04)})`).join(''):''
    return `{vec2 q=worldPos.xz-vec2(${f(upper[0])},${f(upper[2])});float s=dot(q,vec2(${f(u)},${f(v)})),z=dot(q,vec2(${f(nx)},${f(nz)}));bool inside=false;${poly}if(inside||(s>0.&&s<8.7&&z> -3.79&&z<2.14)${shafts})discard;}`
  }
  const belongs=(p:Point)=>{
    const [s,y,d]=local(p),q:XY=[s,d]
    return !!lifts?.contains(p)||(inHall(q)||planContains(q,apronA)||planContains(q,apronB))&&Math.abs(y-h(s,d))<.28||
      s>=-.083&&s<=run+.089&&d>=stripe-.035&&d<=other+.035&&Math.abs(y-k(s))<.29||
      s>=run-.036&&s<=run+4.36&&Math.abs(y-foot[1])<.14&&(planContains(q,lower)||nearDeck(p)&&Math.abs(d)<1.40)
  }
  const common={group:model,station:station.id,surfaceKey:'12-0',roomName:'Ruoholahti ticket hall',contact,pavementApron:.74,
    terrainCut,stationRoomCut,contains:belongs,
    additionalStationRoomCuts:lifts?()=>[lifts.roomCut()]:undefined,
    fitTile:(tile:Parameters<typeof cutStreetShell>[0])=>cutStreetShell(tile,lifts?{...shell,boxes:[...shell.boxes,
      [[-1756.42,3.73,747.0],[-1742.92,3.94,751.16]]]}:shell),
    streetSight(p:Point){const [s,y,d]=local(p);return (s<4.37||!!lifts&&d>=2.43&&d<harbourLiftFront+.03)&&y>upper[1]-1.92},
    update(clock:number){belt.update(clock);lifts?.update();model.updateMatrixWorld(true)},
    dispose(){floorOff();stone?.dispose();wallOff();glassOff();fixturesOff();for(const d of textures)d();belt.dispose();lifts?.dispose();model.removeFromParent();model.clear()},
  }
  const a:StreetPortal={...common,entrance:HARBOUR_A,label:'A',threshold:harbourA,streetStart:walkStart(harbourA),streetName:'Itämerenkatu 14'}
  const b:StreetPortal={...common,entrance:HARBOUR_B,label:'B',threshold:harbourB,streetStart:walkStart(harbourB),streetName:'Itämerenkuja'}
  return {doors:[a,b] as const,probe,lifts,join:world([run+4.17,foot[1],0])}
}
