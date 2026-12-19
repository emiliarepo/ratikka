import type {Point} from '../stations/frame.js'
import {siiliAReviewed} from './a-dispatch.js'
import {localSiiliBPreview} from './b-dispatch.js'
import {localSiiliJointPreview} from './joint-admission.js'
import {siiliLiftViewFootprint} from './lift-view.js'
import {siiliWorld,siiliLocal,siiliStudyLevels as levels} from './survey.js'

const {start,end,left,right}=siiliLiftViewFootprint
// The exact 1 m surface rises at most .090 m above the tray inside this
// aperture. Clear that lip (and a margin) in the draw only. The lower
// boundary stays below the .073 m metal tray; nothing changes its support,
// the ground outside the shaft, or the separate upper hall.
export const siiliBCabinFloorPrism=Object.freeze({start,end,left,right,bottom:levels.b-.12,top:levels.b+.15})
const q=siiliBCabinFloorPrism
const base=siiliWorld([0,0,0]),s=siiliWorld([1,0,0]),d=siiliWorld([0,0,1])
const localCorners=[siiliWorld([start,0,left]),siiliWorld([end,0,left]),siiliWorld([start,0,right]),siiliWorld([end,0,right])]
const minX=Math.min(...localCorners.map(p=>p[0])),maxX=Math.max(...localCorners.map(p=>p[0]))
const minZ=Math.min(...localCorners.map(p=>p[2])),maxZ=Math.max(...localCorners.map(p=>p[2]))

export function siiliBCabinHidesTerrain(p:Point){
  const [x,y,z]=siiliLocal(p)
  return y>q.bottom&&y<q.top&&x>q.start&&x<q.end&&z>q.left&&z<q.right
}

/** Near terrain colour/depth fragment only. The same finite shaft
 * perimeter cut is not an excuse to mutate packed heights or a Ground
 * support query. This is separate from other stations' broad terrain cuts. */
export function siiliBCabinTerrainFragment(x:number,z:number,size:number){
  if(![x,z,size].every(Number.isFinite)||size<=0||x>maxX||x+size<minX||z>maxZ||z+size<minZ)return ''
  const f=(v:number)=>v.toFixed(9)
  return `{vec2 siiliB=worldPos.xz-vec2(${f(base[0])},${f(base[2])});
    float siiliS=dot(siiliB,vec2(${f(s[0]-base[0])},${f(s[2]-base[2])}));
    float siiliW=dot(siiliB,vec2(${f(d[0]-base[0])},${f(d[2]-base[2])}));
    if(worldPos.y>${f(q.bottom)}&&worldPos.y<${f(q.top)}&&siiliS>${f(q.start)}&&siiliS<${f(q.end)}&&siiliW>${f(q.left)}&&siiliW<${f(q.right)})discard;}`
}

export function privateSiiliBCabinTerrain(revision:string|undefined,pack:string|undefined,host:string,query:string){
  return pack===siiliAReviewed.metro&&(localSiiliBPreview(revision,host,query)||localSiiliJointPreview(revision,host,query))?
    siiliBCabinTerrainFragment:undefined
}
