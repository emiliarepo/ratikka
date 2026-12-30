import * as T from 'three'
import type {Node} from 'three/webgpu'
import {float,ivec2,max,select,vec2,vec3} from 'three/tsl'
import type {Display} from '../gpu/display.js'
import {number,triple} from '../gpu/nodes.js'
import {lightMap,pictureNode} from '../gpu/passes.js'
import {SEA} from '../weather.js'
import type {CasterCity,Casters} from './distance.js'
import {WAYS} from './glints.js'

type V2=Node<'vec2'>
type V4=Node<'vec4'>
/** Metres from the middle to the edge, texels along a side, and how far the maps see up and down from the eye. */
const HALF=384,SIZE=1024,TEXEL=2*HALF/SIZE,UP=160,DOWN=60
/** Metres to a square of the colours, squares along a side, and squares along a tile. */
const STEP=4,ACROSS=2*HALF/STEP,TILE=48
const NOTHING=-99
/** How many pictures a new map waits for shapes that lack their shader. */
const PATIENCE=120
const ROOF=[.2,.19,.185] as const
/** The sea is dark, but mirrors the sky. */
const POND=[.15,.18,.18] as const
const WATER=[.76,.8,.82] as const

/** The city around the eye as seen from above: how high its ground and houses are, how high the decks that one can pass
 * under are, and the colours of its ground and walls. */
export function createAbove(display:Display,city:CasterCity,casters:Casters,palette:readonly (readonly number[])[]){
  // One set is read while the other is drawn, a part in each picture.
  const sets=[0,1].map(()=>({solid:lightMap(display),deck:lightMap(display),paint:new Uint8Array(ACROSS*2*ACROSS*4)}))
  const maps=sets.flatMap(({solid,deck})=>[solid,deck])
  for(const map of maps){
    map.setSize(SIZE,SIZE)
    map.depthTexture.compareFunction=null
    map.depthTexture.minFilter=map.depthTexture.magFilter=T.NearestFilter
  }
  const eye=new T.OrthographicCamera(-HALF,HALF,HALF,-HALF,0,UP+DOWN),middle=triple(),decks=number(),reversed=!!display.reversedDepthBuffer
  eye.up.set(0,0,-1)
  // The ground on the left and the walls on the right. Square roots, for finer steps in the dark.
  const pictures=sets.map(({paint})=>new T.DataTexture(paint,ACROSS*2,ACROSS,T.RGBAFormat))
  const heights=[pictureNode(sets[0].solid.depthTexture),pictureNode(sets[0].deck.depthTexture)],tint=pictureNode(pictures[0])
  const next=new T.Vector3()
  /** How much wall faces each way, in squares of the colours. What is near counts most. */
  let facing=new Float32Array(WAYS)
  let shown=0,stage=-1,tries=0,bridged=0
  const read=(k:0|1,at:V2)=>{
    const q=at.sub(middle.xz).div(TEXEL).add(SIZE/2),d=(heights[k].load(ivec2(q.clamp(vec2(0),vec2(SIZE-1)))) as unknown as V4).r
    return middle.y.sub((reversed?float(1).sub(d):d).mul(UP+DOWN))
  }
  const colourAt=(at:V2,wall:Node<'bool'>,y:Node<'float'>)=>{
    const q=at.sub(middle.xz).div(STEP).add(ACROSS/2).clamp(vec2(0),vec2(ACROSS-1))
    const c=(tint.load(ivec2(q.add(vec2(select(wall,ACROSS,0),0)))) as unknown as V4).rgb.toVar()
    return select(y.lessThan(SEA+.02),vec3(...WATER),c.mul(c))
  }

  function put(paint:Uint8Array,x:number,z:number,r:number,g:number,b:number){
    const o=(z*ACROSS*2+x)*4
    paint[o]=Math.sqrt(r)*255;paint[o+1]=Math.sqrt(g)*255;paint[o+2]=Math.sqrt(b)*255;paint[o+3]=255
  }
  function colour(paint:Uint8Array){
    paint.fill(0)
    const ways=new Float32Array(WAYS)
    const west=Math.round((next.x-HALF)/STEP),north=Math.round((next.z-HALF)/STEP)
    for(const {tile,house} of city.active.values()){
      if(!tile)continue
      const x0=Math.round(tile.x/STEP)-west,z0=Math.round(tile.z/STEP)-north
      if(x0<=-TILE||z0<=-TILE||x0>=ACROSS||z0>=ACROSS)continue
      const {ground,dim,factor}=tile,{skyline,walls,planes}=house?.userData??{}
      for(let k=0;k<TILE;k++)for(let i=0;i<TILE;i++){
        const x=x0+i,z=z0+k
        if(x<0||z<0||x>=ACROSS||z>=ACROSS)continue
        const at=k*TILE+i,row=Math.min(Math.round((k+.5)*STEP*factor),(tile.height||dim)-1),id=ground[row*dim+Math.min(Math.round((i+.5)*STEP*factor),dim-1)]
        const [r,g,b]=skyline&&skyline[at]>NOTHING?ROOF:palette[id]??POND
        put(paint,x,z,r,g,b)
        if(walls?.[at*4+3])for(let c=0;c<4;c++)paint[(z*ACROSS*2+ACROSS+x)*4+c]=walls[at*4+c]
        if(planes?.[at*4+3]){
          const way=Math.round(Math.atan2(planes[at*4+1]-128,planes[at*4]-128)/(2*Math.PI)*WAYS+WAYS)%WAYS
          ways[way]+=1/(1+((x-ACROSS/2)**2+(z-ACROSS/2)**2)*(STEP/60)**2)
        }
      }
    }
    return ways
  }
  /** A ray may end a square beside the wall that it met. */
  function spread(paint:Uint8Array){
    const from=paint.slice()
    for(let z=0;z<ACROSS;z++)for(let x=0;x<ACROSS;x++){
      const o=(z*ACROSS*2+ACROSS+x)*4
      if(from[o+3])continue
      let r=0,g=0,b=0,n=0
      for(let k=Math.max(z-1,0);k<=Math.min(z+1,ACROSS-1);k++)for(let i=Math.max(x-1,0);i<=Math.min(x+1,ACROSS-1);i++){
        const q=(k*ACROSS*2+ACROSS+i)*4
        if(from[q+3]){r+=from[q];g+=from[q+1];b+=from[q+2];n++}
      }
      paint[o]=n?r/n:190;paint[o+1]=n?g/n:180;paint[o+2]=n?b/n:165
    }
  }
  /** Begin with new maps around a place. `step` draws them. */
  function start({x,y,z}:T.Vector3){
    // Whole texels and whole squares, so that nothing shifts when the maps are drawn again.
    next.set(Math.round(x/12)*12,Math.round(y)+UP,Math.round(z/12)*12)
    stage=tries=0
  }
  /** One part of the work, so that no picture has to wait for all of it. Says when the new maps are in use. */
  function step(){
    if(stage<0)return false
    const to=1-shown,{solid,deck,paint}=sets[to]
    if(stage<2){
      const map=stage?deck:solid
      eye.position.copy(next)
      eye.lookAt(next.x,0,next.z)
      eye.updateMatrixWorld()
      display.adopt(eye)
      const {terrain,bridges,landmarks}=city.layers,open=(o:T.Object3D)=>!!o.userData.open
      const marks=landmarks instanceof T.Object3D&&landmarks.visible?landmarks.children:[]
      if(!tries||casters.due(map)){
        if(stage)casters.draw(deck,eye,[bridges,...marks.filter(open)])
        else casters.draw(solid,eye,[city.layers.buildings,terrain,...marks.filter(o=>!open(o))],terrain instanceof T.Object3D?[terrain]:[])
      }
      if(stage)bridged=[bridges,...marks.filter(open)].some(o=>o?.visible)?1:0
      // Light through a missing roof would stay until the next maps. One lost shader must not keep them all away.
      if(!casters.complete(map)&&++tries<PATIENCE)return false
      tries=0
    }else if(stage===2)facing=colour(paint)
    else{
      spread(paint)
      pictures[to].needsUpdate=true
      heights[0].value=solid.depthTexture
      heights[1].value=deck.depthTexture
      tint.value=pictures[to]
      middle.value.copy(next)
      decks.value=bridged
      shown=to
      stage=-1
      return true
    }
    stage++
    return false
  }
  return {
    start,step,stop(){stage=-1},middle,colourAt,decks,facing:()=>facing,
    /** Where the maps that are being drawn will lie. */
    next:()=>stage<0?undefined:next,
    /** The height of the roof, the ground or the sea at a place. */
    groundAt:(at:V2)=>max(read(0,at),SEA),
    /** The height of the bridge or canopy over a place, or far below the ground. */
    deckAt:(at:V2)=>read(1,at),
    dispose(){
      for(const picture of pictures)picture.dispose()
      for(const map of maps){map.dispose();map.depthTexture.dispose()}
    },
  }
}
