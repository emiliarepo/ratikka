import {SIZE} from '../../../town/ground/spatial.js'
import type {Point} from '../../parts/platforms/frame.js'
import {HERTSI_BANKS,HERTSI_HALLS,HERTSI_LEVELS,hertsiLocal,hertsiWorld} from './survey.js'

const tileX=24*SIZE,tileZ=-15*SIZE
/** The middle of the station, and how far from it the station is drawn. */
export const hertsiMiddle=[4690,-2760] as const,hertsiShown=275
const {x1,x2,z1,z2}=HERTSI_HALLS.AB
// Original ground is visible above the +11.78 m authored tile and forms a
// false lid over the two real bank openings. Keep the cut inside the
// facade and on this upper sheet only. The A/B landings and paving begin
// outside this inset; neither their masks nor collision are changed.
const inset=.023
export const hertsiHallGroundPrism=Object.freeze({
  start:x1+inset,end:x2-inset,left:z1+inset,right:z2-inset,
  bottom:HERTSI_LEVELS.hall-.13,top:HERTSI_LEVELS.hall+.20,
})
const q=hertsiHallGroundPrism
const c=HERTSI_HALLS.C
// Independent glass pavilion. Its tiled floor is +11.78 m, while the
// original near terrain lies at +11.779–11.870 m across the fitted interior
// and covers both the tile and upper stair void. Stop inside the four
// facade planes, deliberately not at the longer slab towards the tracks.
export const hertsiCHallGroundPrism=Object.freeze({
  start:c.x1+inset,end:c.x2-inset,left:c.z1+inset,right:c.z2-inset,
  bottom:HERTSI_LEVELS.hall-.03,top:HERTSI_LEVELS.hall+.13,
})
const flight=HERTSI_BANKS.find(b=>b.id==='C')!
const glassClip=hertsiCHallGroundPrism
// The platform roof already has this precise C bank opening. The exterior
// sheet crosses the open descent past the glazed wall; keep the rest of
// that sheet (including over the lower landing) and the city contact intact.
export const hertsiCStairGroundPrism=Object.freeze({
  start:Math.max(flight.upper,glassClip.end-.03),end:flight.lower,
  left:flight.cut[2]+.018,right:flight.cut[3]-.018,
  bottom:HERTSI_LEVELS.hall-.06,top:HERTSI_LEVELS.hall+.18,
})
const aperture=hertsiCStairGroundPrism
const footTop=HERTSI_LEVELS.hall,footBottom=HERTSI_LEVELS.platform+.005
const space=flight.lower-flight.upper
type SightEye={x:number;y?:number;z:number}
const inside=(p:typeof q,x:number,y:number,z:number)=>
  x>p.start&&x<p.end&&z>p.left&&z<p.right&&y>p.bottom&&y<p.top
const origin=hertsiWorld([0,0,0]),a=hertsiWorld([1,0,0]),b=hertsiWorld([0,0,1])
function seesCDescent(eye:SightEye){
  if(eye.y===undefined||!Number.isFinite(eye.y))return false
  const [u,y,v]=hertsiLocal([eye.x,eye.y,eye.z])
  if(u>c.x1&&u<c.x2&&v>c.z1&&v<c.z2&&y>footTop&&y<c.ceiling)return true
  const t=Math.max(0,Math.min(1,(u-flight.upper)/space)),foot=footTop+(footBottom-footTop)*t
  return u>flight.upper-.19&&u<flight.lower+.04&&v>flight.cut[2]&&v<flight.cut[3]&&
    y>foot+.35&&y<foot+2.03
}
export function hertsiArtworkVisible(x:number,z:number){
  return Math.hypot(x-hertsiMiddle[0],z-hertsiMiddle[1])<hertsiShown
}

// Only called on near-terrain rays, not the authored slab/bank meshes.
export function hertsiHallTerrainHidden(point:Point,eye:SightEye){
  const [x,y,z]=hertsiLocal(point)
  return hertsiArtworkVisible(eye.x,eye.z)&&(inside(q,x,y,z)||inside(glassClip,x,y,z)||inside(aperture,x,y,z)&&seesCDescent(eye))
}

/** Original Ground, city heights and terrain LOD byte layouts are left
 * intact. No distant terrain, building, rail, water or art receives this
 * shader. Keep the comparator in sync with hertsiArtworkVisible so the
 * layer cannot be cut when its same-Stage owner has been culled. */
export function hertsiHallTerrainFragment(x:number,z:number,size:number){
  if(x!==tileX||z!==tileZ||size!==SIZE)return ''
  const f=(n:number)=>n.toFixed(9)
  const cut=(p:typeof q,sight='')=>"if(dot(hertsiEye,hertsiEye)<"+f(hertsiShown**2)+"&&worldPos.y>"+f(p.bottom)+"&&worldPos.y<"+f(p.top)+
    "&&hertsiU>"+f(p.start)+"&&hertsiU<"+f(p.end)+"&&hertsiV>"+f(p.left)+"&&hertsiV<"+f(p.right)+sight+")discard;"
  return "{vec2 hertsiHallXY=worldPos.xz-vec2("+f(origin[0])+","+f(origin[2])+");\n"+
    "vec2 hertsiEye=cameraPosition.xz-vec2("+f(hertsiMiddle[0])+","+f(hertsiMiddle[1])+");\n"+
    "float hertsiU=dot(hertsiHallXY,vec2("+f(a[0]-origin[0])+","+f(a[2]-origin[2])+"));\n"+
    "float hertsiV=dot(hertsiHallXY,vec2("+f(b[0]-origin[0])+","+f(b[2]-origin[2])+"));\n"+
    cut(q)+"\n"+cut(glassClip)+"\n"+
    "vec2 hertsiLookXY=worldPos.xz-cameraPosition.xz;\n"+
    "float hertsiLookU=hertsiU-dot(hertsiLookXY,vec2("+f(a[0]-origin[0])+","+f(a[2]-origin[2])+"));\n"+
    "float hertsiLookV=hertsiV-dot(hertsiLookXY,vec2("+f(b[0]-origin[0])+","+f(b[2]-origin[2])+"));\n"+
    "float hertsiStepY=mix("+f(footTop)+","+f(footBottom)+",clamp((hertsiLookU-("+f(flight.upper)+"))/"+f(space)+",0.,1.));\n"+
    "bool hertsiCInside=(hertsiLookU>"+f(c.x1)+"&&hertsiLookU<"+f(c.x2)+
      "&&hertsiLookV>"+f(c.z1)+"&&hertsiLookV<"+f(c.z2)+"&&cameraPosition.y>"+f(footTop)+"&&cameraPosition.y<"+f(c.ceiling)+
      ")||(hertsiLookU>"+f(flight.upper-.19)+"&&hertsiLookU<"+f(flight.lower+.04)+
      "&&hertsiLookV>"+f(flight.cut[2])+"&&hertsiLookV<"+f(flight.cut[3])+"&&cameraPosition.y>hertsiStepY+.35&&cameraPosition.y<hertsiStepY+2.03);\n"+
    cut(aperture,"&&hertsiCInside")+"}"
}
