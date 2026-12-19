import {Group,Plane,ShapeUtils,Vector2,Vector3} from 'three'
import {sotkatieMaterials} from './koivusaari-finishes.js'
import {createEscalator,escalatorHeight,escalatorSpeed} from '../escalator/index.js'
import {eastMeshProbe} from '../east-access/mesh-probe.js'
import type {StationContact} from '../access/walk-surface.js'
import {inclinedLift,inclineCarEnd,inclineHalf} from '../access/inclined-lift.js'
import {ticketReader} from '../aalto/guide.js'
import {concourseSigns} from '../access/concourse-signs.js'
import {exitBanks} from '../stations/wayfinding.js'
import {joinStationContact,type StreetPortal} from '../access/street-portal.js'
import {Batch,stationFrame,type Point,type Station} from '../stations/frame.js'

export const koivusaariStation='1000119',sotkatieDoor='n4107592801'
export const sotkatieShell='bw92137700'
export function localKoivusaariStreet(host=globalThis.location?.hostname,search=globalThis.location?.search){
  if(host!=='localhost'&&host!=='127.0.0.1'&&host!=='[::1]')return false
  const flags=new URLSearchParams(search)
  return flags.has('qa')&&flags.has('koivusaari-street')
}
// 489577771 fixes the shaft azimuth and lower lip. Extend its upper
// end along the same tangent for the 2013 section's ~30° incline.
// HSL: one uninterrupted shaft discharges to the east of the island.
export const sotkatieShaftHead:Point=[-5017.324287,.34,725.395281]
export const sotkatieShaftRun=54.7,sotkatieShaftRise=30.34
const dirX=38.883/Math.hypot(38.883,12.82),dirZ=12.82/Math.hypot(38.883,12.82)
const bx=dirZ,bz=-dirX
export function sotkatieWorld([s,h,d]:Point):Point{
  return [sotkatieShaftHead[0]+s*dirX+d*bx,sotkatieShaftHead[1]+h,sotkatieShaftHead[2]+s*dirZ+d*bz]
}
export function sotkatieLocal([x,y,z]:Point):Point{
  const a=x-sotkatieShaftHead[0],b=z-sotkatieShaftHead[2]
  return [a*dirX+b*dirZ,y-sotkatieShaftHead[1],a*bx+b*bz]
}
const rise=sotkatieShaftRise,run=sotkatieShaftRun
const floor=-rise,bottom=-run-5.22,edge=2.15,well=-3.68,apronEnd=bottom-1.1
const upper=-5.8,lower=-run,liftToe=upper-rise-2*inclineCarEnd,liftWall=well-4*inclineHalf-.12,opening=-11
export const sotkatieLifts=[well-inclineHalf-.04,liftWall+inclineHalf+.04].map((d,i)=>({
  d,head:sotkatieWorld([upper-inclineCarEnd,0,d]),toe:sotkatieWorld([liftToe+inclineCarEnd,floor,d]),
  name:'Sotkatie '+(i+1),hint:'Sotkatie · A',upper:'Sotkatie',lower:'Koivusaari · Björkholmen',
}))
const pinX=-19.75,pinD=-14.54
const stepsStart=15.5,stepsEnd=22.52,stairsLeft=-10.64,stairsRight=-6.22
const risePerStep=.156,steps=20
const stepHeight=(s:number)=>risePerStep*steps*Math.min(1,Math.max(0,(s-stepsStart)/(stepsEnd-stepsStart)))
export const sotkatieThreshold={point:sotkatieWorld([pinX,0,pinD]),outward:Math.atan2(-bx,bz),halfWidth:1.13}
export const sotkatiePavement=sotkatieWorld([pinX,0,pinD-2.45])
export const sotkatieDeckJoin=sotkatieWorld([bottom,floor,0])
export const sotkatieLaneCenters=[-2.7,-.9,.9] as const
const combos=[1,1,-1] as const // x-axis points uphill; mirrored from the belt mesh

type PlanPoint=[number,number]
// Local silhouette of w92137700. The slight convex south façade and
// recessed western mouth are recognisable from the operator photos. The
// named future west-island entrance is not in this building at all.
const hull:PlanPoint[]=[
  [-21.508,-14.54],[-18.02,-14.54],[-17.94,-17.429],[-12.366,-17.507],
  [-5.374,-19.614],[1.574,-20.313],[10.365,-19.289],[15.571,-18.215],
  [29.586,-14.542],[29.351,2.681],[1.308,3.648],[-7.469,2.355],
  [-7.126,edge],[-11,edge],[-20.136,.758],
]
function inside(x:number,z:number){
  let count=false
  for(let i=0,j=hull.length-1;i<hull.length;j=i++){
    const [a,b]=hull[i],[c,d]=hull[j]
    if((b>z)!==(d>z)&&x<(c-a)*(z-b)/(d-b)+a)count=!count
  }
  return count
}
export function sotkatieContains(at:Point){
  const [s,y,d]=sotkatieLocal(at)
  if(s>stepsStart-.4&&s<29.35&&d>stairsLeft-.3&&d<stairsRight+.3&&Math.abs(y-stepHeight(s))<.61)return true
  if(Math.abs(y)<.27&&(inside(s,d)||Math.abs(s-pinX)<1.36&&d>=pinD-1.1&&d<pinD+.45))return true
  if(s>=apronEnd-.39&&s<=(d<well?liftToe:lower)+.08&&d>=liftWall-.42&&d<edge+.42&&Math.abs(y-floor)<.13)return true
  if(s<bottom-.2||s>.37||d<well-.15||d>edge+.13)return false
  const level=escalatorHeight(s+run,run,rise)-rise
  return Math.abs(y-level)<.28
}
function clip(poly:PlanPoint[],where:(p:PlanPoint)=>number){
  const out:PlanPoint[]=[]
  for(let i=0;i<poly.length;i++){
    const a=poly[i],b=poly[(i+1)%poly.length],j=where(a),k=where(b)
    if(j>=0)out.push(a)
    if((j>=0)!==(k>=0)){
      const f=j/(j-k)
      out.push([a[0]+f*(b[0]-a[0]),a[1]+f*(b[1]-a[1])])
    }
  }
  return out
}
const faces=ShapeUtils.triangulateShape(hull.map(([s,d])=>new Vector2(s,d)),[])
const shaderFloat=(n:number)=>n.toFixed(7)
function projection(scope:string){
  const n=shaderFloat
  return `vec2 k=${scope}.xz-vec2(${n(sotkatieShaftHead[0])},${n(sotkatieShaftHead[2])});
   float s=dot(k,vec2(${n(dirX)},${n(dirZ)})),d=dot(k,vec2(${n(bx)},${n(bz)}));`
}
function hullShader(inset=0){
  const n=shaderFloat
  return 'bool lobby=false;'+hull.map(([x,z],i)=>{
    const [a,b]=hull[(i+1)%hull.length]
    if(Math.abs(b-z)<1e-7)return ''
    return `if((${n(z)}>d)!=(${n(b)}>d)&&s<${n(x-inset)}+(${n(a-x)})*(d-(${n(z)}))/(${n(b-z)})) lobby=!lobby;`
  }).join('')
}
export function sotkatieTerrainCut(x?:number,z?:number,size=0){
  if(x!==undefined&&z!==undefined&&(x> -4985||x+size< -5056||z>751||z+size<717))return ''
  return `{${projection('worldPos')}${hullShader()}
    bool well=s> -21.2&&s<0.03&&d> -3.69&&d<2.17;
    if(lobby||well)discard;}`
}
export function sotkatieSeaCut(){
  // Only the occupied street-level footprint. Most of the lower shaft is
  // under the bay and must never cut a slit into the visible city coastline.
  return `{${projection('vSurface')}${hullShader()}if(lobby)discard;}`
}
export function sotkatiePlatformCut(){
  // Applied only to Koivusaari’s authored room material, never rails, train,
  // boarding platform tops, street depths or neighboring station rooms.
  const a=new Vector3(dirX,0,dirZ),b=new Vector3(bx,0,bz)
  const origin=new Vector3(...sotkatieShaftHead)
  const d=origin.dot(b),s=origin.dot(a)
  return [new Plane(a.clone().negate(),s+apronEnd+.05),new Plane(a,-s+run-9),
    new Plane(b.clone().negate(),d+liftWall-.37),new Plane(b,-d-edge-.37),
    new Plane(new Vector3(0,-1,0),-29.94),new Plane(new Vector3(0,1,0),25.78)]
}
const cap=(s:number,d:number)=>{
  const t=(s+21.508)/51.094
  return 6.4+3.45*Math.sin(Math.PI*(.056+.82*t))-.015*(d+8)**2
}

function face(poly:PlanPoint[],batch:Batch,top:(a:PlanPoint)=>number,color:number){
  const abc=(p:PlanPoint):Point=>[p[0],top(p),p[1]]
  for(let j=1;j<poly.length-1;j++){
    const points=[abc(poly[0]),abc(poly[j]),abc(poly[j+1])] as const
    const light=points.map(([s,y,d])=>y===0?
      .87+1.15*Math.max(0,(-d-6)/14)+.13*Math.cos(s*1.52):
      .52+.21*Math.sin((s+20.8)*Math.PI/2.77)**2+.48*Math.exp(-((d+16)**2)/3.3)+.48*Math.exp(-((d-2)**2)/4.3))
    batch.quad(...points,points[2],color,[...light,light[2]])
  }
}
export function createKoivusaariStreet(quality:'light'|'high',station?:Station){
  const group=new Group(),body=new Batch(sotkatieWorld),window=new Batch(sotkatieWorld)
  const [exit]=exitBanks({id:koivusaariStation,entrances:[]})
  const materials=sotkatieMaterials(sotkatieWorld,exit,{floor,liftWall,liftToe})
  const {paving:ground,stone:ashlar,water,grille,sign,enamel,porcelain}=materials
  const island=station?.id===koivusaariStation&&!station.platforms&&
    station.platform.every(p=>Math.abs(p[1]-sotkatieDeckJoin[1])<.021)?stationFrame(station):undefined
  function islandApron(from:Point,x:number,z:number){
    if(!island||Math.abs(from[1]-sotkatieDeckJoin[1])>.06)return
    const [s,,d]=sotkatieLocal([x,from[1],z])
    if(s<apronEnd-.65||s>lower||d<liftWall-.71||d>edge+.71)return
    const q:Point=[x,sotkatieDeckJoin[1],z],v=island.local(q),p=island.world(v)
    if(v[0]<.55||Math.abs(v[2])>island.half(v[0])-.45||Math.hypot(p[0]-x,p[2]-z)>.025)return
    return q[1]
  }
  group.name='Koivusaari · one physical Sotkatie entrance, hall and bank'
  const slate=0x5c514e,granite=0x8c827a,iron=0x353c3d,steel=0x919896
  const glass=0x8db7ce,wood=0xf5f2e9,roof=0x384143
  const box=body.box.bind(body)
  const slab=(a:number,b:number,l:number,r:number,y:number,color=granite)=>
    body.quad([a,y,l],[b,y,l],[b,y,r],[a,y,r],color)
  function column(s:number,d:number,h:number,r:number){
    const p=(j:number,y:number):Point=>[s+r*Math.cos(j*Math.PI/12),y,d+r*Math.sin(j*Math.PI/12)]
    const lit=(j:number)=>.38+.63*Math.cos(j*.8)**6+.36*Math.sin(j*.52)**2
    for(let i=0;i<24;i++)for(const [a,b,c] of [[0,.19,steel],[.19,h-.16,0xac9472],[h-.16,h,iron]]){
      const u=lit(i),v=lit(i+1)
      body.quad(p(i,a),p(i+1,a),p(i+1,b),p(i,b),c,[u*.71,v*.71,v,u])
    }
  }
  for(const [a,b,c] of faces){
    const tri=[hull[a],hull[b],hull[c]]
    const south=clip(tri,p=>liftWall-p[1]),north=clip(tri,p=>p[1]-edge)
    const shaft=clip(clip(tri,p=>p[1]-well),p=>edge-p[1])
    const head=clip(shaft,p=>p[0]),rear=clip(shaft,p=>opening-p[0])
    const liftStrip=clip(clip(tri,p=>p[1]-liftWall),p=>well-p[1])
    for(const poly of [south,north,head,rear,clip(liftStrip,p=>p[0]-upper),clip(liftStrip,p=>-14-p[0])])face(poly,ground,()=>0,0xd4d3d5)
    for(let i=-22;i<30;i+=1.385){
      const strip=clip(clip(tri,p=>p[0]-i),p=>i+1.385-p[0])
      if(strip.length<3)continue
      for(let d=-21;d<4;d+=2.5){
        const panel=clip(clip(strip,p=>p[1]-d),p=>d+2.5-p[1])
        face(panel,body,p=>cap(...p)+.18,roof)
        face(panel,body,p=>cap(...p),wood)
      }
    }
  }
  for(let i=0;i<5;i++){
    const a=3.1+2.4*i,b=a+2.4
    for(let j=0;j<4;j++){
      const d=-6.1+j*2.18,e=d+2.18
      grille.quad([a,3.54,d],[b,3.54,d],[b,3.54,e],[a,3.54,e],0xd7d8df,undefined,2,2)
      box(a+1.2,3.522,d+1.09,.046,.023,1.08,0xfffcf6)
    }
  }
  box(9.1,3.55,-1.74,12,.23,8.72,iron)
  for(const d of [-5.91,2.39])column(3.21,d,3.55,.181)
  for(let k=0;k<8;k++){
    const z=-6.1+k*1.09
    box(3.098,3.74,z,.052,1.13,.052,steel)
    window.quad([3.098,3.78,z],[3.098,3.78,z+1.09],[3.098,4.87,z+1.09],[3.098,4.87,z],glass)
    const s=3.1+k*1.5
    box(s,3.74,-6.1,.052,1.13,.052,steel)
    window.quad([s,3.78,-6.1],[s+1.5,3.78,-6.1],[s+1.5,4.87,-6.1],[s,4.87,-6.1],glass)
  }
  box(3.098,4.87,-1.74,.085,.067,8.72,iron)
  box(9.1,4.87,-6.1,12,.067,.085,iron)
  ground.quad([pinX-1.32,.004,pinD-1.15],[pinX+1.32,.004,pinD-1.15],[pinX+1.32,.004,pinD],[pinX-1.32,.004,pinD],0xcac7c7)
  for(let i=0;i<hull.length;i++){
    const [a,d]=hull[i],[b,e]=hull[(i+1)%hull.length]
    const len=Math.hypot(b-a,e-d),n=Math.ceil(len/1.53)
    if(!i){
      for(const [l,r] of [[a,pinX-1.13],[pinX+1.13,b]]){
        body.quad([l,-.13,d],[r,-.13,d],[r,2.7,d],[l,2.7,d],slate)
      }
      box(pinX,2.435,d+.026,3.45,.78,.39,iron)
      box(pinX,2.426,d-.044,2.37,.014,.17,0xfff9df)
      sign([pinX-1.67,2.54,d-.18],[pinX+1.67,2.54,d-.18],.49,'street')
      sign([pinX+1.67,2.54,d+.23],[pinX-1.67,2.54,d+.23],.49,'exit')
      const top=5.81
      body.quad([a,2.7,d],[b,2.7,e],[b,cap(b,e),e],[a,cap(a,d),d],0x211d1e)
      const lip=(k:number,t:number,r:number):Point=>{
        const f=k/18
        return [a-.87+5.28*f,top+t+.3*Math.sin(f*Math.PI),d-4.2*r]
      }
      for(let k=0;k<18;k++){
        body.quad(lip(k,0,0),lip(k+1,0,0),lip(k+1,0,1),lip(k,0,1),roof)
        body.quad(lip(k,-.21,0),lip(k+1,-.21,0),lip(k+1,-.21,1),lip(k,-.21,1),0x494643)
        body.quad(lip(k,0,1),lip(k+1,0,1),lip(k+1,-.21,1),lip(k,-.21,1),0x2d353a)
        if(k%3===0){
          const [x,y]=lip(k,0,0)
          box(x,y-.39,d-2.05,.1,.19,4.13,steel)
          box(x,y-.41,d-3.78,.089,.03,.13,0xfff7ce)
        }
      }
      box(a+.17,-.14,d-.28,.12,5.63,.18,steel)
      for(const h of [3.12,5.36])box(pinX,h,d-.075,3.48,.082,.14,iron)
      for(const u of [-1,1]){
        const x=pinX+u*1.174
        box(x,-.07,d+.038,.079,2.54,.12,steel)
        box(x,0,d-.114,.061,2.45,.083,steel)
        box(x,.92,d-.08,.092,.052,.56,iron)
        box(x,.081,d+.25,.075,.105,.48,steel)
        window.quad([x,.07,d],[x,.07,d+.97],[x,2.37,d+.97],[x,2.37,d],glass)
        box(x,.063,d+.99,.064,2.32,.061,steel)
        box(x,2.354,d+.48,.073,.053,1,steel)
      }
      for(let j=0;j<18;j++){
        const y=3.24+j*.119
        for(let k=0;k<18;k++)for(const f of [-1,1]){
          const p=(n:number,v:number):Point=>[a+.04+n*(b-a-.08)/18,y+.068*Math.sin(n*.46+j*.06)+v,d+f*(.073+.49*v)]
          const glint=(n:number)=>.35+1.24*Math.exp(-((n-10)**2)/7)
          body.quad(p(k,0),p(k+1,0),p(k+1,.084),p(k,.084),0xb0754d,[.29,.29,glint(k+1),glint(k)])
        }
      }
      for(let k=0;k<17;k++)box(pinX,.006,pinD+.06+k*.066,2.19,.006,.056,0x53575e)
      continue
    }
    const glazing=i>=2&&i<=7||i===13
    const sill=(s:number,d:number)=>{
      if(i===13)return 2.19+.037*(s+11)
      if(i===14)return Math.min(1.85,2.1+.128*d)
      if(s< -5.38)return Math.max(.19,.22+.163*(s+12.37))
      if(s<1.57)return 1.36+.08*(s+5.38)
      return Math.max(Math.min(2.26,1.92+.044*(s-1.57)),2.22+.042*(s-23))
    }
    for(let j=0;j<n;j++){
      const l=j/n,r=(j+1)/n,u=a+(b-a)*l,v=a+(b-a)*r,f=d+(e-d)*l,g=d+(e-d)*r
      const h=cap(u,f),k=cap(v,g)
      const clerestory=i===9||i===10
      const isBay=i===14&&j<n*.68
      const crown=(y:number)=>clerestory||isBay?y-1.12:y
      if(glazing||isBay){
        const low=sill(u,f),high=sill(v,g)
        ashlar.quad([u,-.28,f],[v,-.28,g],[v,high,g],[u,low,f],0xc7c0bd,[.42,.51,1.05,1])
        const p=(s:number,d:number,y:number,k:number):Point=>[s+(g-f)*k,y,d+(u-v)*k]
        for(const k of [-.025,.025])body.quad(p(u,f,low-.068,k),p(v,g,high-.068,k),p(v,g,high+.022,k),p(u,f,low+.022,k),steel)
        body.quad(p(u,f,low+.022,-.025),p(v,g,high+.022,-.025),p(v,g,high+.022,.025),p(u,f,low+.022,.025),iron)
        const at=(s:number,z:number,y:number,t:number):Point=>[s,sill(s,z)+(crown(y)-sill(s,z))*t,z]
        const joints=[0,.18,.39,.455,.78,1],reflections=[0x3e555a,0x897e69,0xb5b39a,0x738999,0x426577,0x293d4d]
        for(let band=1;band<joints.length;band++){
          const a=joints[band-1],b=joints[band]
          const tint=(x:number)=>.67+.55*Math.cos(x*1.18)**2
          const c=reflections[band-1],t=reflections[band]
          window.quad(at(u,f,h,a),at(v,g,k,a),at(v,g,k,b),at(u,f,h,b),[c,c,t,t],[tint(u),tint(v),tint(v),tint(u)])
        }
        const left=at(u,f,h,.39),right=at(v,g,k,.39)
        body.quad(left,right,[v,right[1]+.045,g],[u,left[1]+.045,f],iron)
        box(u,left[1]-.073,f,.153,.143,.151,iron)
      }else{
        const shade=(s:number)=>.61+1.62*Math.cos((s+20.04)*Math.PI/2.77)**6
        const hue=i===14||i===1?0xcfc3b8:0xbeb3a8
        ashlar.quad([u,-.28,f],[v,-.28,g],[v,crown(k),g],[u,crown(h),f],hue,[.56,.54,shade(v),shade(u)])
      }
      if(clerestory||isBay){
        window.quad([u,crown(h),f],[v,crown(k),g],[v,k,g],[u,h,f],glass)
        body.quad([u,crown(h)-.09,f],[v,crown(k)-.09,g],[v,crown(k),g],[u,crown(h),f],iron)
      }
      box(u,0,f,.075,h,.075,iron)
      const kx=(g-f)/len,kz=(u-v)/len,ext=i>0&&i<9?1.77:1.04
      const mult=n*ext
      const tip:Point=[u+kx*mult,h+.08,f+kz*mult],end:Point=[v+kx*mult,k+.08,g+kz*mult]
      body.quad(tip,end,[end[0],end[1]-.17,end[2]],[tip[0],tip[1]-.17,tip[2]],steel)
      if(!j&&i>1){
        const [px,pz]=hull[i-1],scale=(i===9?1.77:ext)/Math.hypot(u-px,f-pz)
        const corner:Point=[u+(f-pz)*scale,h+.08,f+(px-u)*scale]
        const middle:Point=[u,h+.13,f]
        const low=([x,y,z]:Point):Point=>[x,y-.2,z]
        body.quad(middle,corner,tip,tip,roof)
        body.quad(low(middle),low(corner),low(tip),low(tip),0x2e3336)
        body.quad(corner,tip,low(tip),low(corner),steel)
      }
      const ray=(x:number,y:number,z:number,r:number):Point=>[x+kx*r,y-.12,z+kz*r]
      body.quad(ray(u,h,f,0),ray(v,k,g,0),ray(v,k,g,mult),ray(u,h,f,mult),0x2e3336)
      const perp=[(v-u)*.03,(g-f)*.03]
      const beam=(r:number,y:number,t:number):Point=>[u+kx*r+t*perp[0],h+y,f+kz*r+t*perp[1]]
      for(const k of [-1,1])body.quad(beam(0,-.52,k),beam(mult,-.35,k),beam(mult,-.07,k),beam(0,-.07,k),steel)
      body.quad(beam(0,-.52,-1),beam(0,-.52,1),beam(mult,-.35,1),beam(mult,-.35,-1),iron)
      if(glazing){
        body.quad([u,h-.41,f],[v,k-.41,g],[v,k,g],[u,h,f],iron)
        if(j%2===0)box(u,0,f,.15,h-.37,.15,steel)
      }
      body.quad([u,h+.13,f],[v,k+.13,g],[v+kx*mult,k+.08,g+kz*mult],
        [u+kx*mult,h+.08,f+kz*mult],roof)
    }
  }
  for(let u=-20.8;u<29;u+=2.77){
    let higher=Infinity,lower=-Infinity
    for(let j=0;j<hull.length;j++){
      const [x,z]=hull[j],[a,d]=hull[(j+1)%hull.length]
      if(x===a||(x>u)===(a>u))continue
      const at=z+(d-z)*(u-x)/(a-x)
      higher=Math.min(higher,at);lower=Math.max(lower,at)
    }
    const at=(i:number,x:number,h:number):Point=>{
      const d=higher-1.09+(lower-higher+1.54)*i/10
      return [u+x,cap(u,d)+h,d]
    }
    for(let j=0;j<10;j++){
      body.quad(at(j,-.1,-.46),at(j+1,-.1,-.46),at(j+1,.1,-.46),at(j,.1,-.46),0xb9b4a9)
      for(const k of [-.1,.1]){
        body.quad(at(j,k,-.46),at(j+1,k,-.46),at(j+1,k,.05),at(j,k,.05),wood,[1.09,1.1,.73,.77])
      }
    }
    for(let j=1;j<10;j++){
      const [x,,z]=at(j,0,-.007)
      if(!inside(x-1.385,z)||!inside(x+1.385,z))continue
      const point=(s:number,d:number):Point=>[s,cap(s,z)-.069,z+d]
      body.quad(point(x-1.385,0),point(x+1.385,0),point(x+1.385,.05),point(x-1.385,.05),0x908e88)
    }
    for(const d of [higher+1.17,lower-.86,-12.1]){
      const y=cap(u,d)-(d===-12.1?1.02:.71)
      for(const k of [-.76,.76]){
        box(u+k,y,d,.025,.75,.025,iron)
        box(u+k,y-.17,d,.132,.18,.13,iron)
        box(u+k,y-.18,d,.109,.015,.11,0xfffaeb)
      }
    }
  }
  const beamD=-12.1
  for(let i=0;i<36;i++){
    const d=beamD
    const a=i*1.18-17,b=a+1.18
    if(!inside(a,d)||!inside(b,d))continue
    const beam=(s:number,k:number,h:number):Point=>[s,cap(s,d)+h,d+k]
    for(const k of [-.135,.135])body.quad(beam(a,k,-.88),beam(b,k,-.88),beam(b,k,-.43),beam(a,k,-.43),wood,[1.12,1.07,.75,.76])
    body.quad(beam(a,-.135,-.88),beam(b,-.135,-.88),beam(b,.135,-.88),beam(a,.135,-.88),0xbab4a8)
  }
  for(const s of [-10.02,17.98])column(s,beamD,cap(s,beamD)-.84,.216)
  const width=well-liftWall,middle=(liftWall+well)/2
  box((upper-14)/2,3.23,middle,upper+14,.29,width+.036,0xb7b5ac)
  for(const d of [well,liftWall])box(upper-1.6,3.445,d,3.24,.089,.092,0xb2b1ad)
  box(upper+.05,2.93,middle,.136,.564,width+.03,0xb3b1a6)
  box(upper+.068,3.47,middle,.289,.069,width+.11,0xd1cdc6)
  for(let i=1;i<4;i++)box(upper+.12,2.93,liftWall+i*width/4,.01,.546,.017,0x767265)
  box(-14,0,middle,.12,3.2,width,slate)
  for(const d of [liftWall,well]){
    box((upper-14)/2,0,d,upper+14,3.42,.06,0x98978c)
    box((upper-14)/2,3.425,d,upper+14,.06,.085,steel)
  }
  for(const s of [upper,liftToe]){
    const y=s===upper?0:floor,k=s===upper?1:-1
    box(s+.135*k,y+2.42,middle,.29,.514,width+.17,iron)
    box(s+.195*k,y+2.38,middle,.16,.039,width+.12,0xfffaeb)
    for(const d of [well,liftWall,middle])box(s+.123*k,y,d,.224,2.41,.138,steel)
    for(const {d} of sotkatieLifts){
      box(s+.56*k,y+.006,d,1,.009,1.58,k>0?0x6f6b65:0xc2bbb3)
      for(const z of [-.79,.79]){
        if(k>0)box(s+.55*k,y+.017,d+z,1.06,.006,.052,0xf2bd56)
        box(s+.081*k,y,d+z,.028,2.27,.048,0xc0c6c7)
      }
      for(const side of [-1,1]){
        const v=d+side*.898
        box(s+.138*k,y,v,.082,2.41,.148,steel)
        box(s+.19*k,y,v+side*.034,.023,2.41,.022,0xd6d2c4)
      }
      box(s+.57*k,y+.019,d,.064,.007,1.61,k>0?0xf5c24d:0x9e9d9a)
    }
    for(let j=0;j<20;j++){
      const a=liftWall+j*width/20,b=a+width/20
      const p=(u:number,h:number):Point=>[s+k*.137,y+h,u]
      const tint=(n:number)=>.42+.59*Math.sin(n*.7)**6
      body.quad(p(a,2.27),p(b,2.27),p(b,2.408),p(a,2.408),0xbab9b1,[tint(j),tint(j+1),1.2,1.2])
    }
    box(s+.19*k,y+.028,middle,.075,2.273,.379,0x616567)
    box(s+.247*k,y+.917,middle,.082,.39,.174,0x363434)
    box(s+.293*k,y+1.103,middle,.014,.105,.106,0x0d99cd)
    box(s+.3*k,y+1.129,middle,.012,.054,.052,0xdfedf1)
  }
  for(const s of [-13,-11.6,-10.2,-8.8,-7.4]){
    box(s,.083,liftWall-.058,.063,3.04,.061,iron)
    box(s-.68,3.08,liftWall-.06,1.38,.087,.07,0xc1cccf)
  }
  box(13.71,0,-1.71,5.21,3.54,8.64,iron)
  for(let i=0;i<5;i++){
    const x=11.11+i*1.04
    const l=i===0?.75:1
    body.quad([x,.11,-6.05],[x+1.03,.11,-6.05],[x+1.03,3.49,-6.05],[x,3.49,-6.05],
      0xcdc6ba,[.51,.45,.87*l,1.12*l])
    box(x+.515,.01,-6.056,1.03,.1,.036,steel)
  }
  for(const d of [-5.5,-4,-2.5,-1,.5,2]){
    box(11.095,.06,d,.063,3.46,1.48,0xb9b7ae)
    box(11.048,.042,d,.05,.118,1.48,steel)
  }
  box(11.001,0,-4,.12,2.38,1.45,steel)
  box(10.94,.93,-4.54,.06,.09,.24,iron)
  for(const d of [stairsLeft,stairsRight]){
    const k=d===stairsLeft?-1:1
    const z=d+k*.072,landing=stepHeight(stepsEnd)
    ashlar.quad([stepsStart,0,z],[29.24,0,z],[29.24,landing,z],[stepsEnd,landing,z],0xf2f1e9)
    box(25.88,landing-.06,d,6.72,.081,.111,steel)
    window.quad([stepsStart,.071,d],[stepsEnd,landing+.071,d],[stepsEnd,landing+1.07,d],[stepsStart,1.07,d],glass)
    for(let j=0;j<=5;j++){
      const s=stepsStart+(stepsEnd-stepsStart)*j/5
      box(s,stepHeight(s),d,.052,1.069,.048,steel)
      box(stepsEnd+1.34*j,landing,d,.048,1.07,.049,steel)
    }
    box(25.89,stepHeight(stepsEnd)+1.03,d,6.73,.062,.064,iron)
    window.quad([stepsEnd,3.12,d],[29.24,3.12,d],[29.24,4.14,d],[stepsEnd,4.14,d],glass)
  }
  const tread=(stepsEnd-stepsStart)/steps,midStair=(stairsLeft+stairsRight)/2
  for(let i=0;i<steps;i++){
    const a=stepsStart+i*tread,b=a+tread,y=(i+1)*risePerStep
    const l=stairsLeft,r=stairsRight
    body.quad([a,y-risePerStep,l],[a,y-risePerStep,r],[a,y,r],[a,y,l],0x555155)
    for(const d of [l,r])body.quad([a,y-risePerStep,d],[b,y,d],[b,y+.016,d],[a,y+.016,d],steel)
    ground.quad([a,y,l],[a,y,r],[b,y,r],[b,y,l],0xe9e7e1)
    body.quad([a+.016,y+.002,l],[a+.016,y+.002,r],[a+.048,y+.002,r],[a+.048,y+.002,l],steel)
    for(const d of [l+.15,midStair,r-.15]){
      if(i%4===0||i===steps-1)box(a+.06,y,d,.052,.947,.054,steel)
      for(const h of [.65,1.04]){
        const v=stepHeight(a)+h
        body.quad([a,v,d],[b,v+risePerStep,d],[b,v+risePerStep+.054,d],[a,v+.054,d],steel)
        body.quad([a,v+.054,d-.03],[b,v+risePerStep+.054,d-.03],[b,v+risePerStep+.054,d+.03],[a,v+.054,d+.03],iron)
      }
    }
  }
  const landing=steps*risePerStep
  ground.quad([stepsEnd,landing,stairsLeft],[29.3,landing,stairsLeft],[29.3,landing,stairsRight],[stepsEnd,landing,stairsRight],0xe9e7e1)
  box(25.89,landing-.24,midStair,6.74,.22,stairsRight-stairsLeft,iron)
  for(const k of [-1,1]){
    const d=midStair+k*.626
    box(29.29,3.12,d,.089,2.36,1.211,iron)
    box(29.224,3.42,d,.052,1.78,1.021,0x344452)
    box(29.16,4.19,d,.071,.044,1.024,steel)
  }
  const kiosk=-12.12
  box(3.07,0,kiosk,8.32,2.59,1.7,0xd3cfc5)
  box(3.07,2.59,kiosk,8.43,.132,1.84,steel)
  window.quad([-1.38,2.76,-13.49],[7.54,2.76,-13.49],[7.54,2.76,-10.75],[-1.38,2.76,-10.75],0xc2e0ed)
  for(const k of [-1,1]){
    const z=kiosk+.866*k
    box(3.07,.041,z,8.29,.138,.059,steel)
    box(3.07,1.58,z,8.32,.877,.052,0x51585e)
    for(let i=0;i<8;i++){
      const x=-1.05+i*1.034
      box(x,.18,z,.021,2.46,.048,0x76706c)
      box(x+.47,1.63,z+k*.031,.9,.742,.026,0x293239)
      for(const h of [.3,1.47])box(x+.064,h,z+k*.043,.035,.038,.024,iron)
    }
    for(const x of [-.54,6.65])box(x,2.63,z,.06,.153,.81,steel)
    box(3.07,2.748,kiosk+k*1.354,8.91,.039,.037,steel)
  }
  for(const s of [-12,-10.7]){
    box(s,0,liftWall-.34,.89,1.76,.61,steel)
    box(s,.86,liftWall-.67,.62,.56,.07,iron)
    box(s,1.02,liftWall-.71,.48,.31,.03,0x6ab6cb)
    box(s,.69,liftWall-.72,.37,.09,.04,iron)
    box(s,1.66,liftWall-.69,.88,.084,.12,0x1383c2)
    box(s,.14,liftWall-.648,.71,.401,.016,0x606a71)
    box(s,.78,liftWall-.687,.296,.028,.12,steel)
    for(const k of [-.24,0,.24])box(s+k,.938,liftWall-.71,.1,.036,.089,0x49b6e3)
    for(const k of [-.4,.4])box(s+k,0,liftWall-.646,.049,1.73,.019,0x595b5e)
  }
  for(const d of [-3.52,-1.8,0,1.83])ticketReader(body,1.23,d)
  slab(1.52,1.585,well,edge,.003,0xeeb452)
  slab(2.69,3.05,-10.43,1.79,.003,0x292d2f)
  slab(-17.72,2.69,-10.43,-10.07,.003,0x292d2f)
  for(const z of [-10.43,-10.07])slab(-17.72,2.69,z,z+.016,.005,0xdfd7b7)
  for(const s of [2.69,3.05])slab(s,s+.016,-10.43,1.79,.005,0xdfd7b7)
  const rail=-3.71
  for(const s of [-1.17,.92])box(s,0,rail,.051,.985,.056,steel)
  box(-.125,.96,rail,2.14,.051,.055,steel)
  box(-.125,.502,rail,2.06,.407,.065,0x084d7d)
  sign([-1.14,.516,rail-.04],[.89,.516,rail-.04],.37,'fare')
  for(const z of [-1.25,1.25])box(16.24,0,-13+z,.48,.43,.09,iron)
  for(let i=0;i<6;i++)box(16.24,.43,-14.25+i*.5,.53,.065,.475,slate)
  box(16.49,.5,-13,.07,.45,3,slate)
  const bankSign=new Batch(p=>p),signs=concourseSigns(bankSign,'Koivusaari','Björkholmen')
  const plan=(s:number,d:number):PlanPoint=>{
    const [x,,z]=sotkatieWorld([s,0,d])
    return [x,z]
  }
  const up:PlanPoint=[dirX,dirZ]
  signs.entrance({...sotkatieThreshold,point:sotkatieWorld([pinX,0,pinD-.32])},'A',true)
  signs.hanging(plan(-16,-11),up,.34,3.21,'platform',[exit[0],exit[1],exit[2],'←'],cap(-16,-11)-.18)
  box(2,2.34,-.8,.125,.56,4.14,iron)
  sign([2.07,2.38,-2.82],[2.07,2.38,1.22],.48,'bank')
  signs.face(plan(1.93,-.8),up,2.73,3.93,.39,[exit[0],exit[1],exit[2],'→'])
  for(const z of [-2.56,.96])box(2,2.9,z,.04,cap(2,z)-2.9,.04,steel)
  sign([upper+.29,2.44,liftWall+.02],[upper+.29,2.44,well-.02],.47,'pair')
  sign([liftToe-.29,floor+2.44,well-.02],[liftToe-.29,floor+2.44,liftWall+.02],.47,'pair')
  const doorMid=(well+edge)/2
  const lowerSign=(l:number,r:number,lift:boolean)=>{
    const s=apronEnd,w=r-l,d=(l+r)/2
    box(s,floor+2.25,d,.32,.82,w,0x939597)
    for(const z of [l+.58,r-.58])box(s,floor+2.236,z,.235,.018,.82,0xfffcf6)
    sign([s-.17,floor+2.49,r],[s-.17,floor+2.49,l],.53,lift?'lift':'exit')
    sign([s+.17,floor+2.49,l],[s+.17,floor+2.49,r],.53,'landing')
    for(const k of [-1,1])box(s,floor+3.01,d+k*w*.31,.049,1.21,.048,steel)
  }
  lowerSign(well,edge,false)
  lowerSign(liftWall,well,true)
  box(-11.35,2.024,liftWall-.12,2.48,.46,.17,iron)
  signs.face(plan(-11.35,liftWall-.219),[bx,bz],2.393,2.4,.39,'tickets')
  box(10.98,2.396,-4,.18,.448,2.3,iron)
  signs.face(plan(10.88,-4),up,2.77,2.22,.38,'wc')
  if(island&&station){
    const [[a,,l], [b,,r]]=station.platform.slice(1,3).map(sotkatieLocal)
    const limit=(d:number)=>a+(b-a)*(d-l)/(r-l)
    body.quad([limit(well),floor,well],[lower,floor,well],[lower,floor,edge],[limit(edge),floor,edge],0xd1cfcc)
    porcelain.quad([limit(liftWall),floor,liftWall],[liftToe,floor,liftWall],[liftToe,floor,well],[limit(well),floor,well],0xe8e5e3)
  }else{
    slab(lower-2.82,liftToe+.009,liftWall,well,floor,0xd1cfcc)
    slab(bottom-.014,lower+.014,well,edge,floor,0xd1cfcc)
  }
  const glassFrame=(s:number,d:number)=>{
    box(s,floor,d,.147,2.27,.125,steel)
    box(s-.08,floor+.08,d,.024,2.12,.071,0x505054)
    box(s-.093,floor+.08,d,.011,2.12,.023,0xd3cdbe)
    box(s+.06,floor+.92,d,.08,.075,.122,0xb3292b)
  }
  for(const d of [liftWall,well,edge]){
    glassFrame(apronEnd,d)
    if(d!==edge)continue
    for(let i=0;i<5;i++){
      const a=apronEnd+i*(lower-apronEnd)/5,b=a+(lower-apronEnd)/5
      box(b,floor,d,.051,4.19,.058,steel)
      window.quad([a,floor,d],[b,floor,d],[b,floor+4.18,d],[a,floor+4.18,d],glass)
      box((a+b)/2,floor+.93,d,b-a,.049,.058,steel)
    }
  }
  for(const d of [-3.23,1.72,-7.51,middle]){
    glassFrame(apronEnd,d)
    window.quad([apronEnd,floor,d],[apronEnd+.85,floor,d],[apronEnd+.85,floor+2.35,d],[apronEnd,floor+2.35,d],glass)
    glassFrame(apronEnd+.85,d)
    for(const h of [.045,2.196])box(apronEnd+.42,floor+h,d,.878,.062,.07,steel)
  }
  for(const d of [-1.8,.43]){
    const s=apronEnd+.105
    glassFrame(s,d)
    window.quad([s,floor,d],[s+.81,floor,d],[s+.81,floor+2.35,d],[s,floor+2.35,d],glass)
    box(s+.81,floor,d,.045,2.35,.067,iron)
    for(const h of [.045,2.196])box(s+.41,floor+h,d,.84,.062,.07,steel)
  }
  for(let i=0;i<9;i++){
    const a=liftWall+i*(edge-liftWall)/9,b=a+(edge-liftWall)/9
    box(apronEnd,floor+3.02,a,.076,1.19,.042,steel)
    window.quad([apronEnd,floor+3.02,a],[apronEnd,floor+3.02,b],[apronEnd,floor+4.22,b],[apronEnd,floor+4.22,a],glass)
  }
  for(const d of [well-.01,edge+.18,liftWall-.18])box(apronEnd,floor,d,.26,4.22,.221,steel)
  box(apronEnd,floor+4.18,(edge+liftWall)/2,.18,.126,edge-liftWall+.6,steel)
  for(const s of [apronEnd-.44,apronEnd+.51]){
    for(let i=0;i<3;i++)for(let j=0;j<116;j++){
      const d=liftWall+.081+j*.085
      const x=s+i*.067,h=floor+.006
      body.quad([x,h,d-.012],[x+.012,h,d],[x,h,d+.012],[x-.012,h,d],0x595753)
    }
  }
  const bank=createEscalator({run,rise,width:5.4,lanes:3,quality,skirt:'metal'})
  bank.group.position.set(...sotkatieWorld([-run,floor,0]))
  bank.group.rotation.y=Math.atan2(-dirZ,dirX)
  group.add(bank.group)
  const by=(s:number)=>escalatorHeight(s+run,run,rise)-rise
  const railMid=(apronEnd+lower)/2,bankLength=lower-apronEnd
  const liftMid=(apronEnd+liftToe)/2,aisle=liftToe-apronEnd
  slab(apronEnd,lower,well,edge+.4,floor+4.22,0x353639)
  box(railMid,floor,edge+.18,bankLength,4.22,.13,iron)
  for(let j=0;j<20;j++)box(railMid,floor+.18+j*.153,edge+.11,bankLength,.022,.021,0x535966)
  for(let j=0;j<5;j++){
    const a=apronEnd+j*bankLength/5,b=a+bankLength/5
    for(let i=0;i<5;i++){
      const d=well+i*(edge-well)/5,e=d+(edge-well)/5,y=floor+4.185
      grille.quad([a,y,d],[b,y,d],[b,y,e],[a,y,e],0xb6b8bf,undefined,1.5,1.5)
      if((j+i)%3===1)box((a+b)/2,y-.016,(d+e)/2,.72,.021,.041,0xfffef9)
    }
  }
  for(const d of [well+.12,edge-.09])box(railMid,floor+4.05,d,bankLength,.053,.041,0xfffcf7)
  const bays=Math.round(aisle/1.26),pitch=aisle/bays,high=3.96
  box(liftMid,floor,well,aisle,4.22,.079,0x313236)
  box(liftMid,floor,liftWall-.064,aisle,4.22,.085,0x68676a)
  slab(apronEnd,liftToe,liftWall,well,floor+high+.05,0x39383b)
  for(let i=0;i<bays;i++){
    const a=apronEnd+i*pitch,b=a+pitch
    const light=(v:number)=>.67+.34*Math.cos(1.59*v)**2
    const panel=(s:number,h:number):Point=>[s,floor+h,liftWall+.018]
    enamel.quad(panel(a,.107),panel(b,.107),panel(b,high),panel(a,high),0xe5e3dd,
      [.76,.83,light(i+1),light(i)])
    box(a,floor+.1,liftWall+.018,.01,high-.1,.02,0xa7a8a0)
    for(const h of [.3,1.19,2.1,3.01,3.79]){
      for(const delta of [-.067,.067])box(a+delta,floor+h,liftWall+.038,.032,.031,.023,steel)
    }
    const left=(s:number,h:number):Point=>[s,floor+h,well-.047]
    grille.quad(left(a,.06),left(b,.06),left(b,high),left(a,high),0xf6f6ff,[.9,.97,1.39,1.18],1.3,4)
    for(let j=0;j<4;j++){
      const z=liftWall+j*width/4,w=z+width/4,h=floor+high
      grille.quad([a,h,z],[b,h,z],[b,h,w],[a,h,w],0xb9b8ba,undefined,1.6,1.6)
      if(j===((i%2)+1)||i%3===0&&j!==1&&j!==2)box((a+b)/2,h-.014,(w+z)/2,.67,.021,.042,0xfffef9)
    }
  }
  for(const d of [well-.095,liftWall+.095]){
    box(liftMid,floor,d,aisle,.107,.116,0x585656)
    box(liftMid,floor+high-.065,d,aisle,.055,.05,0xfffbe9)
  }
  box(liftMid,floor+.003,middle,aisle,.006,.049,0x878478)
  for(const h of [1.32,2.57])box(liftMid,floor+h,well-.05,aisle,.017,.024,0x9a9897)
  const fire=liftToe-4.52
  box(fire,floor+.05,well-.105,1.11,2.39,.082,steel)
  box(fire,floor+.075,well-.16,1.02,2.31,.04,0x666569)
  box(fire+.37,floor+1.04,well-.22,.19,.037,.082,steel)
  box(fire,floor+2.55,well-.18,.27,.29,.26,0xd02221)
  box(fire-.15,floor+2.57,well-.18,.016,.16,.031,0xf6f2eb)
  box(fire,floor+2.574,well-.315,.042,.16,.012,0xfdf4e9)
  box(fire-.71,floor+2.52,well-.14,.203,.27,.11,0xcf2520)
  box(fire-.772,floor+2.59,well-.2,.064,.133,.022,0xfdf7f0)
  box(fire-1.8,floor+.29,well-.233,.37,.617,.342,0x9c9b95)
  box(fire-1.8,floor+.895,well-.233,.355,.021,.329,0x282828)
  for(let i=0;i<5;i++)for(let j=0;j<4;j++)box(fire-1.934+j*.09,floor+.36+i*.1,well-.412,.056,.052,.013,0x363938)
  box(liftToe,floor+2.93,middle,.16,high-2.93,width,0x787777)
  for(const z of [-1.04,0,1.04])box(liftToe-.081,floor+2.93,middle+z,.01,high-2.93,.017,0x474648)
  box(liftToe,floor+high-.082,middle,.21,.076,width,0x1d1b1b)
  box(lower,floor+4.08,doorMid,.16,.17,edge-well,iron)
  const samples=[-42,-36,liftToe,liftToe+inclineCarEnd,-23,opening,upper,0,...Array.from({length:42},(_,i)=>lower+i*run/42)].sort((a,b)=>a-b)
  const roofY=(s:number)=>by(s)+4.22+1.38*Math.sin(Math.PI*(s-lower)/(opening-lower))
  const ridge=(s:number,d:number)=>{
    const t=(d-well)/(edge-well)
    return roofY(s)+.74*Math.sin(t*Math.PI)*Math.min(1,(s-lower)/4,(opening-s)/4)
  }
  for(let i=1;i<samples.length;i++){
    const a=samples[i-1],b=samples[i],u=by(a),v=by(b)
    const top=(s:number)=>b<=opening?roofY(s):0
    const base=(s:number)=>Math.min(0,Math.max(floor,s-upper+inclineCarEnd))
    const y=(s:number)=>b<=opening?top(s):b<=upper?3.14:0
    const glassTop=(s:number)=>Math.min(y(s),base(s)+3.16)
    const panel=(s:number,y:number,d=well):Point=>[s,y,d]
    const led=(d:number,t:number,h:number,color:number)=>{
      body.quad(panel(a,u+t,d),panel(b,v+t,d),panel(b,v+t+h,d),panel(a,u+t+h,d),color)
    }
    const luminosity=.75+.21*Math.cos(.83*a)
    for(const [d,r] of [[well,-3.6],[1.8,edge]]){
      body.quad(panel(a,u-.085,d),panel(b,v-.085,d),panel(b,v-.085,r),panel(a,u-.085,r),0x60676b)
    }
    if(a>=liftToe){
      body.quad(panel(a,u-.3),panel(b,v-.3),panel(b,base(b)),panel(a,base(a)),0xb0c3d6)
      window.quad(panel(a,base(a)),panel(b,base(b)),panel(b,glassTop(b)),panel(a,glassTop(a)),glass)
      body.quad(panel(a,glassTop(a)),panel(b,glassTop(b)),panel(b,y(b)),panel(a,y(a)),0x26374d)
    }else body.quad(panel(a,u-.3,well+.042),panel(b,v-.3,well+.042),panel(b,y(b),well+.042),panel(a,y(a),well+.042),0x6a8291)
    water.quad(panel(a,u-.21,well+.056),panel(b,v-.21,well+.056),panel(b,top(b),well+.056),panel(a,top(a),well+.056),
      0xf3fbff,[1.25,1.13,luminosity*.78,luminosity])
    const lowerLight=b<=-36
    const wall=lowerLight?body:ashlar
    wall.quad(panel(a,u-.3,edge),panel(b,v-.3,edge),panel(b,top(b),edge),panel(a,top(a),edge),
      lowerLight?0xc2c3c6:0xbcb2b0,lowerLight?[.89,1,1.21,1.1]:[.67,.84,1.04,.89])
    if(!lowerLight&&b<=opening){
      const cut=Math.min(top(a),top(b)),tile=.55
      const x=Math.floor(cut/tile)*tile
      for(let h=x;h>=u;h-=tile){
        body.quad(panel(a,h,edge-.005),panel(b,h,edge-.005),panel(b,h+.012,edge-.005),panel(a,h+.012,edge-.005),0x2a2524)
      }
      body.quad(panel(a,x,edge-.008),panel(b,x,edge-.008),panel(b,top(b),edge-.008),panel(a,top(a),edge-.008),0x171719)
    }
    if(b<=opening){
      const mount=(s:number):Point=>[s,roofY(s)-.12,well+.066]
      body.quad(mount(a),mount(b),[b,roofY(b)-.07,well+.066],[a,roofY(a)-.07,well+.066],0x383c46)
    }
    if(b<=upper){
      box(a,u+.37,well+.061,.013,top(a)-u-.37,.013,0xaab8c7)
      for(let t=1;t<top(a)-u-.25;t+=1.17){
        box(a,u+t,well+.071,.13,.026,.031,0xd4e8fb)
        for(const k of [-.077,.077])box(a+k,u+t-.007,well+.086,.038,.038,.017,iron)
      }
      if(i%2===0&&b>-31){
        const h=u+2.86+.44*Math.sin(i*2.7)
        if(h<top(a)-.11){
          box((a+b)/2,h,well+.094,b-a,.118,.049,0x1d2125)
          box((a+b)/2,h-.014,well+.098,b-a-.07,.014,.042,0xfffcf4)
        }
      }
    }
    if(b<-3.7){
      led(well+.048,.984,.039,0xf2fbff)
      led(edge-.016,.984,.029,steel)
    }
    if(b<=opening){
      const p=(s:number,t:number):Point=>{
        const d=well+t*(edge-well)
        return [s,ridge(s,d),d]
      }
      const light=(s:number,t:number)=>.56+.64*t+.04*Math.cos(3*s)
      for(let j=0;j<6;j++){
        const d=j/6,e=d+1/6
        const shade=b<=-42&&j>1?0xd4d3d5:b<=-36&&j>3?0x9a9a9d:0x16161b
        const batch=b<=-51?grille:body
        batch.quad(p(a,d),p(b,d),p(b,e),p(a,e),shade,[light(a,d),light(b,d),light(b,e),light(a,e)])
        if(b<=-51&&j%2===0)led(well+(d+e)*.5*(edge-well),roofY(a)-u+.74*Math.sin((d+e)*Math.PI*.5)*Math.min(1,(a-lower)/4)-.09,.041,0xfffdfb)
      }
      if(a===-42||a===-23){
        box(a,roofY(a)-.36,doorMid,.52,1.31,edge-well,0x262730)
        box(a,roofY(a)-.37,doorMid,.53,.071,edge-well,steel)
      }
    }
    if(a>=opening)for(const d of [well,edge]){
      if(d===well&&a<upper)continue
      box(a,0,d,.05,.97,.072,iron)
      body.quad([a,.95,d],[b,.95,d],[b,1.006,d],[a,1.006,d],steel)
      window.quad([a,.08,d],[b,.08,d],[b,.94,d],[a,.94,d],glass)
      box((a+b)/2,.086,d,b-a,.043,.061,steel)
    }
  }
  const lintel=roofY(opening)
  box(opening,lintel,doorMid,.23,1.19-lintel,edge-well,0x191b21)
  box(opening,1.19,doorMid,.24,.091,edge-well,steel)
  for(let j=0;j<4;j++){
    const d=well+(edge-well)*j/4,e=d+(edge-well)/4
    box(opening,1.28,d,.081,.92,.068,iron)
    window.quad([opening,1.28,d],[opening,1.28,e],[opening,2.2,e],[opening,2.2,d],glass)
  }
  box(opening,2.18,doorMid,.084,.069,edge-well,iron)
  box(opening+.13,lintel+.06,doorMid,.04,.055,edge-well-.2,0xfff5dc)
  box(opening,-.16,edge,.24,2.43,.14,iron)
  const surfaces=materials.finish(group,[dirX,dirZ])
  const dispose=body.finish(group),glassDispose=window.finish(group,.39)
  const names=[signs.finish(group),bankSign.finish(group)]
  const probe=eastMeshProbe(group)
  const lane=(d:number)=>sotkatieLaneCenters.findIndex(x=>Math.abs(x-d)<.448)
  const contact:StationContact={
    ownsFloor:sotkatieContains,
    floor(from,x,z){
      const [s,h,d]=sotkatieLocal([x,from[1],z])
      const [sx,,dd]=sotkatieLocal(from)
      if(s> -run+.009&&s<-.009&&d>well-.07&&d<edge+.07&&Math.abs(h-by(s))<1.1){
        const i=lane(d)
        if(i<0||lane(dd)>=0&&lane(dd)!==i&&sx> -run+.3&&sx<-.3)return
        const y=sotkatieShaftHead[1]+by(s)
        if(Math.abs(y-from[1])>.20)return
        return y
      }
      return probe.contact(from,x,z,islandApron)
    },
    obstructed(from,to){return probe.body(from,to,false)},
    carry(p){
      const [s,,d]=sotkatieLocal(p),i=lane(d)
      if(s< -run+.54||s>-.54||i<0)return
      const speed=escalatorSpeed(run,rise)*combos[i]
      return {x:dirX*speed,z:dirZ*speed}
    },
  }
  const lifts=sotkatieLifts.map((spec,i)=>inclinedLift({...spec,first:i===0?0:1,glazedDoors:true,glazedSide:i===0?1:undefined}).create())
  for(const lift of lifts)group.add(lift.group)
  const portal:StreetPortal & {pavementApron:number}={
    group,contact:lifts.reduce((c,lift)=>joinStationContact(lift.contact,c),contact),threshold:sotkatieThreshold,
    entrance:sotkatieDoor,station:koivusaariStation,label:'A',
    surfaceKey:'12-0',streetStart:sotkatiePavement,streetName:'Sotkatie 11',
    facadeHalfWidth:1.37,pavementApron:.78,replaces:[sotkatieShell],
    contains:at=>sotkatieContains(at)||lifts.some(l=>l.contains(at)),terrainCut:sotkatieTerrainCut,seaCut:sotkatieSeaCut,
    streetSight:at=>sotkatieLocal(at)[1]>-5.3,stationRoomCut:sotkatiePlatformCut,
    update(clock){bank.update(clock);group.updateMatrixWorld(true)},
    dispose(){for(const lift of lifts)lift.dispose();for(const f of names)f();glassDispose();dispose();surfaces();bank.dispose();group.removeFromParent();group.clear()},
  }
  return {portal,probe,deckJoin:sotkatieDeckJoin,platformCut:sotkatiePlatformCut}
}
