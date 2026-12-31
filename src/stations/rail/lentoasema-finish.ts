import {initialLevel} from '../../render/levels.js'
import {BufferAttribute,Color,DataTexture,LinearFilter,LinearMipmapLinearFilter,RepeatWrapping,SRGBColorSpace,type Group,type Material,type Texture} from 'three'
import type {Node} from 'three/webgpu'
import {cameraPosition,dot,exp,float,fract,fwidth,materialEmissive,min,mix,normalize,positionWorld,sin,smoothstep,texture,uv,vec2,vec3} from 'three/tsl'
import type {Work} from '../../core/works.js'
import {drawnPicture} from '../../render/drawn.js'
import {dress,painted} from '../../render/dress.js'
import {Batch,paint,type Ink,type LinePose,type Point} from '../../render/mesh.js'
import {noise} from '../metro/finnoo/rock.js'

type F=Node<'float'>
type V3=Node<'vec3'>
type At=readonly [u:number,v:number]
export type Corners=readonly [Point,Point,Point,Point]

/** Faces with a picture. Places in it count in metres, or in shares of it when it is one by one. */
export class Sheets extends Batch {
  private readonly uv:number[]=[]
  constructor(private readonly wide=1,private readonly high=1){super()}
  /** Each corner may have its own light, or a colour of its own. */
  sheet(corners:Corners,at:readonly [At,At,At,At],ink:Ink=0xffffff,light?:readonly (number|readonly [number,number,number])[]){
    this.quad(...corners,ink)
    if(light)for(let k=0,j=this.c.length-12;k<12;k++){
      const own=light[Math.floor(k/3)]
      this.c[j+k]*=typeof own==='number'?own:own[k%3]
    }
    for(const [u,v] of at)this.uv.push(u/this.wide,v/this.high)
  }
  *hang(root:Group,material:Material,name:string):Work<void>{
    const mesh=yield* this.meshing(material,name)
    if(!mesh)return
    mesh.geometry.setAttribute('uv',new BufferAttribute(new Float32Array(this.uv),2))
    root.add(mesh)
  }
}

const tones=new Map<number,Color>()
/** A paint under this much of the light of the room. */
export function toned(colour:number,light:number){
  let c=tones.get(colour)
  if(!c)tones.set(colour,c=new Color(colour))
  return {r:c.r*light,g:c.g*light,b:c.b*light}
}

function repeating<M extends Texture>(map:M){
  map.wrapS=map.wrapT=RepeatWrapping
  map.generateMipmaps=true
  map.minFilter=LinearMipmapLinearFilter
  map.magFilter=LinearFilter
  map.anisotropy=8
  map.colorSpace=SRGBColorSpace
  map.needsUpdate=true
  return map
}
function dice(seed:number){
  return ()=>(seed=Math.imul(seed,1664525)+1013904223>>>0)/2**32
}

/** Metres that one repeat of the cast concrete covers: two boards by two, with the holes of the ties. */
export const CAST=[4.8,4.8] as const
export const castConcrete=()=>repeating(drawnPicture(512,512,c=>{
  const random=dice(23)
  c.fillStyle='#d9d8d3'
  c.fillRect(0,0,512,512)
  for(let i=0;i<260;i++){
    const x=random()*512,y=random()*512,r=20+random()*70,a=.004+random()*.01
    // Soft clouds of many thin rings, which go on over the edges of the picture.
    c.fillStyle=random()<.55?`rgba(70,72,72,${a})`:`rgba(255,255,252,${a})`
    for(const [u,v] of [[0,0],[512,0],[-512,0],[0,512],[0,-512]])for(let k=1;k<=5;k++){
      c.beginPath();c.arc(x+u,y+v,r*k/5,0,7);c.fill()
    }
  }
  // Water stains collect at the bottom of each shutter. A narrower
  // dark line follows the raised edge of the next pour.
  for(const seam of [256,512])for(let i=0;i<16;i++){
    c.fillStyle='rgba(75,69,57,.019)'
    c.fillRect(0,seam-i*3,512,i*3)
  }
  // Runs of water down the boards.
  for(let i=0;i<46;i++){
    c.fillStyle=`rgba(${random()<.5?'60,64,66':'250,250,246'},${.06+.09*random()})`
    c.fillRect(random()*512,random()*380,1+random()*5,60+random()*190)
  }
  for(const at of [0,256]){
    c.fillStyle='rgba(50,52,52,.5)'
    c.fillRect(at,0,2,512);c.fillRect(0,at,512,2)
    c.fillStyle='rgba(255,255,255,.35)'
    c.fillRect(at+2,0,1,512);c.fillRect(0,at+2,512,1)
  }
  for(let i=0;i<4;i++)for(let j=0;j<4;j++){
    const x=i*128+64,y=j*128+64
    c.fillStyle='rgba(235,235,230,.55)'
    c.beginPath();c.arc(x+.6,y+.9,4.6,0,7);c.fill()
    c.fillStyle='#3a3c3d'
    c.beginPath();c.arc(x,y,3.1,0,7);c.fill()
  }
}))

/** Panels of metal with rows of holes, a metre and a half wide. */
export const PIERCED=[1.5,1.5] as const
export const piercedMetal=()=>repeating(drawnPicture(512,512,c=>{
  c.fillStyle='#b9bcbd'
  c.fillRect(0,0,512,512)
  c.fillStyle='#2b2e30'
  for(let i=0;i<20;i++)for(let j=0;j<20;j++){
    c.beginPath();c.arc(i*25.6+12.8,j*25.6+12.8,6.1,0,7);c.fill()
  }
  c.fillStyle='#54585a'
  c.fillRect(0,0,3,512);c.fillRect(0,0,512,3)
}))

/** Fine stone chips in pale cement. */
export const chips=()=>repeating(drawnPicture(512,512,c=>{
  const random=dice(91),ink=['#8d877b','#f4f1e6','#6c6a66','#b9b09d','#fdfbf3','#a39a88']
  c.fillStyle='#d6d1c4'
  c.fillRect(0,0,512,512)
  for(let i=0;i<9000;i++){
    c.fillStyle=ink[Math.floor(random()*ink.length)]
    c.globalAlpha=.35+.5*random()
    const d=.8+random()*2.6
    c.fillRect(random()*512,random()*512,d,d*(.6+.7*random()))
  }
  c.globalAlpha=1
}))

/** Fine mineral grains under the soft white streak of a ceiling lamp. */
export const granite=()=>repeating(drawnPicture(256,256,c=>{
  const random=dice(53),pixels=c.createImageData(256,256)
  for(let i=0;i<pixels.data.length;i+=4){
    const value=42+random()*21+(random()<.045?random()*98:0)
    pixels.data.set([value,value+4,value+9,255],i)
  }
  c.putImageData(pixels,0,0)
  const lamp=c.createLinearGradient(0,0,256,32)
  lamp.addColorStop(0,'rgba(229,236,255,0)')
  lamp.addColorStop(.4,'rgba(229,236,255,.17)')
  lamp.addColorStop(.75,'rgba(229,236,255,0)')
  c.fillStyle=lamp
  c.fillRect(0,0,256,256)
}))

/** Along the hall and across it, from its first point. */
function hallPlace({x,z,tx,tz}:LinePose){
  const off=positionWorld.xz.sub(vec2(x,z)).toVar()
  return {along:dot(off,vec2(tx,tz)),across:dot(off,vec2(-tz,tx))}
}

/** Sprayed rock. The photographs show soft dark and pale waves that run along the wall. */
export function rockPaint(map:Texture,p:LinePose){
  const {along,across}=hallPlace(p),s=along.toVar(),up=positionWorld.y.sub(p.y)
  const side=smoothstep(-.1,.1,across).mul(7.3)
  const q=up.add(sin(s.mul(.31).add(side)).mul(.26)).add(sin(s.mul(.93).add(side).add(1.3)).mul(.11)).add(sin(s.mul(2.3).add(.7)).mul(.05)).toVar()
  const wave=(shift:number)=>sin(q.mul(3.7).add(sin(s.mul(.17)).mul(.6)).add(shift))
  const strength=sin(s.mul(.61).add(q)).mul(.3).add(.7)
  const waves=smoothstep(.35,.95,wave(0)).mul(.42).sub(smoothstep(.3,.95,wave(1.9)).mul(.46)).mul(strength).add(1)
  const broad=texture(map,uv().mul(.117)).r.mul(2.4).add(.45)
  return dress(paint({map}),{colorNode:painted.mul(waves).mul(broad)})
}

type Shard=readonly (readonly [s:number,r:number])[]
/** Metres after which the pattern of the floor begins again. */
const PATTERN=37.5
const blue:readonly Shard[]=[[[3,-7.4],[7.6,-7.4],[16,7.4],[14.6,7.4]],[[29.6,7.4],[34.2,7.4],[21.6,-7.4],[20.6,-7.4]]]
const dark:readonly Shard[]=[[[8.4,-7.4],[20,-7.4],[15.8,4.6]],[[17,7.4],[28.8,7.4],[24.6,-1.6]]]
/** How far inside a convex shape a place is, in metres. */
function inside(shape:Shard,s:F,r:F){
  const turn=Math.sign(shape.reduce((sum,[a,b],i)=>{const [c,d]=shape[(i+1)%shape.length];return sum+a*d-c*b},0))
  return shape.map(([a,b],i)=>{
    const [c,d]=shape[(i+1)%shape.length],l=turn*Math.hypot(c-a,d-b)
    return s.sub(a).mul(-(d-b)/l).add(r.sub(b).mul((c-a)/l)) as F
  }).reduce((a,b)=>min(a,b) as F)
}

/** Polished terrazzo with blue and dark shards. It mirrors the white ceiling and the row of lamps under it,
 * which hang `step` metres apart from `first` to `last` along the hall. */
export function terrazzoPaint(p:LinePose,lamps:{first:number,last:number,step:number},ceiling:readonly [from:number,to:number]){
  const map=chips(),{along,across}=hallPlace(p),s=along.toVar(),r=across.toVar()
  const q=fract(s.div(PATTERN)).mul(PATTERN).toVar(),soft=fwidth(r).add(fwidth(s)).add(.004).toVar()
  const cover=(shapes:readonly Shard[])=>shapes.map(shape=>smoothstep(soft.negate(),soft,inside(shape,q,r)) as F).reduce((a,b)=>a.add(b) as F)
  // Dull stone and a strong polish: the light lies in pools under the lamps.
  let stone:V3=painted.mul(.56)
  stone=mix(stone,stone.mul(vec3(.42,.42,.43)),cover(dark))
  stone=mix(stone,stone.mul(vec3(.27,.37,.72)),cover(blue))
  // Thin metal strips between the fields.
  const line=(d:F,w=.007)=>smoothstep(soft.add(w),w*.4,d.abs()).mul(float(w*2).div(soft.add(w*2)).min(1))
  const strips=line(fract(s.div(6.25)).sub(.5).mul(6.25)).add(line(r.abs().sub(3.05))).min(1)
  stone=stone.mul(strips.mul(-.45).add(1))
  // Where the mirrored line of sight meets the height of the lamps and of the ceiling.
  const ray=normalize(positionWorld.sub(cameraPosition)).toVar(),rise=ray.y.abs().clamp(.02,1).toVar()
  const go=vec2(dot(ray.xz,vec2(p.tx,p.tz)),dot(ray.xz,vec2(-p.tz,p.tx))).div(rise).toVar()
  const seen=(h:number)=>vec2(s,r).add(go.mul(h))
  const a=seen(5.3).toVar(),b=seen(7.7).toVar(),blur=go.length().mul(.1).add(.3).toVar()
  const near=fract(a.x.sub(lamps.first).div(lamps.step).add(.5)).sub(.5).mul(lamps.step).abs()
  const row=smoothstep(lamps.first-3,lamps.first,a.x).mul(smoothstep(lamps.last+3,lamps.last,a.x))
  const box=smoothstep(blur.add(2.3),float(2.1).sub(blur).max(0),near).mul(exp(a.y.div(blur.add(.35)).pow2().negate())).mul(row)
  const white=smoothstep(6.6,4,b.y.abs()).mul(smoothstep(ceiling[0]-2,ceiling[0]+2,b.x)).mul(smoothstep(ceiling[1]+2,ceiling[1]-2,b.x))
  const facing=float(1).sub(rise),polish=facing.pow(4).mul(.72).add(.055)
  const mirror=vec3(1,.985,.95).mul(white.mul(.2)).add(vec3(.95,.97,1).mul(box.mul(2.3))).mul(polish)
  return dress(paint({map}),{colorNode:stone,emissiveNode:(materialEmissive as unknown as V3).add(mirror)})
}

/** Metres that one repeat of the wall art covers. */
export const DRAPE=[34,9.4] as const
/** The colours of the folds, from one end of the wall to the other and back. */
const folds=[0xc89a80,0xd8c6b4,0x9c6a62,0xc2beb8,0x8c9a8e,0x62666c,0xcfcbc4,0xb58372].map(c=>[c>>16,c>>8&255,c&255] as const)
/** Folded cloth in soft lines, after the mood of the art on the walls of the real station. The folds are our own. */
export function* drapery():Work<DataTexture>{
  const half=initialLevel.compact,w=half?512:1024,h=half?256:512,cloth=new Float32Array(w*h),hue=new Float32Array(w*h)
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    if(!x&&y%6===0)yield
    const u=x/w*16,v=y/h*6
    // Cloth hangs in long folds that turn around a few knots.
    const a=noise(u*.5,v*.5+3,8)*2.6,b=noise(u*.5+40,v*.5+9,8)*2.6
    const f=noise(u+a*1.9,v*.55+b*1.7,16),g=noise(u*2+b*2.2+7,v+a*1.5,32)
    cloth[y*w+x]=1.6*(1-Math.abs(2*f-1))**1.5+.8*(1-Math.abs(2*g-1))**1.7
    hue[y*w+x]=x/w*folds.length+1.9*(a+b)/2.6-1.9+.8*g
  }
  const pixels=new Uint8Array(w*h*4)
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    if(!x&&y%6===0)yield
    const i=y*w+x,c=cloth[i],dx=cloth[y*w+(x+1)%w]-c,dy=cloth[Math.min(h-1,y+1)*w+x]-c
    const light=Math.max(.22,Math.min(1.25,.78+(half?7:14)*(dy*.8-dx*.6)))
    // Broad soft lines follow the folds. Finer ones would crawl when the camera moves.
    const cut=.93+.07*Math.sin(c*26)
    const at=((hue[i]%folds.length)+folds.length)%folds.length,k=Math.floor(at),t=Math.min(1,Math.max(0,(at-k-.38)*4.2))
    const from=folds[k],to=folds[(k+1)%folds.length]
    for(let n=0;n<3;n++)pixels[4*i+n]=Math.min(255,(from[n]+(to[n]-from[n])*t)*light*cut)
    pixels[4*i+3]=255
  }
  return repeating(new DataTexture(pixels,w,h))
}
