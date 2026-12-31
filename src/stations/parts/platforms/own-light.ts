import {ClampToEdgeWrapping,Data3DTexture,LinearFilter,RGBAFormat} from 'three'
import {cameraPosition,cross,dFdx,dFdy,dot,float,length,modelWorldMatrixInverse,normalize,positionLocal,pow,sign,smoothstep,texture3D,vec2,vec3,vec4} from 'three/tsl'
import type {Node} from 'three/webgpu'
import type {Work} from '../../../core/works.js'
import {tones,windowSun} from '../../../render/rainlight/shaders.js'

/* A hall lit by its own lamps and windows, and by what its floor throws back. Nothing shines evenly from everywhere, so the floor is brightest
 * below the lamps, a ceiling above them stays dark, and a tunnel mouth is black. The light is worked out once and kept in a coarse block of air. */

type F=Node<'float'>
type V3=Node<'vec3'>
/** A lamp that shines down, in metres along the platform, over its floor and across it from its middle. */
export interface Lit {along:number;height:number;across:number;long:number;wide:number}
/** A pane that lets the day in. It looks at the middle of the platform. */
export interface Opening {along:number;height:number;across:number;area:number;color:readonly [number,number,number]}

/** Metres across and up that the block of air covers, and where it starts below the floor. */
const ACROSS=48,LOW=-1.7,TALL=8.4,NY=14,NZ=64
/** How much of its light the floor gives back, and the bed of the track. */
const STONE=.5,BALLAST=.12
/** Light that has been thrown about more than once, as a share of the light on the floor. It comes from everywhere. */
const ROUND=.17

/** The sky behind the panes: hardly anything by night, and more in the sun. */
export const sky=smoothstep(-.1,.3,(tones.sunDir as unknown as V3).y).mul(windowSun.min(1).mul(.4).add(.6)).add(.035)

/** A row of clear windows along both sides of a hall. */
export const sideWindows=(length:number,across:number,low:number,high:number)=>{
  const list:Opening[]=[],n=Math.ceil(length/4)
  for(let i=0;i<n;i++)for(const side of [-1,1])
    list.push({along:(i+.5)*length/n,height:(low+high)/2,across:side*across,area:length/n*(high-low)*.45,color:[.8,.92,1]})
  return list
}

export interface Block {map:Data3DTexture;day?:Data3DTexture;length:number}

const volume=(data:Uint8Array<ArrayBuffer>,nx:number)=>{
  const map=new Data3DTexture(data,nx,NY,NZ)
  map.format=RGBAFormat
  map.minFilter=map.magFilter=LinearFilter
  map.wrapS=map.wrapT=map.wrapR=ClampToEdgeWrapping
  map.needsUpdate=true
  return map
}

export function* gatherLight(lamps:readonly Lit[],length:number,half:number,openings:readonly Opening[]=[]):Work<Block>{
  const nx=Math.ceil(length/1.25),count=nx*NY*NZ,sum=new Float32Array(count),way=new Float32Array(count*3)
  const x=(i:number)=>(i+.5)/nx*length,y=(j:number)=>LOW+(j+.5)/NY*TALL,z=(k:number)=>((k+.5)/NZ-.5)*ACROSS
  let done=0
  /** Add a small face at a place that shines down or up. */
  function* shine(a:number,h:number,c:number,power:number,down:boolean,reach:number){
    const i0=Math.max(0,Math.floor((a-reach)/length*nx)),i1=Math.min(nx,Math.ceil((a+reach)/length*nx))
    const k0=Math.max(0,Math.floor(((c-reach)/ACROSS+.5)*NZ)),k1=Math.min(NZ,Math.ceil(((c+reach)/ACROSS+.5)*NZ))
    for(let k=k0;k<k1;k++)for(let j=0;j<NY;j++){
      const v=h-y(j),up=down?v:-v
      if(up<=.02)continue
      const w=c-z(k)
      for(let i=i0;i<i1;i++){
        const u=a-x(i),far=u*u+v*v+w*w
        if(far>reach*reach)continue
        const r=Math.sqrt(far),fade=1-far/(reach*reach),light=power*(up/r)/(far+.35)*fade,n=i+nx*(j+NY*k)
        sum[n]+=light
        way[n*3]+=light*u/r;way[n*3+1]+=light*v/r;way[n*3+2]+=light*w/r
      }
    }
    done+=(i1-i0)*(k1-k0)*NY
    if(done>60000){done=0;yield}
  }
  for(const l of lamps){
    const parts=Math.max(1,Math.round(l.long/1.4)),power=l.long*l.wide/parts
    for(let p=0;p<parts;p++)yield* shine(l.along+((p+.5)/parts-.5)*l.long,l.height,l.across,power,true,15)
  }
  // What falls on the floor comes back from below. This alone reaches a ceiling above the lamps.
  const floor=Math.max(0,Math.round((0-LOW)/TALL*NY)),cell=2.5,patches:[number,number,number][]=[]
  const lit:number[]=[]
  for(let a=cell/2;a<length;a+=cell)for(let c=-half-3.75;c<half+3.8;c+=cell){
    const i=Math.min(nx-1,Math.floor(a/length*nx)),k=Math.floor((c/ACROSS+.5)*NZ),n=i+nx*(floor+NY*k)
    const light=Math.max(0,way[n*3+1])
    if(Math.abs(c)<half)lit.push(light)
    patches.push([a,c,light*(Math.abs(c)<half?STONE:BALLAST)/Math.PI*cell*cell])
  }
  for(const [a,c,power] of patches)if(power>.0005)yield* shine(a,0,c,power,false,9)
  lit.sort((a,b)=>a-b)
  // The brightest stretches of the floor set how much light the eye lets in.
  const bright=lit[Math.floor(lit.length*.88)]||1,rest=lit.reduce((a,b)=>a+b,0)/Math.max(1,lit.length)/bright
  const data=new Uint8Array(count*4)
  for(let n=0;n<count;n++){
    if(n%40000===39999)yield
    // A surface takes a quarter of what passes it from all sides.
    const s=sum[n]/bright+4*ROUND*rest,k=s*bright||1
    data[n*4]=255*Math.min(1,Math.sqrt(s/5))
    for(let c=0;c<3;c++)data[n*4+1+c]=128+127*Math.max(-1,Math.min(1,way[n*3+c]/k))
  }
  const block:Block={map:volume(data,nx),length}
  if(openings.length){
    const rgb=new Float32Array(count*3)
    for(const o of openings){
      const reach=20,side=Math.sign(o.across)
      const i0=Math.max(0,Math.floor((o.along-reach)/length*nx)),i1=Math.min(nx,Math.ceil((o.along+reach)/length*nx))
      for(let k=0;k<NZ;k++){
        const w=o.across-z(k),front=w*side
        if(front<.05)continue
        for(let j=0;j<NY;j++)for(let i=i0;i<i1;i++){
          const u=o.along-x(i),v=o.height-y(j),far=u*u+v*v+w*w
          if(far>reach*reach)continue
          const light=o.area*front/Math.sqrt(far)/(far+.6)*(1-far/(reach*reach)),n=(i+nx*(j+NY*k))*3
          for(let c=0;c<3;c++)rgb[n+c]+=light*o.color[c]
        }
      }
      yield
    }
    const day=new Uint8Array(count*4)
    for(let n=0;n<count;n++)for(let c=0;c<3;c++)day[n*4+c]=255*Math.min(1,Math.sqrt(rgb[n*3+c]/2))
    block.day=volume(day,nx)
  }
  return block
}

/** The light on a surface at `place`, which counts metres along the platform, over its floor and across it. `axis` is the direction of the
 * platform. `sky` is how bright the day is behind the panes, and `beyond` how far to the side they stand, or nothing if they stand on both. */
export function ownLight(block:Block,place:V3,axis:readonly number[],sky?:F,beyond=0){
  const eye=modelWorldMatrixInverse.mul(vec4(cameraPosition,1)).xyz.sub(positionLocal),raw=normalize(cross(dFdx(positionLocal),dFdy(positionLocal)))
  const face=raw.mul(sign(dot(raw,eye))),n=vec3(dot(face.xz,vec2(axis[0],axis[1])),face.y,dot(face.xz,vec2(-axis[1],axis[0]))).toVar()
  const from=place.add(n.mul(.35)),at=vec3(from.x.div(block.length),from.y.sub(LOW).div(TALL),from.z.div(ACROSS).add(.5)).toVar()
  const kept=(texture3D(block.map,at,float(0)) as unknown as Node<'vec4'>).toVar()
  const all=kept.r.mul(kept.r).mul(5),v=kept.gba.sub(128/255).mul(255/127).toVar(),ratio=length(v).clamp(.001,1).toVar()
  // One strong direction gives hard sides, many weak ones soft sides.
  const q=dot(n,v.div(ratio)).mul(.5).add(.5).max(0),p=ratio.mul(2).add(1),flat=ratio.oneMinus().div(ratio.add(1))
  const light=vec3(1,.972,.925).mul(all.mul(.25).mul(flat.add(flat.oneMinus().mul(p.add(1)).mul(pow(q,p)))))
  if(!block.day||!sky)return light
  const seen=(texture3D(block.day,at,float(0)) as unknown as Node<'vec4'>).rgb,towards=normalize(vec3(0,float(2.8).sub(from.y),float(beyond).sub(from.z)))
  // With windows on both sides a surface sees one row or the other.
  const facing=beyond?dot(n,towards).mul(.8).add(.2).max(.04):n.y.mul(.2).add(.55)
  return light.add(seen.mul(seen).mul(2).mul(facing).mul(sky))
}
