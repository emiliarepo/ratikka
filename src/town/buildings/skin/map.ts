import {DataArrayTexture,LinearFilter,LinearMipmapLinearFilter} from 'three'
import type {Node,TextureNode} from 'three/webgpu'
import {If,abs,dFdx,dFdy,dot,float,int,texture,vec2,vec3} from 'three/tsl'
import {four,number} from '../../../render/gpu/nodes.js'
import {complete} from '../../../core/works.js'
import type {Building,Tile} from '../../ground/spatial.js'
import type {Unit} from '../residential/units.js'
import {STEEP,skinOf,type Skin} from './coat.js'
import {weathering} from './front.js'
import {frontsOf,type Placed} from './house.js'

type V2=Node<'vec2'>
type V3=Node<'vec3'>
type V4=Node<'vec4'>
type F=Node<'float'>

const sheet=(pixels:Uint8Array<ArrayBuffer>,wide:number,high:number)=>
  Object.assign(new DataArrayTexture(pixels,wide,high,2),{magFilter:LinearFilter,minFilter:LinearMipmapLinearFilter,generateMipmaps:true,anisotropy:8,needsUpdate:true})
/** The one skin there is so far: colour and roughness in its first layer, and lean, dirt and the ways of the water in its second. */
export const skinMap=texture(sheet(new Uint8Array(8).fill(128),1,1)) as TextureNode
/** Where the front starts and which way it runs, its foot, width and height, and the number of its house. */
const line=four(0,0,1,0),span=four(0,1,1,-1),/** 0 without a skin, else 1. */shown=number(0)
/** Give this to `steady` with the material that reads the skin. */
export const skinEdition=number(0)

export interface Coat {on:Node<'bool'>;paint:V3;rough:F;lean:V2;dirt:F;path:F;/** Left at 0 for the wall to tell where it is of cut stone. */stone:F}
/** The skin of the wall at `surface`, for the walls that have one. Call it outside of any branch. */
export function skinAt(surface:V3,n:V3,mark:F):Coat{
  const from=surface.xz.sub(line.xy).toVar(),at=vec2(dot(from,line.zw).div(span.y),float(1).sub(surface.y.sub(span.x).div(span.z))).toVar(),x=dFdx(at).toVar(),y=dFdy(at).toVar()
  const across=vec2(line.w.negate(),line.z),off=abs(dot(from,across))
  const on=shown.greaterThan(0).and(abs(mark.sub(span.w)).lessThan(.5)).and(dot(n.xz,across).greaterThan(.8)).and(off.lessThan(4))
    .and(at.x.greaterThan(0)).and(at.x.lessThan(1)).and(at.y.greaterThan(0)).and(at.y.lessThan(1)).toVar()
  const paint=vec3(0).toVar(),rough=float(.85).toVar(),lean=vec2(0).toVar(),dirt=float(0).toVar(),path=float(0).toVar()
  const read=(layer:number)=>(skinMap as unknown as {sample(at:V2):{depth(layer:Node<'int'>):{grad(x:V2,y:V2):V4}}}).sample(at).depth(int(layer)).grad(x,y).toVar()
  If(on,()=>{
    const a=read(0),b=read(1)
    paint.assign(a.rgb.mul(a.rgb));rough.assign(a.w)
    // The wall counts to the right as one looks out of it, and the front as one looks at it.
    lean.assign(b.xy.sub(128/255).mul(2*STEEP).mul(vec2(-1,1)))
    dirt.assign(b.z);path.assign(b.w)
  })
  return {on,paint,rough,lean,dirt,path,stone:float(0).toVar()}
}

/** Works the skin out beside the game. Where nothing can run beside it, there is none. */
function work({front,around}:Placed,done:(skin?:Skin)=>void){
  if(typeof Worker==='undefined')return undefined
  const from=(name:string)=>JSON.stringify(new URL(name,import.meta.url).href)
  const script=URL.createObjectURL(new Blob([`import {weathering} from ${from('front.js')};import {skinOf} from ${from('coat.js')};
const all=steps=>{for(;;){const s=steps.next();if(s.done)return s.value}};onmessage=({data:{front,around}})=>{all(weathering(front,around));const skin=all(skinOf(front));postMessage(skin,[skin.pixels.buffer])}`],{type:'text/javascript'}))
  const worker=new Worker(script,{type:'module'}),end=()=>{worker.terminate();URL.revokeObjectURL(script)}
  worker.onmessage=({data}:MessageEvent<Skin>)=>{end();done(data)}
  worker.onerror=()=>{end();done()}
  worker.postMessage({front,around})
  return end
}
/** The same at once, for tests. */
export const skinned=({front,around}:Placed)=>{complete(weathering(front,around));return complete(skinOf(front))}

/** How near a house must be to get the skin, and how far its owner before another may. */
const NEAR=60,LEFT=140
const away=(b:Building,x:number,z:number)=>Math.min(...(b.rings[0]?.[0]??[]).map(([a,c])=>Math.hypot(a-x,c-z)))
/** Metres from a place to a front. One that shows it only its back comes after all others. */
export function seen({front,x,z,dx,dz}:Placed,px:number,pz:number){
  const u=(px-x)*dx+(pz-z)*dz,off=(px-x)*front.facing[0]+(pz-z)*front.facing[1]
  return Math.hypot(Math.max(-u,u-front.wide,0),off)+(off<0?1000:0)
}
/** Gives the house that stands nearest its skin. */
export function createSkins(fronts:unknown){
  let mine:{house:string;x:number;z:number}|undefined,wait=0,state:'none'|'working'|'here'='none'
  const none=new Set<string>()
  return {
    /** For checks: whether a skin is asked for, being worked out or on its wall. */
    get state(){return state},
    step(x:number,z:number,tiles:Iterable<{tile:Tile}>,units:Iterable<Unit>|undefined){
      const now=performance.now()
      if(state==='working'||now<wait||mine&&Math.hypot(mine.x-x,mine.z-z)<LEFT)return
      wait=now+1000
      const all=[...tiles],near=all.flatMap(({tile})=>tile.buildings.filter(b=>b.kind==='functional'&&!none.has(b.id)).map(b=>({b,tile,far:away(b,x,z)}))).filter(({far})=>far<NEAR).sort((a,b)=>a.far-b.far)[0]
      if(!near)return
      const placed=frontsOf(near.tile,near.b,fronts,all.flatMap(({tile})=>tile.buildings),[...units??[]]).map(p=>({p,far:seen(p,x,z)})).sort((a,b)=>a.far-b.far)[0]?.p
      if(!placed){none.add(near.b.id);return}
      const {front,dx,dz,foot,mark}=placed
      state='working'
      if(!work(placed,skin=>{
        if(!skin){none.add(near.b.id);mine=undefined;state='none';return}
        skinMap.value.dispose()
        skinMap.value=sheet(skin.pixels,skin.across,skin.down)
        line.value.set(placed.x,placed.z,dx,dz)
        // The last texels of a row and a column may be cut off.
        span.value.set(foot+front.tall-skin.down*front.texel,skin.across*front.texel,skin.down*front.texel,mark)
        shown.value=1
        skinEdition.value++
        state='here'
      }))state='none'
      else mine={house:near.b.id,x:placed.x+dx*front.wide/2,z:placed.z+dz*front.wide/2}
    },
  }
}
export type Skins=ReturnType<typeof createSkins>
