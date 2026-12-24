import {CanvasTexture,Group,Mesh,MeshBasicMaterial,Plane,RepeatWrapping,ShapeUtils,SRGBColorSpace,Vector2,Vector3} from 'three'
import {Batch,stationFrame,type Station,type Point} from '../../parts/platforms/frame.js'
import {paint} from '../../parts/platforms/finishes.js'
import {createEscalator,escalatorHeight,escalatorSpeed,treadClearance} from '../../parts/escalator/index.js'
import {eastMeshProbe} from '../admission/mesh-probe.js'
import {cutStreetShell} from '../../parts/access/shell-opening.js'
import type {StreetPortal,StreetThreshold} from '../../parts/access/street-portal.js'
import type {StationContact} from '../../parts/access/walk-surface.js'
import {concourseSigns} from '../../parts/access/concourse-signs.js'
import {shotcrete} from './harbour-vault.js'
import {harbourFrieze,landingBoard} from './harbour-ceramic.js'
import {ticketHall,lightHall} from './harbour-hall.js'
import {suspendedClock} from '../west/clock.js'
import {westPanels} from '../west/panels.js'
import {HARBOUR_A,HARBOUR_B} from './junction.js'
import {bandRed,bandWhite} from '../../parts/platforms/symbols.js'
import {createHarbourLifts,harbourLiftBack,harbourLiftCarHalfWidth,harbourLiftDoors,harbourLiftFront} from './lifts.js'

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
type XY=[number,number]
const west=-17.48,south=6.45,stripe=-3.77,other=2.12,cap=6.47
const tubeCrown=(s:number,d:number)=>{
  const f=k(s),arch=.30*Math.sin(Math.PI*(d-stripe)/(other-stripe))
  return Math.min(upper[1]-.21,f+4.74+arch)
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
      k(s)<seaY+treadClearance&&tubeRoof(s,d)>seaY-.045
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
      float rhRoof=min(${n(upper[1]-.21)},rhFloor+4.74+rhArch);
      float rhSpring=rhFloor+${n(springHeight)};
      float rhSpan=min(${n(haunch)},${n(upper[1]-.21)}-rhSpring);
      float rhInset=min(rh.y-(${n(stripe)}),${n(other)}-rh.y);
      if(rhInset<rhSpan){
        float shift=1.-rhInset/rhSpan;
        rhRoof=mix(rhSpring,rhRoof,sqrt(1.-shift*shift));
      }
      if(rhFloor<${n(seaY+treadClearance)}&&rhRoof>${n(seaY-.045)})discard;
    }}`
}
const edge=(s:number,d:number):XY=>{
  const [x,,z]=local(flight([s,0,d]))
  return [x,z]
}
const left=edge(0,stripe),right=edge(0,other),rail=edge(cap,other)
const returnWall=-6.66,gradeStart=4.05
const hallFront:XY[]=[[west,left[1]],left]
const bay:XY[]=[[returnWall,harbourLiftFront],[returnWall,south],[west,south]]
const h=(_s:number,d:number)=>{
  const f=Math.max(0,Math.min(1,(d-gradeStart)/(south-gradeStart)))
  return upper[1]+(harbourB.point[1]-upper[1])*f*f*(3-2*f)
}
export const harbourHallPoint=(s:number,d=0):Point=>world([s,h(s,d),d])
const planContains=(p:XY,poly:XY[])=>poly.reduce((inside,[i,j],idx)=>{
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
    const tone=join?193:224+10*tiles[j]+21*(random()-.5)-(noise>.97?61:noise>.71?21:0)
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
  const landing:XY[]=lifts?[rail,[8.05,rail[1]],[8.05,harbourLiftFront]]:[right,[-1.1,harbourLiftFront]]
  const plan=[...hallFront,...(lifts?[right]:[]),...landing,...bay]
  const inHall=(p:XY)=>planContains(p,plan)
  const ceilingPlan=[...hallFront,edge(cap,stripe),rail,...landing.slice(lifts?1:0),...bay]
  const covered=(p:XY)=>planContains(p,ceilingPlan)
  model.name='Ruoholahti: Itämerenkatu and Itämerenkuja into one hall'
  const stone=hallStone(),wall=new Batch(world),glass=new Batch(world),fixtures=new Batch(world)
  const floor=new Batch(world,stone,undefined,([s,,d])=>[s/2.1,d/2.1])
  const relative=([s,y,d]:Point)=>world([s,y+upper[1],d])
  const skin=typeof document==='undefined'?undefined:westPanels(relative,station,'A',quality==='high')
  const dark=0x303435,pale=0xe6e5db,steel=0xa4a4a1,rock=0x616061,granite=0xdedbd1
  const body=wall.box.bind(wall)
  const sidesWall=new Batch(flight),detail=new Batch(flight)
  const bankBox=sidesWall.box.bind(sidesWall),bankTrim=detail.box.bind(detail)
  const ceil=upper[1]+3.63
  const meshLevels=Array.from({length:11},(_,i)=>gradeStart+(south-gradeStart)*i/10)
  const apronA:XY[]=[[west-1.2,-2.935],[west,-2.935],[west,1.535],[west-1.2,1.535]]
  const apronB:XY[]=[[-15.348,south],[-12.988,south],[-12.988,south+1.2],[-15.348,south+1.2]]
  const flatPlan:XY[]=[...plan.slice(0,-2),[returnWall,gradeStart],[west,gradeStart]]
  triangleFloor(floor,flatPlan,()=>upper[1],0xbdb9b2)
  for(let i=1;i<meshLevels.length;i++){
    const a=meshLevels[i-1],b=meshLevels[i]
    triangleFloor(floor,[[west,a],[returnWall,a],[returnWall,b],[west,b]],p=>h(...p),granite)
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
        face(glass,.48,3.44,0x7992a4)
        wall.quad(pt(a,ay+3.44),pt(b,by+3.44),pt(b,ceil),pt(a,ceil),dark)
        for(const y of [.45,1.68,2.84,3.397])face(fixtures,y,y+.047,steel)
        body(a[0],ay,a[1],.07,ceil-ay,.064,dark)
        if(i%3===0){
          body(a[0],ay,a[1]+.065,.36,ceil-ay,.32,0xcac8c0)
          if(skin)for(const y of [0,1.81]){
            const p=(s:number,h:number):Point=>[a[0]+s,h,a[1]+.229]
            skin.panel('tile',p(.18,y),p(-.18,y),p(-.18,y+1.81),p(.18,y+1.81),0xffffff,[.86,.65,1.17,.92],[0,.107,0,.93])
          }
        }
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
    outline(a,b,0xd6d4cc,A?[{axis:1,a:-4.17,b:2.77,height:3.22}]:B?[{axis:0,a:-15.348,b:-12.988,height:3.14}]:
      cabin?harbourLiftDoors.map(s=>({axis:0,a:s-.64,b:s+.64,height:2.16})):[],i===0)
  }
  const textures:(()=>void)[]=[]
  const hardware=new Batch(p=>p),signs=concourseSigns(hardware,station.fi,station.sv)
  const along:XY=[u,v],back:XY=[-u,-v],north:XY=[-nx,-nz],out:XY=[nx,nz]
  const xy=(s:number,d:number):XY=>{const [x,,z]=world([s,0,d]);return [x,z]}
  const doorA=upper[1]+2.25,doorB=harbourB.point[1]+2.24
  signs.face(xy(west-.151,-.7),along,doorA,2.88,.482,{letter:'A',fascia:true,lift:true,shelter:true})
  signs.face(xy(-14.168,south+.189),north,doorB,2.27,.435,{letter:'B',fascia:true,lift:true})
  signs.face(xy(west+.127,-.7),back,doorA,2.93,.48,['A','Itämerenkatu','Östersjögatan','↑'])
  signs.face(xy(-14.168,south-.131),out,doorB,2.26,.435,['B','Itämerenkuja','Östersjögränden','↑'])
  signs.face(xy(-10.65,south-.093),out,doorB+.224,3.54,.224,'name')
  signs.hanging(xy(-12.15,1.12),along,upper[1],2.42,'platform',['B','Itämerenkuja','Östersjögränden','←'],3.63)
  if(lifts){
    signs.face(xy(2.898,3.138),back,upper[1]+2.352,.914,.421,['A-B','','','↑'])
    signs.face(xy(5.35,harbourLiftFront-.147),out,upper[1]+2.566,3.65,.224,'name')
    signs.hanging(xy(7.84,12.65),back,foot[1],2.42,['A-B','Hissit','Hissar','→'],'platform',[3.9,3.74])
  }
  let dial:ReturnType<typeof suspendedClock>|undefined
  if(skin){
    const plain=new Batch(relative)
    dial=suspendedClock([-8.52,3.29,-.56],plain,relative,model)
    skin.panel('map',[-6.74,1.03,4.28],[-6.74,1.03,5.92],[-6.74,2.23,5.92],[-6.74,2.23,4.28])
    plain.box(-6.69,.99,5.1,.075,1.28,1.72,dark)
    for(let s=-17.27;s<8.05;s+=.65)for(let d=-5.74;d<6.32;d+=.65){
      if(!covered([s,d])||!covered([s+.65,d+.65])||!covered([s+.65,d])||!covered([s,d+.65]))continue
      const y=3.621
      skin.panel('grid',[s,y,d],[s+.65,y,d],[s+.65,y,d+.65],[s,y,d+.65],0xffffff,undefined,[0,1/7,0,.25])
    }
    textures.push(plain.finish(model))
  }
  const haze=quality==='high'&&typeof document!=='undefined'?paint(96,96,c=>{
    const glow=c.createRadialGradient(48,48,0,48,48,48)
    glow.addColorStop(0,'#ffffffff')
    glow.addColorStop(.2,'#ffffffa6')
    glow.addColorStop(.45,'#ffffff37')
    glow.addColorStop(1,'#ffffff00')
    c.fillStyle=glow
    c.fillRect(0,0,96,96)
  }):undefined
  const lightSpill=haze?new Batch(relative,haze):undefined
  const hall={west,south,north:left[1],returnWall,doorRise:harbourB.point[1]-upper[1],front:harbourLiftFront,lifts:withLifts,lanes:harbourLaneCenters}
  textures.push(ticketHall(model,relative,covered,([s,y,d])=>pt(edge(s,d),y),hall,skin,lightSpill))
  body((west+.23+left[0])/2,.965+upper[1],left[1]+.172,left[0]-west-.23,.058,.068,steel)
  for(let s=west+.79;s<left[0];s+=1.17)body(s,.94+upper[1],left[1]+.083,.044,.058,.167,steel)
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
  if(skin)textures.push(skin.finish(model))
  bankTrim(-2.51,upper[1]+.003,-.875,.155,.004,5.674,0xd7b56e)
  for(const d of [-3.64,1.89])bankTrim(-1.21,upper[1]+.003,d,2.43,.006,.137,0xcfac68)
  for(let j=0;j<38;j++){
    const s=-.938+j*.024,y=upper[1]+.004
    detail.quad([s,y,-3.55],[s+.023,y,-3.55],[s+.023,y,1.76],[s,y,1.76],j%2?0xa9a9a5:0x949390)
  }
  const lintel=tubeCrown(cap,stripe)
  // Match the lower covered roof to the head bulkhead. An elevated tunnel
  // crown let the baked road plane run across the first escalator flight.
  for(let j=0;j<12;j++){
    const a=stripe+(other-stripe)*j/12,b=stripe+(other-stripe)*(j+1)/12
    sidesWall.quad([cap,tubeCrown(cap,a),a],[cap,tubeCrown(cap,b),b],[cap,ceil,b],[cap,ceil,a],0xd7d8d0)
  }
  harbourFrieze(detail,cap-.015,lintel+.053,(stripe+other)/2,other-stripe-.067,ceil-lintel-.105,-1)
  const panelSpan=-1.24-stripe
  bankBox(cap+.055,upper[1]-.18,stripe+panelSpan/2,.095,3.8,panelSpan,0x53565a)
  for(let i=0;i<7;i++)bankTrim(cap+.103,upper[1]+.17+i*.49,stripe+panelSpan/2,.013,.018,panelSpan,dark)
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
      const y=(s:number)=>a<cap?upper[1]+.067:Math.min(tubeCrown(s,d),k(s)+springHeight)
      const h=Math.min(1.05,y(a)-f),t=Math.min(1.05,y(b)-g)
      sidesWall.quad([a,f-.2,d],[b,g-.2,d],[b,g+t,d],[a,f+h,d],0x9ca5a6,[.19,.25,r,l])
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
        const colour=go?0x6dffc2:0xff5750
        for(let j=0;j<12;j++)detail.quad(lens(j),lens(j+1),centre,centre,colour,[1,1,11,11])
        if(haze){
          const x=lensX+(s<1?-.012:.012),z=lensZ,t=y+2.284,r=.39
          if(s>1){
            const d=index===2?other-.076:stripe+.076
            const w=index===1?.26:.57
            halos.quad([x,t-.28,d],[x+1.33,t-.28,d],[x+1.33,t+.28,d],[x,t+.28,d],colour,[w,w,w,w])
          }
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
    // The bank's rounded crown ends against the square mouth.
    for(let j=0;j<8;j++){
      const rim=(i:number):Point=>{
        const z=d+Math.sign(centre-d)*curveSpan(run)*(1-Math.cos(i*Math.PI/16))
        return [run,tubeRoof(run,z),z]
      }
      const corner:Point=[run,foot[1]+4.75,d]
      sidesWall.quad(rim(j),rim(j+1),corner,corner,rock,[.5,.5,.4,.4])
    }
    for(const [y,h,c] of [[0,.22,steel],[.22,2.1,0xd1d7d4],[2.32,.22,bandWhite],[2.54,.23,bandRed],[2.77,3.98,rock]])
      bankBox(run+.61,foot[1]+y,d,1.23,h,.105,c,c===bandWhite||c===bandRed)
    const panel=(s:number,y:number):Point=>[run+s,foot[1]+y,d+Math.sign(centre-d)*.055]
    for(const s of [.04,.625]){
      const a=s+.585
      for(const [lo,hi,tint] of [[.22,.72,0xc1cabd],[.72,1.23,0xa3b4a9],[1.23,1.81,0xd3dccb],[1.81,2.32,0xc0d7d1]])
        detail.quad(panel(s,lo),panel(a,lo),panel(a,hi),panel(s,hi),tint,[.81,.76,1.33,1.15])
    }
    for(const s of [.04,.625,1.21])bankTrim(run+s,foot[1]+.22,d,.029,2.1,.138,steel)
    for(let j=0;j<7;j++)bankTrim(run+.084+.17*j,foot[1]+2.77,d,.068,.71,.12,0x242931)
    for(const offset of [.16,.72,1.12]){
      bankTrim(run+offset,foot[1]+.47,d,.023,.109,.127,0x707877)
      bankTrim(run+offset,foot[1]+1.89,d,.023,.109,.127,0x707877)
    }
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
    if(quality==='high'&&stone)lightHall(paving.material,along,hall,edge)
  }
  textures.push(sidesWall.finish(model))
  const wallOff=wall.finish(model),glassOff=glass.finish(model,.17)
  // Dynamic cabins and their doors have analytic world-space contact; the
  // ordinary hall ray mesh must never cache a moving car at its spawn floor.
  lifts?.group.removeFromParent()
  const probe=eastMeshProbe(model),fixturesOff=fixtures.finish(model)
  textures.push(detail.finish(model))
  if(haze&&lightSpill)textures.push(lightSpill.finish(model,.27),halos.finish(model,.61),()=>haze.dispose())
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
    const poly=ceilingPlan.map(([s,d],i)=>{
      const [a,b]=ceilingPlan[(i+1)%ceilingPlan.length]
      return d===b?'':`if((${f(d)}>z)!=(${f(b)}>z)&&s<${f(s)}+(${f(a-s)})*(z-(${f(d)}))/(${f(b-d)})) inside=!inside;`
    }).join('')
    const shafts=lifts?harbourLiftDoors.map(a=>`||(abs(s-(${f(a)}))<.88&&z>${f(harbourLiftFront-.03)}&&z<${f(harbourLiftBack+.04)})`).join(''):''
    const aprons=[apronA,apronB].map(([[x,z],,[u,v]])=>`||(s>${f(x)}&&s<${f(u)}&&z>${f(z)}&&z<${f(v)})`).join('')
    return `{vec2 q=worldPos.xz-vec2(${f(upper[0])},${f(upper[2])});float s=dot(q,vec2(${f(u)},${f(v)})),z=dot(q,vec2(${f(nx)},${f(nz)}));bool inside=false;${poly}if(inside${aprons}${shafts})discard;}`
  }
  const belongs=(p:Point)=>{
    const [x,,z]=local(p),q:XY=[x,z],[s,y,d]=onFlight(p)
    return !!lifts?.contains(p)||(inHall(q)||planContains(q,apronA)||planContains(q,apronB))&&Math.abs(y-h(x,z))<.28||
      s>=-.083&&s<=run+.089&&d>=stripe-.035&&d<=other+.035&&Math.abs(y-k(s))<.29||
      s>=run-.036&&s<=run+4.36&&Math.abs(y-foot[1])<.14&&(planContains([s,d],lower)||nearDeck(p)&&Math.abs(d)<1.40)
  }
  const common={group:model,station:station.id,
    departureScreens:[{at:flight([-.33,upper[1]+2.49,.9]),bearing:Math.atan2(tx,-tz),width:1.17}],
    surfaceKey:'12-0',roomName:'Ruoholahti ticket hall',contact,pavementApron:.74,
    terrainCut,stationRoomCut,contains:belongs,
    streetMove(from:Point,x:number,z:number):false|undefined{
      const target:Point=[x,from[1],z], [s,y,d]=local(target)
      if(Math.abs(y-upper[1])>.48||s<west-2||s>8.5||d<left[1]-.65||d>south+.5)return
      if(covered([s,d])||probe.body(from,target,false))return false
    },
    additionalStationRoomCuts:lifts?()=>[lifts.roomCut()]:undefined,seaCut:lifts?harbourNativeSeaCut:undefined,
    fitTile:(tile:Parameters<typeof cutStreetShell>[0])=>cutStreetShell(tile,{...shell,prisms:[
      {vertices:ceilingPlan.map(([s,d])=>xy(s,d)),y:[upper[1]-.02,ceil+.04]},
    ]}),
    streetSight(p:Point){return p[1]>upper[1]-1.92},
    update(clock:number){belt.update(clock);dial?.update(clock);lifts?.update();model.updateMatrixWorld(true)},
    dispose(){dial?.dispose();floorOff();stone?.dispose();wallOff();glassOff();fixturesOff();for(const d of textures)d();belt.dispose();lifts?.dispose();model.removeFromParent();model.clear()},
  }
  const a:StreetPortal={...common,entrance:HARBOUR_A,label:'A',threshold:harbourA,streetStart:walkStart(harbourA),streetName:'Itämerenkatu 14'}
  const b:StreetPortal={...common,entrance:HARBOUR_B,label:'B',threshold:harbourB,streetStart:walkStart(harbourB),streetName:'Itämerenkuja'}
  return {doors:[a,b] as const,probe,lifts,join:flight([run+4.17,foot[1],0])}
}
