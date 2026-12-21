import {clockHands} from '../east/kurvi-bank.js'
import {westPanels} from './panels.js'
import {batchArtwork} from '../stations/finishes.js'
import {fitText,signSymbol} from '../stations/wayfinding.js'
import {gateHalf,grille} from './lauttasaari-platform.js'
import {gyldenGround as aSurface,gyldenHall as intermediate,gyldenAxes,gyldenOut,gyldenVertical,gyldenInclines,otavantieSecond} from './lauttasaari-lifts.js'
import {joinStationContact} from '../access/street-portal.js'
import {concourseSigns} from '../access/concourse-signs.js'
import {inclineHalf} from '../access/inclined-lift.js'
import {CanvasTexture,Group,Plane,RepeatWrapping,SRGBColorSpace,Vector3} from 'three'
import {cellKey,localSurface,type Tile} from '../../core/spatial.js'
import {Batch,stationFrame,type Point,type Station} from '../stations/frame.js'
import {createEscalator,escalatorHeight,escalatorSpeed,treadClearance} from '../escalator/index.js'
import {eastMeshProbe} from '../east-access/mesh-probe.js'
import type {StationContact} from '../access/walk-surface.js'
import type {DepartureScreen,StreetPortal,StreetThreshold} from '../access/street-portal.js'
import {cutStreetShell} from '../access/shell-opening.js'
import {createOtavantieIncline,otavantieFirst,otavantieIncline,otavantieUpperPocket,otavantieUpperHole,otavantieLowerSill,otavantieLowerWidth,otavantieLowerDoorEnd,otavantieInclineSeaCut} from './lauttasaari-incline-b.js'

export const lauttasaariStation='1000118'
const stop=(stand:string)=>`Laituri ${stand} · Plattform ${stand}`
const connections=[
  ['21','Lauttasaari',stop('1')],['21','Kamppi',stop('2, 4')],
  ['22','Punavuori',stop('1, 3')],['22','Katajaharju',stop('2, 4')],
  ['105','Hietalahti',stop('3')],['105','Mankkaa',stop('4')],
  ['102N','Kamppi',stop('3')],['102N','Teekkarikylä',stop('4')],
  ['112N','Kamppi',stop('3')],['112N','Friisilä',stop('4')],
] as const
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
    [[-3645.35,5.88,1120.05],[-3636.51,10.22,1122.72]],
  ],
} as const
type XY=[number,number]
type Area=XY[]
type BuildingLevel={add:Area[];holes:Area[]}
const add=(a:XY,b:XY,t=1):XY=>[a[0]+b[0]*t,a[1]+b[1]*t]
const diff=(a:XY,b:XY):XY=>[a[0]-b[0],a[1]-b[1]]
const dot=(a:XY,b:XY)=>a[0]*b[0]+a[1]*b[1]
const cross=(a:XY,b:XY)=>a[0]*b[1]-a[1]*b[0]
const plan=(p:Readonly<Point>):XY=>[p[0],p[2]]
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
function surfaces(level:BuildingLevel,b:Batch,height:(p:XY)=>number,color:number,shade?:(p:XY)=>number){
  const es=edges(level),xs=es.map(([a])=>a[0])
  if(shade)for(let x=Math.floor(Math.min(...xs)),end=Math.max(...xs);x<end;x++)xs.push(x)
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
      const n=shade?Math.max(1,Math.ceil(Math.max(p[3][1]-p[0][1],p[2][1]-p[1][1]))):1
      for(let k=0;k<n;k++){
        const portion=[lerp(p[0],p[3],k/n),lerp(p[1],p[2],k/n),lerp(p[1],p[2],(k+1)/n),lerp(p[0],p[3],(k+1)/n)]
        const [u,v,w,x]=portion.map(s=>at(s,height(s)))
        b.quad(u,v,w,x,color,shade?portion.map(shade):undefined)
      }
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
export const otavantieHallBank=bank(at(add(otavantieMain.h,otavantieMain.u,7.13),bSurface),otavantieMain.low)
const BSkirtX=-3648,BSkirtHalf=.008,BSkirtRow=960,BSkirtTile=192
const headTiles=new Set(['-20_5','-19_5'])
function bankEnvelope(B:Flight){
  const BSeaStart=1.61,BSeaEnd=B.run-6.6
  const BSlope=B.xyz(3)[1]-B.xyz(2)[1],BIntercept=B.xyz(2)[1]-2*BSlope
  function lauttisBankDryAt(x:number,y:number,z:number){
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
      && vSurface.y>bFloor-${treadClearance} && vSurface.y<bCeil-0.038) discard;
  }`
  }
  function lauttisBankSkirtAt(x:number,y:number,z:number,normal:Point){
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
  const headStart=B.run-(B===otavantieHallBank?18:15),headEnd=BSeaEnd,headReturn=.064,headRoofReturn=.045
  function lauttisBankHeadAir(x:number,y:number,z:number){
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
  return {lauttisBankDryAt,lauttisBankSeaCut,lauttisBankSkirtAt,lauttisBankSkirtCut,lauttisBankHeadAir,lauttisBankHeadAirCut}
}
const originalShaft=bankEnvelope(otavantieMain),hallShaft=bankEnvelope(otavantieHallBank)
export const {lauttisBankDryAt,lauttisBankSkirtAt,lauttisBankHeadAir}=originalShaft

const front:XY=[...gyldenOut],across:XY=[front[1],-front[0]]
const inGyldenSlot=(p:XY)=>gyldenAxes.some(q=>{
  const delta=diff(p,[...q])
  return Math.abs(dot(delta,across))<.82&&Math.abs(dot(delta,front))<.93
})
function gyldenWater(){
  const f=gyldenUpper,n=(x:number)=>x.toFixed(7),slope=f.xyz(3)[1]-f.xyz(2)[1]
  return `{
    vec2 pA=vSurface.xz-vec2(${n(f.l[0])},${n(f.l[1])});
    float sA=dot(pA,vec2(${n(f.u[0])},${n(f.u[1])}));
    float dA=dot(pA,vec2(${n(f.n[0])},${n(f.n[1])}));
    float yA=${n(f.xyz(2)[1]-2*slope)}+sA*${n(slope)};
    if(sA>1.55 && sA<18.0 && dA>${n(f.walls[0])} && dA<${n(f.walls[1])}
      && vSurface.y>yA-${treadClearance} && vSurface.y<min(2.23,yA+6.04))discard;
    vec2 liftA=vec2(${n(front[0])},${n(front[1])});
    ${gyldenAxes.map(([x,z])=>`{vec2 q=vSurface.xz-vec2(${n(x)},${n(z)});
      if(abs(dot(q,vec2(liftA.y,-liftA.x)))<.8 && abs(dot(q,liftA))<.92
      && vSurface.y>${n(intermediate)} && vSurface.y<${n(aSurface)})discard;}`).join('')}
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
const originalBCap=(p:XY)=>{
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
const stone=0xbcbab6,black=0x22252b

function iceGlass(){
  if(typeof document==='undefined')return
  return batchArtwork(2048,384,c=>{
    c.fillStyle='#267b93';c.fillRect(0,0,2048,384)
    const layers=['#2d8fa2','#3b9eb1','#58b6c3','#7dc0c8','#9bcdd3','#c1dcda','#d8e6df','#e8f4ec']
    for(const [j,color] of layers.entries()){
      c.fillStyle=color
      c.beginPath();c.moveTo(0,384)
      for(let x=0;x<=2048;x+=4){
        const t=x*Math.PI/1024
        const y=25+35*j+72*Math.sin(3*t-.16*j)+29*Math.sin(8*t-j*.29)+12*Math.cos(21*t-.12*j)+4*Math.cos(102*t+.42*j)
        c.lineTo(x,y)
      }
      c.lineTo(2048,384);c.closePath();c.fill()
    }
    for(let i=0;i<44;i++){
      const x=i*93%2048,w=i%5?7:22
      const g=c.createLinearGradient(x,0,x+w,0)
      g.addColorStop(0,'#1f415205');g.addColorStop(.85,'#1f415225');g.addColorStop(1,'#ffffff3f')
      c.fillStyle=g;c.fillRect(x,0,w,384)
    }
  })
}

function floorTexture(finish:'granite'|'slate',quality:'light'|'high'){
  if(typeof document==='undefined')return
  const slate=finish==='slate',tile=quality==='high'?128:64,s=tile*4
  const canvas=document.createElement('canvas');canvas.width=canvas.height=s
  const ctx=canvas.getContext('2d')!,image=ctx.createImageData(s,s)
  let seed=621;const noise=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const panels=Array.from({length:16},()=>noise())
  for(let z=0;z<s;z++)for(let x=0;x<s;x++){
    const row=Math.floor(z/tile),u=(x+(slate&&row%2?tile/2:0))%s
    const p=(z*s+x)*4,speck=noise(),n=panels[Math.floor(u/tile)+4*row],joint=u%tile<tile/64||z%tile<tile/64
    const v=slate?(joint?252:184+19*n+8*Math.sin(z*.34)+21*(speck-.5))
      :joint?173:222+19*n+35*(noise()-.5)-(speck>.942?143:speck>.64?65:0)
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
  const eastBank=complete?otavantieHallBank:otavantieMain
  const {lauttisBankSeaCut,lauttisBankHeadAir,lauttisBankHeadAirCut,lauttisBankSkirtCut}=complete?hallShaft:originalShaft
  const segments=Math.ceil(eastBank.run/1.26)
  const wellStart=eastBank.run*(segments-10)/segments
  const liftWindow=eastBank.run*(segments-6)/segments
  const rotundaCentre=plan(eastBank.xyz(53.35,-2.52))
  const rotunda=disk(rotundaCentre,7.58,7.58,40)
  const bHallCap=complete?(p:XY)=>bSurface+(sqm(diff(p,rotundaCentre))<8.23**2?6.96:5.09):originalBCap
  const island=stationFrame(station)
  const joinA=island.world([.96,0,0]),joinB=island.world([island.length-.96,0,0]);joinA[1]=joinB[1]=deck
  function approach(which:'A'|'B'){
    const glazing=complete&&typeof document!=='undefined'?batchArtwork(256,256,c=>{
      const g=c.createLinearGradient(0,0,256,26)
      const stops=['#b0d5e0','#6894a8','#8ca8b5','#446573','#46576a','#afc6c6','#a8b7b9','#30495d','#657e8a','#c1eff6']
      stops.forEach((v,i)=>g.addColorStop(i/(stops.length-1),v))
      c.fillStyle=g;c.fillRect(0,0,256,256)
      for(const x of [6,84,86,154,219]){c.fillStyle='#cef7ff75';c.fillRect(x,0,1.3,256)}
    }):undefined
    const west=which==='A',group=new Group(),body=new Batch(p=>p),light=new Batch(p=>p),detail=new Batch(p=>p)
    const glass=new Batch(p=>p,glazing,undefined,([x,y,z])=>[(x+z*.86)/6.7,y/5.6])
    const incline=!west&&withBIncline?createOtavantieIncline():undefined
    const tracks=complete?(west?gyldenInclines(gyldenLower):[otavantieSecond]):[]
    const cars=[...(incline?[incline]:[]),...tracks.map(t=>t.create()),...(complete&&west?gyldenVertical():[])]
    const signs=concourseSigns(detail,'Lauttasaari','Drumsö')
    const departureScreens:DepartureScreen[]=[]
    function departures(at:Point,edge:XY,width:number,mode:'metro'|'bus'){
      const screen={at,bearing:Math.atan2(edge[1],edge[0]),width,wall:true} as const
      departureScreens.push(mode==='metro'?{...screen,amber:true}:{...screen,connections})
    }
    const exit=west?['A','Gyldénintie','Gyldénsvägen','↑'] as const:['B','Otavantie','Karlavägen','↑'] as const
    function liftHeads(level:BuildingLevel){
      for(const car of tracks){
        level.add.push(car.strip(-5.4,car.sill(0)+.012,inclineHalf+.09))
        level.holes.push(car.strip(car.sill(0)+.009,5.6,inclineHalf))
      }
    }
    const threshold=west?gyldenThreshold:otavantieThreshold,street=west?gyldenStart:otavantieStart
    const r=west?joinA:joinB,foot=west?westFoot:eastFoot
    const floorMap=floorTexture('granite',quality),slate=complete?floorTexture('slate',quality):undefined
    const floors=new Batch(p=>p,floorMap,undefined,([x,,z])=>[(x*.94-z*.34)/2.4,(z*.94+x*.34)/2.4])
    const paving=new Batch(p=>p,slate,undefined,([x,,z])=>west?
      [(x*.98+z*.2)/2.54,(z*.98-x*.2)/1.27]:[(x*.986-z*.169)/2.36,(z*.986+x*.169)/1.18])
    const skin=complete&&typeof document!=='undefined'?westPanels(p=>p,station,which,quality==='high',true):undefined
    const frost=complete?iceGlass():undefined,grid=complete?grille():undefined
    const studs=complete&&typeof document!=='undefined'?batchArtwork(128,128,c=>{
      c.fillStyle='#242732';c.fillRect(0,0,128,128)
      for(let x=16;x<128;x+=32)for(let y=16;y<128;y+=32){
        c.fillStyle='#c9c4af';c.beginPath();c.arc(x,y,5.6,0,Math.PI*2);c.fill()
        c.fillStyle='#f9f8e6';c.fillRect(x-2,y-4,5,3)
      }
    }):undefined
    const tactile=new Batch(p=>p,studs)
    const shadow=complete&&typeof document!=='undefined'?batchArtwork(128,128,c=>{
      const gradient=c.createRadialGradient(64,64,6,64,64,63)
      gradient.addColorStop(0,'#1d1824')
      gradient.addColorStop(.33,'#17142372')
      gradient.addColorStop(1,'#0e0e1600')
      c.fillStyle=gradient;c.fillRect(0,0,128,128)
    }):undefined
    const shade=new Batch(p=>p,shadow)
    const contactShadow=([x,y,z]:Point,w:number,d=w)=>{
      if(shadow)shade.quad([x-w,y+.006,z-d],[x+w,y+.006,z-d],[x+w,y+.006,z+d],[x-w,y+.006,z+d],0xffffff)
    }
    function guideLine(a:XY,b:XY,y:number){
      const n=perp(unit(diff(b,a)))
      const p=(u:XY,d:number)=>at(add(u,n,d),y+.008)
      detail.quad(p(a,-.017),p(b,-.017),p(b,.017),p(a,.017),0xe2dbac)
    }
    function guidance(a:XY,b:XY,y:number){
      const n=perp(unit(diff(b,a)))
      const p=(u:XY,d:number,h=.009)=>at(add(u,n,d),y+h)
      tactile.quad(p(a,-.157),p(b,-.157),p(b,.157),p(a,.157),0xffffff,undefined,Math.hypot(...diff(b,a))/.314,1)
      for(const s of [-1,1])detail.quad(p(a,s*.157),p(b,s*.157),p(b,s*.17),p(a,s*.17),0xd6d0b4)
    }
    const ceilingMap=complete&&typeof document!=='undefined'?batchArtwork(512,512,c=>{
      c.fillStyle='#353640';c.fillRect(0,0,512,512)
      for(let j=0;j<4;j++)for(let i=0;i<2;i++){
        c.fillStyle=(j+i)%2?'#38383d':'#323337'
        c.fillRect(i*256+(j%2)*128,j*128,254,126)
        if(!i&&j%2)c.fillRect(0,j*128,126,126)
      }
      for(let j=0;j<512;j+=5){
        c.fillStyle='#131317';c.fillRect(0,j,512,2.4)
      }
      for(let j=0;j<512;j+=128){
        c.fillStyle='#141519';c.fillRect(0,j,512,2.4)
      }
    }):undefined
    const suspended=new Batch(p=>p,ceilingMap,undefined,([x,,z])=>[(x*.94-z*.34)/2.62,(x*.34+z*.94)/2.62])
    const notice=complete&&typeof document!=='undefined'?batchArtwork(700,384,c=>{
      c.fillStyle='#114979';c.fillRect(0,0,700,192)
      c.fillStyle='#e7f2ff';c.textBaseline='middle'
      for(const [j,label] of ['Laiturialue','Plattformsområde','Platform area'].entries()){
        c.font=(j?'':'bold ')+'41px Arial'
        fitText(c,label,48,49+j*44,421)
      }
      c.fillStyle='#90b7de';c.fillRect(499,16,2,160)
      c.font='bold 54px Arial';c.fillText('HSL',538,72)
      c.font='42px Arial';c.fillText('HRT',542,124)
      signSymbol(c,'escapeUp',0,192,192)
      signSymbol(c,'escape',192,192,192)
      c.save()
      c.translate(465,192);c.rotate(Math.PI/2)
      c.fillStyle='#b93131';c.fillRect(0,0,192,42)
      c.font='bold 14px Arial';c.fillStyle='#ffe2dc'
      fitText(c,'M  Lauttasaari  Drumsö',7,20,157)
      c.restore()
      if(!west){
        for(const [i,symbol] of (['←','M','escalator','→'] as const).entries()){
          signSymbol(c,symbol,385,193+i*47,37)
        }
        c.fillStyle='#336795';c.fillRect(500,192,200,192)
        c.strokeStyle='#eafaff';c.lineWidth=28
        c.beginPath();c.moveTo(615,204)
        c.bezierCurveTo(600,265,580,358,540,329)
        c.bezierCurveTo(506,300,550,266,581,293)
        c.bezierCurveTo(616,325,645,338,685,344)
        c.stroke()
      }
    }):undefined
    const fareArea=new Batch(p=>p,notice)
    function column([x,z]:XY,y:number,h:number,r:number){
      contactShadow([x,y,z],r*3.65)
      const p=(j:number,t:number):Point=>[x+r*Math.cos(Math.PI*j/12),y+t,z+r*Math.sin(Math.PI*j/12)]
      const shine=(j:number)=>.14+.62*Math.cos(j*.46)**4+.64*Math.cos(j*.62+.48)**14
      for(let i=0;i<24;i++){
        const a=shine(i),b=shine((i+1)%24)
        body.quad(p(i,0),p(i+1,0),p(i+1,h),p(i,h),0xd8d6d3,[a*.56,b*.56,b,a])
        body.quad(p(i,h),p(i+1,h),[x,y+h,z],[x,y+h,z],0x8d8986)
      }
    }
    function toilets(area:BuildingLevel,f:Flight,s:number,d:number,y:number,count:1|3){
      const w=count===1?1.74:3.14,height=west?3.56:3.72
      const p=(u:number,h:number,t=0)=>at(plan(f.xyz(s+t,d+u)),y+h)
      const depth=1.8
      area.holes.push([plan(p(-w,0)),plan(p(w,0)),plan(p(w,0,depth)),plan(p(-w,0,depth))])
      for(const k of [-w,w]){
        body.quad(p(k,0),p(k,0,depth),p(k,height,depth),p(k,height),0x6a6d72)
      }
      body.quad(p(-w,0),p(w,0),p(w,height),p(-w,height),0x697176)
      const rect=(a:number,b:number,lo:number,hi:number,t:number,color:number)=>
        detail.quad(p(a,lo,t),p(b,lo,t),p(b,hi,t),p(a,hi,t),color)
      for(let j=0;j<count;j++){
        const c=count===1?0:[-1.74,.44,2.1][j],r=j===0?.621:.49
        rect(c-r-.058,c+r+.058,0,2.241,-.016,0x353934)
        skin?.panel('steel',p(c-r,.024,-.027),p(c+r,.024,-.027),p(c+r,2.181,-.027),p(c-r,2.181,-.027))
        rect(c-r,c+r,.037,.195,-.036,0x65696a)
        rect(c+r-.146,c+r-.11,.848,1.203,-.072,0x343b3c)
        rect(c-r-.27,c-r-.098,.91,1.232,-.039,0x272e33)
        rect(c-r-.237,c-r-.13,1.11,1.173,-.043,0x7fdfbf)
      }
      rect(-w,w,2.313,2.741,-.052,0x12263a)
      signs.face(plan(p(0,0,-.071)),f.u,y+2.35,w*2-.08,.355,'wc')
      rect(-w,w,2.76,2.8,-.028,0xfdf6e3)
    }
    const iceWall={length:9.8,offset:4.14}
    function ticketHall(area:BuildingLevel,f:Flight){
      const y=f.high[1],h=west?3.56:3.72
      const p=(s:number,d:number,t:number)=>at(plan(f.xyz(f.run+s,d)),y+t)
      const holes=west?area.holes.slice():[section(lauttisLink,0,lauttisLink.run)]
      if(!west){
        const opening=rotunda
        holes.push(opening)
        rim({add:area.add,holes},(a,b)=>{
          const m=lerp(a,b,.5),n=perp(unit(diff(b,a)))
          if(contains(opening,add(m,n,.006))===contains(opening,add(m,n,-.006)))return
          body.quad(at(a,y+h),at(b,y+h),at(b,y+6.97),at(a,y+6.97),0xeae6df,[.58,.63,.94,.98])
          skin?.panel('steel',at(a,y+h-.062),at(b,y+h-.062),at(b,y+h),at(a,y+h),0xadb3bd)
        })
      }
      surfaces({add:area.add,holes},suspended,()=>y+h,0xe9e5e3,q=>{
        const [s,d]=f.local(q)
        const spill=west?0:Math.exp(-((s-55)**2+(d+1)**2)/43)
        return .98+.21*Math.cos(s*.91+d*.57)+.12*Math.sin(d*1.52)+1.25*spill
      })
      for(let i=west?-1:-9;i<=(west?13:19);i++)for(let j=west?-13:-17;j<=6;j++){
        const a=i*1.52+(j%2)*.49,d=j*1.52
        if(![a,a+.642].every(s=>inside({add:area.add,holes},plan(p(s,d,0)))))continue
        const at=(s:number,d:number)=>p(s,d,h-.013)
        light.quad(at(a,d),at(a+.642,d),at(a+.642,d+.047),at(a,d+.047),0xfff9f0)
        detail.quad(p(a,d-.027,h-.008),p(a+.642,d-.027,h-.008),p(a+.642,d+.074,h-.008),p(a,d+.074,h-.008),0x6a696a)
      }
      const readers=west?[-6.12,-4.58,-3.04,-1.5,.04,1.58,3.12]:[-1.65,0,1.65,3.3]
      const end=west?5.66:1.63,start=end-1.11
      for(const [i,d] of readers.entries()){
        column(plan(p(end,d,0)),y,.88,.094)
        column(plan(p(end,d,0)),y,1.11,.031)
        const screen=(s:number,u:number,t:number)=>p(end+s,d+u,t)
        const rect=(d:number,lo:number,hi:number,s:number,c:number)=>
          light.quad(screen(s,-d,lo),screen(s,d,lo),screen(s,d,hi),screen(s,-d,hi),c)
        for(const h of [.991,1.255]){
          body.quad(screen(-.083,-.082,h),screen(-.083,.082,h),screen(.11,.082,h),screen(.11,-.082,h),0x0676b6)
        }
        rect(.082,.991,1.255,-.083,0x0472b2)
        rect(.082,.991,1.255,.11,0x008ccf)
        rect(.078,1.049,1.221,.113,0x08203e)
        rect(.064,1.09,1.193,.116,0x035698)
        rect(.047,1.16,1.173,.119,0xd3f6ff)
        rect(.026,1.103,1.142,.119,0xf2f9ff)
        rect(.069,1.039,1.047,.113,0xcdedfb)
        rect(.066,1.007,1.023,.113,0x0567a6)
        rect(.072,1.05,1.188,-.086,0x075488)
        for(const k of [-1,1]){
          const side=(s:number,t:number)=>screen(s,k*.082,t)
          body.quad(side(-.083,.991),side(.11,.991),side(.11,1.255),side(-.083,1.255),0x0472b2,[.57,.82,1.14,.91])
        }
        if(i>0){
          const mid=(readers[i-1]+d)/2
          const stamp=(s:number,t:number)=>p(end+s,mid+t,.016)
          if(!west||i!==2&&i!==5)fareArea.quad(stamp(1.33,.51),stamp(1.33,-.51),stamp(1.05,-.51),stamp(1.05,.51),0xffffff,undefined,1,.5,.5)
          detail.quad(stamp(-.05,d-mid),stamp(-.05,mid-d),stamp(0,mid-d),stamp(0,d-mid),0xffc33e)
        }
        if(!west&&d<3)continue
        column(plan(p(start,d,0)),y,.854,.036)
        for(const sign of [-1,1]){
          const a=sign<0?end:start,b=sign<0?start:end
          const point=(s:number,u:number)=>p(s,d+sign*.012,u)
          const mid=(a+b)/2
          const label=(k:number,t:number)=>p(mid+sign*k*.51,d+sign*.018,t)
          detail.quad(point(a,.519),point(b,.519),point(b,.819),point(a,.819),0x114979)
          fareArea.quad(label(-1,.529),label(1,.529),label(1,.809),label(-1,.809),0xffffff,undefined,1,.5,.5)
          detail.quad(point(a,.819),point(b,.819),point(b,.856),point(a,.856),0xbab9ba)
        }
      }
      guidance(plan(p(end+.68,readers[0],0)),plan(p(end+.68,readers.at(-1)!,0)),y)
      if(west){
        const {length,offset}=iceWall
        const pane=(s:number,t:number,u=.033)=>p(s,offset-u,t)
        const ice=new Batch(p=>p,frost)
        ice.quad(pane(0,.177),pane(length,.177),pane(length,h),pane(0,h),0xd6e5ee,[1.15,1.32,.37,.31],.73)
        wallMaps.push(ice.finish(group))
        light.quad(pane(0,.174,.046),pane(length,.174,.046),pane(length,.196,.046),pane(0,.196,.046),0xf3ffff)
        for(let i=0;i<8;i++){
          const s=length*i/8
          detail.quad(pane(s,.19,.04),pane(s+.013,.19,.04),pane(s+.013,h,.04),pane(s,h,.04),0x477786)
          for(const d of [s+.06,s+length/8-.085])for(const t of [.29,1.74,3.39]){
            detail.quad(pane(d,t,.041),pane(d+.027,t,.041),pane(d+.027,t+.027,.041),pane(d,t+.027,.041),0x657079)
          }
        }
        column(plan(p(11.62,-.13,0)),y,h,.222)
        const upper=gyldenUpper,lift=plan(upper.xyz(16.93,-4.16)),turn=plan(upper.xyz(2.1,-4.16))
        const ramp=plan(p(9.68,-3.81,0)),steps=plan(p(10.03,.81,0))
        guideLine(lift,turn,y)
        guideLine(turn,ramp,y)
        guideLine(ramp,plan(p(2.29,-3.81,0)),y)
        guideLine(plan(p(2.29,-3.81,0)),plan(p(1.69,-4.33,0)),y)
        guideLine(plan(p(1.69,-4.33,0)),plan(p(-1.6,-4.33,0)),y)
        for(const s of [-1.34,.97])guidance(plan(p(s,-5.27,0)),plan(p(s,-3.39,0)),y)
        guidance(plan(upper.xyz(-1.46,2.88)),plan(upper.xyz(-1.46,-1.48)),y)
        guidance(plan(upper.xyz(-1.46,.68)),steps,y)
        guidance(steps,plan(p(1.55,.81,0)),y)
        guidance(plan(p(1.55,-1.61,0)),plan(p(1.55,3.23,0)),y)
      }else{
        column(plan(p(.47,-2.61,0)),y,h,.225)
        const turn=plan(p(end+.68,-4.7,0)),entry=plan(p(-6.94,-14.4,0))
        guideLine([-3646.81,1112.78],entry,y)
        const pair=plan(p(-6.94,-5.36,0))
        guideLine(entry,pair,y)
        guideLine(pair,turn,y)
        guideLine(turn,plan(p(end+.68,-1.65,0)),y)
        guidance(plan(p(-6.75,-6.82,0)),plan(p(-6.75,-3.81,0)),y)
        const bend=plan(p(3.85,-13.57,0))
        guideLine(turn,bend,y)
        guideLine(entry,bend,y)
        guidance(bend,plan(lauttisLink.xyz(-9.4,0)),y)
        guidance(plan(lauttisLink.xyz(-9.4,0)),plan(lauttisLink.xyz(-1.73,0)),y)
      }
    }
    const lattice=new Batch(p=>p,grid),wallMaps:(()=>void)[]=[]
    function glazedOpening(centre:XY,axis:XY,y:number,half:number,gap:number,height:number){
      const p=(d:number,h:number,t=0)=>at(add(add(centre,perp(axis),d),axis,t),y+h)
      const pane=(a:number,b:number,h:number,t:number)=>glass.quad(p(a,h),p(b,h),p(b,t),p(a,t),0x92bbc0)
      const bar=(a:number,b:number,h:number,t:number)=>{
        body.quad(p(a,h,-.053),p(b,h,-.053),p(b,t,-.053),p(a,t,-.053),0x64666a)
        body.quad(p(a,h,.053),p(b,h,.053),p(b,t,.053),p(a,t,.053),0x848786)
        for(const d of [a,b])body.quad(p(d,h,-.053),p(d,h,.053),p(d,t,.053),p(d,t,-.053),0x43484a)
        for(const k of [-1,1])detail.quad(p(a,h,.057*k),p(a+.018,h,.057*k),p(a+.018,t,.057*k),p(a,t,.057*k),0xcacccd)
      }
      for(const k of [-1,1]){
        const a=k*gap,b=k*half
        pane(a,b,.067,2.24)
        bar(a,a+.097*k,0,2.24)
        bar(b-.09*k,b,0,2.24)
        bar(b-.09*k,b,2.43,height-.13)
        bar(a+.097*k,b-.09*k,0,.108)
        for(const h of [.94,1.36])for(let i=0;i<9;i++){
          const d=a+(b-a)*i/9
          detail.quad(p(d,h),p(d+.043*k,h),p(d+.043*k,h+.046),p(d,h+.046),0xf4f3ea)
        }
      }
      pane(-half,half,2.43,height-.13)
      bar(-half,half,2.24,2.43)
      bar(-half,half,height-.13,height)
      bar(-.036,.036,2.43,height-.13)
      detail.quad(p(-half,2.24,-.055),p(half,2.24,-.055),p(half,2.24,.055),p(-half,2.24,.055),0x464745)
    }
    function lintel(p:XY,axis:XY,y:number,w:number,h:number){
      const end=(k:number,t:number)=>at(add(p,perp(axis),k*(w/2+.033)),y+t)
      lattice.quad(end(-1,2.65),end(1,2.65),end(1,h),end(-1,h),0x6a6b75,undefined,w*2,2)
      signs.face(add(p,axis,-.066),axis,y+2.67,w,.28,'name')
      const badge=(d:number,h:number)=>at(add(add(p,axis,-.079),perp(axis),w/2+d),y+h)
      fareArea.quad(badge(-.608,2.284),badge(-.032,2.284),badge(-.032,2.572),badge(-.608,2.572),0xffffff,undefined,384/700,.5)
    }
    const flights=west?[gyldenUpper,gyldenLower]:[eastBank,lauttisLink]
    group.name=`Lauttasaari · ${west?'A Gyldénintie':'B Otavantie / Lauttis'} · street to same island`
    const volumes:{area:BuildingLevel;y:number}[]=[]
    const mallPlazaCuts:Area[]=[],verticalSlots:Area[]=[]
    const floorUnion=(add:Area[],holes:Area[]=[]):BuildingLevel=>({add,holes})
    let booth:Area=[]
    if(west){
      const u=gyldenUpper,lower=gyldenLower
      const upper=floorUnion([gyldenHull,throat(threshold,1.31,-3.3)], [section(u,-.04,u.run)])
      const corridor=(s:number,d:number)=>plan(u.xyz(s,d))
      const lobby=(s:number,d:number)=>plan(lower.xyz(lower.run+s,d))
      booth=[lobby(4.14,-6.67),lobby(9.2,-6.67),corridor(6.88,-7.24)]
      const landing=floorUnion(complete?[[
        corridor(0,u.walls[1]),corridor(-6.14,u.walls[1]),corridor(-6.14,-2.81),
        lobby(iceWall.length,iceWall.offset),lobby(0,iceWall.offset),lobby(0,lower.walls[0]),lobby(-2.31,lower.walls[0]),
        lobby(-2.31,-6.67),...booth,corridor(11.98,-7.24),corridor(11.98,-9.86),
        corridor(15.81,-9.86),corridor(15.81,-6.14),corridor(18.52,-6.14),corridor(18.52,u.walls[0]),corridor(0,u.walls[0]),
      ]]:[
        section(u,-4.88,.0),disk([-3849.5,1189.25],6.1,3.8,20),
        strip([-3850.91,1189.56],[-3840.7,1191.65],3.7,3.05),section(lower,lower.run,lower.run+5.88),
        strip([-3840.7,1191.65],plan(lower.xyz(lower.run+2,1.02)),3.05,3.0),
      ],[section(u,0,7.3),section(lower,lower.run-6.57,lower.run)])
      if(complete){
        for(const c of gyldenAxes){
          const slot=strip(add([...c],front,-.91),add([...c],front,.91),.806)
          verticalSlots.push(slot)
          upper.holes.push(slot)
          landing.holes.push(slot)
        }
        liftHeads(landing)
        ticketHall(landing,lower)
        toilets(landing,u,14.17,-8.02,intermediate,1)
        glazedOpening(lobby(.49,-4.33),lower.u,intermediate,2.27,1.04,3.56)
      }
      room(landing,intermediate,()=>intermediate+5.36,()=>stone,flights)
      if(!complete)signs.hanging([-3841.2,1191.34],[.98,.2],intermediate,3.54,'platform',exit,5.36)
      ticketMachine(complete?at(corridor(-5.72,1.93),intermediate):[-3848.79,intermediate,1186.38])
      signs.hanging(complete?corridor(.24,.68):[-3851.4,1192.65],u.u,intermediate,complete?4.39:3.48,exit,'platform',5.36)
      if(complete){
        bench(-3856.7,aSurface,1226.7)
        departures(at(corridor(33.84,-1.69),aSurface+1.54),u.n,1.72,'metro')
        departures(at(corridor(33.84,-3.49),aSurface+1.54),u.n,1.58,'bus')
        departures(at(corridor(-6.07,-.29),intermediate+1.51),[-u.n[0],-u.n[1]],1.76,'metro')
        departures(at(corridor(8.22,-7.19),intermediate+2.146),u.u,1.16,'bus')
        lintel(corridor(.24,.68),u.u,intermediate,4.39,3.56)
        const side=(s:number,h:number)=>at(corridor(s,u.walls[0]-.036),intermediate+h)
        for(let i=0;i<14;i++){
          const s=i*1.23
          skin?.panel('tile',side(s,0),side(s+1.215,0),side(s+1.215,3.54),side(s,3.54),0x746e75,[.47,.38,.77,.9])
        }
        for(const [h,t,c] of [[0,.124,0x64615f],[.13,.16,0xa9aba9],[3.36,3.42,0xf5ebd7]]){
          const row=(s:number,y:number)=>at(corridor(s,u.walls[0]-.055),intermediate+y)
          detail.quad(row(0,h),row(17.23,h),row(17.23,t),row(0,t),c)
        }
        column(corridor(2.84,-1.92),intermediate,3.56,.169)
        column(corridor(10.43,-1.92),intermediate,3.56,.169)
      }
      const eave=(d:number)=>{
        if(d< -6.5){
          const t=Math.min(1,(-6.5-d)/4.21)
          return 4.67+2.31*Math.sqrt(1-t*t)
        }
        const t=Math.min(1,(d+6.5)/10.28)
        return 6.98-2.95*t*t*(3-2*t)+.19*Math.sin(Math.PI*t)
      }
      const outerY=(p:XY)=>aSurface+eave(u.local(p)[1])
      const pav=(s:number,d:number,h:number)=>at(plan(u.xyz(s,d)),aSurface+h)
      room(upper,aSurface,outerY,()=>0xa9bbc0,flights,threshold,true)
      const lowerEave=14.02,upperEave=34.13
      const ribs=Array.from({length:9},(_,i)=>14.29+i*2.424)
      const curve=[...Array.from({length:16},(_,i)=>-6.5-4.21*Math.cos(i*Math.PI/32)),
        ...Array.from({length:25},(_,i)=>-6.5+10.28*i/24)]
      for(let j=1;j<curve.length;j++){
        const a=curve[j-1],b=curve[j],ya=eave(a),yb=eave(b)
        const panel=(batch:Batch,lo:number,hi:number,s:number,t:number,c:number,levels:number[])=>{
          batch.quad(pav(s,a,ya+lo),pav(s,b,yb+lo),pav(t,b,yb+hi),pav(t,a,ya+hi),c,levels)
        }
        const edge=(d:number)=>.38+Math.min(1,Math.max(0,(d+1.5)/4))*1.07
        const l=edge(a),r=edge(b),gloss=(d:number)=>.62+.69*Math.exp(-((d+9.87)**2)/.39)+.14*Math.sin(d)
        const g=gloss(a),h=gloss(b)
        panel(body,0,0,lowerEave,upperEave,0xdedacc,[l,r,r,l])
        panel(body,.213,.213,lowerEave,upperEave,0x444849,[g,h,h,g])
        for(let i=0;i<27;i++){
          const s=lowerEave+.048+i*(upperEave-lowerEave-.096)/26
          panel(detail,.219,.245,s,s+.033,0x22262a,[1,1,1.35,1.35])
        }
        for(const s of [lowerEave,upperEave])panel(body,-.042,.239,s,s,0x333635,[.83,.83,.62,.62])
        for(const s of ribs){
          for(const t of [s,s+.18])panel(body,-.49,0,t,t,0xf6f0e2,[l,r,r*.75,l*.75])
          panel(body,-.49,-.49,s,s+.18,0xfff9ef,[l,r,r,l])
          if(j===18||j===36)panel(light,-.009,-.009,s+.4,s+.48,0xfff8ec,[1,1,1,1])
        }
      }
      for(const [d,y,z] of [[-10.71,4.67,4.88],[3.78,4.03,4.24]]){
        body.quad(pav(lowerEave,d,y),pav(upperEave,d,y),pav(upperEave,d,z),pav(lowerEave,d,z),0x242729)
      }
      for(const s of ribs){
        const [x,,z]=pav(s+.09,2.935,0)
        detail.box(x,aSurface+.08,z,.248,eave(2.94)-.2,.219,0xfff5e1)
        detail.box(x,aSurface,z,.264,.41,.237,0x48484a)
        light.box(x+.126,aSurface+.42,z,.044,eave(2.94)-1,.092,0xfff5de)
        if(s<21||s>29&&s<32.45)continue
        for(const side of [-.132,.132]){
          const column=(d:number,h:number)=>pav(s+.09+side,d,h)
          body.quad(column(-9.24,.18),column(-8.99,.18),column(-8.99,5.94),column(-10.37,4.72),0xeee7d9,[.42,.42,.88,1.19])
        }
        body.quad(pav(s-.042,-9.24,.18),pav(s+.222,-9.24,.18),pav(s+.222,-10.37,4.72),pav(s-.042,-10.37,4.72),0xe2dbcf,[.44,.44,1,.95])
      }
      for(const [l,r] of [[14.03,21.32],[32.42,34.06]]){
        const count=Math.ceil((r-l)/.78)
        for(let i=0;i<count;i++){
          const s=l+(r-l)*i/count,t=l+(r-l)*(i+1)/count
          body.quad(pav(s,-9.94,-.44),pav(t,-9.94,-.44),pav(t,-10.71,4.72),pav(s,-10.71,4.72),0x3e4140,[.44,.47,1.14,1.06])
          detail.quad(pav(s,-9.95,-.44),pav(s+.025,-9.95,-.44),pav(s+.025,-10.721,4.72),pav(s,-10.721,4.72),0x202325)
        }
        for(const s of [l,r])body.quad(pav(s,-9.94,-.44),pav(s,-8.97,-.44),pav(s,-8.97,4.72),pav(s,-10.71,4.72),0x252928)
      }
      for(let i=0;i<5;i++){
        const y=.18+.824*i
        body.quad(pav(34.01,-8.6,y),pav(34.01,1.68,y),pav(34.01,1.68,y+.811),pav(34.01,-8.6,y+.811),0x313336,[.47,.56,.63,.61])
      }
      rim(floorUnion([gyldenHull],verticalSlots),(a,b)=>{
        const m=lerp(a,b,.5)
        if(inGyldenSlot(m))return
        const base=gyldenUpper.local(m)[0]<14.2?2.226:aSurface-2.14
        body.quad(at(a,base),at(b,base),at(b,aSurface-.085),at(a,aSurface-.085),0x454549)
      })
      if(complete){
        const [l,r]=u.walls
        glass.quad(pav(19.49,l,0),pav(19.49,-2.32,0),pav(19.49,-2.32,1.02),pav(19.49,l,1.02),0xa8d7dc)
        body.quad(pav(19.49,l,.98),pav(19.49,-2.32,.98),pav(19.49,-2.32,1.05),pav(19.49,l,1.05),0x6a7074)
        body.quad(pav(17.46,-6.04,0),pav(17.46,l,0),pav(17.46,l,3.98),pav(17.46,-6.04,3.98),0x445159)
        for(let i=0;i<3;i++){
          const a=-6.04-i*1.27,b=a-1.26
          skin?.panel('steel',pav(19.51,a,0),pav(19.51,b,0),pav(19.51,b,4.16),pav(19.51,a,4.16),0x7d8184)
        }
        body.quad(pav(19.5,-6.04,0),pav(19.5,-9.84,0),pav(19.5,-9.84,4.17),pav(19.5,-6.04,4.17),0x32353a)
        const flank=(s:number,h:number)=>pav(s,-6.04,h)
        for(let i=0;i<4;i++){
          const a=14.16+i*1.33,b=a+1.328
          body.quad(flank(a,0),flank(b,0),flank(b,4.14),flank(a,4.14),0x718489,[.36,.41,.8,1])
          for(const h of [.12,2.35,3.54,4.11])detail.quad(pav(a,-6.06,h),pav(b,-6.06,h),pav(b,-6.06,h+.038),pav(a,-6.06,h+.038),0xb2bbba)
        }
        const pane=(d:number,h:number)=>at(plan(u.xyz(14.161,d)),h)
        for(let i=0;i<5;i++){
          const a=l+i*(r-l)/5,b=l+(i+1)*(r-l)/5
          const h=outerY(plan(pane(a,0))),k=outerY(plan(pane(b,0)))
          glass.quad(pane(a,2.24),pane(b,2.24),pane(b,k),pane(a,h),0x92b7c8)
          body.quad(pane(a,2.24),pane(a+.068,2.24),pane(a+.068,h),pane(a,h),0xcccbc4)
          for(const y of [2.28,3.54,6.71])detail.quad(pane(a,y),pane(b,y),pane(b,y+.084),pane(a,y+.084),0x797777)
        }
        const centre=lerp([...gyldenAxes[0]],[...gyldenAxes[1]],.5)
        for(const k of [1,-1]){
          const y=k===1?aSurface:intermediate,height=k===1?4.17:3.56
          const p=(u:number,h:number,t=1.043)=>at(add(add(centre,front,t*k),across,u),y+h)
          for(const d of [-.92,.92]){
            for(const s of [-1,1]){
              const a=d+.596*s,b=d+.92*s
              skin?.panel('steel',p(a,0),p(b,0),p(b,2.4),p(a,2.4))
              detail.quad(p(a,.09,1.05),p(a+.043*s,.09,1.05),p(a+.043*s,2.36,1.05),p(a,2.36,1.05),black)
            }
            skin?.panel('steel',p(d-.92,2.212),p(d+.92,2.212),p(d+.92,2.461),p(d-.92,2.461))
          }
          const axis:XY=[-k*front[0],-k*front[1]]
          const pc=plan(p(0,0,1.115))
          if(k===1){
            for(const d of [-1.84,0,1.84]){
              const post=(a:number,h:number)=>p(d+a,h,1.062)
              detail.quad(post(-.052,0),post(.052,0),post(.052,height),post(-.052,height),0x363a3c)
              detail.quad(p(d-.023,0,1.065),p(d+.023,0,1.065),p(d+.023,height,1.065),p(d-.023,height,1.065),0x919c9c)
              if(d===0)continue
              glass.quad(p(d,0),p(d,0,-1),p(d,height,-1),p(d,height),0x337984)
              for(const t of [-1,.04,.96]){
                detail.quad(p(d,2.33,t),p(d,2.33,t+.046),p(d,height,t+.046),p(d,height,t),0x41494b)
              }
            }
            for(const d of [-.92,.92]){
              const frame=(u:number,h:number)=>p(d+u,h,-.25)
              detail.quad(frame(-.65,2.39),frame(.65,2.39),frame(.65,3.54),frame(-.65,3.54),0x213435)
              const wheel=(j:number,r:number)=>p(d+Math.cos(j*Math.PI/12)*r,3.12+Math.sin(j*Math.PI/12)*r,-.186)
              for(let j=0;j<24;j++){
                body.quad(wheel(j,.289),wheel(j+1,.289),wheel(j+1,.337),wheel(j,.337),0x277260)
                body.quad(wheel(j,.062),wheel(j+.45,.062),wheel(j+.45,.31),wheel(j,.31),0x266051)
              }
              for(const offset of [-.61,.61]){
                detail.quad(frame(offset,2.51),frame(offset+.043,2.51),frame(offset+.043,3.92),frame(offset,3.92),0x858380)
              }
              const height=eave(u.local(plan(p(d,0)))[1])
              for(const side of [-1,1]){
                const rail=(h:number,r:number)=>p(d+side*(.58+(h-4)*.26)+r,h,.82)
                detail.quad(rail(4,0),rail(4,.07),rail(height-.48,.07),rail(height-.48,0),0xa4a4a1)
              }
            }
            glass.quad(p(-1.84,2.45),p(1.84,2.45),p(1.84,height),p(-1.84,height),0x5fa6ae)
            for(const h of [2.41,2.74,3.54,4.1]){
              const w=h===2.41?.24:.074
              detail.quad(p(-1.84,h,1.073),p(1.84,h,1.073),p(1.84,h+w,1.073),p(-1.84,h+w,1.073),0x353b41)
            }
            signs.face(pc,axis,y+3.548,3.79,.477,'liftPair')
          }else{
            skin?.panel('steel',p(-1.84,2.44),p(1.84,2.44),p(1.84,3.04),p(-1.84,3.04))
            lattice.quad(p(-1.84,3.04),p(1.84,3.04),p(1.84,height),p(-1.84,height),0x696b75,undefined,7.36,2*(height-3.04))
            signs.face(pc,axis,y+2.704,3.69,.258,'name')
            signs.face(pc,axis,y+2.442,3.69,.26,exit)
          }
          for(const [w,h,a,t,color] of [[.088,.205,.93,1.06,black],[.046,.044,1.03,1.071,0x89cef4],[.078,.124,1.88,1.06,black]]){
            detail.quad(p(-w,a,t),p(w,a,t),p(w,a+h,t),p(-w,a+h,t),color)
          }
        }
      }
      for(const d of [u.walls[0],u.walls[1]]){
        const p=(s:number,h:number)=>pav(s,d,h)
        for(let i=0;i<10;i++){
          const a=14.2+i*1.28,b=a+1.28
          glass.quad(p(a,.027),p(b,.027),p(b,1.02),p(a,1.02),0xa8d7dc)
          detail.quad(p(a,.97),p(b,.97),p(b,1.025),p(a,1.025),0x727578)
          detail.quad(p(a,0),p(a+.033,0),p(a+.033,1),p(a,1),0x4a4b4d)
        }
      }
      guideLine(plan(u.xyz(29.79,-8.61)),plan(u.xyz(29.79,.7)),aSurface)
      guideLine(plan(u.xyz(29.79,-4.16)),plan(u.xyz(20.13,-4.16)),aSurface)
      guideLine(plan(u.xyz(29.79,.7)),plan(u.xyz(28.48,.7)),aSurface)
      guidance(plan(u.xyz(29.79,.7)),plan(u.xyz(29.79,1.08)),aSurface)
    }else{
      const main=eastBank,mall=lauttisLink
      const ground=(s:number,d:number)=>plan(main.xyz(s,d))
      const doorSide=perp(doorAxis(threshold))
      const jamb=(k:number)=>add(plan(threshold.point),doorSide,k*threshold.halfWidth)
      const passage=complete?[rotunda,
        [jamb(-1),jamb(1),ground(55.96,-17.38),ground(64.35,-17.2),ground(71.5,-9.6),
          ground(70.55,-1.75),ground(69.72,-1.75),ground(68.22,7.44),ground(63.67,6.83),
          ground(63.5,8.35),ground(55.94,7.14),ground(55.94,4.22),ground(52.36,3.98),
          ground(52.36,-1.9),ground(54.7,-7.42),ground(54.41,-10.81),jamb(-4.46/threshold.halfWidth)],
      ]:[disk(bCenter,6.17,6.15),strip([-3645,1113.1],[-3643.848,1110.701],2.96,3.48),
        strip([-3643.848,1110.701],bShaftMouth,3.52,3.64),strip(bShaftMouth,plan(main.xyz(main.run+2.55,.44)),3.64,3.1),disk([-3641.15,1120.03],4.64,3.8,20),section(main,main.run,main.run+9),
        strip([-3643.848,1110.701],[-3638.029,1108.060],3.5,3.72),disk([-3637.8,1108.2],3.76,3.74,20),
      ]
      const hall=floorUnion([
        ...passage,...(complete?[]:[throat(threshold,1.35,-4.6)]),
        strip([-3638.029,1108.060],[-3633.811,1102.731],3.48,3.3),disk([-3633.811,1102.731],3.3,3.3,20),
        strip([-3633.811,1102.731],[-3625.890,1101.397],3.32,2.2),section(mall,-6.8,0),
        strip([-3625.89,1101.397],plan(mall.xyz(-.9)),2.29,1.67),
      ],[section(main,complete?wellStart:main.run-5,main.run),section(mall,0,mall.run)])
      if(complete){
        hall.holes.push([ground(wellStart,-3.39),ground(liftWindow,-3.39),
          ground(liftWindow,-1.84),ground(wellStart,-1.84)])
        const pane=(s:number,d:number,h:number)=>at(ground(s,d),bSurface+h)
        body.quad(pane(wellStart,-3.32,-3.24),pane(wellStart,-1.88,-3.24),pane(wellStart,-1.88,.84),pane(wellStart,-3.32,.84),0xe2e1de)
        body.quad(pane(liftWindow,-3.18,-1.27),pane(liftWindow,-1.88,-1.27),pane(liftWindow,-1.88,.84),pane(liftWindow,-3.18,.84),0xebeae5)
        for(const [s,t] of [[wellStart,2.4],[liftWindow,3.8]]){
          const a=pane(s,-3.25,.84),b=pane(s,-1.88,.84)
          glass.quad(a,b,pane(s,-1.88,t),pane(s,-3.25,t),0xa4c6cf)
        }
      }
      if(incline){
        hall.add.push(otavantieUpperPocket)
        hall.holes.push(otavantieUpperHole)
      }
      liftHeads(hall)
      if(complete){
        ticketHall(hall,main)
        booth=[ground(57.28,-10.81),ground(63.57,-9.41),ground(61.11,-6.22),ground(57.28,-6.93)]
        hall.holes.push(booth)
        surfaces(floorUnion([booth]),body,()=>bSurface+3.739,black)
        toilets(hall,main,69.78,-5.85,bSurface,3)
      }
      const glazed=(p:XY)=>complete?main.local(p)[0]<54.22||sqm(diff(p,rotundaCentre))<58
        ||main.local(p)[1]>4.26&&main.local(p)[0]<63.55
        :sqm(diff(p,bCenter))<41&&p[0]<bCenter[0]+.56
      room(hall,bSurface,bHallCap,p=>glazed(p)?0x9dbdc4:0x565960,flights,threshold,true)
      const stalk:XY=complete?rotundaCentre:[-3644.89,1116.92]
      const capRadii=[[complete?-2.41:0,.44],[4.4,.51],[5.15,.62],[5.7,.88],[6.23,1.26],[6.62,1.72],[6.89,1.92],[6.96,2.02]]
      for(let j=1;j<capRadii.length;j++){
        const [h,r]=capRadii[j-1],[k,s]=capRadii[j],a=disk(stalk,r,r,24),b=disk(stalk,s,s,24)
        for(let i=0;i<24;i++){
          const n=(i+1)%24
          const glow=(t:number,u:number)=>.57+.26*Math.cos(t*Math.PI/12-3.23)+(.4+.56*Math.sin(t*Math.PI/8)**8)*Math.exp(-((u-5.79)**2)/.3)
          body.quad(at(a[i],bSurface+h),at(a[n],bSurface+h),at(b[n],bSurface+k),at(b[i],bSurface+k),0xf3f0e5,
            [glow(i,h),glow(n,h),glow(n,k),glow(i,k)])
        }
      }
      const centreSign=['B','Kauppakeskus Lauttis','Köpcentret Lauttis','↑'] as const
      signs.hanging(complete?ground(65.15,-15.58):[-3641.8,1110.08],[.9,-.436],bSurface,complete?4.4:3.47,centreSign,'platform',6.82)
      if(complete){
        for(let i=0;i<rotunda.length;i++){
          const a=rotunda[i],b=rotunda[(i+1)%rotunda.length]
          const centre=at(stalk,bSurface+6.934)
          body.quad(at(a,centre[1]),at(b,centre[1]),centre,centre,0xe9e5e2,[.87,.88,.62,.62])
          if(i%4===0){
            const [x,z]=lerp(stalk,a,.78)
            light.box(x,bSurface+6.89,z,.147,.044,.147,0xfff5dc)
          }
        }
        column(ground(68.29,-2.42),bSurface,3.72,.202)
        column(ground(68.93,-9.37),bSurface,3.72,.2)
        departures(at(ground(main.run+.7,-3.37),bSurface+2.29),[-main.n[0],-main.n[1]],1.64,'metro')
        const edge=unit(diff(ground(68.22,7.44),ground(69.72,-1.75)))
        const board=ground(69.09,1.72)
        departures(at(board,bSurface+1.58),edge,1.66,'bus')
        const map=(d:number,h:number)=>at(add(board,edge,d),bSurface+h)
        skin?.panel('map',map(-2.87,.97),map(-1.11,.97),map(-1.11,2.14),map(-2.87,2.14))
        const out=unit(add(doorAxis(threshold),doorSide,.94))
        const outside=(d:number,h:number,r=7.68)=>at(add(add(stalk,out,r),perp(out),d),bSurface+h)
        detail.quad(outside(-.94,.81),outside(.94,.81),outside(.94,2.1),outside(-.94,2.1),0x3e4549)
        for(const d of [-.8,.8])detail.box(...outside(d,-.28),.08,1.11,.08,0x848582)
        skin?.panel('map',outside(.9,.85,7.69),outside(-.9,.85,7.69),outside(-.9,2.06,7.69),outside(.9,2.06,7.69))
        const axis=unit(diff(ground(65.12,-14.5),ground(64.03,-8.6)))
        const passage=ground(66.11,-9.76)
        signs.hanging(passage,axis,bSurface,5.01,centreSign,'platform',3.72)
        lintel(passage,axis,bSurface,5.01,3.72)
        glazedOpening(passage,axis,bSurface,2.5,1.65,2.65)
        glazedOpening(ground(55.84,-10.81),main.n,bSurface,1.43,.93,3.72)
        signs.hanging(plan(mall.xyz(-2.01)),mall.u,bSurface,3.23,centreSign,'platform',3.72)
        signs.hanging(ground(68.9,-19.05),[-.86,.51],bSurface,3.27,'platform',centreSign,3.72)
      }
      ticketMachine(complete?at(ground(68.05,-12.28),bSurface):[-3633.52,bSurface,1106.76])
      if(complete)signs.hanging(ground(55.84,-10.81),main.n,bSurface,2.84,'platform',exit,3.72)
      else signs.hanging([-3642.91,1117.71],[.19,.982],bSurface+.73,3.6,'platform',exit,6.93)
      const mallStem:Area[]=[section(mall,mall.run,mall.run+2.75),
        strip(plan(mall.xyz(mall.run+1.7)),[-3612.219,1099.137],1.45,1.54),
        disk([-3612.219,1099.137],1.48,1.42,16),strip([-3612.219,1099.137],[-3611.622,1097.256],1.42,2.11)]
      const floorPath:XY[]=[plan(mallWestThreshold.point),[-3628.873,1093.258],[-3611.622,1097.256],
        [-3608.617,1096.916],[-3590.262,1092.837],plan(mallEastThreshold.point)]
      const facade=(t:StreetThreshold)=>throat(t,1.25,-3.2)
      const shell=withMall?floorUnion([...mallStem,
        ...floorPath.slice(1).map((p,i)=>strip(floorPath[i],p,i===0?1.27:2.61,i===4?1.25:2.61)),
        ...floorPath.slice(1,-1).map(p=>disk(p,2.61,2.61,24)),facade(mallWestThreshold),facade(mallEastThreshold),
      ],[section(mall,0,mall.run)]):floorUnion([...mallStem,disk([-3610.65,1098.33],2.27,2.16,20)])
      room(shell,mall.high[1],()=>mall.high[1]+4.25,()=>0x625f5c,flights,
        withMall?[mallWestThreshold,mallEastThreshold]:undefined)
      if(withMall){
        // Only the covered part behind each street plane owns the floor. The
        // sidewalk outside keeps the city's paving, height and pedestrians.
        mallPlazaCuts.push(...shell.add.slice(0,-2),throat(mallWestThreshold,.06,-3.21),throat(mallEastThreshold,.06,-3.21))
        for(let i=1;i<floorPath.length;i++){
          const a=floorPath[i-1],b=floorPath[i],u=unit(diff(b,a)),n=perp(u),len=Math.hypot(...diff(b,a))
          if(i===2||i===4){
            const direction:XY=i===2?u:[-u[0],-u[1]]
            signs.hanging(lerp(a,b,.5),direction,mallFloor+.41,3.38,'platform',['B','Lauttasaarentie','Drumsövägen','↑'],3.84)
          }
          for(let s=2.8;s<len-1.6;s+=1.84){
            for(const d of [-1.4,0,1.4]){
              const p=(x:number,z:number)=>at(add(add(a,u,x),n,z),mallFloor+4.19)
              light.quad(p(s,d-.41),p(s,d+.41),p(s+.079,d+.41),p(s+.079,d-.41),0xfffffd)
            }
          }
        }
      }
      if(complete){
        const [x,z]=floorPath[2],y=mallFloor+2.55
        detail.box(x,y,z,.139,.502,1.426,0x15191e)
        for(const side of [-1,1]){
          detail.box(x,y+.502,z+side*.49,.028,1.198,.028,0xa0a5a8)
          const corner=(i:number,h:number)=>at([x-side*.073,z+side*(i*.458-.687)],y+h)
          for(const [i,id] of (side>0?[1,2,3]:[0,2,1]).entries()){
            fareArea.quad(corner(i,.022),corner(i+1,.022),corner(i+1,.48),corner(i,.48),0xffffff,undefined,
              421/700,35/384,(155-id*47)/384,386/700)
          }
        }
      }
      const top=complete?plan(mall.xyz(mall.run+.58)):([-3611.75,1098.72] as XY)
      signs.hanging(top,[-.985,.17],mallFloor,2.55,'platform',['B','Lauttasaarentie','Drumsövägen','↑'],4.25)

    }
    const principal=west?gyldenLower:eastBank
    const clocks:ReturnType<typeof clockHands>[]=[]
    const extend=west?10.95:10.3,entry:XY=plan(principal.xyz(-extend,0)),last=plan(r)
    const end=west?0:island.length,dir=west?-1:1
    const gate=(u:number,z:number,y=0)=>island.world([end+dir*u,y,z*dir])
    const centre=plan(gate(0,0)),outward=perp(unit(diff(centre,plan(gate(0,1)))))
    const apron=(p:XY)=>[dot(diff(p,centre),outward),cross(outward,diff(p,centre))]
    const vestibule:Area[] = complete
      ?[[plan(gate(0,-gateHalf)),plan(gate(0,gateHalf)),plan(principal.xyz(0,principal.walls[1])),plan(principal.xyz(0,-8.56))]]
      :[section(principal,-4.45,0),disk(plan(foot),3.12,2.81,20),
        strip(plan(principal.xyz(-1.85,.72)),entry,2.8,2.5),disk(entry,2.51,2.51,20),strip(entry,last,2.42,1.37)]
    const low=floorUnion(vestibule,[section(principal,0,6.32)])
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
    const atIsland=(p:XY)=>complete?apron(p)[0]<.014:sqm(diff(p,last))<2.1
    room(low,deck,p=>deck+(!complete&&atIsland(p)?5.71:5.23),()=>0x858d92,flights,undefined,false,p=>atIsland(p)||lowerDoor(p)||!!incline&&otavantieLowerDoorEnd(p))
    if(complete){
      const panel=(batch:Batch,u:number,a:number,b:number,y:number,h:number,color:number)=>
        batch.quad(gate(u,a,y),gate(u,b,y),gate(u,b,h),gate(u,a,h),color)
      panel(body,0,-gateHalf,gateHalf,2.225,3.13,0x62616b)
      panel(body,-.14,-gateHalf,gateHalf,2.44,2.75,0xf7fbff)
      panel(body,-.14,-gateHalf,gateHalf,2.75,3.066,0xd91f20)
      for(const s of [-1,1]){
        const face=plan(gate(-.156,s*2.91))
        signs.face(face,outward,deck+2.75,2.86,.316,'name')
        signs.face(face,outward,deck+2.44,2.68,.31,exit)
        signs.face(plan(gate(.042,s*2.91)),[-outward[0],-outward[1]],deck+2.47,4.32,.596,'platform')
        for(const z of [1.71,2.84,4.97]){
          const d=s*z
          for(const [a,b] of [[-.065,.062],[.062,.83]]){
            glass.quad(gate(a,d,.06),gate(b,d,.06),gate(b,d,2.171),gate(a,d,2.171),0x6d9595)
            for(const h of [.02,2.15])detail.quad(gate(a,d,h),gate(b,d,h),gate(b,d,h+.06),gate(a,d,h+.06),0x97918b)
          }
          for(const h of [.87,1.35])detail.quad(gate(.69,d,h),gate(.81,d,h),gate(.81,d,h+.033),gate(.69,d,h+.033),0xd1cdc3)
          for(const u of [.745,.83]){
            const [x,y,t]=gate(u,d)
            body.box(x,y,t,.047,u<.8?1.44:2.22,.047,0x93908d)
          }
        }
        for(const u of [0,-.077])panel(detail,u,s*gateHalf,s*(gateHalf-.19),.04,2.38,0x666771)
        for(const z of [1.71,2.84,4.97,gateHalf]){
          const [x,y,t]=gate(0,s*z)
          body.box(x,y,t,.126,5.23,.126,0xaaa9ad)
          detail.box(x-.07*outward[0],y+.09,t-.07*outward[1],.042,5.13,.042,0x666569)
        }
        for(const [a,b] of [[1.71,2.84],[4.97,gateHalf]]){
          panel(glass,0,s*a,s*b,0,2.25,0x9ebdcb)
          for(const h of [.05,1,1.42,2.15])panel(detail,-.035,s*a,s*b,h,h+.045,0xaeafb5)
        }
        for(const [z,b] of [[0,1.71],[1.71,2.84],[2.84,4.97],[4.97,gateHalf]]){
          panel(glass,0,s*z,s*b,3.12,5.23,0x254058)
          panel(glass,-.026,s*z,s*b,3.12,5.23,0x16333f)
          for(let d=z+.36;d<b;d+=.51)panel(detail,.02,s*d,s*(d+.023),3.12,5.23,0x272d36)
          for(const h of [3.1,4.76,5.16])panel(detail,-.065,s*z,s*b,h,h+.075,0x88868b)
        }
        for(const z of [1.18,3.04,4.82]){
          const d=s*z
          light.quad(gate(-.24,d-.56,2.395),gate(-.24,d+.56,2.395),gate(-.014,d+.56,2.395),gate(-.014,d-.56,2.395),0xfff8ef)
        }
      }
      for(const u of [-1.46,2.14])guidance(plan(gate(u,-gateHalf+.13)),plan(gate(u,gateHalf-.13)),deck)
      for(let i=-5;i<=5;i++)for(let j=0;j<8;j++){
        const u=.51+j*1.24
        detail.quad(gate(u,i-.015,5.209),gate(u+1.228,i-.015,5.209),gate(u+1.228,i+.01,5.209),gate(u,i+.01,5.209),0x222127)
        if((i+j)%3===0)light.quad(gate(u,i-.15,5.19),gate(u+.775,i-.15,5.19),gate(u+.775,i-.054,5.19),gate(u,i-.054,5.19),0xf5f2eb)
      }
      for(const d of [-3.91,0,3.91]){
        const a=gate(.53,d-.41,.014),b=gate(.53,d+.41,.014)
        detail.quad(a,b,gate(.78,d+.41,.014),gate(.78,d-.41,.014),0x767174)
      }
      if(west){
        const f=gyldenUpper
        for(const d of [-f.width/3,0,f.width/3,2*f.width/3]){
          const [x,y,z]=f.xyz(f.run+.49,d)
          column([x,z],y,1.35,.067)
          detail.box(x,y+1.04,z,.134,.21,.137,0x303341)
          light.box(x,y+1.102,z,.142,.054,.144,d>2?0xd33d35:0x34d994)
        }
      }
      const f=principal
      for(const bank of flights){
        const [l,r]=bank.walls
        const strip=(s:number,t:number,d:number,e:number,color:number,h=.012)=>{
          const a=(u:number,v:number)=>at(plan(bank.xyz(u,v)),bank.high[1]+h)
          detail.quad(a(s,d),a(s,e),a(t,e),a(t,d),color)
        }
        const u=bank.run
        strip(u+.23,u+1.3,l,r,0x676771)
        if(bank===gyldenUpper||bank===lauttisLink)strip(u+1.3,u+1.37,l,r,0xfdd251)
        for(let k=0;k<32;k++){
          const d=l+(r-l)*(k+.5)/32
          strip(u+.255,u+1.28,d,d+.018,0xa2a3a9,.018)
        }
      }
      if(west)signs.hanging(plan(f.xyz(f.run+1.8,.82)),[-f.u[0],-f.u[1]],f.high[1],3.8,'platform',exit,3.56)
      signs.hanging(plan(f.xyz(-1.82,.8)),f.u,deck+.48,3.48,exit,'platform',4.75)
      const [l,r]=f.walls
      for(const d of [l,.04,1.64,r]){
        const end=west?-12.9:-9.91
        const a=(s:number,t:number)=>f.xyz(s,d+t,.007)
        detail.quad(a(-.95,0),a(end,0),a(end,.026),a(-.95,.026),0xbac7a4)
      }
      const partition=west?[-12.6,-7.01,-2.62,-.06]:[-10,-4.82,-.05]
      for(let j=1;j<partition.length;j++){
        const a=partition[j-1],b=partition[j],d=l-.02
        const q=(s:number,h:number,t=0)=>f.xyz(s,d+t,h)
        const panes=Math.ceil((b-a)/1.17)
        const open=j===2
        for(let i=0;i<panes;i++){
          const x=a+(b-a)*i/panes,u=a+(b-a)*(i+1)/panes
          const lo=open?2.54:0
          glass.quad(q(x,lo),q(u,lo),q(u,5.23),q(x,5.23),0x487076,[.48,.61,.8,.69])
          detail.quad(q(x,lo),q(x+.03,lo),q(x+.03,5.23),q(x,5.23),0x353639)
          if(!open)for(let t=.06;t<u-x;t+=.19)detail.quad(q(x+t,1.05),q(x+t+.05,1.05),q(x+t+.05,1.073),q(x+t,1.073),0xaaa79d)
        }
        for(const h of open?[2.54,4.08,5.1]:[.015,2.54,4.08,5.1])detail.quad(q(a,h,.012),q(b,h,.012),q(b,h+.095,.012),q(a,h+.095,.012),0x7d8087)
        for(const s of [a,b]){
          const [x,y,z]=q(s,0)
          body.box(x,y,z,.114,5.22,.114,0x9d9b9d)
        }
      }
      const atBank=(s:number,z:number,h:number)=>at(plan(f.xyz(s,z)),deck+h)
      const span=(x:number,y:number,d:number,h:number)=>[atBank(x,l,y),atBank(x,r,y),atBank(d,r,h),atBank(d,l,h)] as const
      const header=-3.02,soffit=4.04
      lattice.quad(...span(header,soffit,header,5.23),0xfff6df,[2.13,2.21,.44,.47],8,5.66)
      detail.quad(...span(header,soffit,1.21,soffit),0x9796a0,[.48,.57,1.16,.94])
      detail.quad(...span(1.21,soffit,1.21,6.85),0x373439)
      for(const z of [l,r])detail.quad(atBank(header,z,soffit),atBank(1.21,z,soffit),atBank(1.21,z,6.85),atBank(header,z,5.23),0x47464e)
      for(let i=0;i<14;i++){
        const d=l+i*(r-l)/14,s=header-.024
        detail.quad(atBank(s,d,soffit),atBank(s,d+.027,soffit),atBank(s,d+.027,5.23),atBank(s,d,5.23),0x38363c)
      }
      for(const d of [l+.58,r-.58])for(const s of [-2.46,-1.02,.42]){
        const p=(s:number,z:number)=>atBank(s,z,soffit-.018)
        light.quad(p(s,d),p(s+.54,d),p(s+.54,d+.051),p(s,d+.051),0xfffaeb)
      }
      for(const [s,t,h,roof] of [[-1.88,.8,3.62,soffit],[f.run+5.73,-.84,2.95,west?3.56:3.72]]){
        const [x,y,z]=f.xyz(s,t,h)
        for(const offset of [0,.193]){
          const [a,b,c]=f.xyz(s+offset,t,h)
          const clock=clockHands({x:a,y:b-2.88,z:c,bearing:Math.atan2(f.u[0],-f.u[1])+(offset?Math.PI:0)})
          clock.update(0)
          clocks.push(clock)
        }
        const dial=(j:number,r:number,d=.041)=>f.xyz(s+d,t+r*Math.sin(j*Math.PI/30),h+r*Math.cos(j*Math.PI/30))
        for(let i=0;i<60;i++){
          detail.quad(dial(i,0),dial(i,.284),dial(i+1,.284),dial(i+1,0),0xf7f8f6)
          detail.quad(dial(i,.284),dial(i,.31),dial(i+1,.31),dial(i+1,.284),0x626264)
          detail.quad(dial(i,.31),dial(i,.31,.149),dial(i+1,.31,.149),dial(i+1,.31),0x67696e)
          detail.quad(dial(i,0,.149),dial(i,.284,.149),dial(i+1,.284,.149),dial(i+1,0,.149),0xf7f8f6)
          detail.quad(dial(i,.284,.149),dial(i,.31,.149),dial(i+1,.31,.149),dial(i+1,.284,.149),0x626264)
          const r=i%5?.235:.198
          for(const d of [.026,.164])detail.quad(dial(i,r,d),dial(i,.269,d),dial(i+.41,.269,d),dial(i+.41,r,d),0x252229)
        }
        detail.box(x+.083*f.u[0],y+.304,z+.083*f.u[1],.042,roof-h-.304,.042,0x787777)
      }
      for(const d of [l+.23,0,f.width/3,r-.23]){
        const [x,y,z]=f.xyz(-.53,d)
        body.box(x,y,z,.098,1.24,.098,0xb7bdbe)
        detail.box(x,y+1.09,z,.153,.255,.145,0x3d3f43)
        light.box(x,y+1.145,z,.167,.11,.158,d>1.75?0xec2828:0x04c29b)
      }
      for(const d of f.lanesC)for(const e of [-.012,.012]){
        const a=f.xyz(-.83,d+e,.014),b=f.xyz(-4.14,d+e,.014)
        detail.quad(a,b,f.xyz(-4.14,d+e+.014,.014),f.xyz(-.83,d+e+.014,.014),0xfff7dc)
      }
      for(let j=0;j<7;j++){
        const s=-.5-j*.59
        for(const z of [-1.22,1.27,3.02]){
          const a=(x:number,d:number)=>f.xyz(x,d,5.174)
          light.quad(a(s,z),a(s-.41,z),a(s-.41,z+.066),a(s,z+.066),0xfefdfa)
        }
      }
      const landings=west?tracks:[{...otavantieFirst,...otavantieIncline,landing:otavantieLowerSill},...tracks]
      const [first,second]=landings
      const dir=unit(diff(plan(first.toe),plan(first.head)))
      for(const level of [0,1] as const){
        const outward=level===0?-1:1,y=level===0?first.head[1]:deck
        const a=first.plan(first.sill(level)+outward*.2,0),b=second.plan(second.sill(level)+outward*.2,0)
        const centre=lerp(a,b,.5),span=Math.hypot(...diff(b,a))+2.08
        const axis:XY=[-outward*dir[0],-outward*dir[1]]
        const edge=(side:number,h:number,back=.014)=>at(add(add(centre,axis,back),perp(axis),side*(span*.5+.034)),y+h)
        detail.quad(edge(-1,2.38,.023),edge(1,2.38,.023),edge(1,3.35,.023),edge(-1,3.35,.023),0x43403e)
        skin?.panel('steel',edge(-1,2.39),edge(1,2.39),edge(1,2.845),edge(-1,2.845))
        if(level===0)signs.face(centre,axis,y+2.86,span,.45,'liftPair')
        else{
          signs.face(centre,axis,y+3.095,span,.231,'name')
          signs.face(centre,axis,y+2.86,span,.235,exit)
          lattice.quad(edge(-1,3.35),edge(1,3.35),edge(1,5.23),edge(-1,5.23),0x6a6b75,undefined,span*2,3.76)
          const line=(d:number,s:number)=>add(add(centre,perp(axis),d),axis,-s)
          guidance(line(-1.36,.62),line(1.36,.62),deck)
          guideLine(line(0,.82),lerp([...first.corner],[...second.corner],.5),deck)
        }
        const jamb=(d:number,h:number)=>at(add(add(centre,axis,.063),perp(axis),d),y+h)
        for(const [l,r] of [[-span*.5-.24,-span*.5+.11],[-.144,.144],[span*.5-.11,span*.5+.24]]){
          const h=level===1?5.23:west?3.56:3.34
          body.quad(jamb(l,0),jamb(r,0),jamb(r,h),jamb(l,h),0x67696b,[.44,.68,1.05,.96])
        }
      }
      for(const t of landings){
        for(const level of [0,1] as const){
          const u=t.sill(level)+(level===0?-.153:.153),base=level===0?t.head[1]:deck
          const panel=(d:number,h:number)=>at(t.plan(u,d),base+h)
          for(const s of [-1,1]){
            skin?.panel('steel',panel(s*.86,.08),panel(s,.08),panel(s,2.44),panel(s*.86,2.44))
            detail.quad(panel(s*.87,2.39),panel(s*.9,2.39),panel(s*.9,3.14),panel(s*.87,3.14),0x393435)
          }
          const indicator=(d:number,h:number)=>at(t.plan(u+(level===0?-.073:.073),d),base+h)
          detail.quad(indicator(-.19,2.446),indicator(.19,2.446),indicator(.19,2.56),indicator(-.19,2.56),0x2a2420)
          for(const d of [-.094,.094]){
            const a=indicator(d-.034,level?2.47:2.537),b=indicator(d+.034,level?2.47:2.537)
            const c=indicator(d,level?2.537:2.47)
            light.quad(a,b,c,c,0xffab38)
          }
          light.quad(indicator(-.56,2.81),indicator(.56,2.81),indicator(.56,2.834),indicator(-.56,2.834),0xfff8d0)
          const h=level===1?5.23:west?5.36:bHallCap(t.plan(u,0))-base
          if(level===0&&!west){
            glass.quad(panel(-1.08,3.2),panel(1.08,3.2),panel(1.08,h),panel(-1.08,h),0x83aabc)
            for(const d of [-1.08,1.08]){
              detail.quad(panel(d-.034,3.22),panel(d+.034,3.22),panel(d+.034,h),panel(d-.034,h),0x9d9a95)
            }
          }else if(level===0)lattice.quad(panel(-1,3.2),panel(1,3.2),panel(1,h),panel(-1,h),0x6a6b75,[.62,.73,1,.97],4,2*(h-3.2))
          if(!west&&level===0&&t!==otavantieSecond){
            for(let j=0;j<4;j++){
              const d=inclineHalf+.019
              const start=t.sill(0)+j*1.17,end=start+1.17
              const edge=(s:number,h:number)=>at(t.plan(s,d),base+h)
              const foot=edge(start,0),toe=edge(end,0),a=edge(start,3.24),b=edge(end,3.24)
              const h=bHallCap(plan(foot))-base
              body.quad(foot,toe,b,a,0xa3b0ae,[.61,.64,.96,.93])
              glass.quad(a,b,edge(end,h),edge(start,h),0x80a7af)
              detail.box(foot[0],base,foot[2],.067,h,.067,0x949491)
              for(const dy of [.14,2.42,3.24,5.21]){
                const p=(s:number,h:number)=>at(t.plan(s,d+.027),base+h)
                detail.quad(p(start,dy),p(end,dy),p(end,dy+.047),p(start,dy+.047),0x969698)
              }
            }
          }
        }
        for(let j=1;j<=6;j++){
          const [x,z]=lerp(t.landing,[...t.corner],j/7)
          light.box(x,deck+5.17,z,.92,.05,.17,0xf5f2e7)
        }
      }
    }
    const activeBanks=flights.map(f=>{
      const b=createEscalator({run:f.run,rise:f.rise,width:f.width,lanes:f.lanes,quality,skirt:'metal'})
      b.group.scale.z=-1
      b.group.position.set(...f.xyz(0,f.lanesC[0]+f.lanesC[f.lanes-1]))
      b.group.rotation.y=Math.atan2(-f.u[1],f.u[0])
      group.add(b.group)
      const n=Math.ceil(f.run/1.26),mall=f===lauttisLink
      const mallWall=f.run-4.38,mallWindow=Math.ceil(n*mallWall/f.run)*f.run/n
      const mural=new Batch(([s,y,d])=>f.xyz(s,d,y),frost,undefined,([s,y])=>[s/16,(y-1.11)/3.48])
      for(let i=0;i<n;i++){
        const a=i*f.run/n,d=(i+1)*f.run/n,[l,r]=f.walls
        const h=mall?3.5:5.34
        const round=complete&&f===eastBank
        const enclosedB=!round&&withMall&&nativeMall&&f===eastBank
        const openWell=!enclosedB&&(f===gyldenUpper||f===eastBank)
        const arch=(x:number)=>h+.71*Math.cos(Math.PI*.5*x/Math.max(-l,r))
        function top(s:number,d:number){
          const p=f.xyz(s,d),bend=Math.max(0,Math.min(1,(s-f.run+2.6)/2.6))
          return arch(d)+(bHallCap(plan(p))-p[1]-arch(d))*bend*bend*(3-2*bend)
        }
        const roof=(s:number,x:number)=>{
          if(enclosedB)return top(s,x)
          if(round&&s>=wellStart-.001)return bSurface-.22-f.xyz(s,x)[1]+.184*Math.cos(Math.PI*.5*x/Math.max(-l,r))
          if(f===gyldenLower)return Math.min(arch(x),f.high[1]+5.33-f.xyz(s,x)[1])
          if(f===gyldenUpper)return Math.min(arch(x),2.24-f.xyz(s,x)[1])
          return arch(x)
        }
        const lining=(s:number,d:number)=>{
          if(f===gyldenUpper)return s<15?roof(s,d):f.high[1]+.07-f.xyz(s,d)[1]
          if(round)return s<wellStart-.001?arch(d):bSurface+.84-f.xyz(s,d)[1]
          if(enclosedB)return top(s,d)
          if(f===gyldenLower)return roof(s,d)
          if(!openWell)return roof(s,d)
          // At street level the actual shaft opens under the glass/timber
          // roof, rather than having full-height blind walls thrust up
          // beside the comb. Keep a full retaining wall below the grade.
          const blend=Math.max(0,Math.min(1,(f.run-s-3.6)/3.3))
          const grade=f.high[1]+.89-f.xyz(s,0)[1]
          return blend*h+(1-blend)*grade
        }
        for(const v of [l,r]){
          const iceSide=v===(f===gyldenUpper?r:l)&&!mall
          const ha=lining(a,v),hd=lining(d,v),k=v===l?1:-1
          const wall=(s:number,y:number,u=0)=>f.xyz(s,v+k*u,y)
          const line=(y:number,h:number,u:number,c:number,batch=detail)=>
            batch.quad(wall(a,y,u),wall(d,y,u),wall(d,y+h,u),wall(a,y+h,u),c)
          if(complete&&mall&&v===l&&a>=mallWindow-.001){
            const rim=(s:number,h:number)=>at(plan(wall(s,0)),mallFloor+h)
            body.quad(wall(a,-.22),wall(d,-.22),rim(d,0),rim(a,0),0xb9b8b4)
            glass.quad(rim(a,0),rim(d,0),rim(d,3.04),rim(a,3.04),0x92b5bb)
            for(const h of [.052,1.02,2.97]){
              skin?.panel('steel',rim(a,h),rim(d,h),rim(d,h+.054),rim(a,h+.054))
            }
            skin?.panel('steel',rim(a,0),rim(a+.036,0),rim(a+.036,3.04),rim(a,3.04))
            continue
          }
          if(round&&v===l&&a>=wellStart-.001&&d<=liftWindow+.001){
            const cap=(s:number)=>wall(s,1.12,.002)
            body.quad(wall(a,-.22),wall(d,-.22),cap(d),cap(a),0xe2e1de,[.66,.68,1.08,1.08])
            const edge=(s:number)=>wall(s,6.51,.002)
            glass.quad(cap(a),cap(d),edge(d),edge(a),0x93bac4)
            line(1.11,.046,.026,0xfffcf2,light)
            for(const h of [3.23,4.57,6.45])line(h,.026,.018,0x799498)
            detail.quad(cap(a),cap(a+.018),edge(a+.018),edge(a),0xabb9bd)
            for(const s of [a+.069,d-.1])for(const h of [1.209,3.13,3.32,4.51,6.28]){
              detail.quad(wall(s,h,.036),wall(s+.033,h,.036),wall(s+.033,h+.033,.036),wall(s,h+.033,.036),0x516366)
            }
            const back=(s:number,h:number)=>wall(s,h,-1.27-(liftWindow-s)*.029)
            detail.quad(cap(a),cap(d),back(d,1.12),back(a,1.12),0xc9cbc5)
            body.quad(back(a,3.22),back(d,3.22),back(d,-.72),back(a,-.72),0x98b7bb,[.64,.72,1.23,1.24])
            detail.quad(wall(a,1.12,-.045),wall(d,1.12,-.045),wall(d,3.22,-.045),wall(a,3.22,-.045),0xcbe4e6,[1.27,1.34,.66,.68])
            continue
          }
          body.quad(wall(a,-.22),wall(d,-.22),wall(d,hd),wall(a,ha),iceSide?0x282730:0xc9ccd1,
            iceSide?[.51,.52,.9,.88]:[1.41,1.39,.66,.72])
          if(round&&a>=wellStart-.001){
            const p=(s:number,u:number,h:number)=>at(plan(wall(s,h,u)),bSurface+h)
            const lining=(s:number,h:number)=>wall(s,h,.024)
            detail.quad(lining(a,.47),lining(d,.47),p(d,.024,.715),p(a,.024,.715),0xe0dedc,[.66,.68,1.08,1.08])
            detail.quad(lining(a,.47),lining(a+.018,.46),p(a+.018,.026,.72),p(a,.026,.72),0x97908b)
            detail.quad(p(a,.021,.71),p(d,.021,.71),p(d,.021,.85),p(a,.021,.85),0x9d9e9a)
            detail.quad(p(a,.04,.852),p(d,.04,.852),p(d,-.118,.852),p(a,-.118,.852),0xd9d3ca)
            detail.quad(p(a,-.118,.01),p(d,-.118,.01),p(d,-.118,.852),p(a,-.118,.852),0xc7d7d2,[.62,.65,1.01,1.06])
            detail.quad(p(a,-.12,.01),p(a+.021,-.12,.01),p(a+.021,-.12,.852),p(a,-.12,.852),0x72827e)
            detail.quad(p(a,-.123,.833),p(d,-.123,.833),p(d,-.123,.872),p(a,-.123,.872),0x939592)
            if(v===r&&d<=liftWindow+.001){
              skin?.panel('steel',wall(a,2.4,.046),wall(d,2.4,.046),p(d,.046,.71),p(a,.046,.71),0xb5b0aa)
            }
            if(Math.abs(d-f.run)<.001){
              detail.quad(p(d,-.123,0),p(d,.042,0),p(d,.042,.86),p(d,-.123,.86),0x898c8b)
            }
            continue
          }
          if(Math.min(ha,hd)<1.17)continue
          if(iceSide){
            const u=v+k*.049,ta=Math.min(ha-.052,4.52),td=Math.min(hd-.052,4.52)
            mural.quad([a,1.12,u],[d,1.12,u],[d,td,u],[a,ta,u],0xffffff,[1.34,1.41,.84,.83])
            detail.quad(wall(a,1.12,.06),wall(a+.013,1.12,.06),wall(a+.013,ta,.06),wall(a,ta,.06),0x92babf)
            for(const h of [1.32,2.77,4.31])if(h<ta-.08){
              const p=wall(a+.056,h,.068)
              detail.box(p[0],p[1],p[2],.046,.048,.045,0x92a6a7)
            }
            line(1.11,.064,.071,0xf5ffff,light)
          }else{
            for(const y of [2.4,3.8])if(y<Math.min(ha,hd))line(y,.012,.008,0xa0a5ae)
            detail.quad(wall(a+.001,1.04,.012),wall(a+.015,1.04,.012),wall(a+.015,ha,.012),wall(a+.001,ha,.012),0xa4a8ae)
          }
          line(.81,.298,.05,0x8e969f)
          for(const [m,w,c] of [[.016,.054,0xbec5ce],[.07,.116,0xf5ffff],[.186,.042,0x74787f]]){
            light.quad(wall(a,1.108,m),wall(d,1.108,m),wall(d,1.108,m+w),wall(a,1.108,m+w),c)
          }
        }
        if(f===gyldenUpper?d<=15:round?d<=wellStart+.001:enclosedB||!openWell||d<f.run-6.6){
          for(let j=0;j<8;j++){
            const x=l+(r-l)*j/8,y=l+(r-l)*(j+1)/8
            if(round&&Math.abs(d-wellStart)<.001){
              const lip=(k:number,t:number)=>at(plan(f.xyz(d,k)),bSurface+t)
              body.quad(f.xyz(d,x,roof(d,x)),f.xyz(d,y,roof(d,y)),lip(y,.85),lip(x,.85),0xf0efea)
              detail.quad(lip(x,.83),lip(y,.83),lip(y,.87),lip(x,.87),0x777777)
            }
            body.quad(f.xyz(a,x,roof(a,x)),f.xyz(d,x,roof(d,x)),f.xyz(d,y,roof(d,y)),f.xyz(a,y,roof(a,y)),i%13<3?0xccced0:black,[.68,.78,.85,.77])
          }
          for(const z of [l+.45,r-.45]){
            const k=roof(a,z)-.027,p=roof(d,z)-.027
            light.quad(f.xyz(a,z-.034,k),f.xyz(d,z-.034,p),f.xyz(d,z+.034,p),f.xyz(a,z+.034,k),0xdde9f0)
            if(i%8===4)light.quad(f.xyz(a+.07,z-.12,k),f.xyz(a+.38,z-.12,k),f.xyz(a+.38,z+.12,k),f.xyz(a+.07,z+.12,k),0xf1f1e8)
          }
        }
      }
      if(complete){
        const [l,r]=f.walls
        const joint=(s:number,y:number,h:number)=>{
          const at=(d:number,t:number)=>f.xyz(s,d,t)
          body.quad(at(l,y),at(r,y),at(r,h),at(l,h),0x212329)
          light.quad(at(l,y),at(r,y),f.xyz(s-.028,r,y+.033),f.xyz(s-.028,l,y+.033),0xd6e1ea)
        }
        if(f===gyldenUpper)joint(0,3.54,6.12)
        else if(!mall&&f!==eastBank)joint(f.run,3.54,5.36)
      }
      if(mall){
        const [l,r]=f.walls
        for(let i=0;i<8;i++){
          const a=l+(r-l)*i/8,b=l+(r-l)*(i+1)/8
          const arch=(x:number)=>3.5+.71*Math.cos(Math.PI*.5*x/r)
          for(const [s,h] of [[0,complete?3.72:5.09],[f.run,4.25]]){
            body.quad(f.xyz(s,a,arch(a)),f.xyz(s,b,arch(b)),f.xyz(s,b,h),f.xyz(s,a,h),0x313135)
          }
        }
        for(const z of [l-.021,r+.021]){
          const p=(s:number,h:number)=>at(plan(f.xyz(s,z)),mallFloor+h)
          const sill=complete&&z<0?3.04:0
          body.quad(p(mallWall,sill),p(f.run,sill),p(f.run,4.25),p(mallWall,4.25),0x434346)
          if(sill){
            body.quad(p(mallWall,0),p(mallWindow,0),p(mallWindow,sill),p(mallWall,sill),0x434346)
            const pillar=(d:number,h:number)=>at(plan(f.xyz(f.run,d)),mallFloor+h)
            skin?.panel('steel',pillar(z-.045,0),pillar(z+.045,0),pillar(z+.045,3.04),pillar(z-.045,3.04))
          }
        }
      }else wallMaps.push(mural.finish(group))
      return b
    })
    function ticketMachine([x,y,z]:Point){
      contactShadow([x,y,z],.97)
      const p=(u:number,h:number,d=.29):Point=>west?[x+u,y+h,z+d]:[x-d,y+h,z+u]
      const face=(u:number,h:number,w:number,t:number,d:number,color:number)=>
        detail.quad(p(u,h,d),p(u+w,h,d),p(u+w,h+t,d),p(u,h+t,d),color)
      body.box(x,y,z,.58,.15,.58,0x2068ae)
      body.box(x,y+.15,z,.58,1.5,.58,0xc0c6c6)
      body.box(x,y+1.65,z,.58,.063,.58,0x2764ab)
      face(-.265,.61,.53,.971,.293,0x004895)
      face(-.24,.97,.36,.401,.296,0x162831)
      face(-.21,1,.3,.334,.299,0x94c4de)
      for(let i=0;i<3;i++)face(-.18,1.04+i*.089,.24,.066,.302,i?0xe1ecf5:0x006ec4)
      face(.14,.86,.103,.38,.301,0x1f292f)
      face(.15,1.11,.083,.086,.306,0xc1cfce)
      face(.16,.91,.064,.036,.306,0x72a13e)
      face(-.206,.73,.302,.111,.306,0x18202d)
      face(-.191,.737,.277,.017,.308,0xd3cfcf)
      signs.face(plan(p(0,0,.305)),west?[0,-1]:[1,0],y+1.47,.53,.085,'tickets')
      for(const s of [-1,1]){
        const edge=(d:number,h:number)=>p(.294*s,h,d)
        detail.quad(edge(-.207,.597),edge(.207,.597),edge(.207,1.586),edge(-.207,1.586),0x026cb6)
        for(const [j,color] of [0xe83831,0x44905e,0x49afd9,0xeeeef1].entries()){
          const h=.684+j*.148,d=.298*s
          detail.quad(p(d,h,-.062),p(d,h,.062),p(d,h+.122,.062),p(d,h+.122,-.062),color)
        }
      }
    }
    function bench(x:number,y:number,z:number){
      contactShadow([x,y,z],1.86,.68)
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
      const shade=(p:XY)=>{
        const [x,z]=p
        const glow=(cx:number,cz:number,r:number)=>Math.exp(-((x-cx)**2+(z-cz)**2)/(r*r))
        const scatter=.086*Math.cos(.92*x-1.11*z)+.039*Math.cos(x*3.2+z)
        if(y===aSurface){
          const [s,d]=gyldenUpper.local(p)
          const light=Math.exp(-((d-2.42)**2)/5.8)+Math.exp(-((s-16)**2)/7)
          return .63+scatter+2.35*light+2.08*glow(-3849,1225,3.7)+1.85*glow(-3847,1212,2.83)
        }
        if(y===bSurface)return .67+scatter+1.97*glow(-3646,1113,4.42)+1.58*glow(-3640,1123,4.3)+
          1.88*glow(-3634,1129,3.83)+1.19*glow(-3633,1119,2.73)+.54*glow(-3634,1109,4.8)
        if(y===intermediate)return .91+scatter+.68*glow(-3842,1188,3.21)+.64*glow(-3845,1191,3.62)+.68*glow(-3845,1197,2.66)+
          .36*glow(-3846,1206,3.19)+.54*glow(-3836,1193,3.1)
        return .84+scatter+.22*Math.cos(x*.94-z*.34)**6
      }
      const mall=complete&&y===mallFloor
      const stoneFloor=!complete||y===deck||y===intermediate
      const finish=y===deck?0xe6e1d9:y===intermediate?0xcac7bf:y===aSurface?0x51555d:mall?0xf9f6ec:0x89857e
      surfaces(area,stoneFloor?floors:paving,floor,finish,complete?shade:undefined)
      if(!window||!west)surfaces({add:area.add,holes:y===intermediate?verticalSlots:complete&&y===bSurface?[rotunda]:[]},body,roof,window?black:mall?0xacaead:0x404550)
      const upright=(p:XY)=>gyldenUpper.local(p)[0]
      const wall=(a:XY,b:XY)=>{
        const m=lerp(a,b,.5)
        if(open?.(m)||banks.some(f=>openEnd(f,m)))return
        const onEdge=(poly:Area)=>poly.some((p,i)=>{
          const q=poly[(i+1)%poly.length],e=diff(q,p),d=diff(m,p),t=dot(d,e)/sqm(e)
          return t>=-.002&&t<=1.002&&Math.abs(cross(e,d))/Math.hypot(...e)<.012
        })
        if(area.holes.some(poly=>poly!==booth&&onEdge(poly)))return
        const opening=doors.some(door=>{
          const normal=doorAxis(door),off=diff(m,plan(door.point))
          const face=complete&&doors.length===1?-.013:.88
          return dot(off,normal)>face&&Math.abs(cross(normal,off))<door.halfWidth+.06
        })
        if(opening)return
        const counter=(y===intermediate||y===bSurface)&&onEdge(booth)
        const h=counter?y+(west?3.56:3.72):roof(a),k=counter?h:roof(b)
        const transparent=!counter&&window&&paint(m)===(west?0xa9bbc0:0x9dbdc4)
        const bottom=transparent?y+(west?.24:.42):y
        if(transparent){
          body.quad(at(a,y-(west?.09:.52)),at(b,y-(west?.09:.52)),at(b,bottom),at(a,bottom),west?0x64635d:0xb5bbba)
          const s=lerp(a,b,.92)
          if(!west){
            const rib=lerp(a,b,Math.min(1,.068/Math.hypot(...diff(b,a))))
            skin?.panel('steel',at(a,bottom),at(rib,bottom),at(rib,h),at(a,h))
            detail.quad(at(s,y+.03),at(b,y+.03),at(b,bottom-.036),at(s,bottom-.036),0xa3aaab)
            skin?.panel('steel',at(a,h-.115),at(b,k-.115),at(b,k+.054),at(a,h+.054),0xbfc6c9)
          }
        }
        const len=Math.hypot(...diff(b,a)),num=Math.ceil(len/1.22)
        const wallBatch=transparent?glass:body
        wallBatch.quad(at(a,bottom),at(b,bottom),at(b,k+.042),at(a,h+.042),paint(m),[.47,.54,.91,.87])
        if(!transparent&&complete){
          const normal=perp(unit(diff(b,a)))
          const side=inside(area,add(m,normal,.014))?1:-1
          const u=add(a,normal,side*.017),v=add(b,normal,side*.017)
          const line=(height:number,t:number,color:number)=>detail.quad(at(u,y+height),at(v,y+height),at(v,y+height+t),at(u,y+height+t),color)
          line(.012,.136,0x4c494d)
          line(.15,.024,0xb6b8bf)
          if(counter){
            const door=len>2.1&&onEdge(west?[booth[0],booth[1]]:[booth[2],booth[3]])
            const offset=(d:number,h:number,t=.044)=>at(add(lerp(u,v,d/len),normal,side*t),y+h)
            for(let j=0;j<num;j++){
              const a=lerp(u,v,j/num),b=lerp(u,v,(j+.99)/num)
              for(const [lo,hi] of [[.186,.899],[2.13,2.77]]){
                detail.quad(at(a,y+lo),at(b,y+lo),at(b,y+hi),at(a,y+hi),0xd6e5db,[.62,.75,1,.93])
              }
              detail.quad(at(a,y+.96),at(b,y+.96),at(b,y+2.01),at(a,y+2.01),0x2d4346,[.42,.61,.99,.97])
              const inset=(p:XY,h:number)=>at(add(p,normal,side*.012),y+h)
              glass.quad(inset(a,.96),inset(b,.96),inset(b,2),inset(a,2),0x95c6b7)
              const s=j*len/num
              detail.quad(offset(s,.96),offset(s+.027,.96),offset(s+.027,2.01),offset(s,2.01),0x687a77)
              if(len/num>.26){
                for(const t of [.09,.91])for(const h of [.31,.77,2.21,2.68]){
                  const m=lerp(a,b,t),n=lerp(a,b,t+.023*num/len)
                  detail.quad(inset(m,h),inset(n,h),inset(n,h+.023),inset(m,h+.023),0x737576)
                }
              }
            }
            line(.9,.06,0xaaa9a4)
            for(const h of [.9,.955]){
              detail.quad(offset(0,h,0),offset(len,h,0),offset(len,h,.092),offset(0,h,.092),0x8e8f91)
            }
            skin?.panel('steel',at(u,y+2.01),at(v,y+2.01),at(v,y+2.13),at(u,y+2.13))
            if(door){
              const slab=(a:number,b:number,h:number,t:number,d:number,c:number)=>
                detail.quad(offset(a,h,d),offset(b,h,d),offset(b,t,d),offset(a,t,d),c)
              const x=west?.16:len-2
              slab(x,x+1.94,.04,2.28,.101,0xbecbc3)
              slab(x+.24,x+1.43,.04,2.232,.105,0x41494b)
              skin?.panel('steel',offset(x+.285,.06,.113),offset(x+1.385,.06,.113),
                offset(x+1.385,2.18,.113),offset(x+.285,2.18,.113),0x98a3a6)
              slab(x+.29,x+1.38,.074,.255,.122,0x71777a)
              slab(x+1.246,x+1.296,.84,1.21,.134,0x272d2e)
              slab(x+1.54,x+1.674,1.01,1.21,.114,0x44464a)
              slab(x+1.561,x+1.651,1.141,1.19,.119,0x5aca97)
            }
            line(2.77,.044,0xf2f5ee)
            if(west){
              line(2.82,.213,0xf0f0ee)
              line(3.033,.241,0xc5231f)
            }
          }else if(mall){
            const count=Math.ceil(len/4.44)
            for(let j=0;j<count;j++){
              const a=lerp(u,v,j/count),b=lerp(u,v,(j+.997)/count)
              if(len>5&&Math.abs(normal[1])>.69&&(normal[1]*side>0||j%3!==1)){
                const tint=[0xa1adba,0xd4c9bf,0x93aeb3][j%3]
                skin?.panel('glass',at(a,y+.19),at(b,y+.19),at(b,y+2.46),at(a,y+2.46),tint)
                for(let k=0;k<4;k++){
                  const r=lerp(a,b,k/4),s=lerp(a,b,(k+.976)/4)
                  const p=add(r,normal,side*.01),q=add(s,normal,side*.01)
                  glass.quad(at(p,y+.19),at(q,y+.19),at(q,y+2.46),at(p,y+2.46),0xb5c4ba)
                  const mullion=lerp(p,q,.038)
                  skin?.panel('steel',at(p,y+.18),at(mullion,y+.18),at(mullion,y+2.49),at(p,y+2.49))
                }
                skin?.panel('steel',at(a,y+2.48),at(b,y+2.48),at(b,y+2.56),at(a,y+2.56))
                if(normal[1]*side>.69&&j===Math.floor(count/2)){
                  const l=lerp(a,b,side>0?.23:.77),r=lerp(a,b,side>0?.77:.23)
                  skin?.panel('board',at(l,y+2.61),at(r,y+2.61),at(r,y+3.03),at(l,y+3.03))
                }
              }else skin?.panel('tile',at(a,y+.18),at(b,y+.18),at(b,y+3.06),at(a,y+3.06),0xe8ebe9,[.47,.54,.91,1])
            }
            line(3.07,.043,0xf6f0de)
            line(3.113,1.137,0x353639)
          }else if(y===deck||y===intermediate){
            for(let j=0;j<5;j++){
              const lo=.186+j*.975,t=lo+.956
              const bright=j===4?1.32:j===0?.73:.97
              lattice.quad(at(u,y+lo),at(v,y+lo),at(v,y+t),at(u,y+t),0x797984,[.47,.56,bright,bright],len*2.35,2.3)
            }
            if(y===deck){
              const p=(a:XY,t:number)=>at(add(a,normal,side*.074),y+t)
              light.quad(p(u,3.947),p(v,3.947),p(v,4.008),p(u,4.008),0xf9f4ff)
            }else line(5.09,.064,0xfffaf0)
          }else{
            for(let j=0;j<num;j++){
              const m=lerp(u,v,j/num),n=lerp(u,v,(j+.974)/num)
              lattice.quad(at(m,y+.192),at(n,y+.192),at(n,y+3.86),at(m,y+3.86),0x6a6b75,[.52,.46,1,.9],len*2/num,7.34)
            }
            line(3.92,.062,0xa5a5a9)
          }
        }
        if(transparent)for(let i=0;i<num;i++){
          if(west&&Math.abs(upright(a)-upright(b))>.43&&Math.abs(upright(a)%1.21)>.46)continue
          const p=lerp(a,b,i/num)
          detail.box(p[0],bottom,p[1],.053,roof(p)-bottom,.053,0x626765)
        }
        if(transparent&&len>.13)for(let j=0;j<Math.ceil(len/.14);j++){
          const l=lerp(a,b,j/Math.ceil(len/.14)),r=lerp(a,b,(j+.54)/Math.ceil(len/.14))
          for(const d of [1.01,1.48])detail.quad(at(l,y+d),at(r,y+d),at(r,y+d+.022),at(l,y+d+.022),0xe6e5df)
        }
        if(transparent)for(const shift of west?[2.4,4.52]:[2.7,4.31]){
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
        if(doors.length===2&&!complete)signs.face(add(p,dir,.047),[-dir[0],-dir[1]],y+3.081,door.halfWidth*2,.329,'platform')
        const lauttis=complete&&!west&&doors.length===1
        if(doors.length===1&&!complete)signs.entrance(door,which)
        if(complete){
          const point=(u:number,d:number,h:number)=>at(add(add(p,dir,u),side,d),y+h)
          const w=door.halfWidth+.42
          const edge=lauttis?-4.46:-w
          const face=(s:number,l:number,r:number,a:number,b:number)=>
            [point(s,l,a),point(s,r,a),point(s,r,b),point(s,l,b)] as const
          const width=door.halfWidth
          for(const k of [-1,1]){
            const a=k*(width-.043),b=k*(width+.25)
            glass.quad(...face(.097,a,b,.09,2.342),0x466775)
            skin?.panel('steel',...face(.107,a,a+k*.055,.045,2.36),0x777e81)
            for(const h of [.052,2.254])skin?.panel('steel',...face(.104,a,b,h,h+.085))
            for(const h of [1.01,1.067])for(let i=0;i<3;i++){
              const d=a+k*(.08+i*.074)
              light.quad(...face(.102,d,d+.042*k,h,h+.022),0xf5edda)
            }
          }
          skin?.panel('steel',...face(.112,width,-width,2.264,2.369),0x5d6164)
          light.quad(point(-.05,width,2.267),point(-.05,-width,2.267),point(.11,-width,2.267),point(.11,width,2.267),0xfff1cf)
          for(const k of [-1,1]){
            const d=(w-.32)*k
            glass.quad(point(0,d,0),point(-1.16,d,0),point(-1.16,d,2.34),point(0,d,2.34),0x879ba1)
            for(const h of [.075,1,2.161])detail.quad(point(0,d,h),point(-1.16,d,h),point(-1.16,d,h+.071),point(0,d,h+.071),0xa4a4a8)
          }
          lattice.quad(point(-.91,-w+.46,.009),point(-.91,w-.46,.009),point(.97,w-.46,.009),point(.97,-w+.46,.009),0x969da1,undefined,6,5)
          if(doors.length===1){
            glass.quad(point(-.12,edge,3.25),point(-.12,w,3.25),point(1.19,w,3.25),point(1.19,edge,3.25),0xadc6d0)
            for(const d of lauttis?[edge,-2.91,-1.34,.22,w]:[-w,0,w]){
              detail.quad(point(1.19,d,3.23),point(1.19,d,3.31),point(-.14,d,3.31),point(-.14,d,3.23),0x9a9fa3)
              if(!lauttis||d===edge||d===w)detail.quad(point(.86,d,3.27),point(.91,d,3.27),point(0,d,4.04),point(0,d,4.01),0x626570)
            }
            const mid=(edge+w)/2
            const canopy=(s:number,d:number)=>point(s,d,3.239)
            fareArea.quad(canopy(.96,edge),canopy(.31,edge),canopy(.31,w),canopy(.96,w),0xffffff,[.77,1.08,1.12,.73],.663,.49,.005,.607)
            light.quad(canopy(.96,w),canopy(.96,edge),canopy(1.05,edge),canopy(1.05,w),0xffdfd5)
            const marker=lauttis?point(.57,3.06,3.63):point(.81,w+.25,3.68)
            detail.box(...marker,.594,1,.594,0xdc1a21)
            for(const axis of [[1,0],[0,1],[-1,0],[0,-1]] as const){
              signs.face(add(plan(marker),[...axis],-.3),axis,marker[1]+.4,.59,.59,'metro')
            }
            const back:XY=[-dir[0],-dir[1]]
            body.quad(...face(.227,w,edge,2.377,3.09),0x36383a)
            body.quad(...face(-.275,w,edge,2.377,3.09),0x51535a)
            const fascia=w-edge-.094
            signs.face(plan(point(.248,mid,0)),back,y+2.42,fascia,.57,{letter:which,fascia:true})
            const panel=(d:number)=>plan(point(-.287,d,0))
            const span=lauttis?fascia:2*door.halfWidth-.19
            signs.face(panel(mid),dir,y+2.79,span,.26,'name')
            if(lauttis){
              const cell=span/3
              signs.face(panel(mid-cell),dir,y+2.414,cell,.376,['','Kauppaneuvoksentie','Kommerserådsvägen','←'])
              signs.face(panel(mid),dir,y+2.414,cell,.376,exit)
              signs.face(panel(mid+cell),dir,y+2.414,cell,.376,['','Lauttasaarentie','Drumsövägen','→'])
              lattice.quad(...face(-.263,w,edge,3.09,3.72),0x6a6b75,undefined,12,1.26)
            }else signs.face(panel(mid),dir,y+2.414,span,.376,exit)
            detail.quad(point(.227,w,2.38),point(.227,edge,2.38),point(-.291,edge,2.38),point(-.291,w,2.38),0x75797c)
            for(const d of [edge,w]){
              detail.quad(point(.227,d,2.38),point(-.291,d,2.38),point(-.291,d,3.09),point(.227,d,3.09),0x878a8b)
            }
            for(const k of [-1,1]){
              const d=k*(w-.32)
              skin?.panel('steel',...face(-1.16,d+.039,d-.039,0,2.23))
            }
            for(const d of [door.halfWidth,-door.halfWidth,edge+.07,w-.07]){
              skin?.panel('steel',...face(.137,d+.062,d-.062,.01,2.401))
            }
            skin?.panel('steel',...face(1.19,w,edge,3.21,3.29))
            if(!lauttis){
              lattice.quad(point(-1.28,-w+.46,.012),point(-1.28,w-.46,.012),point(-.6,w-.46,.012),point(-.6,-w+.46,.012),0xdea436,undefined,5,1.4)
              detail.box(marker[0],y,marker[2],.085,marker[1]-y,.085,0x959694)
              glass.quad(...face(-.074,w,edge,3.09,4.74),0x88afba)
              body.quad(...face(-.06,w,edge,4.74,5.25),0x3e4140)
              for(const h of [3.15,4.17])skin?.panel('steel',...face(-.092,w,edge,h,h+.038))
              for(const k of [-1,1]){
                const d=k*(door.halfWidth+.053)
                const edge=k*(w+.067)
                body.quad(...face(.067,d,edge,.54,4.87),0xece3d8,[.56,.54,.97,.99])
                for(const u of [d,d+k*.19])skin?.panel('steel',...face(.069,u,u+k*.056,0,.54))
                body.quad(...face(.028,d,k*w,.02,3.08),0x424649)
                glass.quad(...face(.05,d,k*w,.02,2.38),0x79a8a6)
              }
              continue
            }
            const apron=floorUnion([throat(door,1.35,0)])
            volumes.push({area:apron,y})
            surfaces(apron,floors,()=>y,0xaba9a4)
            body.quad(...face(.019,w+2.63,edge,2.38,5.08),0x676863,[.12,.11,1.27,1.42])
            body.quad(...face(.019,w+2.63,1.34,0,2.38),0x23252b)
            body.quad(...face(.019,-1.34,edge,0,2.38),0x212626)
            for(const h of [3.69,4.44])detail.box(...point(.175,3.06,h),.34,.04,.063,0x7e8184)
            for(let j=0;j<13;j++){
              const d=w+.205*j
              lattice.quad(...face(.033,d+.198,d,.018,5.08),0x424247,undefined,.54,12)
            }
            for(let i=0;i<5;i++){
              const a=w-i*(w-edge)/5,b=a-(w-edge)/5+.017
              glass.quad(...face(.074,a,b,3.09,5.03),0x91bfdf)
              skin?.panel('steel',...face(.087,a,a-.038,3.09,5.03))
            }
            skin?.panel('board',...face(.114,mid+.81,mid-.81,3.616,3.96))
            fareArea.quad(...face(.116,mid+.55,mid-.55,3.96,5.016),0xffffff,undefined,.998,.49,.005,.718)
            skin?.panel('steel',...face(.128,w,edge,3.135,3.18))
            for(const [a,b] of [[-1.34,-3.11],[-3.14,-4.33],[1.68,1.34]]){
              glass.quad(...face(-.06,a,b,.059,2.38),0xa4bece)
              for(const d of [a,b])skin?.panel('steel',...face(-.075,d-.039,d+.039,.032,2.382))
              for(const h of [.07,.91,1.35,2.28])detail.quad(...face(-.086,b,a,h,h+.04),0x989d9a)
              skin?.panel('glass',...face(.057,a,b,.059,2.38))
              for(const d of [a,b]){
                skin?.panel('steel',...face(.117,d+.039,d-.039,.032,2.439))
              }
              for(const h of [.07,.91,1.35,2.28])detail.quad(...face(.08,a,b,h,h+.04),0x989d9a)
            }
            departures(point(.071,3.06,2.26),[-side[0],-side[1]],1.73,'bus')
          }else{
            const start=door===mallWestThreshold?-2.02:-4.41
            for(const s of [-.04,1.23]){
              glass.quad(...face(s,width,-width,2.33,3.01),0x80a3a7)
              for(const h of [2.28,2.92])skin?.panel('steel',...face(s+.023,width,-width,h,h+.086))
              for(const d of [-width,width-.071])skin?.panel('steel',...face(s+.014,d,d+.071,2.35,2.96))
              skin?.panel('steel',...face(s+.014,-.023,.023,2.35,2.92))
              detail.quad(...face(s+.037,-.146,.146,2.29,2.347),0x303439)
            }
            body.quad(point(start,-width,3.01),point(start,width,3.01),point(1.25,width,3.01),point(1.25,-width,3.01),0x374043)
            for(const s of [start,1.25]){
              body.quad(point(s,-width,3.01),point(s,width,3.01),point(s,width,4.27),point(s,-width,4.27),0x343b3c)
              skin?.panel('steel',point(s+.012,width,3.01),point(s+.012,-width,3.01),point(s+.012,-width,3.12),point(s+.012,width,3.12))
            }
            skin?.panel('board',point(1.275,1.12,3.57),point(1.275,-1.12,3.57),point(1.275,-1.12,4.06),point(1.275,1.12,4.06))
            signs.face(add(p,dir,1.271),[-dir[0],-dir[1]],y+3.129,width*2,.329,'platform')
            signs.face(add(p,dir,start-.022),dir,y+3.128,width*2,.329,['B','Lauttasaarentie','Drumsövägen','↑'])
            for(const d of [-width,width]){
              body.quad(point(start,d,3.01),point(1.25,d,3.01),point(1.25,d,4.27),point(start,d,4.27),0x3c474c)
              const [x,,z]=point(1.25,d,0)
              body.box(x,y,z,.082,3.104,.082,0x3e4547)
              skin?.panel('steel',point(1.302,d-.045,0),point(1.302,d+.045,0),point(1.302,d+.045,3.12),point(1.302,d-.045,3.12))
            }
            for(const s of [-.79,.65])light.quad(point(s,-.85,2.99),point(s,.85,2.99),point(s+.064,.85,2.99),point(s+.064,-.85,2.99),0xfffdee)
          }
        }
      }
    }
    const disposeBody=body.finish(group),disposeGlass=glass.finish(group,west?.315:.225),disposeGrid=lattice.finish(group)
    const disposeFloors=floors.finish(group),disposePaving=paving.finish(group)
    const moving=new Group()
    for(const car of cars)moving.add(car.group)
    if(cars.length)group.add(moving)
    const probe=eastMeshProbe(group,moving)
    const disposers=[disposeBody,disposeGlass,disposeGrid,disposeFloors,disposePaving,shade.finish(group,.63),...wallMaps,tactile.finish(group),suspended.finish(group),fareArea.finish(group),
      light.finish(group),detail.finish(group),signs.finish(group),skin?.finish(group)]
    for(const clock of clocks)group.add(clock.hands)
    function islandApron(from:Point,x:number,z:number){
      if(complete&&delta(from[1],deck)<.065){
        const [u,v]=apron([x,z])
        if(u<=.001&&u>=-3.34&&Math.abs(v)<gateHalf)return deck
      }
      if(delta(from[1],deck)>.065||sqm(diff([x,z],plan(r)))>5.53)return
      const [s,,d]=island.local([x,deck,z]);if(s<.08||s>island.length-.08||Math.abs(d)>1.76)return
      const p=island.world([s,0,d]);if(Math.hypot(p[0]-x,p[2]-z)>.028)return
      return deck
    }
    function onBank(p:XY,y:number){
      for(const f of flights){
        const [s,d]=f.local(p),h=f.xyz(s,d)[1]
        if(s<.009||s>f.run-.009||d<f.walls[0]-.04||d>f.walls[1]+.04||delta(y,h)>1.08)continue
        const tread=f.width/f.lanes-.53,footRadius=.19
        return {f,s,d,h,i:f.lanesC.findIndex(c=>delta(c,d)<tread/2-footRadius)}
      }
    }
    const pedestrian:StationContact={
      ownsFloor:p=>complete&&delta(p[1],deck)<.08&&inside(low,plan(p)),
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
      ...volumes.filter(v=>v.y===bSurface).flatMap(v=>v.area.add),section(eastBank,eastBank.run-7,eastBank.run),section(lauttisLink,0,lauttisLink.run),...mallPlazaCuts,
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
        new Plane(new Vector3(0,-1,0),deck+.028),new Plane(new Vector3(0,1,0),-deck-(complete?2.225:5.77))]
    }
    const nativeHead=!west&&withMall&&nativeMall
    function entrancePaving(tile:Tile,left:number,right:number,near:number,far:number){
      const {dim,factor}=tile,ground=tile.ground.slice()
      const start=Math.max(0,(left-tile.x)*factor+1),end=Math.min(dim-1,(right-tile.x)*factor)
      for(let i=(near-tile.z)*factor+1;i<=(far-tile.z)*factor;i++){
        for(let j=start;j<=end;j++)if(!ground[i*dim+j])ground[i*dim+j]=11
      }
      return ground
    }
    async function fitGylden(tile:Tile){
      return tile.key==='-21_6'?{...tile,ground:entrancePaving(tile,-3849,-3847,1227,1230)}:tile
    }
    function forecourt(tile:Tile):Tile{
      const h=tile.h.slice()
      for(let z=1111;z<=1133;z++){
        for(let x=Math.max(tile.x,-3654);x<=Math.min(tile.x+192,-3639);x++){
          const i=x-tile.x+(z-tile.z)*193
          if(z<=1115){
            if(x===-3649||x===-3648)h[i]=Math.round(bSurface*100)
            continue
          }
          if(x> -3647&&sqm(diff([x,z],rotundaCentre))>9.2**2)continue
          const grade=Math.max(0,-3647-x)*.036+Math.max(0,z-1127)*.03
          h[i]=Math.min(h[i],Math.round(100*(bSurface-grade)))
        }
      }
      const ground=entrancePaving(tile,-3649,-3646,1108,1118)
      const plants=tile.plants.filter(([x,,z])=>!contains(rotunda,[x,z]))
      return {...tile,h,ground,plants}
    }
    const headPaving=nativeHead?new Map<string,Pick<Tile,'key'|'h'|'ground'|'blocked'|'dim'|'factor'|'x'|'z'>>():undefined
    const streetSurface:StreetPortal['streetSurface']=headPaving?(x,z)=>{
      if(x< -3657||x> -3625||z<1116||z>1138)return
      const tile=headPaving.get(cellKey(x,z))
      if(!tile)return
      const p=localSurface(tile,x,z)
      // A first-person city walker cannot stand on a trimmed piece of
      // pavement occupying the room. The native station still owns body
      // contact on its own treads via the actual entrance.
      if(lauttisBankHeadAir(x,p.y,z)||complete&&volumes.some(v=>v.y===bSurface&&v.area.add.some(a=>contains(a,[x,z]))))return {...p,kind:'metro-structure',blocked:true}
    }:undefined
    const portal:StreetPortal={
      entrance:west?gyldenDoor:otavantieDoor,station:lauttasaariStation,label:which,surfaceKey:'12-0',
      streetStart:street,streetName:west?'Gyldénintie 2a':'Otavantie 9',threshold,group,contact,
      departureScreens,
      ...(west?{replaces:[gyldenShell],fitTile:complete?fitGylden:undefined}:{fitTile:tile=>{
        if(headPaving&&headTiles.has(tile.key)){
          if(complete)tile=forecourt(tile)
          const {key,h,ground,blocked,dim,factor,x,z}=tile
          headPaving.set(key,{key,h,ground,blocked,dim,factor,x,z})
        }
        return cutStreetShell(tile,withMall?{...otavantieOpening,
          boxes:[...otavantieOpening.boxes,...mallShellCuts],
          prisms:complete?[{vertices:rotunda,y:[5.84,11.67]},
            {vertices:section(eastBank,53,70.54),y:[5.84,9.78]},
            {vertices:strip(plan(eastBank.xyz(54,-5.32)),plan(eastBank.xyz(70.36,-5.32)),3.66),y:[5.84,9.78]}]:undefined}:otavantieOpening)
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
          delta(p[1],deck)<.08&&(sqm(diff(q,plan(r)))<3.0||complete&&Math.abs(apron(q)[0])<1.38&&Math.abs(apron(q)[1])<gateHalf)
      },
      update(time){
        for(const clock of clocks)clock.update(time)
        for(const b of activeBanks)b.update(time)
        group.updateMatrixWorld(true)
      },
      dispose(){
        headPaving?.clear()
        for(const c of cars)c.dispose()
        for(const dispose of disposers)dispose?.()
        for(const map of [grid,frost,floorMap,slate,shadow,studs,notice,ceilingMap,glazing])map?.dispose()
        for(const clock of clocks)clock.dispose()
        for(const b of activeBanks)b.dispose()
        group.removeFromParent();group.clear()
      },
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
