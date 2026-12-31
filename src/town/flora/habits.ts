import {BufferAttribute,BufferGeometry,Sphere,Uint32BufferAttribute,Vector3} from 'three'
import {growTree,paintTree} from './nursery.js'
import {drawSheets,drawShrubs} from './foliage.js'
import type {Grown,Leafy,Order} from './grow-worker.js'
import {hangSheets,shrubMaps} from './leaf-maps.js'
import {initialLevel} from '../../render/levels.js'
import type {Portrait} from './portrait.js'
import type {Season} from './atlas.js'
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
function plant(id:number,form:number,{position,normal,grain,shade,rings}:Timber){
  const shared={position:new BufferAttribute(position,4,true),normal:new BufferAttribute(normal,4,true),grain:new BufferAttribute(grain,4,true),shade:new BufferAttribute(shade,4,true)}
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
export const bareTree=(id:number,form=0)=>grown.get(nameOf(id,form))??plant(id,form,growTree(id,form,initialLevel.deep))
export const isGrown=(id:number,form=0)=>grown.has(nameOf(id,form))
/** The numbers of a tree that stands already. */
function timberOf(id:number,form:number):Timber|undefined{
  const rings=grown.get(nameOf(id,form))
  if(!rings)return
  const {position,normal,grain,shade}=rings[0].attributes
  return {position:position.array as Timber['position'],normal:normal.array as Timber['normal'],grain:grain.array as Timber['grain'],shade:shade.array as Timber['shade'],
    rings:rings.map(({index,userData})=>({index:index?.array as Uint32Array<ArrayBuffer>,twigs:Number(userData.twigs),wood:Number(userData.wood)}))}
}
/** Whether the pictures of the leaves are there or on their way. */
let leafy=false
type Tell=(id:number,form:number,picture:Portrait)=>void

/** Grow trees beside the picture, in this order, and tell of each with the one for far away. Those that stand already only get that. */
export function growAll(trees:readonly (readonly [id:number,form:number])[],season:Season,tell:Tell){
  const left:Order[]=trees.map(([id,form])=>({id,form,season,deep:initialLevel.deep}))
  let next=0
  const here=async(from:number)=>{
    if(!leafy){
      leafy=true
      hangSheets(drawSheets())
      if(initialLevel.deep)hangSheets(drawShrubs(),shrubMaps())
    }
    for(const {id,form} of left.slice(from)){
      const known=timberOf(id,form),tree=known??growTree(id,form,initialLevel.deep)
      if(!known)plant(id,form,tree)
      tell(id,form,paintTree(tree,id,season))
      await new Promise(done=>setTimeout(done))
    }
  }
  if(typeof Worker==='undefined')return void here(0)
  // Each takes the next tree when it is done with one, and leaves most of the processor to the rest of the loading.
  const workers=Array.from({length:Math.max(1,Math.min(3,left.length,Math.floor(navigator.hardwareConcurrency/3)||1))},()=>
    new Worker(new URL('./grow-worker.js',import.meta.url),{type:'module',name:'RC trees'}))
  let failed=false
  for(const worker of workers){
    const more=()=>{
      const order=left[next++]
      if(order)worker.postMessage({...order,known:timberOf(order.id,order.form)} satisfies Order)
      else worker.terminate()
    }
    worker.onmessage=({data}:MessageEvent<Grown|Leafy>)=>{
      if('sheets' in data){
        hangSheets(data.sheets,data.of==='shrubs'?shrubMaps():undefined)
        if(data.of==='leaves'&&initialLevel.deep)return worker.postMessage('shrubs')
        return more()
      }
      const {id,form,tree,picture}=data
      if(tree&&!isGrown(id,form))plant(id,form,tree)
      tell(id,form,picture)
      more()
    }
    worker.onerror=event=>{
      event.preventDefault()
      for(const each of workers)each.terminate()
      if(failed)return
      failed=true
      leafy=false
      console.warn('The trees grow here,',event.message)
      void here(0)
    }
    // The leaves come first, or the first trees would stand bare.
    if(leafy)more()
    else{
      leafy=true
      worker.postMessage('leaves')
    }
  }
}
