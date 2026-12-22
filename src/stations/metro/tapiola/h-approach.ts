import type {Point,Station} from '../../parts/platforms/frame.js'
import {record} from '../../../core/rc.js'
import {H_BEARING,H_POINT,isTapiolaH} from './h-route.js'
import type {StreetThreshold} from '../../parts/access/street-portal.js'
import type {Deck} from '../../../town/ground/spatial.js'
import {makeHelmaSurface,type Face} from './helma-surface.js'
import {hFaces} from './h-deck-faces.js'

export const hApproachCell='-41_-3'
export const hApproachPavement:Point=[-7868.65,8.911,-477.25]
export const hApproachThreshold:StreetThreshold={point:H_POINT,outward:H_BEARING,halfWidth:1.10}
export const hApproachReviewed={
  archive:'94502ad0b5e020614a641bb619455f70d4bdb2a607d143bacd3e9e990abdbfe7',
  city:'8e65766c25c7d3fd07bb1ece2af05d1f5ee5e4807c45da8d596291ed87e8ff9f',
  tile:'afb0cc6f875406b7efb4c5c3c053b5b2991b46788e0a7d3e0c6b1310e8be957f'
} as const
export function fitsHApproach(data:{helmakuja:unknown;stations:readonly Station[]}){
  const proof=data.helmakuja
  return record(proof)&&proof.citySha===hApproachReviewed.city&&proof.tileSha===hApproachReviewed.tile&&data.stations.some(isTapiolaH)
}
const apronSeam=-526.58
const apronWalk=makeHelmaSurface(hFaces)
type Section = {centre:Point,left:Point,right:Point}
type Frame = [x:number,y:number,z:number,half:number]
// Operator's public blue approach: west of Itätuulenkuja 5, the short
// bridge and dogleg over the lower street, then the Helmakuja upper apron.
// The positions/grades are a visual fit to the map, retained buildings and
// exact city paving, not a new door or a claim of surveyed bridge levels.
const proposed: Frame[]=[
  [-7867.44,8.888,-477.63,1.10],
  [-7866.94,8.927,-478.52,1.10],
  [-7866.51,8.981,-480.40,1.14],
  [-7865.91,8.968,-482.55,1.24],
  [-7865.06,8.833,-485.81,1.31],
  [-7864.21,8.65,-489.85,1.31],
  [-7862.96,8.478,-493.32,1.31],
  [-7861.38,8.43,-494.60,1.31],
  [-7849.55,8.35,-495.86,1.28],
  [-7848.69,8.33,-496.48,1.21],
  [-7848.53,8.30,-497.54,1.21],
  [-7847.45,8.28,-498.12,1.24],
  [-7831.35,8.176,-502.39,1.22],
  [-7828.83,8.156,-503.15,1.23],
  [-7827.70,8.113,-504.85,1.24],
  [-7828.21,8.028,-508.08,1.30],
  [-7830.66,7.935,-517.00,1.32],
  [-7832.91,7.843,-525.20,1.32],
  [-7833.23,7.810,-526.58,1.32],
  [-7833.57,7.827,-527.8,1.32],
]
export const hApproachRoute:readonly Point[]=proposed.map(([x,y,z])=>[x,y,z])
export const hApproachDepth=.24
const lerp=(a:number,b:number,t:number)=>a+(b-a)*t
const horizontal=(a:Point,b:Point)=>Math.hypot(b[0]-a[0],b[2]-a[2])
export function hApproachGeometry(){
  const sections=proposed.map(([x,y,z,half],i):Section=>{
    const [a,,b]=hApproachRoute[Math.max(0,i-1)]
    const [c,,d]=hApproachRoute[Math.min(proposed.length-1,i+1)]
    const len=Math.hypot(c-a,d-b),u=(b-d)/len,v=(c-a)/len
    const shoulder=(s:number):Point=>{
      if(z<=apronSeam){
        const X=x+half*s,Y=apronWalk.height(X,z)
        if(Y===undefined)throw Error('Approach detached from the Helmakuja apron')
        return [X,Y,z]  // match the old cut line, not a higher second deck
      }
      return [x+half*s*u,y+(.018*(1-i/25))*half*s,z+half*s*v]
    }
    const left=shoulder(-1),right=shoulder(1)
    return {left,right,centre:[x,(left[1]+right[1])/2,z]}
  })
  const top:Face[]=[],visible:Face[]=[]
  const add=(a:Point,b:Point,c:Point,d:Point,draw:boolean)=>{
    const t:Face[]=[[a,d,b],[a,c,d]] // upward winding
    top.push(...t);if(draw)visible.push(...t)
  }
  for(let i=1;i<sections.length;i++){
    const a=sections[i-1],b=sections[i],draw=b.centre[2]>=apronSeam
    // Split width at the centre to preserve a predictable steering profile.
    add(a.left,a.centre,b.left,b.centre,draw)
    add(a.centre,a.right,b.centre,b.right,draw)
  }
  const contact=makeHelmaSurface(top)
  return {sections,top,visible,contact}
}
export function hApproachSurface(contact=hApproachGeometry().contact){
  const object={surface(x:number,z:number,y:number):Deck|null{
    if(!Number.isFinite(y)||x< -7869||x> -7826||z< -528||z> -476)return null
    const h=contact.contact([x,y,z])
    return h===undefined?null:{x,y:h,z,id:6,kind:'helmakuja',blocked:false,object,source:'helmakuja-h-approach'}
  }}
  return object
}

export function hApproachDetails(sections:readonly Section[]){
  const underside:Face[]=[]
  const side:Face[]=[]
  const low=([x,y,z]:Point):Point=>[x,y-hApproachDepth,z]
  for(let i=2;i<sections.length-1;i++){
    const a=sections[i-1],b=sections[i]
    const al=low(a.left),ar=low(a.right),bl=low(b.left),br=low(b.right)
    side.push([a.left,al,bl],[a.left,bl,b.left],[a.right,br,ar],[a.right,b.right,br])
    underside.push([al,ar,br],[al,br,bl])
  }
  // Two plain rails parallel to the bridge: no lip across the pavement or
  // apron. The rail follows the actual floor and never adds collision to the
  // original lower street. The body margin comes from the same floor seam.
  function rails(side:'left'|'right'){
    const rails:[Point,Point][]=[]
    let last:Point|undefined
    const push=(a:Point,b:Point,raise:number)=>rails.push([[a[0],a[1]+raise,a[2]],[b[0],b[1]+raise,b[2]]])
    for(let i=2;i<sections.length-1;i++){
      const a=sections[i-1][side],b=sections[i][side]
      push(a,b,1.106);push(a,b,.18)
      const count=Math.max(1,Math.ceil(horizontal(a,b)/1.42))
      for(let j=0;j<=count;j++){
        const p=a.map((v,k)=>lerp(v,b[k],j/count)) as Point
        if(last&&horizontal(last,p)<.54)continue
        rails.push([p,[p[0],p[1]+1.11,p[2]]]);last=p
      }
    }
    return rails
  }
  return {underside,side,rails:[...rails('left'),...rails('right')]}
}
