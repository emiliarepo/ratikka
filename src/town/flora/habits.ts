import {BufferAttribute,BufferGeometry,Sphere,Uint32BufferAttribute,Vector3} from 'three'
import {growTree} from './nursery.js'
import type {Grown} from './grow-worker.js'
import {GRAIN,type Timber} from './timber.js'
export {evergreen,formsOf,habits} from './nursery.js'

/** Which row of the tables below a species takes: birch, lime, maple, oak, cherry and rowan, willow, pine, spruce. */
export const kindOf=(id:number)=>({0:0,12:0,7:2,14:2,8:3,15:3,9:4,11:4,10:5,2:6,3:7} as Record<number,number>)[id]??1
/** The tint of the bark and how deep its furrows are, and the colour of the twigs. */
export const BARK=[[1,.99,.95,1],[.38,.36,.34,1.2],[.6,.56,.51,.7],[.46,.44,.42,1.9],[.45,.36,.33,.6],[.56,.52,.44,1.6],[.62,.5,.42,1.5],[.6,.52,.45,1]] as const
/** The radius in metres from which the wood of a birch turns white, and where it is. */
export const WHITE_FROM=.045,WHITE_TO=.085
export const TWIG=[[.034,.019,.017],[.03,.024,.021],[.044,.035,.028],[.038,.031,.027],[.038,.023,.021],[.075,.056,.026],[.13,.066,.036],[.06,.042,.03]] as const

/** The colour of needles in the light. */
export const NEEDLE={2:[.07,.1,.046],3:[.04,.066,.03]} as const

/** The radius of a point of a grown tree, and the other parts of its grain. */
export const grainOf=({attributes:{grain}}:BufferGeometry)=>({radius:(i:number)=>grain.getX(i)*GRAIN[0],rank:(i:number)=>grain.getY(i),
  along:(i:number)=>grain.getZ(i)*GRAIN[2],around:(i:number)=>grain.getW(i)*GRAIN[3]})

const grown=new Map<string,BufferGeometry[]>(),nameOf=(id:number,form:number)=>id+':'+form
/** The copies of a tree share their points. */
function plant(id:number,form:number,{position,normal,grain,rings}:Timber){
  const shared={position:new BufferAttribute(position,4,true),normal:new BufferAttribute(normal,4,true),grain:new BufferAttribute(grain,4,true)}
  const made=rings.map(({index,twigs,wood})=>{
    const g=new BufferGeometry()
    Object.assign(g.userData,{twigs,wood})
    for(const [name,data] of Object.entries(shared))g.setAttribute(name,data)
    g.setIndex(new Uint32BufferAttribute(index,1))
    g.boundingSphere=new Sphere(new Vector3(0,.5,0),.8)
    return g
  })
  grown.set(nameOf(id,form),made)
  return made
}
/** A tree near, further, far, and as it throws its shadow. If no worker has grown it yet, that happens here and now. */
export const bareTree=(id:number,form=0)=>grown.get(nameOf(id,form))??plant(id,form,growTree(id,form))
export const isGrown=(id:number,form=0)=>grown.has(nameOf(id,form))
/** How many trees stand so far. */
export const grownTrees=()=>grown.size

/** Grow trees beside the picture, in this order, and tell of each. */
export function growAll(trees:readonly (readonly [id:number,form:number])[],tell:(id:number,form:number)=>void){
  const left=trees.filter(([id,form])=>!isGrown(id,form))
  for(const [id,form] of trees)if(isGrown(id,form))tell(id,form)
  if(!left.length)return
  const here=async()=>{
    for(const [id,form] of left){
      if(isGrown(id,form))continue
      bareTree(id,form)
      tell(id,form)
      await new Promise(done=>setTimeout(done))
    }
  }
  if(typeof Worker==='undefined')return void here()
  // Each takes the next tree when it is done with one, and leaves most of the processor to the rest of the loading.
  const workers=Array.from({length:Math.max(1,Math.min(3,left.length,Math.floor(navigator.hardwareConcurrency/3)||1))},()=>
    new Worker(new URL('./grow-worker.js',import.meta.url),{type:'module',name:'RC trees'}))
  let next=0,failed=false
  for(const worker of workers){
    const more=()=>{
      const tree=left[next++]
      if(tree)worker.postMessage([tree])
      else worker.terminate()
    }
    worker.onmessage=({data:{id,form,tree}}:MessageEvent<Grown>)=>{
      if(!isGrown(id,form))plant(id,form,tree)
      tell(id,form)
      more()
    }
    worker.onerror=event=>{
      event.preventDefault()
      for(const each of workers)each.terminate()
      if(failed)return
      failed=true
      console.warn('The trees grow here,',event.message)
      void here()
    }
    more()
  }
}
