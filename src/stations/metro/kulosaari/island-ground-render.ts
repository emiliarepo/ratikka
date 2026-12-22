import {SIZE} from '../../../town/ground/spatial.js'
import type {Point,Station} from '../../parts/platforms/frame.js'
import {fitted} from './native-underpass.js'

// This former city grass sheet floats up to 13.5cm through the genuine
// Kulosaari island. The same terrain outside the paved island is valid.
const tileI=18,tileK=-12
const tileX=tileI*SIZE,tileZ=tileK*SIZE
const inset=.018,under=.004,above=.14
const f=(n:number)=>n.toFixed(8)

export function kulosaariPavedIslandTerrain(station:Station){
  const p=station.platform
  if(station.id!=='1000108'||p.length!==4||p.some(a=>a[1]!==fitted.deck||!a.every(Number.isFinite)))return
  const centre=p.reduce(([x,z],[a,,b])=>[x+a/4,z+b/4],[0,0])
  const planes=p.map(([x,,z],i)=>{
    const b=p[(i+1)%4],dx=b[0]-x,dz=b[2]-z,l=Math.hypot(dx,dz)
    const sign=Math.sign(-(centre[0]-x)*dz+(centre[1]-z)*dx)
    return {x,z,nx:-dz/l*sign,nz:dx/l*sign}
  })
  const interior=({x,z,nx,nz}:typeof planes[number],a:number,b:number)=>(a-x)*nx+(b-z)*nz
  if(planes.some(a=>interior(a,centre[0],centre[1])<=inset||
    p.some(b=>interior(a,b[0],b[2])<-.000001)||![a.nx,a.nz].every(Number.isFinite)))return
  const lower=fitted.deck-under,upper=fitted.deck+above
  const withinTile=(x:number,z:number)=>x>=tileX&&x<tileX+SIZE&&z>=tileZ&&z<tileZ+SIZE
  const polygon=planes.map(({x,z,nx,nz})=>
    'dot(worldPos.xz-vec2('+f(x)+','+f(z)+'),vec2('+f(nx)+','+f(nz)+'))>'+f(inset)).join('&&')
  const shader=`{
    if(worldPos.y>=${f(lower)}&&worldPos.y<=${f(upper)}&&
       worldPos.x>=${f(tileX)}&&worldPos.x<${f(tileX+SIZE)}&&
       worldPos.z>=${f(tileZ)}&&worldPos.z<${f(tileZ+SIZE)}&&
       ${polygon}){
      ivec2 kp=ivec2(floor((worldPos.xz-rcOrigin.xy)*rcOrigin.z))+ivec2(1);
      if(texelFetch(rcLand,kp,0).r==0.)discard;
    }
  }`
  return Object.freeze({
    fragment:(x:number,z:number,size:number)=>x===tileX&&z===tileZ&&size===SIZE?shader:'',
    // Exact near-mesh sample / CPU visibility control, never Ground contact.
    hidden:([x,y,z]:Point,land:number)=>land===0&&y>=lower&&y<=upper&&withinTile(x,z)&&
       planes.every(a=>interior(a,x,z)>inset),
  })
}
