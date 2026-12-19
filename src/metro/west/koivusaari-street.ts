import {Group,Plane,ShapeUtils,Vector2,Vector3} from 'three'
import {sotkatieConnections,sotkatieMaterials} from './koivusaari-finishes.js'
import {createEscalator,escalatorHeight,escalatorSpeed} from '../escalator/index.js'
import {eastMeshProbe} from '../east-access/mesh-probe.js'
import {SIZE,type Tile} from '../../core/spatial.js'
import type {StationContact} from '../access/walk-surface.js'
import {orientedLift} from '../access/lift-car.js'
import {inclinedLift,inclineCarEnd,inclineHalf} from '../access/inclined-lift.js'
import {ticketReader} from '../aalto/guide.js'
import {concourseSigns} from '../access/concourse-signs.js'
import {exitBanks} from '../stations/wayfinding.js'
import {joinStationContact,type StreetPortal} from '../access/street-portal.js'
import {Batch,stationFrame,type Point,type Station} from '../stations/frame.js'
import {KOIVUSAARI,sotkatieShaftHead,sotkatieShaftRun,sotkatieShaftRise,sotkatieWorld,sotkatieLocal,
  sotkatieApronEnd as apronEnd,sotkatieDeck as bottom,sotkatieAxis} from './layout.js'

export {sotkatieShaftHead,sotkatieShaftRun,sotkatieShaftRise,sotkatieWorld,sotkatieLocal}
export const koivusaariStation=KOIVUSAARI,sotkatieDoor='n4107592801'
export const sotkatieShell='bw92137700'
export function localKoivusaariStreet(host=globalThis.location?.hostname,search=globalThis.location?.search){
  if(host!=='localhost'&&host!=='127.0.0.1'&&host!=='[::1]')return false
  const flags=new URLSearchParams(search)
  return flags.has('qa')&&flags.has('koivusaari-street')
}
const [dirX,dirZ]=sotkatieAxis
const bx=dirZ,bz=-dirX
const rise=sotkatieShaftRise,run=sotkatieShaftRun
const floor=-rise,edge=2.15,well=-3.68
const upper=-10,lower=-run,liftToe=upper-rise-2*inclineCarEnd,liftWall=well-4*inclineHalf-.12,liftBack=-14
const opening=-11,wallReturn=-7.126
export const sotkatieLifts=[well-inclineHalf-.04,liftWall+inclineHalf+.04].map((d,i)=>({
  d,head:sotkatieWorld([upper-inclineCarEnd,0,d]),toe:sotkatieWorld([liftToe+inclineCarEnd,floor,d]),
  name:'Sotkatie '+(i+1),hint:'Sotkatie · A',upper:'Sotkatie',lower:'Koivusaari · Björkholmen',
}))
const pinX=-19.75,pinD=-14.54
const stepsStart=-8.03,stepsEnd=.61,stairsLeft=-18.02,stairsRight=-15.88
const risePerStep=.16,steps=27,landing=steps*risePerStep
const balcony=2.82,returnWall=-9.89,liftFront=8.5,galleryCars=[-12.5,-14.69]
const liftDepth=1.04,liftL=galleryCars[1]-1.09,liftR=galleryCars[0]+1.09
const wcWall=13.08,wcSide=-8.88
const stepHeight=(s:number)=>landing*Math.min(1,Math.max(0,(s-stepsStart)/(stepsEnd-stepsStart)))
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
  [wallReturn,edge],[opening,edge],[-20.136,.758],
]
async function fitSotkatieYard(tile:Tile){
  if(tile.key!=='-27_3')return tile
  const sill=Math.round(sotkatieShaftHead[1]*100),h=tile.h.slice()
  for(let i=0;i<h.length;i++){
    if(h[i]<=sill)continue
    const [s,,d]=sotkatieLocal([tile.x+i%(SIZE+1),0,tile.z+Math.floor(i/(SIZE+1))])
    if(s< -18||s>17||d> -12||d< -27)continue
    let clearance=Infinity
    for(let j=2;j<6;j++){
      const [x,z]=hull[j],[u,v]=hull[j+1],dx=u-x,dz=v-z
      const t=Math.max(0,Math.min(1,((s-x)*dx+(d-z)*dz)/(dx*dx+dz*dz)))
      clearance=Math.min(clearance,Math.hypot(s-x-t*dx,d-z-t*dz))
    }
    const slope=Math.max(0,clearance-1.64)
    h[i]=Math.min(h[i],sill+Math.round(52*slope))
  }
  return {...tile,h}
}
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
  if(s>stepsStart-.2&&s<stepsEnd&&d>stairsLeft&&d<stairsRight&&Math.abs(y-stepHeight(s))<.24)return true
  if(s>=(d<returnWall?stepsEnd:balcony)&&s<=liftFront+.1&&Math.abs(y-landing)<.17&&inside(s,d))return true
  if(Math.abs(y)<.27&&s>liftFront&&s<wcWall&&d>=liftR&&d<=wcSide)return true
  if(Math.abs(y)<.27&&s<=liftFront+.1&&(inside(s,d)||Math.abs(s-pinX)<1.36&&d>=pinD-1.1&&d<pinD+.45))return true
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
    new Plane(b.clone().negate(),d+liftWall-.082),new Plane(b,-d-edge-.172),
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
    const light=points.map(([s,y,d])=>y===0||y===landing?
      .87+1.15*Math.max(0,(-d-6)/14)+.13*Math.cos(s*1.52):
      .46+.42*Math.sin((s+20.8)*Math.PI/2.77)**2+.61*Math.exp(-((d+15.2)**2)/4.3)+.65*Math.exp(-((d-1)**2)/3.4))
    batch.quad(...points,points[2],color,[...light,light[2]])
  }
}
const iron=0x353c3d,steel=0x919896,glass=0x8db7ce
type HallMaterials=ReturnType<typeof sotkatieMaterials>
function slab(body:Batch,a:number,b:number,l:number,r:number,y:number,color:number){
  body.quad([a,y,l],[b,y,l],[b,y,r],[a,y,r],color)
}

function steelBin(body:Batch,s:number,y:number,d:number){
  const at=(i:number,h:number,r=.186):Point=>[s+r*Math.cos(i*Math.PI/10),y+h,d+r*Math.sin(i*Math.PI/10)]
  const glow=(i:number)=>.16+.48*Math.sin(i*.47)**4+.93*Math.cos(i*.63)**8
  for(let i=0;i<20;i++){
    const a=glow(i),b=glow(i+1)
    body.quad(at(i,.16),at(i+1,.16),at(i+1,.846),at(i,.846),0xbbbdbb,[a*.56,b*.56,b,a])
    body.quad(at(i,.846),at(i+1,.846),at(i+1,.93),at(i,.93),0x39393a)
    body.quad(at(i,.93),at(i+1,.93),at(i+1,.93,.151),at(i,.93,.151),steel)
    body.quad(at(i,.93,.151),at(i+1,.93,.151),at(i,.77,0),at(i,.77,0),0x222223)
  }
}
function buildGallery(body:Batch,window:Batch,{paving:ground,grille,notice}:HallMaterials){
  const box=body.box.bind(body)
  function guard(a:number,b:number,d:number,e:number){
    const count=Math.ceil(Math.hypot(b-a,e-d)/1.24)
    for(let i=0;i<count;i++){
      const s=a+(b-a)*i/count,z=d+(e-d)*i/count
      const t=s+(b-a)/count,u=z+(e-d)/count
      window.quad([s,landing,z],[t,landing,u],[t,landing+1.15,u],[s,landing+1.15,z],glass)
      box(s,landing,z,.046,1.08,.046,steel)
      for(const h of [.07,1.02])box((s+t)/2,landing+h,(z+u)/2,Math.abs(s-t)+.043,.044,Math.abs(u-z)+.043,iron)
    }
  }
  function fascia(a:number,b:number,d:number,e:number){
    const l=Math.abs(b-a),w=Math.abs(e-d),s=(a+b)/2,z=(d+e)/2
    box(s,3.54,z,l+.14,.648,w+.14,0x181a1d)
    grille.quad([a-.073,3.54,d-.073],[b-.073,3.54,e-.073],[b-.073,4.18,e-.073],[a-.073,4.18,d-.073],0xdde8f4,undefined,(l+w)*1.59,1.14)
    box(s,4.18,z,l+.18,.135,w+.18,steel)
    box(s,4.3,z,l+.185,.024,w+.185,0xc0c3c0)
  }
  fascia(stepsEnd,stepsEnd,-20.14,returnWall)
  fascia(stepsEnd,balcony,returnWall,returnWall)
  fascia(balcony,balcony,returnWall,3.53)
  guard(stepsEnd,stepsEnd,-18.48,stairsLeft)
  guard(stepsEnd,liftFront,-18.48,-18.48)
  guard(stepsEnd,stepsEnd,stairsRight,returnWall)
  guard(stepsEnd,balcony,returnWall,returnWall)
  guard(balcony,balcony,returnWall,3.53)
  for(const [front,l,r] of [[stepsEnd,-19.58,returnWall],[balcony,returnWall,3.17]]){
    const across=Math.ceil((r-l)/1.1),along=Math.round((liftFront-front)/1.32)
    for(let i=0;i<along;i++)for(let j=0;j<across;j++){
      const a=front+i*(liftFront-front)/along,b=a+(liftFront-front)/along
      const d=l+j*(r-l)/across,e=d+(r-l)/across
      grille.quad([a,3.54,d],[b,3.54,d],[b,3.54,e],[a,3.54,e],0xe9e5e0,undefined,1.56,1.4)
      if((j+2*i)%4===1)box((a+b)/2,3.52,(d+e)/2,.057,.024,.72,0xfffcf5)
    }
  }
  const tread=(stepsEnd-stepsStart)/steps,midStair=(stairsLeft+stairsRight)/2
  for(let i=0;i<steps;i++){
    const a=stepsStart+i*tread,b=a+tread,y=(i+1)*risePerStep
    const l=stairsLeft,r=stairsRight
    box((a+b)/2,y-.086,midStair,tread-.004,.073,r-l,steel)
    ground.quad([a,y,l],[a,y,r],[b,y,r],[b,y,l],0xe9e7e1)
    box(a+.029,y-.012,midStair,.063,.013,r-l,0xb7af9a)
    for(const z of [midStair-.098,midStair+.098]){
      body.quad([a,y-.36,z],[b,y-.2,z],[b,y-.071,z],[a,y-.071,z],iron)
    }
    for(const z of [l,r])box(a+tread/2,y-.088,z,.186,.126,.069,iron)
  }
  for(const z of [stairsLeft,stairsRight]){
    const side=z<midStair?1:-1
    for(let j=0;j<7;j++){
      const s=stepsStart+j*(stepsEnd-stepsStart)/7,t=s+(stepsEnd-stepsStart)/7
      const point=(x:number,y:number,d=0):Point=>[x,stepHeight(x)+y,z+side*d]
      window.quad(point(s,-.08),point(t,-.08),point(t,1.13),point(s,1.13),glass)
      box(s,stepHeight(s),z,.035,1.096,.036,steel)
      for(const y of [.65,.99]){
        box(s,stepHeight(s)+y,z+side*.048,.045,.037,.119,steel)
        body.quad(point(s,y,.095),point(t,y,.095),point(t,y+.036,.095),point(s,y+.036,.095),iron)
        body.quad(point(s,y+.036,.073),point(t,y+.036,.073),point(t,y+.036,.117),point(s,y+.036,.117),steel)
      }
    }
    for(const y of [.65,.99]){
      box(stepsStart-.13,y,z+side*.095,.26,.04,.05,steel)
      box(stepsEnd+.16,landing+y,z+side*.095,.32,.04,.05,steel)
    }
    box(stepsStart-.26,.04,z+side*.095,.045,.973,.045,steel)
  }
  for(const [s,y] of [[stepsStart-.61,0],[stepsEnd+.49,landing]])for(let i=0;i<3;i++)for(let j=0;j<21;j++){
    const a=s+.085*i,d=midStair+(j-10)*.087
    body.quad([a-.024,y+.006,d],[a,y+.006,d-.024],[a+.024,y+.006,d],[a,y+.006,d+.024],steel)
  }

  for(const [l,r] of [[-19.85,liftL],[liftR,wcSide],[wcSide,3.55]]){
    const n=Math.ceil((r-l)/1.13)
    for(let j=0;j<n;j++){
      const d=l+(r-l)*j/n,e=d+(r-l)/n,s=liftFront
      const panel=(z:number,h:number):Point=>[s,h,z]
      const lum=(v:number)=>.5+.64*Math.cos(v*1.17)**4
      for(const base of [0,landing]){
        if(!base&&l===liftR)continue
        for(let i=0;i<3;i++){
          const a=base+i*1.01
          body.quad(panel(d,a),panel(e,a),panel(e,a+1.01),panel(d,a+1.01),base?0x9ca5ae:0xc9c8b9,
            [lum(j)*.82,lum(j+1)*.84,lum(j+1),lum(j)])
          box(s-.01,a,d+(e-d)/2,.025,.013,e-d,iron)
        }
        box(s-.01,base,d,.02,3.03,.012,iron)
      }
      grille.quad(panel(d,3.03),panel(e,3.03),panel(e,landing),panel(d,landing),0xa2abb5)
      grille.quad(panel(d,landing+3.03),panel(e,landing+3.03),panel(e,cap(s,e)),panel(d,cap(s,d)),0xb6bfc7)
    }
  }
  for(const d of [liftL,(liftL+liftR)/2,liftR]){
    box(liftFront+.07,0,d,.236,landing+3.64,.211,steel)
    box(liftFront-.053,.02,d,.015,landing+3.61,.083,iron)
  }
  for(const y of [0,landing]){
    const face=(t:number,h:number):Point=>[liftFront-.124,y+h,liftL+(liftR-liftL)*t]
    const tint=(i:number)=>.32+1.03*Math.sin(.46*i)**8+.56*Math.sin(.23*i)**2
    for(let i=0;i<32;i++){
      const a=i/32,b=(i+1)/32,l=tint(i),r=tint(i+1)
      for(const [low,high] of [[2.28,2.639],[2.65,3.514]])
        body.quad(face(a,low),face(b,low),face(b,high),face(a,high),0xc0bdb5,[l,r,.63*r,.63*l])
    }
    const mid=(liftL+liftR)/2
    box(liftFront-.075,y+.012,mid,.137,2.25,.331,steel)
    for(const h of [.941,1.034])box(liftFront-.15,y+h,mid,.021,.063,.059,iron)
    notice([liftFront-.151,y+1.285,mid+.132],[liftFront-.151,y+1.285,mid-.132],.264,'pair')
    for(const d of galleryCars){
      box(liftFront+.022,y+2.29,d,.265,1.28,2.01,steel)
      box(liftFront+.11,y+3.57,d,.28,.31,2.1,steel)
      for(const k of [-.6,.6])box(liftFront+.15,y+2.78,d+k,.07,.87,.07,iron)
    }
  }
  for(let j=0;j<4;j++){
    const d=liftL+j*(liftR-liftL)/4,e=d+(liftR-liftL)/4,s=liftFront
    grille.quad([s,landing+3.88,d],[s,landing+3.88,e],[s,cap(s,e),e],[s,cap(s,d),d],0x9ca5aa)
  }
  for(const y of [0,landing]){
    for(const d of [liftL,liftR,(liftL+liftR)/2]){
      box(8.417,y+.023,d,.042,2.79,.139,0xb6b8b2)
      box(8.389,y+.04,d,.016,2.76,.045,0x64625d)
    }
    const marker=y===0?wcSide+.62:liftR+.62
    box(8.456,y+1.91,marker,.084,.256,.752,0x851817)
    notice([8.411,y+1.916,marker+.37],[8.411,y+1.916,marker-.37],.244,'fire')
    for(const d of galleryCars){
      box(8.36,y+2.704,d+.081,.062,.047,.29,0x243b52)
      box(8.332,y+2.72,d+.081,.019,.016,.096,0x58c7b5)
    }
  }
  box(liftFront+.14,3.86,(liftL+liftR)/2,.286,.47,liftR-liftL,0x52565a)
  const width=wcSide-liftR,centre=(wcSide+liftR)/2
  box(wcWall+.05,0,centre,.1,3.03,width,0xe3decf)
  slab(body,liftFront,wcWall,liftR,wcSide,3.03,0x434044)
  for(const z of [liftR,wcSide]){
    box(liftFront,.01,z,.14,3.03,.095,steel)
    for(let i=0;i<4;i++){
      const s=liftFront+(i+.5)*(wcWall-liftFront)/4
      box(s,0,z,1.136,3.04,.073,z===liftR?0xa2aeb0:0xcac7b8)
      box(s,.02,z,1.144,.096,.095,iron)
      box(s,2.988,z===wcSide?z-.55:z+.55,.82,.039,.073,0xfffaeb)
    }
  }
  box(11.04,.01,wcSide-.085,1.52,2.38,.115,iron)
  box(11.04,.04,wcSide-.156,1.39,2.27,.044,0xbcc0bc)
  box(10.47,.94,wcSide-.214,.23,.043,.087,steel)
  box(11.04,2.414,wcSide-.09,2.29,.452,.128,iron)
  box(7.84,2.517,-9.93,.85,.348,.142,iron)
  box(7.84,2.857,-9.93,.072,.685,.083,steel)
  notice([8.235,2.54,-9.853],[7.445,2.54,-9.853],.301,'wc')
  notice([7.445,2.54,-10.007],[8.235,2.54,-10.007],.301,'wcReturn')
}

function buildTicketHall(body:Batch,{stone:ashlar,grille,sign,screen,notice}:HallMaterials){
  const box=body.box.bind(body)
  const inner=-17.96
  const cheek=-10.64
  for(let i=0;i<6;i++){
    const s=-21.2+1.178*i
    ashlar.quad([s,0,cheek],[s+1.18,0,cheek],[s+1.18,cap(s+1.18,cheek),cheek],[s,cap(s,cheek),cheek],0xcbb8ab)
  }
  box(pinX,2.94,-12.56,3.41,.121,3.84,0x343338)
  for(const s of [-20.72,-18.95])box(s,2.927,-12.51,.045,.02,2.65,0xfffcf6)
  box(pinX,1.636,-10.72,2.71,.483,.112,iron)
  sign([pinX-1.328,1.66,-10.782],[pinX+1.328,1.66,-10.782],.438,'turn')
  ashlar.quad([-14.13,0,cheek],[-14.13,0,-7.84],[-14.13,cap(-14.13,-7.84),-7.84],[-14.13,cap(-14.13,cheek),cheek],0xc9c5be)
  box(-14.055,0,-9.16,.13,3.54,2.67,0x555458)
  box(-14.03,0,-7.84,.186,cap(-14.03,-7.84)-.02,.08,iron)
  for(const z of [-14.04,-11.24]){
    box(inner,0,z,.39,2.42,.88,0x494848)
    box(inner+.222,0,z,.053,2.37,.68,0x746e6c)
    const side=z< -13?1:-1
    box(inner+.263,0,z+.402*side,.066,2.41,.054,steel)
    box(inner+.287,.913,z+.438*side,.09,.056,.09,iron)
  }
  box(inner,2.36,-12.62,.49,.745,3.79,iron)
  box(inner+.05,2.347,-12.62,.326,.018,2.18,0xfff5df)
  sign([inner+.251,2.48,-14.5],[inner+.251,2.48,-10.74],.534,'door')
  sign([inner-.251,2.48,-10.74],[inner-.251,2.48,-14.5],.534,'bank')
  box(inner,3.105,-12.62,.27,3.7,3.79,0x514b45)
  for(const z of [-14.45,-10.76])box(inner,.05,z,.46,cap(inner,z)-.06,.18,0x494647)
  for(let i=0;i<4;i++){
    const d=-14.54+.975*i,e=d+.975
    body.quad([inner,6.8,d],[inner,6.8,e],[inner,cap(inner,e),e],[inner,cap(inner,d),d],0x383532)
  }
  for(let i=0;i<27;i++)for(let j=0;j<20;j++){
    const p=(n:number,t:number):Point=>[inner+.14+.044*t,3.11+.132*i+.054*Math.sin(n*.66+i*.28)+t*.127,-14.5+.19*n]
    body.quad(p(j,0),p(j+1,0),p(j+1,1),p(j,1),0x6a6158,[.12,.12,1.34,.9])
  }
  const cabinet=-11.06
  box(-6.07,0,cabinet,12.25,2.81,1.96,0xdddcd5)
  box(-6.07,2.81,cabinet,12.33,.142,2.13,steel)
  box(-12.28,0,cabinet,.36,2.88,2.07,iron)
  grille.quad([-12.48,0,-10.02],[-12.48,0,-12.1],[-12.48,2.87,-12.1],[-12.48,2.87,-10.02],0xb8bcc2,undefined,3,6)
  for(const k of [-1,1]){
    const z=cabinet+k*.991
    box(-6.07,.014,z,12.25,.134,.071,steel)
    for(let i=0;i<10;i++){
      const s=-12.19+i*1.225
      const pane=(x:number,h:number):Point=>[x,h,z+k*.021]
      const tint=(i:number)=>.67+.29*Math.sin(i*1.52)**4
      const layer=k<0?screen:body
      layer.quad(pane(s,.146),pane(s+1.222,.146),pane(s+1.222,2.76),pane(s,2.76),k<0?0xb7c4c4:0x9ea5a4,
        [tint(i)*.78,tint(i+1)*.84,1.22,1.12])
      box(s,.15,z,.014,2.63,.068,0x78797a)
      for(const h of [.31,1.39,2.51])for(const x of [s+.06,s+1.158])
        box(x,h,z+k*.039,.035,.038,.024,iron)
      if(k>0||i>2)box(s+.605,2.509,z+k*.055,1.11,.037,.103,0xfff4db)
    }
  }
  const end=(d:number,h:number):Point=>[.068,h,d]
  for(const [h,y,c] of [[.06,1.89,0xb7bbb4],[1.89,2.78,0x83918e]]){
    body.quad(end(-12.046,h),end(-10.08,h),end(-10.08,y),end(-12.046,y),c,[.66,.57,.97,1.22])
    for(const d of [-11.98,-10.16])box(.075,h+.094,d,.026,.031,.034,iron)
  }
  for(const h of [.052,1.89,2.78])box(.081,h,-11.064,.041,.039,2,steel)
  box(-5.66,2.56,-12.042,5.08,.567,.184,iron)
  box(-10.29,2.07,-12.018,3.46,1.01,.139,iron)
  for(const s of [-11.74,-8.84,-7.35,-5.84,-4.31,-2.83,-1.35]){
    box(s,2.937,-11.982,.036,.144,.123,steel)
  }
  box(-6.07,3.167,-11.073,12.58,.071,2.576,0xadafab)
  box(-6.07,3.238,-11.076,12.51,.023,2.58,0xdfded6)
  const ticket=-9.81
  steelBin(body,-11.98,0,-12.24)
  box(ticket,.006,-12.46,1.036,1.663,.717,0xefeee8)
  box(ticket,.007,-12.454,1.055,.15,.781,0x0569ad)
  box(ticket,.197,-12.831,.936,1.464,.047,0x0885c8)
  box(ticket-.093,.892,-12.857,.596,.526,.049,iron)
  box(ticket-.093,.947,-12.889,.518,.397,.018,0xaedcfc)
  box(ticket,.543,-12.884,.617,.133,.067,iron)
  box(ticket,.526,-12.936,.574,.017,.041,steel)
  box(ticket+.313,1.442,-12.859,.179,.063,.042,0x93dda3)
  for(const z of [-.22,-.087,.044]){
    box(ticket+z,1.056,-12.905,.119,.053,.025,0x128cc4)
    box(ticket+z,1.131,-12.905,.119,.053,.025,0xedece3)
  }
  for(const z of [-.12,0,.12])box(ticket-.087,.32+z*.37,-12.859,.302,.015,.021,0xc1e8fa)
  box(ticket+.325,.887,-12.904,.13,.282,.097,0x46525b)
  for(const side of [-1,1]){
    const x=ticket+.524*side
    notice([x,.32,-12.458-.29*side],[x,.32,-12.458+.29*side],1.29,'machine')
  }
  const directory=-1.24
  for(const x of [directory-1.02,directory+1.02])box(x,0,-15.83,.066,2.158,.071,steel)
  box(directory,.69,-15.83,2.104,1.471,.121,iron)
  notice([directory+1.01,.721,-15.765],[directory-1.01,.721,-15.765],1.415,'map')
  for(const d of [-3.52,-1.8,0,1.83])ticketReader(body,1.23,d)
  slab(body,1.52,1.585,well,edge,.003,0xeeb452)
  function guide(h:number,path:[number,number,number,number][]){
    for(const [a,b,y,color] of [[-.17,.17,.003,0x2d3032],[-.17,-.155,.005,0xdfd7b7],[.155,.17,.005,0xdfd7b7]]){
      const offset=(i:number,side:number):Point=>{
        const [x,d,dx,dd]=path[i]
        return [x+side*dx,h+y,d+side*dd]
      }
      for(let i=1;i<path.length;i++)
        body.quad(offset(i-1,a),offset(i,a),offset(i,b),offset(i-1,b),color)
    }
  }
  guide(0,[[pinX,-13.44,-1,0],[pinX,-12.72,-1,1],[-16.2,-12.72,0,1],[-13.8,-13.63,0,1],
    [4.94,-13.63,-1,1],[4.94,-2.7,-1,-1],[1.61,-2.7,0,-1]])
  guide(landing,[[1.48,-16.93,0,1],[4.94,-16.93,-1,1],[4.94,-13.6,-1,1],[8.26,-13.6,0,1]])
  for(const d of [-13.63,-2.7])for(let i=0;i<4;i++)for(let j=0;j<4;j++){
    const x=4.82+i*.08,z=d-.12+j*.08
    slab(body,x-.014,x+.014,z-.014,z+.014,.008,0xd7cbb0)
  }
  for(const d of [-3.52,-1.8,0,1.83])notice([2.62,.004,d-.57],[2.62,.004,d+.57],.31,'floor')
  const rail=-3.71
  for(const s of [-1.17,.92])box(s,0,rail,.051,.985,.056,steel)
  box(-.125,.96,rail,2.14,.051,.055,steel)
  box(-.125,.502,rail,2.06,.407,.065,0x084d7d)
  sign([-1.14,.516,rail-.04],[.89,.516,rail-.04],.37,'fare')
}

export function createKoivusaariStreet(quality:'light'|'high',station?:Station){
  const group=new Group(),body=new Batch(sotkatieWorld),window=new Batch(sotkatieWorld)
  const [exit]=exitBanks({id:koivusaariStation,entrances:[]})
  const materials=sotkatieMaterials(sotkatieWorld,exit,{floor,liftWall,liftToe,landing,upper,liftBack,apronEnd,wcWall,wcSide,liftR})
  const {paving:ground,stone:ashlar,water,grille,sign,enamel,porcelain,notice}=materials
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
  const slate=0x5c514e
  const wood=0xddd4c4,roof=0x384143
  const box=body.box.bind(body)
  function column(s:number,d:number,h:number,r:number,base=0){
    const p=(j:number,y:number):Point=>[s+r*Math.cos(j*Math.PI/12),y,d+r*Math.sin(j*Math.PI/12)]
    const lit=(j:number)=>.38+.63*Math.cos(j*.8)**6+.36*Math.sin(j*.52)**2
    for(let i=0;i<24;i++)for(const [a,b,c] of [[base,base+.19,steel],[base+.19,h-.16,0xa07d59],[h-.16,h,iron]]){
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
    const lobby=clip(south,p=>liftFront-p[0]),beyond=clip(south,p=>p[0]-liftFront)
    const back=clip(clip(clip(beyond,p=>p[1]-liftL),p=>liftR-p[1]),p=>p[0]-liftFront-2*liftDepth)
    for(const poly of [lobby,back,clip(beyond,p=>liftL-p[1]),clip(beyond,p=>p[1]-liftR),north,head,rear,
      clip(liftStrip,p=>p[0]-upper),clip(liftStrip,p=>liftBack-p[0])])face(poly,ground,()=>0,0xd4d3d5)
    const deck=clip(tri,p=>liftFront-p[0])
    for(const [front,sign] of [[stepsEnd,-1],[balcony,1]]){
      const section=clip(clip(deck,p=>p[0]-front),p=>sign*(p[1]-returnWall))
      face(section,ground,()=>landing,0xbfbfbd)
      face(section,body,()=>3.56,0x353639)
    }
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
    const len=Math.hypot(b-a,e-d),n=i===2?4:Math.ceil(len/1.53)
    if(!i){
      for(const [l,r] of [[a,pinX-1.13],[pinX+1.13,b]]){
        body.quad([l,-.13,d],[r,-.13,d],[r,2.7,d],[l,2.7,d],slate)
      }
      for(const side of [-1,1]){
        const u=pinX+side*1.14,v=pinX+side*1.69
        box((u+v)/2,0,d-.065,.55,2.43,.107,0x353639)
        box(v,.01,d-.102,.063,2.42,.09,iron)
        box((u+v)/2,.01,d-.14,.54,.085,.064,steel)
      }
      box(pinX,2.435,d+.026,3.45,.78,.39,iron)
      box(pinX,2.426,d-.044,2.37,.014,.17,0xfff9df)
      sign([pinX-1.67,2.54,d-.18],[pinX+1.67,2.54,d-.18],.49,'street')
      sign([pinX+1.67,2.54,d+.23],[pinX-1.67,2.54,d+.23],.49,'door')
      box(pinX,2.268,d-.173,.32,.113,.11,iron)
      box(pinX,2.273,d-.231,.19,.076,.02,0x15161a)
      box(pinX+1.53,2.219,d-.148,.147,.122,.129,0xfffae7)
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
      box(a+.025,-.14,d-.13,.081,5.63,.18,steel)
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
          const p=(n:number,v:number):Point=>[a+.04+n*(b-a-.08)/18,y+.146*Math.sin(n*.35+j*.055)+v,d+f*(.115+.89*v)]
          const glint=(n:number)=>.35+1.24*Math.exp(-((n-10)**2)/7)
          body.quad(p(k,0),p(k+1,0),p(k+1,.084),p(k,.084),0x635954,[.17,.17,glint(k+1),glint(k)])
        }
      }
      for(let k=0;k<17;k++)slab(body,pinX-1.09,pinX+1.09,pinD+.03+k*.066,pinD+.086+k*.066,.002,0x53575e)
      continue
    }
    if(i===2){
      const door=(x:number,y:number):Point=>[x,y,d+(e-d)*(x-a)/(b-a)-.057]
      for(const x of [a,a+1.39,a+2.78]){
        const [,,z]=door(x,0)
        box(x,.02,z,.061,2.61,.086,iron)
      }
      for(const y of [.023,2.46]){
        body.quad(door(a,y),door(a+2.78,y),door(a+2.78,y+.106),door(a,y+.106),iron)
      }
      for(const y of [.89,1.35,1.419])for(let n=0;n<31;n++){
        const x=a+.087+n*.087
        body.quad(door(x,y),door(x+.035,y),door(x+.035,y+.031),door(x,y+.031),0xeeeee5)
      }
      slab(body,a,a+2.78,d-1.04,e-.04,.012,0x48494a)
      for(let j=0;j<14;j++)slab(body,a,a+2.78,d-1.025+j*.062,d-1.013+j*.062,.015,0x27282b)
    }
    const glazing=i>=1&&i<=7||i===13
    const sill=(s:number)=>{
      if(i===13)return 2.19+.037*(s+11)
      if(s<10.36)return .12
      if(s<15.58)return .12+.407*(s-10.36)
      return Math.max(Math.min(2.26,1.92+.044*(s-1.57)),2.22+.042*(s-23))
    }
    for(let j=0;j<n;j++){
      const l=j/n,r=(j+1)/n,u=a+(b-a)*l,v=a+(b-a)*r,f=d+(e-d)*l,g=d+(e-d)*r
      const h=cap(u,f),k=cap(v,g),emergency=i===5&&(j===1||j===2)
      if(i>=2&&i<=5&&u>=-15.2&&!emergency){
        for(let l=0;l<9;l++){
          const t=(l+.5+.31*Math.sin(u*19+l*15))/9,stem=u+(v-u)*t,base=f+(g-f)*t-.37-.19*Math.sin(37*stem)
          for(let m=0;m<8;m++){
            const twist=m*2.39+stem,x=stem+.17*Math.cos(twist),z=base+.14*Math.sin(twist)
            const y=.074+.225*Math.cos(2.07*twist)**2
            body.quad([stem-.017,0,base],[stem+.017,0,base],[x+.005,y,z],[x-.005,y,z],
              m%2?0x989660:0x757844,[.21,.21,1.12,.96])
          }
        }
      }
      const clerestory=i===9||i===10
      const crown=(y:number)=>clerestory?y-1.12:y
      if(glazing){
        const low=emergency?.1:sill(u),high=emergency?.1:sill(v)
        ashlar.quad([u,-.28,f],[v,-.28,g],[v,high,g],[u,low,f],0xc7c0bd,[.42,.51,1.05,1])
        const p=(s:number,d:number,y:number,k:number):Point=>[s+(g-f)*k,y,d+(u-v)*k]
        for(const k of [-.025,.025])body.quad(p(u,f,low-.068,k),p(v,g,high-.068,k),p(v,g,high+.022,k),p(u,f,low+.022,k),steel)
        body.quad(p(u,f,low+.022,-.025),p(v,g,high+.022,-.025),p(v,g,high+.022,.025),p(u,f,low+.022,.025),iron)
        if(emergency){
          const q=(t:number,y:number):Point=>[u+(v-u)*t,y,f+(g-f)*t+.051]
          window.quad(q(0,.1),q(1,.1),q(1,3.32),q(0,3.32),0x486778,[1.34,.66,.5,1.12])
          for(const [y,h] of [[.07,.11],[2.43,.17],[3.32,.08]]){
            body.quad(q(0,y),q(1,y),q(1,y+h),q(0,y+h),steel)
          }
          for(const t of [.03,.97]){
            const [x,,z]=q(t,0)
            box(x,0,z,.065,2.52,.083,steel)
          }
          for(let index=0;index<10;index++){
            const t=index*.1+.05
            body.quad(q(t-.014,1.22),q(t+.014,1.22),q(t+.014,1.26),q(t-.014,1.26),0xebe8e3)
          }
          if(j===1){
            box(v,2.873,g+.096,.66,.345,.098,iron)
            notice([v+.305,2.896,g+.152],[v-.305,2.896,g+.152],.302,'escape')
          }
        }
        const at=(s:number,z:number,y:number,t:number):Point=>{
          const base=emergency?.1:sill(s)
          return [s,base+(crown(y)-base)*t,z]
        }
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
        const shade=(s:number)=>.73+2.42*Math.cos((s+20.04)*Math.PI/2.77)**6
        ashlar.quad([u,-.28,f],[v,-.28,g],[v,crown(k),g],[u,crown(h),f],0xbeb3a8,[.56,.54,shade(v),shade(u)])
      }
      if(clerestory){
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
      body.quad(at(j,-.1,-.46),at(j+1,-.1,-.46),at(j+1,.1,-.46),at(j,.1,-.46),0xb5ac9e)
      for(const k of [-.1,.1]){
        body.quad(at(j,k,-.46),at(j+1,k,-.46),at(j+1,k,.05),at(j,k,.05),wood,[.83,.87,.49,.53])
      }
    }
    for(let j=1;j<20;j++){
      const [x,,z]=at(j/2,0,0)
      if(!inside(x-1.385,z)||!inside(x+1.385,z))continue
      const point=(s:number,d:number):Point=>[s,cap(s,z)-.069,z+d]
      for(const [a,b,color] of [[0,.042,0x94897c],[.042,.073,0xfffcf1]]){
        body.quad(point(x-1.385,a),point(x+1.385,a),point(x+1.385,b),point(x-1.385,b),color)
      }
    }
    for(const d of [higher+1.17,lower-.86,-12.1]){
      const y=cap(u,d)-.71
      for(const k of [-.76,.76]){
        const z=d===-12.1?d-.21:d
        box(u+k,y,z,.025,.75,.025,iron)
        box(u+k,y-.17,z,.132,.18,.13,iron)
        box(u+k,y-.18,z,.116,.017,.117,0xfffaeb)
        box(u+k,y+.016,z,.115,.011,.113,0xfff1de)
        box(u+k,y-.134,z-.066,.09,.09,.014,0xfff7eb)
      }
    }
  }
  const beamD=-12.1
  for(let i=0;i<36;i++){
    const d=beamD
    const a=i*1.18-17,b=a+1.18
    if(!inside(a,d)||!inside(b,d))continue
    const beam=(s:number,k:number,h:number):Point=>[s,cap(s,d)+h,d+k]
    for(const k of [-.135,.135]){
      const mid=(a+b)/2
      for(const [l,r,u,v] of [[a,mid,.71,1.48],[mid,b,1.48,.71]]){
        body.quad(beam(l,k,-1.05),beam(r,k,-1.05),beam(r,k,-.44),beam(l,k,-.44),wood,[.81,.81,v,u])
      }
      if(i%2===0)for(const y of [-.91,-.77,-.63])for(const x of [a+.03,a+.095]){
        const [s,h,z]=beam(x,k,y)
        box(s,h,z,.024,.024,.02,iron)
      }
    }
    body.quad(beam(a,-.135,-1.05),beam(b,-.135,-1.05),beam(b,.135,-1.05),beam(a,.135,-1.05),0xbab4a8)
  }
  column(-13.11,beamD,cap(-13.11,beamD)-1.04,.21)
  column(6.07,beamD,cap(6.07,beamD)-1.04,.226,landing)
  for(const [s,d] of [[3.52,-5.43],[3.52,2.1],[2.12,-10.51],[6.04,-18.96]])column(s,d,3.55,.238)
  const width=well-liftWall,middle=(liftWall+well)/2
  box((upper+liftBack)/2,3.23,middle,upper-liftBack,.29,width+.036,0xb7b5ac)
  for(const d of [well,liftWall])box(upper-1.6,3.445,d,3.24,.089,.092,0xb2b1ad)
  box(upper+.05,2.93,middle,.136,.564,width+.03,0xb3b1a6)
  box(upper+.068,3.47,middle,.289,.069,width+.11,0xd1cdc6)
  for(let i=1;i<4;i++)box(upper+.12,2.93,liftWall+i*width/4,.01,.546,.017,0x767265)
  box(liftBack,0,middle,.12,3.2,width,slate)
  for(const d of [liftWall,well]){
    box((upper+liftBack)/2,0,d,upper-liftBack,3.42,.06,0x98978c)
    box((upper+liftBack)/2,3.425,d,upper-liftBack,.06,.085,steel)
  }
  for(const k of [-1,1]){
    box(upper+.21,2.369,middle+k*1.04,.265,.022,1.08,0xfffcf3)
    box(upper+.16,2.935,middle+k*1.77,.219,.449,.041,steel)
  }
  box(upper+.94,0,middle,.184,1.042,.16,steel)
  box(upper+.94,1.04,middle,.155,.245,.144,iron)
  box(upper+1.02,1.083,middle,.016,.129,.098,0x147dae)
  for(const d of [liftWall+.02,well-.02])box(upper+1.27,.006,d,2.25,.006,.035,0xf6c84d)
  box(upper+1.73,.006,middle,.055,.006,width,0xf6c84d)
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
  for(let i=0;i<3;i++){
    const s=upper-i*(upper-liftBack)/3
    box(s,.083,liftWall-.058,.063,3.04,.061,iron)
    box(s-.68,3.08,liftWall-.06,1.38,.087,.07,0xc1cccf)
  }
  buildGallery(body,window,materials)
  buildTicketHall(body,materials)
  const bankSign=new Batch(p=>p),signs=concourseSigns(bankSign,'Koivusaari','Björkholmen')
  const plan=(s:number,d:number):PlanPoint=>{
    const [x,,z]=sotkatieWorld([s,0,d])
    return [x,z]
  }
  const up:PlanPoint=[dirX,dirZ]
  sign([-8.17,2.583,-12.15],[-3.15,2.583,-12.15],.52,'turn')
  signs.face(plan(11.04,wcSide-.16),[bx,bz],2.79,2.22,.38,'wc')
  for(const h of [0,landing])for(const d of galleryCars)
    signs.face(plan(liftFront-.135,d),up,h+2.69,1.22,.35,'lift')
  box(4.89,2.63,-8.93,2.44,.39,.128,iron)
  sign([3.70,2.658,-9.002],[6.08,2.658,-9.002],.334,'left')
  signs.face(plan(4.89,-8.857),[-bx,-bz],2.985,2.38,.334,[exit[0],exit[1],exit[2],'→'])
  for(const x of [3.99,5.79])box(x,3.02,-8.93,.035,.525,.035,steel)
  sign([upper+.29,2.44,liftWall+.02],[upper+.29,2.44,well-.02],.47,'pair')
  sign([liftToe-.29,floor+2.44,well-.02],[liftToe-.29,floor+2.44,liftWall+.02],.47,'pair')
  const doorMid=(well+edge)/2
  const lowerSign=(l:number,r:number,lift:boolean)=>{
    const s=apronEnd,w=r-l,d=(l+r)/2
    box(s,floor+2.25,d,.32,.82,w,0x939597)
    for(let j=0;j<18;j++){
      const p=(i:number,h:number):Point=>[s-.163,floor+h,l+w*i/18]
      const tint=(i:number)=>.32+Math.cos(i*Math.PI/6)**4*1.41
      body.quad(p(j,2.25),p(j+1,2.25),p(j+1,2.48),p(j,2.48),0xbdb7b2,[tint(j),tint(j+1),.76,.81])
    }
    for(const z of [l+w/6,d,r-w/6])box(s,floor+2.236,z,.235,.018,.82,0xfffcf6)
    sign([s-.17,floor+2.49,r],[s-.17,floor+2.49,l],.53,lift?'lift':'exit')
    sign([s+.17,floor+2.49,l],[s+.17,floor+2.49,r],.53,'landing')
    for(const k of [-1,1])box(s,floor+3.01,d+k*w*.31,.049,1.21,.048,steel)
  }
  lowerSign(well,edge,false)
  lowerSign(liftWall,well,true)
  if(island&&station){
    const [[a,,l], [b,,r]]=station.platform.slice(1,3).map(sotkatieLocal)
    const limit=(d:number)=>a+(b-a)*(d-l)/(r-l)
    for(const [start,end,inner] of [[0,1,liftWall-.14],[3,2,edge+.14]]){
      const [x,,z]=sotkatieLocal(station.platform[start]),[u,,v]=sotkatieLocal(station.platform[end])
      const outside=z+(v-z)*(apronEnd-x)/(u-x),span=outside-inner
      const p=(k:number,h:number):Point=>[apronEnd+.09,floor+h,inner+span*k]
      grille.quad(p(0,0),p(1,0),p(1,4.24),p(0,4.24),0xadb3bf,[.41,.63,1.3,1.02],Math.abs(span),4)
      for(const h of [.09,2.38,4.16])box(apronEnd+.085,floor+h,inner+span/2,.095,.044,Math.abs(span),iron)
      body.quad(p(0,4.24),p(1,4.24),[u,floor+4.24,v],[limit(inner),floor+4.24,inner],iron)
    }
    body.quad([limit(well),floor,well],[lower,floor,well],[lower,floor,edge],[limit(edge),floor,edge],0xd1cfcc)
    porcelain.quad([limit(liftWall),floor,liftWall],[liftToe,floor,liftWall],[liftToe,floor,well],[limit(well),floor,well],0xe8e5e3)
  }else{
    slab(body,bottom-.014,liftToe+.009,liftWall,well,floor,0xd1cfcc)
    slab(body,bottom-.014,lower+.014,well,edge,floor,0xd1cfcc)
  }
  const glassFrame=(s:number,d:number)=>{
    box(s,floor,d,.147,2.27,.125,steel)
    box(s-.08,floor+.08,d,.024,2.12,.071,0x505054)
    box(s-.093,floor+.08,d,.011,2.12,.023,0xd3cdbe)
    box(s+.06,floor+.92,d,.08,.075,.122,0xb3292b)
  }
  for(const d of [liftWall,well,edge])glassFrame(apronEnd,d)
  for(let i=0;i<5;i++){
    const a=apronEnd+i*(lower-apronEnd)/5,b=a+(lower-apronEnd)/5
    const at=(s:number,h:number):Point=>[s,floor+h,well]
    box(b,floor,well,.064,4.19,.068,steel)
    window.quad(at(a,.07),at(b,.07),at(b,4.18),at(a,4.18),0x6a8e9d,[.55,.97,.73,.47])
    for(const [h,t] of [[.016,.086],[2.379,.145],[3.971,.216]])box((a+b)/2,floor+h,well,b-a,t,.107,steel)
    for(let j=0;j<12;j++){
      const x=a+(j+.5)*(b-a)/12
      box(x,floor+1.26,well,.031,.039,.012,0xf7f7ed)
    }
    const p=(s:number,h:number):Point=>[s,floor+h,edge+.09]
    grille.quad(p(a,.04),p(b,.04),p(b,4.18),p(a,4.18),0xe4e8f3,[.74,.81,1.33,1.4],1.3,4)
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
  slab(body,apronEnd,lower,well,edge+.4,floor+4.22,0x353639)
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
  box((lower+liftToe)/2,floor,well,liftToe-lower,4.22,.079,0x313236)
  box(liftMid,floor,liftWall-.064,aisle,4.22,.085,0x68676a)
  slab(body,apronEnd,liftToe,liftWall,well,floor+high+.05,0x39383b)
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
    if(b>lower){
      const start=Math.max(a,lower)
      grille.quad(left(start,.06),left(b,.06),left(b,high),left(start,high),0xf6f6ff,[1.4,1.62,3.44,3.65],1.3,4)
      for(const h of [.11,1.29,2.53,3.77])box((start+b)/2,floor+h,well-.052,b-start,.017,.024,steel)
    }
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
  for(const offset of [-.029,.029])box(liftMid,floor+.003,middle+offset,aisle,.004,.013,0x597362)
  const fire=liftToe-3.26
  box(fire,floor+.05,well-.105,1.11,2.39,.082,steel)
  notice([fire-.54,floor+2.55,well-.325],[fire+.29,floor+2.55,well-.325],.264,'fire')
  box(fire,floor+.075,well-.16,1.02,2.31,.04,0x666569)
  box(fire+.37,floor+1.04,well-.22,.19,.037,.082,steel)
  box(fire-.12,floor+2.53,well-.18,.88,.304,.26,0xa62526)
  steelBin(body,fire-1.8,floor,well-.24)
  const cabinet=lower+1.85
  box(cabinet,floor+.83,liftWall+.141,.455,.611,.241,0x3e4242)
  notice([cabinet-.22,floor+.838,liftWall+.266],[cabinet+.22,floor+.838,liftWall+.266],.59,'aed')
  box(cabinet-.16,floor+1.372,liftWall+.27,.061,.022,.021,0x93f1ba)
  for(const z of [well-.087,liftWall+.085])for(let i=1;i<bays;i++){
    const x=apronEnd+i*pitch
    for(const y of [.35,1.32,2.51,3.72])box(x,floor+y,z,.032,.019,.019,steel)
  }
  box(liftToe,floor+2.93,middle,.16,high-2.93,width,0xada99e)
  for(const z of [-1.04,0,1.04])box(liftToe-.081,floor+2.93,middle+z,.01,high-2.93,.017,0x474648)
  box(liftToe,floor+high-.082,middle,.21,.076,width,0x1d1b1b)
  box(lower,floor+4.08,doorMid,.16,.17,edge-well,iron)
  for(const z of [edge+.086,well])box(lower,floor,z,.15,4.2,.19,iron)
  const samples=[-42,-36,liftToe,liftToe+inclineCarEnd,-23,opening,upper,wallReturn,0,...Array.from({length:42},(_,i)=>lower+i*run/42)].sort((a,b)=>a-b)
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
    const luminosity=.62+.17*Math.cos(.83*a)
    for(const [d,r] of [[well,-3.6],[1.8,edge]]){
      body.quad(panel(a,u-.085,d),panel(b,v-.085,d),panel(b,v-.085,r),panel(a,u-.085,r),0x60676b)
    }
    if(a>=liftToe){
      body.quad(panel(a,u-.3),panel(b,v-.3),panel(b,base(b)),panel(a,base(a)),0xb0c3d6)
      window.quad(panel(a,base(a)),panel(b,base(b)),panel(b,glassTop(b)),panel(a,glassTop(a)),glass)
      body.quad(panel(a,glassTop(a)),panel(b,glassTop(b)),panel(b,y(b)),panel(a,y(a)),0x26374d)
    }else body.quad(panel(a,u-.3,well+.042),panel(b,v-.3,well+.042),panel(b,y(b),well+.042),panel(a,y(a),well+.042),0x6a8291)
    water.quad(panel(a,u-.21,well+.056),panel(b,v-.21,well+.056),panel(b,top(b),well+.056),panel(a,top(a),well+.056),
      [0xffe6b9,0xffe6b9,0xf3fbff,0xf3fbff],[1.72,1.59,luminosity*.93,luminosity])
    const lowerLight=b<=-36
    const wall=lowerLight?body:ashlar
    wall.quad(panel(a,u-.3,edge),panel(b,v-.3,edge),panel(b,top(b),edge),panel(a,top(a),edge),
      lowerLight?0xb1afb0:0xc2b6ab,lowerLight?[.65,.66,.49,.42]:[.87,1.07,.62,.56])
    if(a>=opening&&b<=upper){
      const h=(s:number)=>3.42*(s-opening)/(upper-opening)
      water.quad(panel(a,0,well+.056),panel(b,0,well+.056),panel(b,h(b),well+.056),panel(a,h(a),well+.056),0xe6f6ff)
      body.quad(panel(a,h(a),well+.061),panel(b,h(b),well+.061),panel(b,h(b)+.065,well+.061),panel(a,h(a)+.065,well+.061),steel)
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
      const light=(s:number,t:number)=>.48+.38*t+.04*Math.cos(3*s)
      for(let j=0;j<6;j++){
        const d=j/6,e=d+1/6
        const shade=b<=-42&&j>1?0x999596:b<=-36&&j>3?0x68676a:0x16161b
        const batch=b<=-51?grille:body
        batch.quad(p(a,d),p(b,d),p(b,e),p(a,e),shade,[light(a,d),light(b,d),light(b,e),light(a,e)])
        if(b<=-51&&j%2===0)led(well+(d+e)*.5*(edge-well),roofY(a)-u+.74*Math.sin((d+e)*Math.PI*.5)*Math.min(1,(a-lower)/4)-.09,.041,0xfffdfb)
      }
      if(a===-42||a===-23){
        box(a,roofY(a)-.36,doorMid,.52,1.31,edge-well,0x262730)
        box(a,roofY(a)-.37,doorMid,.53,.071,edge-well,steel)
      }
    }
    if(a>=wallReturn){
      const h=(s:number)=>cap(s,edge)-1.12
      const light=(s:number)=>.54+2.42*Math.cos((s+20.04)*Math.PI/2.77)**6
      ashlar.quad(panel(a,-.01,edge),panel(b,-.01,edge),panel(b,h(b),edge),panel(a,h(a),edge),
        0xd9cec4,[.57,.54,light(b),light(a)])
      body.quad(panel(a,h(a),edge),panel(b,h(b),edge),panel(b,h(b)+.09,edge),panel(a,h(a)+.09,edge),iron)
    }
    if(a>=upper){
      const d=well
      box(a,0,d,.05,.97,.072,iron)
      body.quad([a,.95,d],[b,.95,d],[b,1.006,d],[a,1.006,d],steel)
      window.quad([a,.08,d],[b,.08,d],[b,.94,d],[a,.94,d],glass)
      box((a+b)/2,.086,d,b-a,.043,.061,steel)
    }
  }
  ashlar.quad([0,0,edge],[0,0,3.46],[0,cap(0,3.46)-1.12,3.46],[0,cap(0,edge)-1.12,edge],0xbdb6b2)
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
  const incline=sotkatieLifts.map((spec,i)=>inclinedLift({...spec,first:i===0?0:1,glazedDoors:true,glazedSide:i===0?1:undefined}).create())
  const gallery=galleryCars.map((d,i)=>orientedLift({
    cx:0,cz:0,depth:liftDepth,width:.89,door:.59,upperSide:-1,sameSide:true,glazed:true,
    levels:[sotkatieShaftHead[1]+landing,sotkatieShaftHead[1]],atBottom:i===0,travel:4.7,
    name:'Koivusaari · gallery '+(i+1),cab:'Gallery lift '+(i+1),hint:'Koivusaari · A',
    destinations:['Yläkerta · Övre plan','Lippuhalli · Biljetthall'],
  },plan(liftFront+liftDepth,d),up))
  const lifts=[...incline,...gallery]
  for(const lift of lifts)group.add(lift.group)
  const display=(s:number)=>({at:sotkatieWorld([s,2.129,-12.092]),bearing:Math.atan2(dirZ,dirX),width:1.6,wall:true as const})
  const portal:StreetPortal & {pavementApron:number}={
    group,contact:lifts.reduce((c,lift)=>joinStationContact(lift.contact,c),contact),threshold:sotkatieThreshold,
    entrance:sotkatieDoor,station:koivusaariStation,label:'A',
    departureScreens:[{...display(-11.15),connections:sotkatieConnections},{...display(-9.43),amber:true}],
    surfaceKey:'12-0',streetStart:sotkatiePavement,streetName:'Sotkatie 11',
    facadeHalfWidth:1.37,pavementApron:.78,replaces:[sotkatieShell],fitTile:fitSotkatieYard,
    contains:at=>sotkatieContains(at)||lifts.some(l=>l.contains(at)),terrainCut:sotkatieTerrainCut,seaCut:sotkatieSeaCut,
    blocksNativePlatformAt(at){
      const [s,,d]=sotkatieLocal(at)
      return !!island&&s>=apronEnd-.18&&(d<liftWall||d>edge)
    },
    streetSight:at=>sotkatieLocal(at)[1]>-5.3,stationRoomCut:sotkatiePlatformCut,
    update(clock){bank.update(clock);group.updateMatrixWorld(true)},
    dispose(){for(const lift of lifts)lift.dispose();for(const f of names)f();glassDispose();dispose();surfaces();bank.dispose();group.removeFromParent();group.clear()},
  }
  return {portal,probe,deckJoin:sotkatieDeckJoin,platformCut:sotkatiePlatformCut}
}
