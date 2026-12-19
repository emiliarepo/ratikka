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
const upper=-5.8,lower=-run,liftWall=well-4*inclineHalf-.12,opening=-11
export const sotkatieLifts=[well-inclineHalf-.04,liftWall+inclineHalf+.04].map((d,i)=>({
  d,head:sotkatieWorld([upper-inclineCarEnd,0,d]),toe:sotkatieWorld([lower+inclineCarEnd,floor,d]),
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
  if(s>=apronEnd-.39&&s<=lower+.08&&d>=liftWall-.42&&d<edge+.42&&Math.abs(y-floor)<.13)return true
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
  return 5.08+4.05*Math.sin(Math.PI*(.056+.82*t))-.006*(d+8)**2
}

function face(poly:PlanPoint[],batch:Batch,top:(a:PlanPoint)=>number,color:number){
  const abc=(p:PlanPoint):Point=>[p[0],top(p),p[1]]
  for(let j=1;j<poly.length-1;j++){
    const points=[abc(poly[0]),abc(poly[j]),abc(poly[j+1])] as const
    const light=points.map(([s,y,d])=>y===0?
      .75+.94*Math.max(0,(-d-6)/14)+.13*Math.cos(s*1.52):
      .61+.19*Math.sin((s+20.8)*Math.PI/2.77)**2+.32*Math.exp(-((d+16)**2)/3.3))
    batch.quad(...points,points[2],color,[...light,light[2]])
  }
}
export function createKoivusaariStreet(quality:'light'|'high',station?:Station){
  const group=new Group(),body=new Batch(sotkatieWorld),window=new Batch(sotkatieWorld)
  const materials=sotkatieMaterials(sotkatieWorld)
  const {paving:ground,stone:ashlar,water,directions}=materials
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
  const slate=0x5c514e,granite=0x8c827a,stone=0x8e7770,iron=0x353c3d,steel=0x919896
  const glass=0xabc5cc,wood=0xf5f2e9,roof=0x384143
  const box=body.box.bind(body)
  const slab=(a:number,b:number,l:number,r:number,y:number,color=granite)=>
    body.quad([a,y,l],[b,y,l],[b,y,r],[a,y,r],color)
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
  ground.quad([pinX-1.32,.004,pinD-1.15],[pinX+1.32,.004,pinD-1.15],[pinX+1.32,.004,pinD],[pinX-1.32,.004,pinD],0xcac7c7)
  for(let i=0;i<hull.length;i++){
    const [a,d]=hull[i],[b,e]=hull[(i+1)%hull.length]
    const len=Math.hypot(b-a,e-d),n=Math.ceil(len/1.53)
    if(!i){
      for(const [l,r] of [[a,pinX-1.13],[pinX+1.13,b]]){
        body.quad([l,-.13,d],[r,-.13,d],[r,2.7,d],[l,2.7,d],slate)
      }
      box(pinX,2.435,d+.026,2.67,.43,.33,iron)
      body.quad([a,2.7,d],[b,2.7,e],[b,cap(b,e),e],[a,cap(a,d),d],slate)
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
      for(let j=0;j<17;j++){
        const y=3.33+j*.123
        for(let k=0;k<12;k++){
          const p=(n:number,v:number):Point=>[a+n*(b-a-.57)/12,y+.034*Math.sin(n*.86+j*.2)+v,d-.073-.57*v]
          body.quad(p(k,0),p(k+1,0),p(k+1,.085),p(k,.085),0x6a6e78,[.49,.47,1.1,1.05])
        }
      }
      for(let k=0;k<17;k++)box(pinX,.006,pinD+.06+k*.066,2.19,.006,.056,0x53575e)
      continue
    }
    const glazing=i>=2&&i<=7||i===13
    for(let j=0;j<n;j++){
      const l=j/n,r=(j+1)/n,u=a+(b-a)*l,v=a+(b-a)*r,f=d+(e-d)*l,g=d+(e-d)*r
      const h=cap(u,f),k=cap(v,g)
      const foot=glazing?.29:0
      body.quad([u,-.28,f],[v,-.28,g],[v,foot,g],[u,foot,f],stone)
      const mesh=glazing?window:ashlar
      mesh.quad([u,foot,f],[v,foot,g],[v,k,g],[u,h,f],glazing?glass:0xe9e0db)
      box(u,0,f,.075,h,.075,iron)
      if(glazing)for(const y of [.89,3.8]){
        body.quad([u,y,f],[v,y,g],[v,y+.04,g],[u,y+.04,f],iron)
      }
      const kx=(g-f)/len,kz=(u-v)/len,ext=i>0&&i<9?1.18:.63
      const mult=n*ext
      const tip:Point=[u+kx*mult,h+.08,f+kz*mult],end:Point=[v+kx*mult,k+.08,g+kz*mult]
      body.quad(tip,end,[end[0],end[1]-.17,end[2]],[tip[0],tip[1]-.17,tip[2]],steel)
      if(glazing){
        body.quad([u,h-.41,f],[v,k-.41,g],[v,k,g],[u,h,f],iron)
        if(j%2===0)box(u,0,f,.15,h-.37,.15,steel)
        for(const y of [.89,3.8])box(u,y-.073,f,.153,.143,.151,iron)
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
    for(const d of [higher+1.17,lower-.86]){
      const y=cap(u,d)-.71
      for(const k of [-.76,.76]){
        box(u+k,y,d,.025,.75,.025,iron)
        box(u+k,y-.17,d,.132,.18,.13,iron)
        box(u+k,y-.18,d,.109,.015,.11,0xfffaeb)
      }
    }
  }
  for(const d of [-12.1,-5.7]){
    for(let i=0;i<36;i++){
      const a=i*1.18-17,b=a+1.18
      if(!inside(a,d)||!inside(b,d))continue
      const beam=(s:number,k:number,h:number):Point=>[s,cap(s,d)+h,d+k]
      for(const k of [-.135,.135])body.quad(beam(a,k,-.88),beam(b,k,-.88),beam(b,k,-.43),beam(a,k,-.43),wood,[1.12,1.07,.75,.76])
      body.quad(beam(a,-.135,-.88),beam(b,-.135,-.88),beam(b,.135,-.88),beam(a,.135,-.88),0xbab4a8)
    }
  }
  const width=well-liftWall,middle=(liftWall+well)/2
  box((upper-14)/2,3.2,middle,upper+14,.16,width,steel)
  const hood=(s:number,d:number):Point=>[s,4.03+.24*(s-upper),d]
  for(const d of [well,liftWall]){
    body.quad([upper,3.33,d],[upper-2.85,3.33,d],hood(upper-2.85,d),hood(upper,d),steel)
  }
  body.quad(hood(upper,liftWall),hood(upper-2.85,liftWall),hood(upper-2.85,well),hood(upper,well),0x707477)
  body.quad([upper,3.33,liftWall],[upper,3.33,well],hood(upper,well),hood(upper,liftWall),steel,[.51,.59,.78,.9])
  box(-14,0,middle,.12,3.2,width,slate)
  for(const d of [liftWall,well]){
    box((upper-14)/2,0,d,upper+14,3.2,.06,steel)
    box((upper-14)/2,3.14,d,upper+14,.06,.085,iron)
  }
  for(const s of [upper,lower]){
    const y=s===upper?0:floor,k=s===upper?1:-1
    box(s+.135*k,y+2.42,middle,.29,.514,width+.17,iron)
    box(s+.195*k,y+2.38,middle,.16,.039,width+.12,0xfffaeb)
    for(const d of [well,liftWall,middle])box(s+.123*k,y,d,.224,2.41,.138,steel)
    for(const {d} of sotkatieLifts){
      box(s+.56*k,y+.006,d,1,.009,1.58,0xb7b6af)
      for(const z of [-.79,.79]){
        box(s+.55*k,y+.017,d+z,1.06,.006,.052,0xf2bd56)
        box(s+.081*k,y,d+z,.028,2.27,.048,0xc0c6c7)
      }
    }
  }
  for(const s of [-13,-11.6,-10.2,-8.8,-7.4]){
    box(s,.083,liftWall-.058,.063,3.04,.061,iron)
    box(s-.68,3.08,liftWall-.06,1.38,.087,.07,0xc1cccf)
  }
  box(13.71,0,-1.47,5.21,3.5,9.12,iron)
  box(11.02,0,-4,.12,2.38,1.45,steel)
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
  for(const z of [-1.25,1.25])box(16.24,0,-13+z,.48,.43,.09,iron)
  for(let i=0;i<6;i++)box(16.24,.43,-14.25+i*.5,.53,.065,.475,slate)
  box(16.49,.5,-13,.07,.45,3,slate)
  const bankSign=new Batch(p=>p),signs=concourseSigns(bankSign,'Koivusaari','Björkholmen')
  const plan=(s:number,d:number):PlanPoint=>{
    const [x,,z]=sotkatieWorld([s,0,d])
    return [x,z]
  }
  const up:PlanPoint=[dirX,dirZ],down:PlanPoint=[-dirX,-dirZ]
  const [[letters,fi,sv]]=exitBanks({id:koivusaariStation,entrances:[]})
  signs.entrance({...sotkatieThreshold,point:sotkatieWorld([pinX,0,pinD-.32])},'A',true)
  signs.face(plan(pinX,pinD-.187),[bx,bz],2.79,2.16,.32,'name')
  signs.face(plan(pinX,pinD+.2),[-bx,-bz],2.8,2.52,.31,[letters,fi,sv,'↑'])
  signs.hanging(plan(-16,-11),up,.34,3.45,'platform',[letters,fi,sv,'↑'],cap(-16,-11)-.18)
  signs.hanging(plan(2,-.8),down,.34,3.9,'platform',[letters,fi,sv,'→'],cap(2,-.8)-.18)
  signs.face(plan(upper+.29,middle),down,2.795,3.95,.43,'platform')
  signs.face(plan(lower-.29,middle),up,-27.54,3.95,.43,'lift')
  const doorMid=(well+edge)/2
  const lowerSign=(s:number,d:number,w:number,lift:boolean)=>{
    box(s,floor+2.35,d,.246,.67,w,iron)
    signs.face(plan(s-.132,d),up,-27.62,w-.11,.59,lift?'lift':[letters,fi,sv,'↑'])
    const p=(u:number,y:number):Point=>[s+.132,floor+y,d+u*(w-.11)]
    directions.quad(p(-.5,2.38),p(.5,2.38),p(.5,2.97),p(-.5,2.97),0xffffff)
    for(const k of [-1,1])box(s,floor+3.01,d+k*w*.31,.049,1.21,.048,steel)
  }
  lowerSign(apronEnd,doorMid,edge-well,false)
  lowerSign(apronEnd,middle,width,true)
  signs.face(plan(-11.35,liftWall-.14),[bx,bz],2.42,2.48,.37,'tickets')
  signs.face(plan(10.94,-4),up,2.82,2.21,.38,['♿','WC','WC','↑'])
  if(island&&station){
    const [[a,,l], [b,,r]]=station.platform.slice(1,3).map(sotkatieLocal)
    const limit=(d:number)=>a+(b-a)*(d-l)/(r-l)
    body.quad([limit(liftWall),floor,liftWall],[lower,floor,liftWall],[lower,floor,edge],[limit(edge),floor,edge],0xd1cfcc)
  }else{
    slab(lower-2.82,lower+.009,liftWall,well,floor,0xd1cfcc)
    slab(bottom-.014,lower+.014,well,edge,floor,0xd1cfcc)
  }
  const glassFrame=(s:number,d:number)=>{
    box(s,floor,d,.111,2.39,.097,steel)
    box(s-.061,floor+.15,d,.017,2.06,.031,iron)
    box(s+.06,floor+.92,d,.08,.075,.122,0xb3292b)
  }
  for(const d of [liftWall,well,edge]){
    glassFrame(apronEnd,d)
    for(let i=0;i<5;i++){
      const a=apronEnd+i*(lower-apronEnd)/5,b=a+(lower-apronEnd)/5
      box(b,floor,d,.051,4.19,.058,steel)
      window.quad([a,floor,d],[b,floor,d],[b,floor+4.18,d],[a,floor+4.18,d],glass)
      box((a+b)/2,floor+.93,d,b-a,.049,.058,steel)
    }
  }
  for(const d of [-3.23,1.72,-7.51]){
    glassFrame(apronEnd,d)
    window.quad([apronEnd,floor,d],[apronEnd+.85,floor,d],[apronEnd+.85,floor+2.35,d],[apronEnd,floor+2.35,d],glass)
    glassFrame(apronEnd+.85,d)
  }
  for(const d of [-1.8,.43]){
    const s=apronEnd+.105
    glassFrame(s,d)
    window.quad([s,floor,d],[s+.81,floor,d],[s+.81,floor+2.35,d],[s,floor+2.35,d],glass)
    box(s+.81,floor,d,.045,2.35,.067,iron)
  }
  for(let i=0;i<9;i++){
    const a=liftWall+i*(edge-liftWall)/9,b=a+(edge-liftWall)/9
    box(apronEnd,floor+3.02,a,.076,1.19,.042,steel)
    window.quad([apronEnd,floor+3.02,a],[apronEnd,floor+3.02,b],[apronEnd,floor+4.22,b],[apronEnd,floor+4.22,a],glass)
  }
  const bank=createEscalator({run,rise,width:5.4,lanes:3,quality,skirt:'metal'})
  bank.group.position.set(...sotkatieWorld([-run,floor,0]))
  bank.group.rotation.y=Math.atan2(-dirZ,dirX)
  group.add(bank.group)
  const by=(s:number)=>escalatorHeight(s+run,run,rise)-rise
  slab(apronEnd,lower,liftWall-.4,edge+.4,floor+4.22,0x353639)
  for(const d of [liftWall-.28,edge+.28]){
    box((apronEnd+lower)/2,floor,d,lower-apronEnd,4.22,.13,iron)
    for(let j=0;j<20;j++)box((apronEnd+lower)/2,floor+.18+j*.153,d-.069*Math.sign(d),lower-apronEnd,.022,.021,0x535966)
    box((apronEnd+lower)/2,floor+2.96,d-.08*Math.sign(d),lower-apronEnd,.083,.05,0xfffcf0)
  }
  for(const d of [-7,-4.5,-2,.5])box((apronEnd+lower)/2,floor+4.15,d,lower-apronEnd,.055,.094,0xfff6df)
  box(lower,floor+2.93,middle,.16,1.29,width,iron)
  box(lower,floor+4.08,doorMid,.16,.17,edge-well,iron)
  box(upper,3.04,middle,.16,.17,width,steel)
  const samples=[-42,-23,opening,upper,0,...Array.from({length:42},(_,i)=>lower+i*run/42)].sort((a,b)=>a-b)
  const roofY=(s:number)=>by(s)+4.22+.42*Math.sin(Math.PI*(s-lower)/(opening-lower))
  for(let i=1;i<samples.length;i++){
    const a=samples[i-1],b=samples[i],u=by(a),v=by(b)
    const top=(s:number)=>b<=opening?roofY(s):0
    const base=(s:number)=>Math.min(0,Math.max(floor,(s-upper+inclineCarEnd)*rise/(upper-lower-2*inclineCarEnd)))
    const y=(s:number)=>b<=opening?top(s):b<=upper?3.14:0
    const glassTop=(s:number)=>Math.min(y(s),base(s)+3.16)
    const panel=(s:number,y:number,d=well):Point=>[s,y,d]
    const led=(d:number,t:number,h:number,color:number)=>{
      body.quad(panel(a,u+t,d),panel(b,v+t,d),panel(b,v+t+h,d),panel(a,u+t+h,d),color)
    }
    const luminosity=.85+.12*Math.cos(.83*a)
    for(const [d,r] of [[well,-3.6],[1.8,edge]]){
      body.quad(panel(a,u-.085,d),panel(b,v-.085,d),panel(b,v-.085,r),panel(a,u-.085,r),0x60676b)
    }
    body.quad(panel(a,u-.3),panel(b,v-.3),panel(b,base(b)),panel(a,base(a)),0xb0c3d6)
    window.quad(panel(a,base(a)),panel(b,base(b)),panel(b,glassTop(b)),panel(a,glassTop(a)),glass)
    body.quad(panel(a,glassTop(a)),panel(b,glassTop(b)),panel(b,y(b)),panel(a,y(a)),0x26374d)
    water.quad(panel(a,u-.21,well+.013),panel(b,v-.21,well+.013),panel(b,y(b),well+.013),panel(a,y(a),well+.013),
      0xf3fbff,[1.44,1.29,luminosity*.83,luminosity])
    const lowerLight=b<=-42
    const wall=lowerLight?body:ashlar
    wall.quad(panel(a,u-.3,edge),panel(b,v-.3,edge),panel(b,top(b),edge),panel(a,top(a),edge),
      lowerLight?0xc2c3c6:0xbcb2b0,lowerLight?[.89,1,1.28,1.16]:[.68,.78,1.12,.91])
    if(b<=upper){
      box(a,u+.37,well+.034,.018,y(a)-u-.37,.015,0xadc7d7)
      for(let t=1;t<y(a)-u-.25;t+=1.17){
        box(a,u+t,well+.037,.13,.026,.031,0xd4e8fb)
        for(const k of [-.077,.077])box(a+k,u+t-.007,well+.055,.038,.038,.017,iron)
      }
      if(i%3===0&&b>-28)box((a+b)/2,u+2.36,well+.045,b-a,.097,.022,0x1d2732)
    }
    if(b<-3.7){
      led(well+.048,.984,.039,0xf2fbff)
      led(edge-.016,.984,.029,steel)
    }
    if(b<=opening){
      const bright=b<=-42
      body.quad([a,roofY(a),well],[b,roofY(b),well],[b,roofY(b),edge],[a,roofY(a),edge],
        bright?0xc1c4c6:0x151721,bright?[.6,.65,1,1.15]:[.72,.52,1,1])
      if(a===-42||a===-23){
        box(a,roofY(a)-.36,doorMid,.52,.52,edge-well,0x262730)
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
  const surfaces=[ground.finish(group),ashlar.finish(group),water.finish(group,.84),directions.finish(group)]
  const dispose=body.finish(group),glassDispose=window.finish(group,.22)
  const names=[signs.finish(group),bankSign.finish(group)]
  const probe=eastMeshProbe(group)
  const lane=(d:number)=>sotkatieLaneCenters.findIndex(x=>Math.abs(x-d)<.448)
  const contact:StationContact={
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
  const lifts=sotkatieLifts.map((spec,i)=>inclinedLift({...spec,first:i===0?0:1,glazedSide:i===0?1:undefined}).create())
  for(const lift of lifts)group.add(lift.group)
  const portal:StreetPortal & {pavementApron:number}={
    group,contact:lifts.reduce((c,lift)=>joinStationContact(lift.contact,c),contact),threshold:sotkatieThreshold,
    entrance:sotkatieDoor,station:koivusaariStation,label:'A',
    surfaceKey:'12-0',streetStart:sotkatiePavement,streetName:'Sotkatie 11',
    facadeHalfWidth:1.37,pavementApron:.78,replaces:[sotkatieShell],
    contains:at=>sotkatieContains(at)||lifts.some(l=>l.contains(at)),terrainCut:sotkatieTerrainCut,seaCut:sotkatieSeaCut,
    streetSight:at=>sotkatieLocal(at)[1]>-5.3,stationRoomCut:sotkatiePlatformCut,
    update(clock){bank.update(clock);group.updateMatrixWorld(true)},
    dispose(){for(const lift of lifts)lift.dispose();for(const f of names)f();glassDispose();dispose();for(const f of surfaces)f();materials.dispose();bank.dispose();group.removeFromParent();group.clear()},
  }
  return {portal,probe,deckJoin:sotkatieDeckJoin,platformCut:sotkatiePlatformCut}
}
