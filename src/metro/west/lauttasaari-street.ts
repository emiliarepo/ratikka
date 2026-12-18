import {gyldenGround as aSurface,gyldenHall as intermediate,gyldenAxes,gyldenVertical,gyldenInclines,otavantieSecond} from './lauttasaari-lifts.js'
import {joinStationContact} from '../access/street-portal.js'
import {concourseSigns} from '../access/concourse-signs.js'
import {inclineHalf} from '../access/inclined-lift.js'
import {CanvasTexture,Float32BufferAttribute,Group,Mesh,Plane,RepeatWrapping,SRGBColorSpace,Vector3} from 'three'
import {cellKey,localSurface,type Tile} from '../../core/spatial.js'
import {Batch,stationFrame,type Point,type Station} from '../stations/frame.js'
import {createEscalator,escalatorHeight,escalatorSpeed} from '../escalator/index.js'
import {eastMeshProbe} from '../east-access/mesh-probe.js'
import type {StationContact} from '../access/walk-surface.js'
import type {StreetPortal,StreetThreshold} from '../access/street-portal.js'
import {cutStreetShell} from '../access/shell-opening.js'
import {createOtavantieIncline,otavantieIncline,otavantieUpperPocket,otavantieUpperHole,otavantieLowerSill,otavantieLowerWidth,otavantieLowerDoorEnd,otavantieInclineSeaCut} from './lauttasaari-incline-b.js'

export const lauttasaariStation='1000118'
export const gyldenDoor='n4169114696',otavantieDoor='n4709018766'
export {lauttisUpperWest,lauttisUpperEast} from './lauttasaari-b-admission.js'
import {lauttisUpperWest,lauttisUpperEast} from './lauttasaari-b-admission.js'
export function localLauttasaariStreet(host=globalThis.location?.hostname,search=globalThis.location?.search){
  const flags=new URLSearchParams(search)
  return ['localhost','127.0.0.1','[::1]'].includes(host)&&flags.has('qa')&&flags.has('lauttasaari-street')
}
export const gyldenShell='b794096'
const otavantieOpening={
  owner:'b793163',tile:'-19_5',sourceFaces:83,
  sourceSha256:'53705a09f703fff74c7b78e00807c189cdf03cbbc6ff68decb5e6b2db6552861',
  // This packed face covers the whole glass insertion. Remove only the
  // tiled plinth where the authored station actually intersects it, never
  // the apartments, their glazing, or the mall's other sides.
  boxes:[
    [[-3648.3,5.88,1107.7],[-3645.2,11.7,1119.16]],
    [[-3646.13,5.88,1118.2],[-3643.04,10.22,1122.76]],
    [[-3645.35,5.88,1120.05],[-3637.71,10.22,1122.72]],
  ],
} as const
type XY=[number,number]
type Area=XY[]
type BuildingLevel={add:Area[];holes:Area[]}
const add=(a:XY,b:XY,t=1):XY=>[a[0]+b[0]*t,a[1]+b[1]*t]
const diff=(a:XY,b:XY):XY=>[a[0]-b[0],a[1]-b[1]]
const dot=(a:XY,b:XY)=>a[0]*b[0]+a[1]*b[1]
const cross=(a:XY,b:XY)=>a[0]*b[1]-a[1]*b[0]
const plan=(p:Point):XY=>[p[0],p[2]]
const at=(p:XY,y:number):Point=>[p[0],y,p[1]]
const unit=(a:XY):XY=>{const d=Math.hypot(...a);return [a[0]/d,a[1]/d]}
const lerp=(a:XY,b:XY,t:number)=>add(a,diff(b,a),t)
const perp=(a:XY):XY=>[-a[1],a[0]]
const sqm=(a:XY)=>dot(a,a)
const delta=(a:number,b:number)=>Math.abs(a-b)
function strip(a:XY,b:XY,w:number,v=w):Area{
  const n=perp(unit(diff(b,a)))
  return [add(a,n,-w),add(b,n,-v),add(b,n,v),add(a,n,w)]
}
const disk=(c:XY,rx:number,rz=rx,side=32):Area=>Array.from({length:side},(_,i)=>[
  c[0]+rx*Math.cos(i*2*Math.PI/side),c[1]+rz*Math.sin(i*2*Math.PI/side),
])
function contains(area:Area,[x,z]:XY){
  let value=false
  for(let i=0,j=area.length-1;i<area.length;j=i++){
    const [a,b]=area[i],[c,d]=area[j]
    if((b>z)!==(d>z)&&x<(c-a)*(z-b)/(d-b)+a)value=!value
  }
  return value
}
const inside=(l:BuildingLevel,p:XY)=>l.add.some(a=>contains(a,p))&&!l.holes.some(a=>contains(a,p))
function edges(level:BuildingLevel){
  return [...level.add,...level.holes].flatMap(a=>a.map((p,i)=>[p,a[(i+1)%a.length]] as [XY,XY]))
}
function cutting(a:XY,b:XY,c:XY,d:XY):number|undefined{
  const m=diff(b,a),n=diff(d,c),factor=cross(m,n),p=diff(c,a)
  if(Math.abs(factor)<1e-8)return
  const v=cross(p,m)/factor,t=cross(p,n)/factor
  if(t>0&&t<1&&v>=0&&v<=1)return t
}
// Sweep an authored set of modest convex plan regions by all vertex and crossing
// abscissae. The floor is a union, never coplanar overlapping seams at a branch.
function surfaces(level:BuildingLevel,b:Batch,height:(p:XY)=>number,color:number,breaks:readonly number[]=[]){
  const es=edges(level),xs=es.map(([a])=>a[0]).concat(breaks)
  for(const [p,q] of es)for(const [r,s] of es){
    const t=cutting(p,q,r,s)
    if(t!==undefined)xs.push(lerp(p,q,t)[0])
  }
  xs.sort((a,b)=>a-b)
  for(let i=1;i<xs.length;i++){
    const l=xs[i-1],r=xs[i];if(r-l<1e-6)continue
    const m=(l+r)/2
    const heightOn=(e:[XY,XY],x:number)=>e[0][1]+(x-e[0][0])*(e[1][1]-e[0][1])/(e[1][0]-e[0][0])
    const active=es.filter(([a,b])=>(a[0]>m)!==(b[0]>m)).sort((a,b)=>heightOn(a,m)-heightOn(b,m))
    for(let j=1;j<active.length;j++){
      const a=active[j-1],d=active[j]
      if(!inside(level,[m,(heightOn(a,m)+heightOn(d,m))/2]))continue
      const p:Area=[[l,heightOn(a,l)],[r,heightOn(a,r)],[r,heightOn(d,r)],[l,heightOn(d,l)]]
      const [u,v,w,x]=p.map(s=>at(s,height(s)))
      b.quad(u,v,w,x,color)
    }
  }
}
function rim(level:BuildingLevel,segment:(a:XY,b:XY)=>void){
  const es=edges(level)
  for(const [p,q] of es){
    const parts=[0,1],back=perp(unit(diff(q,p)))
    for(const [r,s] of es){
      const t=cutting(p,q,r,s)
      if(t!==undefined)parts.push(t)
      if(Math.abs(cross(diff(q,p),diff(r,p)))<1e-5){
        const k=dot(diff(r,p),diff(q,p))/sqm(diff(q,p));if(k>0&&k<1)parts.push(k)
      }
    }
    parts.sort((a,b)=>a-b)
    for(let j=1;j<parts.length;j++){
      const a=lerp(p,q,parts[j-1]),b=lerp(p,q,parts[j]),m=lerp(a,b,.5)
      if(sqm(diff(a,b))<1e-7||inside(level,add(m,back,.004))===inside(level,add(m,back,-.004)))continue
      segment(a,b)
    }
  }
}
function bank(high:Point,low:Point,lanes=3,width=lanes*1.65){
  const h=plan(high),l=plan(low),u=unit(diff(h,l)),n=perp(u),run=Math.hypot(...diff(h,l)),rise=high[1]-low[1]
  const xyz=(s:number,d=0,y=0):Point=>at(add(add(l,u,s),n,d),low[1]+escalatorHeight(s,run,rise)+y)
  const local=(p:XY):XY=>[dot(diff(p,l),u),dot(diff(p,l),n)]
  const lanesC=lanes===2?[-width/4,width/4]:[-width/6,width/6,width/2]
  const walls:[number,number]=lanes===2?[-width/2-.23,width/2+.23]:[-width/3-.23,width*2/3+.23]
  return {high,low,h,l,u,n,run,rise,lanes,width,walls,lanesC,xyz,local}
}
type Flight=ReturnType<typeof bank>
const bSurface=4.69,deck=-25
// The three physical bank centrelines are OSM w489587032, w489587024 and
// w489587018. Their vertical elevations are game fits, not as-built surveys.
export const gyldenUpper=bank([-3857.231,aSurface,1220.632],[-3851.833,intermediate,1194.103],3,4.08)
export const gyldenLower=bank([-3836.127,intermediate,1190.266],[-3812.022,deck,1182.032])
export const otavantieMain=bank([-3640.617,bSurface,1126.238],[-3692.783,deck,1144.872])
// The exact central linear part of the authored B flight crosses sea level;
// mask only water fragments inside its covered interior, not a city tile.
const B=otavantieMain,BSeaStart=1.61,BSeaEnd=B.run-6.6
const BSlope=B.xyz(3)[1]-B.xyz(2)[1],BIntercept=B.xyz(2)[1]-2*BSlope
export function lauttisBankDryAt(x:number,y:number,z:number){
  const [s,d]=B.local([x,z]),floor=BIntercept+BSlope*s
  const [l,r]=B.walls,roof=floor+5.34+.71*Math.cos(Math.PI*.5*d/Math.max(-l,r))
  return s>BSeaStart&&s<BSeaEnd&&d>l+.015&&d<r-.015&&y>floor-.035&&y<roof-.038
}
function lauttisBankSeaCut(){
  const n=(v:number)=>v.toFixed(8),[l,r]=B.walls
  return `{
    vec2 bBank = vSurface.xz - vec2(${n(B.l[0])},${n(B.l[1])});
    float bAlong = dot(bBank, vec2(${n(B.u[0])},${n(B.u[1])}));
    float bAcross = dot(bBank, vec2(${n(B.n[0])},${n(B.n[1])}));
    float bFloor = ${n(BIntercept)} + bAlong * ${n(BSlope)};
    float bCeil = bFloor + 5.34 + 0.71*cos(bAcross * ${n(Math.PI*.5/Math.max(-l,r))});
    if(bAlong>${n(BSeaStart)} && bAlong<${n(BSeaEnd)} && bAcross>${n(l+.015)} && bAcross<${n(r-.015)}
      && vSurface.y>bFloor-0.035 && vSurface.y<bCeil-0.038) discard;
  }`
}
// One pair of rendered crack-prevention skirts penetrates the covered B
// flight at the shared exact-city edge. They are not a ground surface.
// Keep the top triangles and all other tiles (including their skirts).
const BSkirtX=-3648,BSkirtHalf=.008,BSkirtRow=960,BSkirtTile=192
export function lauttisBankSkirtAt(x:number,y:number,z:number,normal:Point){
  const [nx,ny,nz]=normal
  return Math.abs(x-BSkirtX)<BSkirtHalf&&Math.abs(ny)+Math.abs(nz)<.01*Math.abs(nx)&&lauttisBankDryAt(x,y,z)
}
function lauttisBankSkirtCut(){
  const n=(v:number)=>v.toFixed(8),[l,r]=B.walls
  // Screen derivatives are evaluated unconditionally. Do not place them
  // inside an if whose branch changes between adjoining fragment lanes.
  return `{
    vec3 bSkirtN=cross(dFdx(worldPos),dFdy(worldPos));
    vec2 bSkirt=worldPos.xz - vec2(${n(B.l[0])},${n(B.l[1])});
    float bSkirtS=dot(bSkirt,vec2(${n(B.u[0])},${n(B.u[1])}));
    float bSkirtD=dot(bSkirt,vec2(${n(B.n[0])},${n(B.n[1])}));
    float bSkirtFloor=${n(BIntercept)}+bSkirtS*${n(BSlope)};
    float bSkirtRoof=bSkirtFloor+5.34+0.71*cos(bSkirtD*${n(Math.PI*.5/Math.max(-l,r))});
    if(abs(worldPos.x-(${n(BSkirtX)}))<${n(BSkirtHalf)} && abs(bSkirtN.y)+abs(bSkirtN.z)<0.01*abs(bSkirtN.x)
      && bSkirtS>${n(BSeaStart)} && bSkirtS<${n(BSeaEnd)} && bSkirtD>${n(l+.015)} && bSkirtD<${n(r-.015)}
      && worldPos.y>bSkirtFloor-0.035 && worldPos.y<bSkirtRoof-0.038)discard;
  }`
}
// The shallow covered head intersects the packed forecourt, not a
// surveyed street route. Its original tiles and neighbors stay intact.
// Reserve only the room's physical air and thin wall/roof return.
const headStart=B.run-15,headEnd=BSeaEnd,headReturn=.064,headRoofReturn=.045
const headTiles=new Set(['-20_5','-19_5'])
export function lauttisBankHeadAir(x:number,y:number,z:number){
  const [s,d]=B.local([x,z]),[l,r]=B.walls
  if(s<=headStart||s>=headEnd||d<=l-headReturn||d>=r+headReturn)return false
  const floor=BIntercept+BSlope*s,roof=floor+5.34+.71*Math.cos(Math.PI*.5*d/Math.max(-l,r))
  return y>floor-.035&&y<roof+headRoofReturn
}
function lauttisBankHeadAirCut(){
  const n=(v:number)=>v.toFixed(8),[l,r]=B.walls
  return `{
    vec2 bShaftAir=worldPos.xz-vec2(${n(B.l[0])},${n(B.l[1])});
    float bAirS=dot(bShaftAir,vec2(${n(B.u[0])},${n(B.u[1])}));
    float bAirD=dot(bShaftAir,vec2(${n(B.n[0])},${n(B.n[1])}));
    float bAirFloor=${n(BIntercept)}+bAirS*${n(BSlope)};
    float bAirRoof=bAirFloor+5.34+0.71*cos(bAirD*${n(Math.PI*.5/Math.max(-l,r))});
    if(bAirS>${n(headStart)}&&bAirS<${n(headEnd)}&&bAirD>${n(l-headReturn)}&&bAirD<${n(r+headReturn)}
      &&worldPos.y>bAirFloor-0.035&&worldPos.y<bAirRoof+${n(headRoofReturn)})discard;
  }`
}
function gyldenWater(){
  const f=gyldenUpper,n=(x:number)=>x.toFixed(7),slope=f.xyz(3)[1]-f.xyz(2)[1]
  return `{
    vec2 pA=vSurface.xz-vec2(${n(f.l[0])},${n(f.l[1])});
    float sA=dot(pA,vec2(${n(f.u[0])},${n(f.u[1])}));
    float dA=dot(pA,vec2(${n(f.n[0])},${n(f.n[1])}));
    float yA=${n(f.xyz(2)[1]-2*slope)}+sA*${n(slope)};
    if(sA>1.55 && sA<18.0 && dA>${n(f.walls[0])} && dA<${n(f.walls[1])}
      && vSurface.y>yA-0.032 && vSurface.y<min(2.23,yA+6.04))discard;
    ${gyldenAxes.map(([x,z])=>`if(abs(vSurface.x-(${n(x)}))<.8 && abs(vSurface.z-${n(z)})<.92
      && vSurface.y>${n(intermediate)} && vSurface.y<${n(aSurface)})discard;`).join('')}
  }`
}
const mallFloor=8.62
// The packed upper-floor approach sits at +8.6m. Extend both combs less
// than one metre along their surveyed tangent for a usable flight profile.
export const lauttisLink=bank([-3613.975,mallFloor,1099.367],[-3621.784,bSurface,1100.698],2,2.88)
export const mallWestThreshold:StreetThreshold={point:[-3631.499,mallFloor,1092.518],outward:-1.775,halfWidth:1.23}
export const mallEastThreshold:StreetThreshold={point:[-3579.786,mallFloor,1090.996],outward:1.397,halfWidth:1.23}
const mallTwoDoors=[{id:lauttisUpperWest,label:'B · Lauttis west',street:'Lauttis · western upper door',threshold:mallWestThreshold},
  {id:lauttisUpperEast,label:'B · Lauttis east',street:'Lauttis · eastern upper door',threshold:mallEastThreshold}] as const
const mallShellCuts=[
  [[-3632.27,8.60,1091.02],[-3630.3,11.96,1094.11]],
  [[-3583.9,8.60,1089.7],[-3581.88,12.0,1093.46]],
] as const
// Exact departure points are matched to the stable dry archive, not lookup points on the platform.
export const gyldenThreshold:StreetThreshold={point:[-3847.62,aSurface,1226.555],outward:1.771,halfWidth:1.28}
export const otavantieThreshold:StreetThreshold={point:[-3647.47,bSurface,1112.8],outward:-1.55,halfWidth:1.36}
export const gyldenStart:Point=[-3845.52,aSurface,1226.98],otavantieStart:Point=[-3649.57,bSurface,1112.76]
const westFoot:Point=[-3809.138,deck,1181.013],eastFoot:Point=[-3695.884,deck,1146.106]
const gyldenHull:Area=[[-3857.61,1207.38],[-3845.02,1209.92],[-3846.44,1216.94],[-3847.3,1216.77],[-3849.45,1227.32],[-3848.6,1227.56],[-3848.95,1229.29],[-3861.54,1226.74]]
const bCenter:XY=[-3642.43,1113.2],bShaftMouth:XY=[-3641.23,1119.53]
const bHallCap=(p:XY)=>{
  const u=Math.max(0,Math.min(1,(-3637.9-p[0])/4.2))
  return bSurface+5.09+1.87*u*u*(3-2*u)
}
const doorAxis=(t:StreetThreshold)=>[Math.sin(t.outward),-Math.cos(t.outward)] as XY
const throat=(t:StreetThreshold,n:number,m:number,w=t.halfWidth):Area=>strip(add(plan(t.point),doorAxis(t),n),add(plan(t.point),doorAxis(t),m),w)
const section=(f:Flight,a:number,b:number):Area=>[
  plan(f.xyz(a,f.walls[0])),plan(f.xyz(b,f.walls[0])),plan(f.xyz(b,f.walls[1])),plan(f.xyz(a,f.walls[1])),
]
const openEnd=(f:Flight,p:XY)=>{
  const [s,d]=f.local(p)
  return Math.min(delta(s,0),delta(s,f.run))<.035&&d>f.walls[0]-.035&&d<f.walls[1]+.035
}
const stone=0xbbb9b4,ice=[0xa4c5d0,0xaccad9,0xc0d8dd,0x96b8c5,0xd3dbdf],black=0x22252b

function granite(){
  if(typeof document==='undefined')return
  const s=256,canvas=document.createElement('canvas');canvas.width=canvas.height=s
  const ctx=canvas.getContext('2d')!,image=ctx.createImageData(s,s)
  let seed=621;const noise=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const panels=Array.from({length:16},()=>noise())
  for(let z=0;z<s;z++)for(let x=0;x<s;x++){
    const p=(z*s+x)*4,speck=noise(),n=panels[(x>>6)+4*(z>>6)],joint=x%64===0||z%64===0
    const v=joint?187:235+15*n+14*(noise()-.5)-(speck>.992?65:speck>.86?21:0)
    image.data[p]=v;image.data[p+1]=v-.5;image.data[p+2]=v-3.4;image.data[p+3]=255
  }
  ctx.putImageData(image,0,0)
  const texture=new CanvasTexture(canvas);texture.colorSpace=SRGBColorSpace
  texture.wrapS=texture.wrapT=RepeatWrapping;texture.anisotropy=4
  return texture
}
function lauttasaariOwners(quality:'light'|'high',station:Station,
    {withMall,withBIncline,nativeMall,complete=false}:{withMall:boolean;withBIncline:boolean;nativeMall:boolean;complete?:boolean}){
  if(station.id!==lauttasaariStation||station.platforms||station.platform.some(p=>delta(p[1],deck)>.023))throw Error('Lauttasaari requires its packed shared island')
  const island=stationFrame(station)
  const joinA=island.world([.96,0,0]),joinB=island.world([island.length-.96,0,0]);joinA[1]=joinB[1]=deck
  function approach(which:'A'|'B'){
    const west=which==='A',group=new Group(),body=new Batch(p=>p),glass=new Batch(p=>p),light=new Batch(p=>p),detail=new Batch(p=>p)
    const incline=!west&&withBIncline?createOtavantieIncline():undefined
    const tracks=complete?(west?gyldenInclines(gyldenLower):[otavantieSecond]):[]
    const cars=[...(incline?[incline]:[]),...tracks.map(t=>t.create()),...(complete&&west?gyldenVertical():[])]
    const signs=concourseSigns(detail,'Lauttasaari','Drumsö')
    const exit=west?['A','Gyldénintie','Gyldénsvägen','↑'] as const:['B','Otavantie','Karlavägen','↑'] as const
    function liftHeads(level:BuildingLevel){
      for(const car of tracks){
        level.add.push(car.strip(-5.4,car.sill(0)+.012,inclineHalf+.09))
        level.holes.push(car.strip(car.sill(0)+.009,5.6,inclineHalf))
      }
    }
    const threshold=west?gyldenThreshold:otavantieThreshold,street=west?gyldenStart:otavantieStart
    const r=west?joinA:joinB,foot=west?westFoot:eastFoot
    const floorMap=granite(),floors=new Batch(p=>p,floorMap)
    const flights=west?[gyldenUpper,gyldenLower]:[otavantieMain,lauttisLink]
    group.name=`Lauttasaari · ${west?'A Gyldénintie':'B Otavantie / Lauttis'} · street to same island`
    const volumes:{area:BuildingLevel;y:number}[]=[]
    const mallPlazaCuts:Area[]=[],verticalSlots:Area[]=[]
    const floorUnion=(add:Area[],holes:Area[]=[]):BuildingLevel=>({add,holes})
    if(west){
      const u=gyldenUpper,lower=gyldenLower
      const upper=floorUnion([gyldenHull,throat(threshold,1.31,-3.3)], [section(u,-.04,u.run)])
      const landing=floorUnion([
        section(u,-4.88,.0),disk([-3849.5,1189.25],6.1,3.8,20),
        strip([-3850.91,1189.56],[-3840.7,1191.65],3.7,3.05),section(lower,lower.run,lower.run+5.88),
        strip([-3840.7,1191.65],plan(lower.xyz(lower.run+2,1.02)),3.05,3.0),
      ],[section(u,0,7.3),section(lower,lower.run-6.57,lower.run)])
      if(complete){
        for(const [x,z] of gyldenAxes){
          const slot=strip([x,z-.91],[x,z+.91],.806)
          verticalSlots.push(slot)
          upper.holes.push(slot)
          landing.holes.push(slot)
          landing.add.push(strip([x,z], [x,1205.5],1.13))
        }
        landing.add.push(strip([-3847.31,1206.5],[-3845.52,1190.44],2.42,2.38),
          strip(plan(lower.xyz(lower.run+2,0)),plan(lower.xyz(lower.run+1,-5.45)),2.25))
        liftHeads(landing)
      }
      room(landing,intermediate,()=>intermediate+5.36,()=>stone,flights)
      signs.hanging([-3841.2,1191.34],[.98,.2],intermediate,3.54,'platform',exit,5.36)
      ticketPod([-3848.79,intermediate,1186.38],3)
      signs.hanging([-3851.4,1192.65],u.u,intermediate,3.48,exit,'platform',5.36)
      if(complete){
        signs.hanging([-3846.8,1203.6],[0,1],intermediate,2.52,'lift','platform',5.36)
        signs.hanging([-3847.22,1212.2],[0,-1],aSurface,2.64,'lift',exit,6.45)
        for(let z=1195;z<1208;z+=2.1)light.box(-3846.83,intermediate+5.30,z,1.66,.044,.148,0xffefd7)
        for(let x=-3853;x<-3838;x+=1.38)light.box(x,intermediate+5.29,1190.4,.11,.05,4.87,0xfff3e5)
        bench(-3856.7,aSurface,1226.7)
      }
      const outerY=(p:XY)=>{
        // The section bends at the outside edge of the pavilion and rises
        // across its width, rather than putting a flat plane over the bank.
        const u=Math.max(0,Math.min(1,(p[0]+3861.54)/16.52))
        return aSurface+3.36+3.51*Math.sqrt(1-Math.pow(1-u,2))-.36*u
      }
      const ridge=(p:XY)=>outerY(p)+.147
      // Tesselation forces the photo's rounded eave to survive the long single
      // hull edge, instead of just shading the eight outline vertices.
      const roofPlan=floorUnion([gyldenHull]),breaks=Array.from({length:21},(_,i)=>-3861.45+i*.78)
      surfaces(roofPlan,body,ridge,0x596367,breaks)
      room(upper,aSurface,outerY,p=>p[0]>-3850.32||p[1]>1226.2?0xa9bbc0:0x78706e,flights,threshold,true)
      surfaces(roofPlan,body,outerY,0xa88165,breaks)
      for(let z=1208.5;z<1228.7;z+=1.24){
        for(let x=-3861.4;x<-3845;x+=.27){
          const a:XY=[x,z],b:XY=[x+.27,z]
          if(!contains(gyldenHull,a)||!contains(gyldenHull,b))continue
          const u=outerY(a)-.55,v=outerY(b)-.55
          for(const t of [0,.127])body.quad(at([a[0],z+t],u),at([b[0],z+t],v),at([b[0],z+t],v+.54),at([a[0],z+t],u+.54),0xb98e6a)
          body.quad(at(a,u),at(b,v),at([b[0],z+.127],v),at([a[0],z+.127],u),0xe4b691)
          if(x<-3857.5&&x>-3857.85){
            light.quad(at([x,z+.12],u-.009),at([x+.27,z+.12],v-.009),at([x+.27,z+.19],v-.009),at([x,z+.19],u-.009),0xffefd4)
          }
        }
      }
      ticketPod([-3852.7,aSurface,1227.5],2)
    }else{
      const main=otavantieMain,mall=lauttisLink
      const hall=floorUnion([
        disk(bCenter,6.17,6.15),throat(threshold,1.35,-4.6),strip([-3645,1113.1],[-3643.848,1110.701],2.96,3.48),
        strip([-3643.848,1110.701],bShaftMouth,3.52,3.64),strip(bShaftMouth,plan(main.xyz(main.run+2.55,.44)),3.64,3.1),disk([-3641.15,1120.03],4.64,3.8,20),section(main,main.run,main.run+9),
        strip([-3643.848,1110.701],[-3638.029,1108.060],3.5,3.72),disk([-3637.8,1108.2],3.76,3.74,20),
        strip([-3638.029,1108.060],[-3633.811,1102.731],3.48,3.3),disk([-3633.811,1102.731],3.3,3.3,20),
        strip([-3633.811,1102.731],[-3625.890,1101.397],3.32,2.2),section(mall,-6.8,0),
        strip([-3625.89,1101.397],plan(mall.xyz(-.9)),2.29,1.67),
      ],[section(main,main.run-5,main.run),section(mall,0,mall.run)])
      if(incline){
        hall.add.push(otavantieUpperPocket)
        hall.holes.push(otavantieUpperHole)
      }
      liftHeads(hall)
      // Clear perimeter glazing against the station's distinctive tower-form column;
      // the Lauttis wing uses darker ceilings, full-height steel mullions and exit strip.
      room(hall,bSurface,bHallCap,p=>sqm(diff(p,bCenter))<41&&p[0]<bCenter[0]+.56?0x9dbdc4:0x565960,flights,threshold,true)
      const stalk:XY=[-3639.03,1119.95]
      const capRadii=[[0,.68],[2.5,.71],[3.49,.87],[4.15,1.2],[4.59,2.1],[4.79,3.02],[4.98,3.39],[5.49,3.38]]
      for(let j=1;j<capRadii.length;j++){
        const [h,r]=capRadii[j-1],[k,s]=capRadii[j],a=disk(stalk,r,r,24),b=disk(stalk,s,s,24)
        for(let i=0;i<24;i++){
          const n=(i+1)%24;body.quad(at(a[i],bSurface+h),at(a[n],bSurface+h),at(b[n],bSurface+k),at(b[i],bSurface+k),0xd7d3c4,[.83,.88,1,.95])
        }
      }
      signs.hanging([-3641.8,1110.08],[.9,-.436],bSurface,3.47,['B','Kauppakeskus Lauttis','Köpcentrum Lauttis','↑'],'platform',6.82)
      if(complete){
        for(let j=0;j<68;j++){
          const z=1108.4+j*.147,span=Math.sqrt(36-(z-bCenter[1])**2)
          const right=-3642.18,left=bCenter[0]-span
          detail.box((left+right)/2,bSurface+6.84,z,right-left,.116,.107,0x514d48)
          if(j%17===7)light.box(-3644.54,bSurface+6.807,z,1.32,.036,.122,0xfff2d9)
        }
        bench(-3641.85,bSurface,1107.75)
      }
      ticketPod([-3634.98,bSurface,1106.06],2)
      signs.hanging([-3642.91,1117.71],[.19,.982],bSurface,3.6,'platform',exit,6.93)
      const mallStem:Area[]=[section(mall,mall.run,mall.run+2.75),
        strip(plan(mall.xyz(mall.run+1.7)),[-3612.219,1099.137],1.45,1.54),
        disk([-3612.219,1099.137],1.48,1.42,16),strip([-3612.219,1099.137],[-3611.622,1097.256],1.42,2.11)]
      const floorPath:XY[]=[plan(mallWestThreshold.point),[-3628.873,1093.258],[-3611.622,1097.256],
        [-3608.617,1096.916],[-3590.262,1092.837],plan(mallEastThreshold.point)]
      const facade=(t:StreetThreshold)=>throat(t,1.25,-3.2)
      const shell=withMall?floorUnion([...mallStem,
        ...floorPath.slice(1).map((p,i)=>strip(floorPath[i],p,i===0?1.27:2.61,i===4?1.25:2.61)),
        ...floorPath.slice(1,-1).map(p=>disk(p,2.61,2.61,24)),facade(mallWestThreshold),facade(mallEastThreshold),
      ],[section(mall,mall.run-2.88,mall.run)]):floorUnion([...mallStem,disk([-3610.65,1098.33],2.27,2.16,20)])
      room(shell,mall.high[1],()=>mall.high[1]+4.25,()=>0x625f5c,flights,
        withMall?[mallWestThreshold,mallEastThreshold]:undefined)
      if(withMall){
        // Only the covered part behind each street plane owns the floor. The
        // sidewalk outside keeps the city's paving, height and pedestrians.
        mallPlazaCuts.push(...shell.add.slice(0,-2),throat(mallWestThreshold,.06,-3.21),throat(mallEastThreshold,.06,-3.21))
        for(let i=1;i<floorPath.length;i++){
          const a=floorPath[i-1],b=floorPath[i],u=unit(diff(b,a)),n=perp(u),len=Math.hypot(...diff(b,a))
          for(let s=2.8;s<len-1.6;s+=3.65){
            const p=add(a,u,s-1.22),q=add(a,u,s+1.2)
            for(const t of [-1,1]){
              light.quad(at(add(p,n,t*.88),mallFloor+4.19),at(add(q,n,t*.88),mallFloor+4.19),
                at(add(q,n,t*.94),mallFloor+4.19),at(add(p,n,t*.94),mallFloor+4.19),0xf8f7e9)
            }
            if(i>1&&i<5&&i!==3){
              const r=add(p,n,-2.558),v=add(q,n,-2.558)
              detail.quad(at(r,mallFloor+.24),at(v,mallFloor+.24),at(v,mallFloor+2.97),at(r,mallFloor+2.97),0x363c3e)
              detail.quad(at(r,mallFloor+2.93),at(v,mallFloor+2.93),at(v,mallFloor+3.03),at(r,mallFloor+3.03),0xb4b3a5)
              for(let t=0;t<4;t++){
                const j=lerp(r,v,(t+.24)/4),k=lerp(r,v,(t+.82)/4)
                detail.quad(at(j,mallFloor+.51),at(k,mallFloor+.51),at(k,mallFloor+2.59),at(j,mallFloor+2.59),0x788487,[.62,.66,1,.93])
              }
            }
          }
        }
      }
      signs.hanging([-3611.75,1098.72],[-.985,.17],mallFloor,2.55,'platform',['B','Lauttasaarentie','Drumsövägen','↑'],4.25)

    }
    const principal=west?gyldenLower:otavantieMain
    // Real lower feet sit beyond the baked 96m island. Cut no rails and
    // move no train; this bounded vestibule reaches only the safe centre.
    const extend=west?10.95:10.3,entry:XY=plan(principal.xyz(-extend,0)),last=plan(r)
    const low=floorUnion([
      section(principal,-4.45,0),disk(plan(foot),3.12,2.81,20),
      strip(plan(principal.xyz(-1.85,.72)),entry,2.8,2.5),disk(entry,2.51,2.51,20),strip(entry,last,2.42,1.37),
    ],[section(principal,0,6.32)])
    if(incline){
      const w=otavantieLowerWidth,corner:XY=[...otavantieIncline.corner],lobby:XY=[...otavantieIncline.lobby]
      low.add.push(strip(otavantieLowerSill,corner,w),disk(corner,w,w,20),strip(corner,lobby,w),
        disk(lobby,w,w,20),strip(lobby,[...otavantieIncline.apron],w,1.06))
    }
    for(const t of tracks){
      const corner:XY=[...t.corner],target:XY=west?plan(principal.xyz(-4.3,.04)):[...otavantieIncline.lobby]
      low.add.push(strip(t.landing,corner,1.14),disk(corner,1.14,1.14,16),strip(corner,target,1.14))
    }
    const lowerDoor=(p:XY)=>tracks.some(t=>{
      const [s,d]=t.projected(at(p,deck))
      return delta(s,t.sill(1))<.08&&Math.abs(d)<1.17
    })
    const atIsland=(p:XY)=>sqm(diff(p,last))<2.1
    room(low,deck,p=>deck+(atIsland(p)?5.71:5.23),()=>0x858d92,flights,undefined,false,p=>atIsland(p)||lowerDoor(p)||!!incline&&otavantieLowerDoorEnd(p))
    if(complete){
      const axis=unit(diff(last,entry)),side=perp(axis)
      const span=Math.hypot(...diff(last,entry))
      const q=add(entry,axis,span*.36)
      signs.hanging(q,axis,deck,3.92,'name',exit,5.23)
      for(const d of [-1,1]){
        const post=add(q,side,1.24*d),edge=add(q,side,2.068*d)
        for(const [x,z] of [post,edge])body.box(x,deck,z,.094,5.23,.094,0x9b9c9b)
        glass.quad(at(post,deck),at(edge,deck),at(edge,deck+5.21),at(post,deck+5.21),0x92b7c3)
        const along=add(q,axis,.037*d)
        for(const y of [2.208,2.695,5.12]){
          const a=add(along,side,-2.05),b=add(along,side,2.05)
          detail.quad(at(a,deck+y),at(b,deck+y),at(b,deck+y+.082),at(a,deck+y+.082),0x888a88)
        }
      }
      const l=add(q,side,-1.23),r=add(q,side,1.23)
      glass.quad(at(l,deck+2.7),at(r,deck+2.7),at(r,deck+5.2),at(l,deck+5.2),0x8eabb1)
      for(let j=0;j<12;j++){
        const p=add(add(entry,axis,.45+j*(span-1.6)/12),side,.81*Math.sin(j*2.7))
        const h=deck+3.99+.37*Math.cos(j*2.2)
        detail.box(p[0],h,p[1],.023,deck+5.23-h,.023,0x242328)
        const base=disk(p,.155,.155,10),neck=disk(p,.046,.046,10)
        for(let k=0;k<10;k++){
          const n=(k+1)%10
          detail.quad(at(base[k],h),at(base[n],h),at(neck[n],h+.128),at(neck[k],h+.128),0x454143)
          light.quad(at(p,h-.032),at(base[k],h),at(base[n],h),at(p,h-.032),0xfff6dd)
        }
      }
      for(const f of flights){
        if(f===lauttisLink)continue
        for(const d of [0,f.width/3]){
          const [x,y,z]=f.xyz(f.run+.49,d)
          body.box(x,y,z,.135,1.13,.135,0x8c9496)
          detail.box(x,y+.91,z,.195,.32,.184,0x15344a)
          light.box(x,y+1.092,z,.21,.062,.197,0x2488ab)
          light.box(x,y+1.23,z,.146,.016,.136,0x77c8b3)
        }
      }
      const f=principal
      signs.hanging(plan(f.xyz(f.run+1.8,.82)),[-f.u[0],-f.u[1]],f.high[1],3.8,'platform',exit,west?5.36:5.09)
      signs.hanging(plan(f.xyz(-2.01,.8)),f.u,deck,3.54,exit,'platform',5.23)
      const car=tracks[0]
      signs.hanging(car.plan(-1.63,west?1.1:1.08),unit(diff(plan(car.toe),plan(car.head))),car.head[1],3.8,'lift','name',west?5.36:6.25)
      for(const t of tracks){
        const p=t.plan(t.sill(1)+.52,0),dir=unit(diff(plan(t.toe),plan(t.head)))
        signs.hanging(p,dir,deck,1.95,'platform','lift',5.23)
        for(let j=1;j<=6;j++){
          const [x,z]=lerp(t.landing,[...t.corner],j/7)
          light.box(x,deck+5.17,z,.92,.05,.17,0xf5f2e7)
        }
      }
    }
    const activeBanks=flights.map(f=>{
      const b=createEscalator({run:f.run,rise:f.rise,width:f.width,lanes:f.lanes,quality})
      b.group.position.set(...f.low);b.group.rotation.y=Math.atan2(-f.u[1],f.u[0]);group.add(b.group)
      const n=Math.ceil(f.run/1.26),mall=f===lauttisLink
      for(let i=0;i<n;i++){
        const a=i*f.run/n,d=(i+1)*f.run/n,[l,r]=f.walls
        const h=mall?3.5:5.34
        const enclosedB=withMall&&nativeMall&&f===otavantieMain
        const openWell=!enclosedB&&(f===gyldenUpper||f===otavantieMain)
        const arch=(x:number)=>h+.71*Math.cos(Math.PI*.5*x/Math.max(-l,r))
        function top(s:number,d:number){
          const p=f.xyz(s,d),bend=Math.max(0,Math.min(1,(s-f.run+2.6)/2.6))
          return arch(d)+(bHallCap(plan(p))-p[1]-arch(d))*bend*bend*(3-2*bend)
        }
        const roof=(s:number,x:number)=>{
          if(enclosedB)return top(s,x)
          if(f===gyldenUpper)return Math.min(arch(x),2.24-f.xyz(s,x)[1])
          return arch(x)
        }
        const lining=(s:number,d:number)=>{
          if(f===gyldenUpper)return s<15?roof(s,d):f.high[1]+.89-f.xyz(s,d)[1]
          if(enclosedB)return top(s,d)
          if(!openWell)return h
          // At street level the actual shaft opens under the glass/timber
          // roof, rather than having full-height blind walls thrust up
          // beside the comb. Keep a full retaining wall below the grade.
          const blend=Math.max(0,Math.min(1,(f.run-s-3.6)/3.3))
          const grade=f.high[1]+.89-f.xyz(s,0)[1]
          return blend*h+(1-blend)*grade
        }
        for(const [v,color] of [[l,enclosedB?0xc5ccce:0xb6bdc0],[r,ice[i%5]]] as const){
          const ha=lining(a,v),hd=lining(d,v)
          body.quad(f.xyz(a,v,-.22),f.xyz(d,v,-.22),f.xyz(d,v,hd),f.xyz(a,v,ha),color)
          const capA=Math.min(ha-.025,1.29),capD=Math.min(hd-.025,1.29)
          light.quad(f.xyz(a,v*.997,capA-.09),f.xyz(d,v*.997,capD-.09),f.xyz(d,v*.997,capD),f.xyz(a,v*.997,capA),0xf4fffd)
          for(let j=1;j<4;j++){
            const z=.441+j*.985,k=z+.27+.16*Math.sin(i*.72+j)
            if(v===r&&!mall&&z+.11<Math.min(ha,hd)&&k+.11<Math.min(ha,hd))detail.quad(f.xyz(a,r-.019,z),f.xyz(d,r-.019,k),f.xyz(d,r-.019,k+.11),f.xyz(a,r-.019,z+.11),ice[(i+j+2)%5])
          }
        }
        if(f===gyldenUpper?d<=15:enclosedB||!openWell||d<f.run-6.6){
          // Länsimetro's B escalator photo shows an enclosed dark arch and
          // tall, light side walls, all the way into the upper room. Join
          // that shell to the existing roof along the real bank head, not
          // to the street silhouette. Keep every tread, floor and sill.
          for(let j=0;j<8;j++){
            const x=l+(r-l)*j/8,y=l+(r-l)*(j+1)/8
            body.quad(f.xyz(a,x,roof(a,x)),f.xyz(d,x,roof(d,x)),f.xyz(d,y,roof(d,y)),f.xyz(a,y,roof(a,y)),i%9===1?0xd4dedf:black)
          }
          for(const z of [l+.45,r-.45]){
            const k=roof(a,z)-.027,p=roof(d,z)-.027
            light.quad(f.xyz(a,z-.034,k),f.xyz(d,z-.034,p),f.xyz(d,z+.034,p),f.xyz(a,z+.034,k),0xdde9f0)
            if(i%8===4)light.quad(f.xyz(a+.07,z-.12,k),f.xyz(a+.38,z-.12,k),f.xyz(a+.38,z+.12,k),f.xyz(a+.07,z+.12,k),0xf1f1e8)
          }
        }
      }
      return b
    })
    function ticketPod(p:Point,count:number){
      for(let i=0;i<count;i++){
        const x=p[0]+(i-(count-1)/2)*.73,z=p[2],y=p[1]
        body.box(x,y,z,.51,1.41,.4,0x4b514f);detail.box(x,y+.784,z+.203,.36,.48,.012,0x21272f)
        light.box(x,y+.96,z+.217,.25,.19,.015,0x47658c);detail.box(x,y+.88,z+.223,.12,.034,.01,0xdae2e4)
      }
    }
    function bench(x:number,y:number,z:number){
      for(const d of [-.98,.98])body.box(x+d,y,z,.09,.46,.53,0x717676)
      for(let i=0;i<5;i++){
        body.box(x,y+.438,z-.23+.11*i,2.54,.064,.094,0xb99d77)
        detail.box(x,y+.55+i*.088,z-.294,2.54,.076,.064,0xa58661)
      }
      for(const d of [-1.22,0,1.22])detail.box(x+d,y+.46,z,.044,.215,.49,0x908e87)
    }
    function room(area:BuildingLevel,y:number,roof:(p:XY)=>number,paint:(p:XY)=>number,banks:Flight[],door?:StreetThreshold|StreetThreshold[],window=false,open?:(p:XY)=>boolean){
      const doors=Array.isArray(door)?door:door?[door]:[]
      volumes.push({area,y})
      const floor=(_p:XY)=>y
      surfaces(area,floors,floor,stone)
      if(!window||!west)surfaces({add:area.add,holes:y===intermediate?verticalSlots:[]},body,roof,window?black:0x404550)
      const wall=(a:XY,b:XY)=>{
        const m=lerp(a,b,.5),h=roof(a),k=roof(b)
        if(open?.(m)||banks.some(f=>openEnd(f,m)))return
        if(area.holes.some(poly=>poly.some((p,i)=>{
          const q=poly[(i+1)%poly.length],e=diff(q,p),d=diff(m,p),t=dot(d,e)/sqm(e)
          return t>=-.002&&t<=1.002&&Math.abs(cross(e,d))/Math.hypot(...e)<.012
        })))return
        const opening=doors.some(door=>{
          const normal=doorAxis(door),off=diff(m,plan(door.point))
          return dot(off,normal)>.88&&Math.abs(cross(normal,off))<door.halfWidth+.06
        })
        if(opening)return
        const transparent=window&&paint(m)===(west?0xa9bbc0:0x9dbdc4)
        const bottom=transparent?y+(west?.24:.42):y
        if(transparent){
          body.quad(at(a,y-(west?.09:.52)),at(b,y-(west?.09:.52)),at(b,bottom),at(a,bottom),west?0x64635d:0xb5bbba)
          const s=lerp(a,b,.92)
          if(!west)detail.quad(at(s,y+.03),at(b,y+.03),at(b,bottom-.036),at(s,bottom-.036),0xa3aaab)
        }
        ;(transparent?glass:body).quad(at(a,bottom),at(b,bottom),at(b,k+.042),at(a,h+.042),paint(m))
        const len=Math.hypot(...diff(b,a)),num=Math.ceil(len/1.22)
        if(transparent)for(let i=0;i<num;i++){
          const p=lerp(a,b,i/num)
          detail.box(p[0],bottom,p[1],.053,roof(p)-bottom,.053,0x626765)
        }
        if(transparent)for(const shift of [2.4,4.52]){
          detail.quad(at(a,Math.min(h,y+shift)),at(b,Math.min(k,y+shift)),at(b,Math.min(k,y+shift+.04)),at(a,Math.min(h,y+shift+.04)),0x4c5153)
        }
      }
      rim(area,(a,b)=>{
        const d=window&&west?Math.ceil(Math.hypot(...diff(b,a))/.5):1
        for(let i=0;i<d;i++)wall(lerp(a,b,i/d),lerp(a,b,(i+1)/d))
      })
      for(const door of doors){
        const dir=doorAxis(door),side=perp(dir),p=plan(door.point),a=add(p,side,-door.halfWidth),b=add(p,side,door.halfWidth)
        for(const [x,z] of [a,b])body.box(x,y,z,.078,3.32,.078,0x575955)
        body.quad(at(a,y+3.08),at(b,y+3.08),at(b,y+3.41),at(a,y+3.41),0x575a55)
        if(doors.length===2)signs.face(add(p,dir,.047),[-dir[0],-dir[1]],y+3.081,door.halfWidth*2,.329,'platform')
        else signs.entrance(door,which)
      }
    }
    const disposeBody=body.finish(group),disposeGlass=glass.finish(group,.245)
    const disposeFloors=floors.finish(group)
    if(floorMap){
      const mesh=group.children.at(-1) as Mesh,pos=mesh.geometry.getAttribute('position'),uv:number[]=[]
      for(let i=0;i<pos.count;i++)uv.push((pos.getX(i)*.894+pos.getZ(i)*.448)/2.4,(pos.getZ(i)*.894-pos.getX(i)*.448)/2.4)
      mesh.geometry.setAttribute('uv',new Float32BufferAttribute(uv,2))
    }
    const moving=new Group()
    for(const car of cars)moving.add(car.group)
    if(cars.length)group.add(moving)
    const probe=eastMeshProbe(group,moving),disposeLight=light.finish(group),disposeDetail=detail.finish(group)
    const disposeSigns=signs.finish(group)
    function islandApron(from:Point,x:number,z:number){
      if(delta(from[1],deck)>.065||sqm(diff([x,z],plan(r)))>5.53)return
      const [s,,d]=island.local([x,deck,z]);if(s<.08||s>island.length-.08||Math.abs(d)>1.76)return
      const p=island.world([s,0,d]);if(Math.hypot(p[0]-x,p[2]-z)>.028)return
      return deck
    }
    function onBank(p:XY,y:number){
      for(const f of flights){
        const [s,d]=f.local(p),h=f.xyz(s,d)[1]
        if(s<.009||s>f.run-.009||d<f.walls[0]-.04||d>f.walls[1]+.04||delta(y,h)>1.08)continue
        return {f,s,d,h,i:f.lanesC.findIndex(c=>delta(c,d)<(f.lanes===2?.41:.43))}
      }
    }
    const pedestrian:StationContact={
      floor(from,x,z){
        const b=onBank([x,z],from[1]);if(b){
          if(b.i<0||delta(b.h,from[1])>.203)return
          const prev=onBank(plan(from),from[1])
          if(prev?.f===b.f&&prev.i>=0&&prev.i!==b.i&&prev.s>.3&&prev.s<b.f.run-.3)return
          return b.h
        }
        return probe.contact(from,x,z,islandApron)
      },
      obstructed(from,to){return probe.body(from,to,false)},
      carry(p){
        const b=onBank(plan(p),p[1]);if(!b||b.i<0||b.s<.55||b.s>b.f.run-.55)return
        const v=escalatorSpeed(b.f.run,b.f.rise)*(b.f.lanes===2?(b.i===0?1:-1):(b.i===2?-1:1))
        return {x:v*b.f.u[0],z:v*b.f.u[1]}
      },
    }
    const contact=cars.reduce<StationContact>((next,c)=>joinStationContact(c.contact,next),pedestrian)
    const cuts=west?[gyldenHull,...verticalSlots,section(gyldenUpper,gyldenUpper.run-8,gyldenUpper.run)]:[
      ...volumes.filter(v=>v.y===bSurface).flatMap(v=>v.area.add),section(otavantieMain,otavantieMain.run-7,otavantieMain.run),...mallPlazaCuts,
    ]
    const terrainCut=(x?:number,z?:number,size=0)=>{
      const vs=cuts.flat(),xs=vs.map(p=>p[0]),zs=vs.map(p=>p[1])
      if(x!==undefined&&z!==undefined&&(x>Math.max(...xs)||x+size<Math.min(...xs)||z>Math.max(...zs)||z+size<Math.min(...zs)))return ''
      const n=(a:number)=>a.toFixed(5)
      const open=cuts.map(poly=>`{bool inLautta=false;${poly.map(([a,b],i)=>{
        const [c,d]=poly[(i+1)%poly.length]
        return delta(b,d)<1e-5?'':`if((${n(b)}>worldPos.z)!=(${n(d)}>worldPos.z)&&worldPos.x<${n(a)}+(${n(c-a)})*(worldPos.z-(${n(b)}))/(${n(d-b)}))inLautta=!inLautta;`
      }).join('')}if(inLautta)discard;}`).join('')
      const seam=!west&&withMall&&nativeMall&&(x===undefined||
        size===BSkirtTile&&z===BSkirtRow&&(x===BSkirtX||x+size===BSkirtX))
      return open+(seam?lauttisBankSkirtCut()+lauttisBankHeadAirCut():'')
    }
    function stationRoomCut(){
      const first=new Vector3(...island.world([0,0,0])),last=new Vector3(...island.world([island.length,0,0]))
      const tangent=last.clone().sub(first).normalize(),out=tangent.clone().multiplyScalar(west?-1:1)
      const lateral=new Vector3(-out.z,0,out.x),end=west?first:last,u=end.dot(out),v=end.dot(lateral)
      // One oriented opening at the matching room end. Pixel clipping of
      // the station does not alter the deck plane or touch running rail.
      return [new Plane(out.clone().negate(),u-2.3),new Plane(out,-u-2.1),
        new Plane(lateral.clone().negate(),v-1.42),new Plane(lateral,-v-1.42),
        new Plane(new Vector3(0,-1,0),deck+.028),new Plane(new Vector3(0,1,0),-deck-5.77)]
    }
    const nativeHead=!west&&withMall&&nativeMall
    // Keep only the two reviewed height fields (by reference) from fitting
    // the tiles; no path, mesh or saved-world height is rewritten.
    const headPaving=nativeHead?new Map<string,Pick<Tile,'key'|'h'|'ground'|'blocked'|'dim'|'factor'|'x'|'z'>>():undefined
    const streetSurface:StreetPortal['streetSurface']=headPaving?(x,z)=>{
      if(x< -3657||x> -3642||z<1124||z>1138)return
      const tile=headPaving.get(cellKey(x,z))
      if(!tile)return
      const p=localSurface(tile,x,z)
      // A first-person city walker cannot stand on a trimmed piece of
      // pavement occupying the room. The native station still owns body
      // contact on its own treads via the actual entrance.
      if(lauttisBankHeadAir(x,p.y,z))return {...p,kind:'metro-structure',blocked:true}
    }:undefined
    const portal:StreetPortal={
      entrance:west?gyldenDoor:otavantieDoor,station:lauttasaariStation,label:which,surfaceKey:'12-0',
      streetStart:street,streetName:west?'Gyldénintie 2a':'Otavantie 9',threshold,group,contact,
      ...(west?{replaces:[gyldenShell]}:{fitTile:tile=>{
        if(headPaving&&headTiles.has(tile.key)){
          const {key,h,ground,blocked,dim,factor,x,z}=tile
          headPaving.set(key,{key,h,ground,blocked,dim,factor,x,z})
        }
        return cutStreetShell(tile,withMall?{...otavantieOpening,
          boxes:[...otavantieOpening.boxes,...mallShellCuts]}:otavantieOpening)
      }}),terrainCut,stationRoomCut,pavementApron:.9,
      ...(streetSurface?{streetSurface}:{}),
      seaCut:complete?()=>tracks.map(t=>t.water()).join('')+(west?gyldenWater():otavantieInclineSeaCut()+lauttisBankSeaCut()):
        nativeHead?(incline?()=>otavantieInclineSeaCut()+lauttisBankSeaCut():lauttisBankSeaCut):
        incline?otavantieInclineSeaCut:undefined,
      streetSight(p){
        if(west)return p[1]>threshold.point[1]-2.18
        if(p[1]>7.22)return withMall&&mallTwoDoors.some(({threshold:t})=>sqm(diff(plan(p),plan(t.point)))<7.7)
        return p[1]>threshold.point[1]-2.65
      },
      contains(p){
        const q=plan(p)
        return cars.some(c=>c.contains(p))||volumes.some(v=>delta(p[1],v.y)<.3&&inside(v.area,q))||flights.some(f=>{
          const [s,d]=f.local(q)
          return s>=-.085&&s<=f.run+.085&&d>=f.walls[0]-.025&&d<=f.walls[1]+.025&&delta(p[1],f.xyz(s,d)[1])<.29
        })||
          delta(p[1],deck)<.08&&sqm(diff(q,plan(r)))<3.0
      },
      update(clock){for(const b of activeBanks)b.update(clock);group.updateMatrixWorld(true)},
      dispose(){headPaving?.clear();for(const c of cars)c.dispose();disposeSigns();disposeBody();disposeGlass();disposeFloors();floorMap?.dispose();disposeLight();disposeDetail();for(const b of activeBanks)b.dispose();group.removeFromParent();group.clear()},
    }
    const mallPortals:StreetPortal[]=!west&&withMall?mallTwoDoors.map(({id,label,street,threshold})=>({
      ...portal,entrance:id,label,streetName:street,threshold,
      streetStart:at(add(plan(threshold.point),doorAxis(threshold),2.35),threshold.point[1]),
    })):[]
    return {portal,probe,join:r,principal,mallPortals}
  }
  return approach
}
export function createLauttasaariStreet(quality:'light'|'high',station:Station,withMall=false,withBIncline=false,nativeMall=false){
  const approach=lauttasaariOwners(quality,station,{withMall,withBIncline,nativeMall})
  return {a:approach('A'),b:approach('B')}
}

/** The same reviewed B room and no second hall or speculative incline. */
export function createLauttasaariMallStreet(quality:'light'|'high',station:Station){
  return lauttasaariOwners(quality,station,{withMall:true,withBIncline:false,nativeMall:true})('B')
}

export function createLauttasaariPublic(quality:'light'|'high',station:Station){
  const approach=lauttasaariOwners(quality,station,{withMall:true,withBIncline:true,nativeMall:true,complete:true})
  return {a:approach('A'),b:approach('B')}
}
