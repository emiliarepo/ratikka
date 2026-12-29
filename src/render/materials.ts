import {rutCentre,rutSpan,wheelMarks} from './ruts.js'
import {CompressedArrayTexture,DataArrayTexture,LinearFilter,LinearMipmapLinearFilter,NoColorSpace,RepeatWrapping,SRGBColorSpace,type Texture} from 'three'
import type {Node,TextureNode} from 'three/webgpu'
import {cameraPosition,float,max,mix,smoothstep,texture,vec2,vec4} from 'three/tsl'
import {number} from './gpu/nodes.js'
import {grit} from './grit.js'
import {initialLevel} from './levels.js'

type F=Node<'float'>
type V2=Node<'vec2'>
type V4=Node<'vec4'>

/** The layers, as scripts/materials.py packs them, and the metres along a side that each one shows. */
export const SETT=0,SLAB=1,ASPHALT=2,PLASTER=3,BRICK=4,ZINC=5
export const METRES=[1.5,1.8,.80,4,1.9,2] as const
/** Linear brightness of every layer on average. */
export const MEAN=.3

// Three wants the kind of a texture before the real one is here. A layer of its own is needed, or the shader would see a plain picture.
function blank(srgb:boolean){
  const map=new DataArrayTexture(new Uint8Array(METRES.length*4).fill(128),1,1,METRES.length)
  return dressed(map,srgb)
}
function dressed<M extends Texture>(map:M,srgb:boolean){
  Object.assign(map,{colorSpace:srgb?SRGBColorSpace:NoColorSpace,wrapS:RepeatWrapping,wrapT:RepeatWrapping,magFilter:LinearFilter,
    minFilter:LinearMipmapLinearFilter,anisotropy:8,needsUpdate:true})
  return map
}
export const noise=texture(grit)
const empty={colour:blank(true),slope:blank(false)}
const colours=texture(empty.colour) as TextureNode,slopes=texture(empty.slope) as TextureNode
/** 1 while the scans are on the graphics card, else 0. */
export const scanned=number(0)
/** Which scans those are. Give it to `steady` with every material that reads them, because a change of the graphics setting swaps them. */
export const scanEdition=number(0)
/** Snow on the ground, for what lies on a street and has no sky of its own. */
export const lying=number(0)
export const surfaceWater=number(0)

type Layered={sample(at:V2):{depth(layer:F):{grad(x:V2,y:V2):V4}}}
const read=(map:TextureNode,layer:F,at:V2,x:V2,y:V2)=>(map as unknown as Layered).sample(at).depth(layer).grad(x,y)
/** Colour with height above the joints (roughness for zinc) in W. `x` and `y` say how far `at` moves in a pixel. Take them before any branch. */
export const scan=(layer:F,at:V2,x:V2,y:V2)=>vec4(read(colours,layer,at,x,y))
/** How a surface leans to the right and down the picture. */
export const scanSlope=(layer:F,at:V2,x:V2,y:V2)=>{
  const raw=read(slopes,layer,at,x,y)
  return vec2(raw.x,raw.w.oneMinus()).mul(2).sub(1)
}

/** The scans lie a little askew, so that no row runs along the edges of the tiles. */
export const askew=(p:V2)=>vec2(p.x.mul(.998).sub(p.y.mul(.055)),p.x.mul(.055).add(p.y.mul(.998)))
/** Wheel pressure and footfall at a place. */
export const rutAt=(p:V2)=>wheelMarks.sample(p.sub(rutCentre).div(rutSpan).add(.5)).level(float(0))
/** The same worn tyre paths show through dry tar, puddles and slush. */
export function tyrePaths(p:V2,x:V2,y:V2){
  const marks=rutAt(p)
  // Fade before the edge of the moving map, and before the tyres narrow to a pixel.
  const close=smoothstep(27,46,p.sub(cameraPosition.xz).length()).oneMinus().mul(smoothstep(.16,.55,max(x.length(),y.length())).oneMinus())
  return {mark:marks.r,tread:marks.g,lee:marks.b,close}
}
/** Nearly neutral in linear light. The sky and the lamps colour the snow. */
export const SNOW=[.835,.84,.85] as const

/** What a renderer can unpack. */
export interface Unpacks {isWebGPURenderer?:boolean;hasFeature(name:string):boolean;initTexture(map:Texture):void}
export type ScanSet='none'|'small'|'full'

type Bank=Exclude<ScanSet,'none'>
type Maps={colour:Texture;slope:Texture}
const release=({colour,slope}:Maps)=>{colour.dispose();slope.dispose()}

/** Publish a complete pair. A setting changed while unpacking must win over the worker's late reply. */
export function scanBanks(read:(set:Bank)=>Promise<Maps>,publish:(maps:Maps|undefined)=>void){
  let wanted:ScanSet='none',active:Maps|undefined
  const pending=new Map<Bank,Promise<void>>()
  return (set:ScanSet,note:(step:string)=>void)=>{
    if(set===wanted)return set==='none'?undefined:pending.get(set)
    wanted=set
    if(active){
      publish(undefined)
      release(active)
      active=undefined
    }
    if(set==='none')return
    if(pending.has(set))return pending.get(set)
    const loading=read(set).then(maps=>{
      if(wanted!==set)return release(maps)
      active=maps
      publish(maps)
      note('street scans ready')
    },(fault:unknown)=>{note('no street scans, '+String(fault).slice(0,120))}).finally(()=>pending.delete(set))
    pending.set(set,loading)
    return loading
  }
}

let edition=0
/** Hand a pair to every material. The shaders multiply by `scanned`, so a second pair must not count twice. */
export function showScans(maps:Maps|undefined){
  colours.value=maps?.colour??empty.colour
  slopes.value=maps?.slope??empty.slope
  scanned.value=maps?1:0
  // A parked material may have missed the intervening frame with no scans.
  scanEdition.value=maps?++edition:0
}

let selectScans:ReturnType<typeof scanBanks>|undefined
export function loadScans(display:Unpacks,note:(step:string)=>void,set:ScanSet){
  selectScans??=scanBanks(bank=>fetchScans(display,bank),showScans)
  return selectScans(set,note)
}
/** Fetch pictures of `web/materials` in a form that the graphics card keeps as it is. */
export async function fetchPacked(display:Unpacks,names:readonly string[],patience:number){
  const {KTX2Loader}=await import('three/addons/loaders/KTX2Loader.js')
  const loader=new KTX2Loader().setTranscoderPath(new URL('../vendor/basis/',import.meta.url).href).setWorkerLimit(1)
  let timer:ReturnType<typeof setTimeout>|undefined
  try{
    loader.detectSupport(display as unknown as Parameters<typeof loader.detectSupport>[0])
    const late=new Promise<never>((_,fail)=>{timer=setTimeout(()=>fail(Error('they took too long')),patience)})
    return await Promise.race([late,Promise.all(names.map(name=>loader.loadAsync(new URL(`../materials/${name}.ktx2`,import.meta.url).href)))])
  }finally{clearTimeout(timer);loader.dispose()}
}
async function fetchScans(display:Unpacks,set:Bank){
  const folder=set==='small'?'phone/':''
  const [colour,slope]=await fetchPacked(display,[folder+'colour',folder+'slope'],120_000)
  for(const map of [colour,slope])if(!(map instanceof CompressedArrayTexture)||map.image.depth!==METRES.length)throw Error('Not the scans of this version')
  for(const [map,srgb] of [[colour,true],[slope,false]] as const){
    // The blank one stays. It is one pixel per layer, and a frame on its way to the graphics card may still name it.
    dressed(map,srgb)
    if(set==='small'){
      // Keep uploads off the first frame and on different turns. Only switch on the detail after both arrive.
      map.anisotropy=2
      await new Promise(requestAnimationFrame)
      display.initTexture(map)
    }
  }
  return {colour,slope}
}

/** How high the stones of `setts` stand around `p`, from 0 in a joint to 1 on a crown, for the relief that the eye follows. `lod` is the size of the picture to read. */
export function settHeight(p:V2,lod:F){
  const at=p.div(METRES[SETT]).toVar(),other=at.add(vec2(.37,.5)).toVar()
  const read=(uv:V2,layer:number,size:F)=>(colours as unknown as {sample(at:V2):{depth(layer:F):{level(size:F):V4}}}).sample(uv).depth(float(layer)).level(size).w
  // The slow pattern that picks a piece hardly changes along the way.
  const large=read(p.div(9.7),PLASTER,float(2)).mul(.55).add(read(p.div(4.3),PLASTER,float(2)).mul(.45)).toVar()
  return (shift:V2)=>{
    const way=shift.div(METRES[SETT]).toVar(),one=read(at.add(way),SETT,lod).toVar(),two=read(other.add(way),SETT,lod).toVar()
    return mix(one,two,smoothstep(.5,.6,large.add(two.sub(one).mul(.2))))
  }
}
/** The stones of a street at `p`, in metres. Two shifted pieces of the scan meet along the stones that stand higher, so that no stone comes back every few metres. */
export function setts(p:V2,x:V2,y:V2){
  const size=METRES[SETT],layer=float(SETT),at=p.div(size).toVar(),ux=x.div(size).toVar(),uy=y.div(size).toVar(),other=at.add(vec2(.37,.5)).toVar()
  const large=(metres:number)=>scan(float(PLASTER),p.div(metres),x.div(metres),y.div(metres)).w
  const one=scan(layer,at,ux,uy).toVar(),two=scan(layer,other,ux,uy).toVar()
  const share=smoothstep(.5,.6,large(9.7).mul(.55).add(large(4.3).mul(.45)).add(two.w.sub(one.w).mul(.2))).toVar()
  return {seen:mix(one,two,share).toVar(),slope:mix(scanSlope(layer,at,ux,uy),scanSlope(layer,other,ux,uy),share).toVar()}
}
