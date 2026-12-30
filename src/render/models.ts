import {BufferAttribute,BufferGeometry,Float32BufferAttribute,Uint8BufferAttribute,type Object3D} from 'three'
import {works,type Steps} from '../core/works.js'
import {initialLevel} from './levels.js'

/** One level of detail of a part. All lists but the last have an entry, or three of them, for each point. */
export interface Shape {
  position:Float32Array
  normal:Float32Array
  /** 255 where nothing near keeps the light of the sky away. */
  open:Uint8Array
  /** 255 on edges that hands and brushes rub bare. */
  wear:Uint8Array
  /** Which of the `materials` of the model. */
  material:Uint8Array
  index:Uint16Array
}
/** What scripts/models/NAME.py made. The names of its materials say what the game paints them with. */
export interface Model {materials:readonly string[];parts:ReadonlyMap<string,readonly Shape[]>}

interface Header {format:number;points:number;corners:number;materials:string[]
  parts:{name:string;at:[number,number,number];size:[number,number,number];levels:[firstPoint:number,points:number,firstCorner:number,corners:number][]}[]}
const MAGIC=0x314d4352,FORMAT=1

/** Unpack a file of web/models. It pauses between levels, because a tram has a hundred thousand points. */
export function* readModel(file:ArrayBuffer):Steps<Model>{
  const head=new DataView(file)
  if(file.byteLength<8||head.getUint32(0,true)!==MAGIC)throw Error('Not a model')
  const long=head.getUint32(4,true),{format,points,corners,materials,parts}=JSON.parse(new TextDecoder().decode(new Uint8Array(file,8,long))) as Header
  if(format!==FORMAT)throw Error('A model of format '+format)
  let from=8+long
  if(file.byteLength!==from+13*points+2*corners)throw Error('A model was cut short')
  const list=<T>(Kind:{new(file:ArrayBuffer,from:number,count:number):T;BYTES_PER_ELEMENT:number},count:number)=>{
    const out=new Kind(file,from,count)
    from+=count*Kind.BYTES_PER_ELEMENT
    return out
  }
  const places=[0,1,2].map(()=>list(Uint16Array,points)),ways=[0,1].map(()=>list(Int16Array,points)),steps=list(Uint16Array,corners)
  const open=list(Uint8Array,points),wear=list(Uint8Array,points),kinds=list(Uint8Array,points),made=new Map<string,Shape[]>()
  for(const {name,at,size,levels} of parts){
    const shapes:Shape[]=[]
    made.set(name,shapes)
    for(const [first,count,corner,length] of levels){
      const position=new Float32Array(3*count),normal=new Float32Array(3*count),index=new Uint16Array(length)
      for(let i=0,o=0;i<count;i++,o+=3){
        for(let axis=0;axis<3;axis++)position[o+axis]=at[axis]+places[axis][first+i]*size[axis]/65535
        // Unfold the square into an octahedron, and its corners into the far half.
        let x=ways[0][first+i]/32767,y=ways[1][first+i]/32767
        const z=1-Math.abs(x)-Math.abs(y)
        if(z<0)[x,y]=[(1-Math.abs(y))*(x<0?-1:1),(1-Math.abs(x))*(y<0?-1:1)]
        const far=Math.hypot(x,y,z)
        normal[o]=x/far
        normal[o+1]=y/far
        normal[o+2]=z/far
      }
      for(let i=0,last=0;i<length;i++)index[i]=last=last+steps[corner+i]&65535
      shapes.push({position,normal,index,open:open.slice(first,first+count),wear:wear.slice(first,first+count),material:kinds.slice(first,first+count)})
      yield
    }
  }
  return {materials,parts:made}
}

/** A shape for a material of its own. Its attribute `baked` holds how open a point is, its wear and the number of its material. */
export function geometryOf({position,normal,open,wear,material,index}:Shape){
  const baked=new Uint8Array(4*open.length)
  for(let i=0;i<open.length;i++)baked.set([open[i],wear[i],material[i],0],4*i)
  return new BufferGeometry().setAttribute('position',new Float32BufferAttribute(position,3)).setAttribute('normal',new Float32BufferAttribute(normal,3))
    .setAttribute('baked',new Uint8BufferAttribute(baked,4,true)).setIndex(new BufferAttribute(index,1))
}

/** Which steps draw models: only the finest, or High as well for those that cost little. */
export type Least='high'|'ultra'
export const modelled=(least:Least='ultra')=>initialLevel.models>=(least==='high'?1:2)

const files=new Map<string,Promise<ArrayBuffer>>(),models=new Map<string,Promise<Model|undefined>>(),there=new Map<string,Model>()
let near=()=>{},begin=()=>{}
const nearing=new Promise<void>(done=>{near=done}),begun=new Promise<void>(done=>{begin=done})
let riding=false,coming=0
/** A ride is being made ready behind its cover. What comes `first` uses that time, or the player would see it change. */
export function rideNears(){near()}
/** A ride is on the screen, so models no longer hold up its start. */
export function rideBegun(){
  riding=true
  near()
  begin()
}
/** Whether models that the ride asked for are still on their way. */
export const modelsComing=()=>riding&&coming>0

async function fetched(name:string,first:boolean){
  const answer=await fetch(new URL(`../models/${name}.bin`,import.meta.url),{priority:first?'high':'auto'})
  if(!answer.ok||!answer.body)throw Error(`No model ${name} (${answer.status})`)
  return new Response(answer.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
}
/** Run steps behind the cover, where no frame waits for them. */
async function behindCover<T>(steps:Steps<T>){
  for(let end=performance.now()+12;;){
    const step=steps.next()
    if(step.done)return step.value
    if(step.value!=='wait'&&performance.now()<end)continue
    await new Promise(resolve=>setTimeout(resolve,0))
    end=performance.now()+12
  }
}
/** Run steps in the frames of the ride, among everything else that is built there. What comes `first` goes before the other models. */
const during=<T>(steps:()=>Steps<T>,first=false)=>first&&!riding?behindCover(steps()):new Promise<T>((done,fail)=>{
  works.add(function*(){
    try{done(yield* steps())}catch(error){fail(error instanceof Error?error:Error(String(error)))}
  },first?10:20)
})

/** Give the graphics card what it needs to draw this, between the frames of the ride. Until then it draws nothing of it.
 * Before the ride the cover stays until all is drawn, so there is nothing to do. */
export async function readied(made:Object3D,first=false){
  if(!riding)return
  coming++
  try{await during(function*(){if(works.prepare)yield* works.prepare(made)},first)}finally{coming--}
}

/** A model, or nothing on the steps that do without it and when it cannot be had. The shape in the code then stays. */
export function model(name:string,least?:Least,first=false):Promise<Model|undefined>{
  if(!modelled(least))return Promise.resolve(undefined)
  let own=models.get(name)
  if(!own){
    coming++
    own=(first?nearing:begun).then(()=>{
      const file=files.get(name)??fetched(name,first)
      files.set(name,file)
      return file
    }).then(file=>during(()=>readModel(file),first)).then(made=>{
      files.delete(name)
      there.set(name,made)
      return made
    }).catch((error:unknown)=>{
      console.warn('The shape in the code stays instead of the model '+name,error)
      return undefined
    }).finally(()=>{coming--})
    models.set(name,own)
  }
  return own
}
/** A model that is here already, for what is built later in the ride. */
export const modelNow=(name:string)=>there.get(name)

/** Build something from a model as soon as it is here, step by step in the frames of the ride, and tell `show` when its shaders and lists
 * are on the graphics card, so that no picture waits for them. Until then it hangs unseen in `parent`. Nothing happens if the model is missing,
 * or if `make` gives nothing. Gives a function that lets go of it. */
export function bring<T extends Object3D>(parent:Object3D,name:string,make:(model:Model)=>Steps<T|undefined>,show:(made:T)=>void,least?:Least){
  let left=false
  coming++
  void model(name,least).then(async found=>{
    if(!found||left)return
    const made=await during(()=>make(found))
    if(!made||left)return
    made.visible=false
    parent.add(made)
    await readied(made)
    if(left)return
    made.visible=true
    show(made)
  }).catch((error:unknown)=>console.warn('The shape in the code stays instead of the model '+name,error)).finally(()=>{coming--})
  return ()=>{left=true}
}
/** Put what `make` builds from a model in the place of `now`, between two pictures. Nothing changes if the model is missing, or if `make`
 * gives nothing. Gives a function that lets go of it. */
export function replace(now:Object3D,name:string,make:(model:Model)=>Object3D|undefined,least?:Least){
  const here=there.get(name),made=here&&make(here)
  if(here){
    if(made&&now.parent){
      now.parent.add(made)
      now.visible=false
    }
    return ()=>{}
  }
  const {parent}=now
  return parent?bring(parent,name,function*(model){return make(model)},()=>{now.visible=false},least):()=>{}
}
