import type {Object3D} from 'three'
import {float,mix,positionWorld,smoothstep,vec3} from 'three/tsl'
import {complete} from '../../../core/works.js'
import {initialLevel} from '../../../render/levels.js'
import {Batch,paint,type Vertex} from '../../../render/mesh.js'
import {tones} from '../../../render/rainlight/shaders.js'
import {SHOP,cityGlass,lampShare} from '../../buildings/glass.js'
import {pitches} from '../halli/market.js'
import {sheet} from './paint.js'

export const pavilionId='b761168'
type XZ = readonly [x: number,z: number]
type Layer = ReturnType<ReturnType<typeof sheet>['layer']>
type Panel = Layer['panel']
export const corners: [XZ,XZ,XZ,XZ]=[[269.33,-1054.99],[283.41,-1055.73],[282.41,-1074.94],[268.32,-1074.2]]
const steel=0x30414d,silver=0x99a6a4
/** Smoked glass, each pane a little different. */
const smoked=[0x8b9aa2,0x95a09f,0x86969f,0x9a9d9d] as const
// Low seats at the two light standards, outside the cycle strip.
export const seats=[[292.22,2.86,-1065.89],[289.53,2.71,-1094.12]]
export function furnitureHit(x: number,z: number){
  if(x<269||x>295||z< -1095||z> -1053)return false
  if((x-270.15)**2+(z+1054.58)**2<.24 || (x-278.92)**2+(z+1055.04)**2<.24)return true
  return (x>283.39&&x<284.8&&z> -1059.62&&z< -1056.86) ||
    x>287&&seats.some(([a,,b])=>Math.abs(x-a)<1.86&&Math.abs(z-b)<.68)
}

function pavilion(b: Batch,panel: Panel,panes: Batch){
  for(let i=0;i<4;i++){
    const [x,z]=corners[i],[X,Z]=corners[(i+1)%4]
    const w=Math.hypot(X-x,Z-z),c=(X-x)/w,s=(Z-z)/w
    const p={x:(X+x)/2,y:0,z:(Z+z)/2,tx:s,tz:-c}
    const at=(u: number,h: number,v: number): Vertex=>[p.x+c*u-s*v,h,p.z+s*u+c*v]
    const box=(u: number,h: number,v: number,W: number,H: number,D: number,col: number)=>b.axis(p,u,h,-v,W,H,D,col)
    const face=(u: number,y: number,W: number,H: number,d: number,...uv: [number,number,number,number,number?])=>panel([
      at(u-W/2,y,d),at(u+W/2,y,d),at(u+W/2,y+H,d),at(u-W/2,y+H,d)],...uv)
    const pane=(u: number,y: number,W: number,H: number,d: number,tint: number)=>panes.quad(at(u-W/2,y,d),at(u+W/2,y,d),at(u+W/2,y+H,d),at(u-W/2,y+H,d),tint)
    box(0,2.55,-.094,w,1.12,.19,0x897f77)
    box(0,3.11,-.045,w,.07,.12,silver)
    box(0,7.77,-.06,w+.06,.18,.2,steel)
    box(0,7.835,-.06,w+.07,.05,.22,silver)
    const count=i%2?12:10
    for(let k=0;k<count;k++){
      const u=w*((k+.5)/count-.5)
      pane(u,3.105,w/count,4.62,-.03,smoked[(i+k)%4])
      box(u-w/count/2,5.4,0,.056,4.74,.085,steel)
      box(u,4.23,.004,w/count-.08,.035,.02,0xc0d2cf)
    }
    if(i===0){
      // Paired sliding doors on the south end. Closed for the service week.
      for(const u of [-3.6,0]){
        box(u,4.31,.04,3.57,2.46,.11,0x1d3443)
        for(const a of [-1,1]){
          pane(u+a*.88,3.13,1.69,2.31,.108,smoked[1])
          box(u+a*.83,4.14,.135,1.64,.07,.035,silver)
          box(u+a*1.76,4.3,.12,.082,2.49,.12,steel)
        }
        box(u,4.32,.132,.064,2.4,.05,silver)
        face(u,4.37,2.92,.23,.175,6,454,1010,69)
      }
      box(-1.8,5.82,.095,7.38,.71,.29,steel)
      face(-1.8,5.52,7.22,.6,.25,5,349,1014,92)
      for(const u of [-6.25,2.53]){
        const base=at(u,2.64,.45)
        b.post(base,.24,1.12,steel,.27,12)
        b.post(at(u,3.65,.45),.278,.055,silver,.278,12)
        b.post(at(u,3.76,.45),.27,.05,steel,0,12)
      }
    }
  }
  const roof=([x,z]: XZ): Vertex=>[x,7.76,z]
  b.quad(roof(corners[0]),roof(corners[1]),roof(corners[2]),roof(corners[3]),0x434d52)
  // Low roof vents visible from above.
  for(let j=-1;j<=1;j++){
    const p={x:277,y:0,z:-1065+j*1.62,tx:-.0525,tz:-.99862}
    b.axis(p,0,7.81,0,1.72,.1,1.35,steel)
    for(let k=-3;k<=3;k++)b.axis(p,k*.21,7.865,0,.055,.025,1.25,silver)
  }
}

function furniture(b: Batch){
  for(const [x,y,z] of seats){
    const p={x,y,z,tx:0,tz:-1}
    for(const a of [-1,1]){
      for(const u of [.55,1.4])b.axis(p,a*u,.14,0,.1,.52,.62,steel)
      for(let j=-2;j<=2;j++)b.axis(p,a,.423,.127*j,1.34,.075,.105,0xbd7644)
      // Painted enamel tubs with evergreen sprigs.
      const u=x+a*.66
      b.post([u,y+.45,z],.21,.34,0x25615c,.27,10)
      b.post([u,y+.75,z],.28,.05,0xf6c783,.28,10)
      for(let j=0;j<7;j++){
        const angle=j*2.4
        b.post([u+.16*Math.sin(angle),y+.79,z+.16*Math.cos(angle)],.14,
          .2+.12*(j%3),[0x4c755a,0x729156,0x385d50][j%3],.02,6)
        b.post([u+.16*Math.sin(angle),y+.93+.12*(j%3),z+.16*Math.cos(angle)],.07,
          .092,j%2?0xa6394b:0xe98e6b,.02,5)
      }
    }
  }
  // Loop stands on the market side of the glass, beyond the RC wall.
  for(let j=0;j<4;j++){
    const z=-1057.1-j*.76
    for(const x of [283.63,284.57])b.post([x,2.71,z],.036,1.02,steel)
    b.beam([283.63,3.73,z],[284.57,3.73,z],.078,.078,silver)
  }
}

function cloth(panel: Panel){
  const c=Math.cos(.06),s=Math.sin(.06)
  pitches.forEach(([x,z,y,side],i)=>{
    const at=(u: number,h: number,v: number): Vertex=>[x+side*(c*v-s*u),y+h,z-side*(c*u+s*v)]
    const label=(u: number,h: number,v: number,w: number,H: number,k: number,price=false)=>panel([
      at(u-w/2,h,v),at(u+w/2,h,v),at(u+w/2,h+H,v),at(u-w/2,h+H,v)],
      340*k+5,price?858:537,330,price?160:306)
    label(0,1.2,-1.385,.87,.79,i%3)
    for(const a of [-1,1])label(a*.68,.096,1.49,.42,.39,i%3)
    for(let j=i%2;j<10;j+=2){
      const u=(j-4.5)*.396
      const flower=(dx: number,h: number)=>at(u+dx,h,1.709)
      panel([flower(-.084,2.073),flower(.084,2.073),flower(.084,2.238),flower(-.084,2.238)],
        (i%3)*340+93,579,154,158)
    }
    for(const j of [-1,0,1])label(j*1.356,.536,1.55,.379,.175,(i+j+3)%3,true)
    for(const a of [-1,1]){
      const corner=(v: number,h: number)=>at(a*1.84,h,-a*v)
      panel([corner(-.61,.51),corner(.61,.51),corner(.61,1.66),corner(-.61,1.66)],
        i%3*340+5,537,330,306)
    }
  })
}

/** The lamps under the ceiling of the hall, through smoked glass. */
const hallLight=()=>vec3(.93,.97,.88).mul(mix(.16,.5,smoothstep(3.4,7.4,positionWorld.y))).mul(lampShare({sunDir:tones.sunDir,cloud:float(0)},SHOP))

export function addToriha(root: Object3D,market?: Object3D | null){
  return complete(torihaSteps(root,market))
}
export function* torihaSteps(root:Object3D,market?:Object3D|null){
  const b=new Batch(),panes=new Batch(),atlas=sheet(),glass=atlas.layer()
  yield
  pavilion(b,glass.panel,panes)
  furniture(b)
  yield
  yield* b.adding(root,paint(),'Hakaniementori',true)
  glass.add(root,'Hakaniemi – Hagnäs C')
  yield* panes.adding(root,cityGlass(paint(),initialLevel.compact?undefined:hallLight()),'Hakaniemen metron lasit',true)
  let slates: ReturnType<Layer['add']> | undefined
  if(market){
    const signs=atlas.layer()
    cloth(signs.panel)
    slates=signs.add(market,'Toritaulut')
  }
  return {
    update(night: number){atlas.material.emissiveIntensity=.08+night*.32},
    dispose(){slates?.userData.dispose();atlas.map.dispose()}
  }
}
