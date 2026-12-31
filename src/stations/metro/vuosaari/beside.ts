import {Color,Mesh,MeshBasicMaterial,type Group} from 'three'
import {Fn,float,fract,max,positionWorld,smoothstep,vec2,vec3} from 'three/tsl'
import type {Node} from 'three/webgpu'
import type {Work} from '../../../core/works.js'
import {dress,ink} from '../../../render/dress.js'
import {grain} from '../../../render/gpu/grain.js'
import {tones,windowSun} from '../../../render/rainlight/shaders.js'
import {Batch,type Point} from '../../parts/platforms/frame.js'
import {column} from '../../parts/platforms/slabs.js'
import type {Opening} from '../../parts/platforms/own-light.js'
import {tube} from './glass-roof.js'

/* What lies beyond the tracks: the slanted coloured windows of Puotila and the rock of Rastila. */

type V3=Node<'vec3'>
// The sky behind the panes: hardly anything by night, and more in the sun.
const day=smoothstep(-.1,.3,(tones.sunDir as unknown as V3).y)
export const sky=day.mul(windowSun.mul(.5).add(.75)).add(.035)

function dressed(batch:Batch,group:Group,colorNode:V3){
  if(batch.empty)return ()=>{}
  const free=batch.finish(group),mesh=group.children.at(-1)
  if(mesh instanceof Mesh&&mesh.material instanceof MeshBasicMaterial)dress(mesh.material,{colorNode})
  return free
}

const clear=0xa9cfe6
const colours=[clear,clear,0x4b87c9,0x2a57b0,clear,0x7a3aa0,0xb52a6d,0xd0342c,0xd96a1f,0xe0ae22,0xb9bd2b,0x3f9a4c,0x2b7f86,0x2a57b0,clear,clear]
const painted=Fn(()=>{
  const p=positionWorld,run=grain(vec2(p.x.add(p.z).mul(1.1),p.y.mul(3.1))),fine=grain(vec2(p.x.sub(p.z).mul(6),p.y.mul(9)))
  return ink.mul(run.mul(.75).add(fine.mul(.3)).add(.42)).mul(sky).mul(1.5)
})() as V3
const slope=Fn(()=>{
  const p=positionWorld,tile=fract(p.x.add(p.z).mul(1.4)).sub(.5).abs(),joint=smoothstep(.46,.49,tile)
  return ink.mul(grain(p.xz.mul(1.7)).mul(.35).add(.75)).mul(joint.mul(-.3).add(1)).mul(max(sky,float(.16)))
})() as V3

/** Daylight falls through panes of many colours that lean over a bank of stone behind the track. `a` to `b` is the length of the opening. */
export function* colouredWindows(group:Group,world:(p:Point)=>Point,solid:Batch,a:number,b:number,track:number,side:number,openings:Opening[]=[]):Work<()=>void>{
  const posts=new Batch(([u,h,w])=>world([u,h+.62,w])),panes=new Batch(world),bank=new Batch(world),bays=Math.round((b-a)/4.8),step=(b-a)/bays
  const near=side*track,foot=side*(track+3.5),top=side*(track+.9),z=(t:number)=>foot+(top-foot)*t,y=(t:number)=>1.35+2.9*t
  // A low wall of concrete carries the round columns, and pale paint covers what lies above the panes.
  solid.quad([a,-1.65,near],[b,-1.65,near],[b,.55,near],[a,.55,near],0x8f8b84,[.5,.5,.95,.95])
  solid.box((a+b)/2,.5,near+side*.14,b-a,.12,.36,0xb5b2ab)
  solid.quad([a,4.25,top],[b,4.25,top],[b,4.4,near],[a,4.4,near],0xe5e6e6,[.8,.8,1.05,1.05])
  for(const x of [a,b])for(const [i,at] of [0,.25,.5,.75].entries())
    solid.quad([x,.6,near],[x,.6,z(at)],[x,y(at+.25),z(at+.25)],[x,4.4,near],0xb8b7b3,[.6,.7,.8-i*.03,.8])
  for(let i=0;i<bays;i++){
    yield
    const l=a+i*step,r=l+step
    bank.quad([l,.6,near+side*.3],[r,.6,near+side*.3],[r,1.35,foot],[l,1.35,foot],0xb9cbe0,[.35,.35,1.1,1.1])
    const share=(i+.5)/bays
    for(let k=0;k<4;k++)for(let v=0;v<3;v++){
      const p=l+k*step/4,q=p+step/4,g=v/3,h=(v+1)/3,at=(share+k*.25/bays)*(colours.length-1)+((i*7+k*3+v*5)%3-1)*.8
      const color=colours[Math.max(0,Math.min(colours.length-1,Math.round(at)))]
      const {r:red,g:green,b:blue}=new Color(color)
      openings.push({along:(p+q)/2,height:(y(g)+y(h))/2,across:(z(g)+z(h))/2,area:(q-p)*1.3,color:[red,green,blue]})
      panes.quad([p,y(g),z(g)],[q,y(g),z(g)],[q,y(h),z(h)],[p,y(h),z(h)],color,[.75,.75,1.15,1.15])
    }
    for(let k=0;k<4;k++)tube(solid,[l+k*step/4,y(0),z(0)-side*.03],[l+k*step/4,y(1),z(1)-side*.03],k?.035:.06,k?0xd7dcdf:0xeeeeea)
    for(const v of [0,1/3,2/3,1])tube(solid,[l,y(v),z(v)-side*.03],[r,y(v),z(v)-side*.03],.03,0xd7dcdf,5)
    column(posts,l,near+side*.2,.16,3.74,0xe9e9e6)
  }
  const free=[dressed(panes,group,painted),dressed(bank,group,slope),posts.finish(group)]
  return ()=>{for(const f of free)f()}
}

/** Blasted rock along the track, dark and wet in its cracks. */
export function rockFace(solid:Batch,from:number,to:number,base:number,height:number,at:number,side:number){
  const wide=1.05,rows=6,columns=Math.ceil((to-from)/wide)
  const luck=(i:number,k:number)=>{const s=Math.sin(i*127.1+k*311.7)*43758.5453;return s-Math.floor(s)}
  const point=(i:number,k:number):Point=>{
    const edge=k===0||k===rows,x=from+(i+(edge?0:(luck(i,k)-.5)*.7))*wide
    return [Math.max(from,Math.min(to,x)),base+height*(k+(k&&k<rows?(luck(k,i)-.5)*.6:0))/rows+(k===rows?luck(i,9)*.8:0),side*(at+k*.12+luck(i+.5,k)*.75)]
  }
  for(let i=0;i<columns;i++)for(let k=0;k<rows;k++){
    const a=point(i,k),b=point(i+1,k),c=point(i+1,k+1),d=point(i,k+1),tone=.5+luck(i+3,k+7)*.75,color=[0x4b4745,0x57504a,0x3d3b3c,0x625a52][Math.floor(luck(i,k+20)*4)]
    // Two flat faces with an edge between them, turned a little differently towards the light.
    solid.quad(a,b,c,a,color,[tone,tone,tone,tone])
    solid.quad(a,c,d,a,color,[tone*.72,tone*.72,tone*.72,tone*.72])
  }
}
