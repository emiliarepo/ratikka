import {record} from '../../../core/rc.js'
import type {Point} from '../../parts/platforms/frame.js'

const lower=4.65,upper=8.65,apronTop=5.78
export const itisFineLip=[.1,4.1] as const
const cross=(ax:number,az:number,bx:number,bz:number)=>ax*bz-az*bx
type Quad=readonly [Point,Point,Point,Point]

/** Verified through the explicitly selected private application pin only. */
export function readItisFormation(v:unknown,pack:string,city:string,trench:string|undefined){
  if(!trench||!record(v)||v.schema!=='ratikka:itis-west-formation-view:v1'||
     v.pack!==pack||v.city!==city||v.trench!==trench||v.private!==true||v.notDeployable!==true||
     v.surveyedUnderside!==false||v.low!==lower||v.high!==upper||v.apronTop!==apronTop||v.apronFallbackOnly!==true||v.firstCoveredPanel!==24||
     !Array.isArray(v.fineLip)||v.fineLip.length!==2||v.fineLip[0]!==itisFineLip[0]||v.fineLip[1]!==itisFineLip[1])
    throw Error('Missing matching private Itäkeskus formation view witness')
  return true as const
}

export function readReleasedFormation(v:unknown,trenchSectionSha256:string){
  if(!record(v)||Object.keys(v).sort().join()!==
    'anchor,apronFallbackOnly,apronTop,fineLip,firstCoveredPanel,high,low,mode,trenchSectionSha256'||
     v.anchor!=='west-itis-reviewed'||v.mode!=='renderer-only'||v.trenchSectionSha256!==trenchSectionSha256||
     v.low!==lower||v.high!==upper||v.apronTop!==apronTop||v.apronFallbackOnly!==true||v.firstCoveredPanel!==24||
     !Array.isArray(v.fineLip)||v.fineLip.length!==2||v.fineLip[0]!==itisFineLip[0]||v.fineLip[1]!==itisFineLip[1])
    throw Error('Wrong released Itäkeskus formation')
  return true as const
}

/** Discard only terrain fragments inside the existing replacement bed.
 * No collision, terrain vertices, other scenery or road levels change. */
export function itisFormationMask(quads:readonly Quad[],apron:readonly Quad[],fineLip:Quad){
  const prepared=[...quads.map(poly=>({poly,top:upper,provisional:false})),{poly:fineLip,top:apronTop,provisional:false},
    ...apron.map(poly=>({poly,top:apronTop,provisional:true}))].map(({poly,top,provisional})=>{
    const [a,b,c]=poly,sign=Math.sign(cross(b[0]-a[0],b[2]-a[2],c[0]-b[0],c[2]-b[2]))
    if(!sign||!poly.every(p=>p.every(Number.isFinite)))throw Error('Invalid covered Itäkeskus visual cut')
    const edges=poly.map((p,i)=>{
      const q=poly[(i+1)%poly.length],dx=q[0]-p[0],dz=q[2]-p[2],len=Math.hypot(dx,dz)
      return {x:p[0],z:p[2],u:-dz*sign/len,v:dx*sign/len}
    })
    if(!poly.every(p=>p[0]>7149&&p[0]<7227&&p[2]>-4452&&p[2]< -4383&&
       edges.every(e=>(p[0]-e.x)*e.u+(p[2]-e.z)*e.v>=-.00001)))
      throw Error('Visual cut escaped the occupied Itäkeskus formation')
    const xs=poly.map(p=>p[0]),zs=poly.map(p=>p[2])
    return {edges,top,provisional,x0:Math.min(...xs),x1:Math.max(...xs),z0:Math.min(...zs),z1:Math.max(...zs)}
  })
  const fmt=(v:number)=>v.toFixed(7)
  const overlap=(r:typeof prepared[number],x:number,z:number,size:number)=>
    r.x0<=x+size&&r.x1>=x&&r.z0<=z+size&&r.z1>=z
  const contains=(x:number,y:number,z:number,fallback=false)=>
    y>lower&&y<upper&&prepared.some(p=>(fallback||!p.provisional)&&y<p.top&&overlap(p,x,z,0)&&p.edges.every(e=>
      (x-e.x)*e.u+(z-e.z)*e.v>=0.0))
  function cut(x?:number,z?:number,size?:number){
    const rows=x===undefined||z===undefined||size===undefined?prepared:prepared.filter(r=>!r.provisional&&overlap(r,x,z,size))
    if(!rows.length)return ''
    const x0=Math.min(...rows.map(p=>p.x0)),x1=Math.max(...rows.map(p=>p.x1))
    const z0=Math.min(...rows.map(p=>p.z0)),z1=Math.max(...rows.map(p=>p.z1))
    return `
      if(worldPos.y>${lower} && worldPos.y<${upper}&&
         worldPos.x>=${fmt(x0-.011)}&&worldPos.x<=${fmt(x1+.011)}&&
         worldPos.z>=${fmt(z0-.011)}&&worldPos.z<=${fmt(z1+.011)}){
      ${rows.map(r=>`if(worldPos.y<${r.top}&&worldPos.x>=${fmt(r.x0-.011)}&&worldPos.x<=${fmt(r.x1+.011)}&&
      worldPos.z>=${fmt(r.z0-.011)}&&worldPos.z<=${fmt(r.z1+.011)}&&
      ${r.edges.map(e=>`dot(worldPos.xz-vec2(${fmt(e.x)},${fmt(e.z)}),vec2(${fmt(e.u)},${fmt(e.v)}))>=0.0`).join('&&')})discard;`).join('\n')}
      }
    `
  }
  return {contains,cut}
}
