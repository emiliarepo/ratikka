import {DataTexture,FloatType,NearestFilter,RGBAFormat,type Texture} from 'three'
import type {Node} from 'three/webgpu'
import {exp,float,floor,ivec2,max,mix,select,smoothstep,texture} from 'three/tsl'
import {pair} from '../gpu/nodes.js'
import {rutAt} from '../materials.js'
import {standing} from '../rainlight/shaders.js'
import {HOLDS,type Bed} from './field.js'
import {filled} from './onset.js'

type F=Node<'float'>
type V2=Node<'vec2'>
type V4=Node<'vec4'>
/** The lattice of ground/lie.ts. */
export interface Lying {shape:Float32Array;holds:Float32Array;west:number;north:number}
/** Metres from the axis of a track to the middle of the groove. */
const GROOVE=.484
/** Metres that a wheel rut, a groove and a grate lie below the street. */
const RUT=.006,DEEP=.008,GRATE=.012
/** How many times the rain that falls beside a kerb comes to it from the street further up. */
const FEED=5
/** Noise at `.293` texels to the metre from which on a place has sunk, and by how many metres. Elsewhere asphalt is even to some millimetres. */
const SUNK=[.66,.86] as const,DIP=.04,EVEN=.014

/** The ground below the water, on the graphics card: the lattice, and on it all that is finer than its half metre. */
export function createBed(noise:Texture,side:number,step:number){
  const picture=(data:Float32Array)=>{
    const map=new DataTexture(data,side,side,RGBAFormat,FloatType)
    map.minFilter=map.magFilter=NearestFilter
    return map
  }
  const maps=[picture(new Float32Array(side*side*4)),picture(new Float32Array(side*side*4))],nodes=maps.map(map=>texture(map)),corner=pair()
  const grains=texture(noise),grain=(p:V2,scale:number)=>grains.sample(p.mul(scale/256)).level(float(0)).x as unknown as F
  const lies=(p:V2)=>{
    const at=p.div(step).sub(corner).clamp(0,side-1.001).toVar(),cell=floor(at).toVar(),f=at.sub(cell).toVar()
    const read=(node:(typeof nodes)[number])=>{const one=(x:number,y:number)=>node.load(ivec2(cell).add(ivec2(x,y))) as unknown as V4;return mix(mix(one(0,0),one(1,0),f.x),mix(one(0,1),one(1,1),f.x),f.y).toVar() as unknown as V4}
    return [read(nodes[0]),read(nodes[1])] as const
  }
  /** How far a place lies below the even street, by the same noise that has the painted puddles. Those have a fine grain too, as small as a cell of the water.
   * In here it made pits of a single cell all over an even road, and each filled and shone as a pale star. */
  const hollow=(p:V2)=>{
    const patina=grain(p,.293).toVar(),low=standing({patina,scatter:grain(p,.049),speck:float(.5)},.14).mul(EVEN).add(smoothstep(...SUNK,patina).mul(DIP))
    return low.add(rutAt(p).r.mul(RUT))
  }
  const bed:Bed={
    at(p){
      const [shape,holds]=lies(p),raised=smoothstep(-.04,.04,shape.y).mul(shape.z).toVar()
      const groove=smoothstep(.1,.05,holds.y.sub(GROOVE).abs()),grate=holds.z
      // Every street has more ways out for its water than the map has drains.
      const kerb=exp(shape.y.add(.25).div(.3).pow2().negate()).toVar(),gutter=kerb.mul(.011)
      // And the grids see 19 m of a street only. What runs along the kerb comes from much further up, as if it rained more there.
      const feed=kerb.mul(smoothstep(.02,.08,shape.z)).mul(holds.x.lessThan(.5).select(FEED,0))
      const finer=raised.sub(hollow(p)).sub(groove.mul(DEEP)).sub(grate.mul(GRATE)).toVar()
      return {height:shape.x.add(finer),unseen:shape.w.add(finer),drinks:holds.x.sub(feed),drain:grate.mul(2.5).add(gutter)}
    },
    start(p){
      const [shape,holds]=lies(p),gutter=smoothstep(-.7,-.1,shape.y).mul(smoothstep(-.02,.02,shape.y).oneMinus()).mul(shape.z.mul(9).min(1))
      const stands=max(smoothstep(...SUNK,grain(p,.293)).mul(DIP*.4),gutter.mul(.007)).add(select(holds.y.sub(GROOVE).abs().lessThan(.07),DEEP*.8,0))
      return stands.add(HOLDS).mul(filled).mul(holds.x.oneMinus().max(0))
    }
  }
  return {bed,
    lay({shape,holds,west,north}:Lying){
      for(const [i,data] of [shape,holds].entries()){(maps[i].image.data as Float32Array).set(data);maps[i].needsUpdate=true}
      corner.value.set(west,north)
    },
    dispose(){for(const map of maps)map.dispose()}
  }
}
