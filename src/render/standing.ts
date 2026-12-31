import {DataTexture,FloatType,NearestFilter,RGBAFormat,RGFormat,Vector3,type BufferGeometry,type InstancedMesh,type Material,type Mesh} from 'three'
import {NodeMaterial,type Node,type NodeBuilder} from 'three/webgpu'
import {If,abs,attribute,float,floor,int,ivec2,max,mix,modelWorldMatrix,modelWorldMatrixInverse,positionLocal,property,referenceAttribute,select,smoothstep,texture,uniform,varyingProperty,vec2,vec3,vec4} from 'three/tsl'
import {initialLevel} from './levels.js'
import {number,pair} from './gpu/nodes.js'

type F=Node<'float'>
type V2=Node<'vec2'>
type V3=Node<'vec3'>
type V4=Node<'vec4'>
/** Whether houses can go back through their years. Phones and the lighter steps never look anything up. The step is known only after all files are read. */
export const ages=()=>initialLevel.passes>1&&!initialLevel.compact
/** Tiles to each side of the table and of the map of plots before both begin anew, and metres to a tile. */
export const TILES=16,AROUND=8,SIZE=192,SIDE=AROUND*SIZE
/** Where a tile has its houses in the table. */
export const slotOf=(i:number,k:number)=>(k&TILES-1)*TILES+(i&TILES-1)

const blank=(format:typeof RGBAFormat|typeof RGFormat,float=false)=>{
  const map=float?new DataTexture(new Float32Array(4),1,1,format,FloatType):new DataTexture(new Uint8Array(4),1,1,format)
  map.minFilter=map.magFilter=NearestFilter
  map.needsUpdate=true
  return map
}
export const nothing={houses:blank(RGBAFormat,true),plots:blank(RGFormat)}
/** What of each house stands now: the height at which it is cut, metres to a storey, how far the wood has come back to its plot, and how much of it is built. */
export const houses=texture(nothing.houses),
/** The house on each metre of ground around the eye, and of the strip before its walls. */
  plots=texture(nothing.plots)
houses.mergeable=plots.mergeable=false
/** Whether time runs, the middle of the map of plots, and the year. */
export const running=number(),middle=pair(),now=number(2026)
/** How much of a far house stands, from 0 to 1, by a number of its own from 0 to 1. Nobody can tell such a house from another and no year is known here, so
 * they go at an even pace. */
export const stillThere=(seed:F):F=>ages()?select(running.lessThan(.5),1,smoothstep(0,12,now.sub(seed.mul(120).add(1862)))) as unknown as F:float(1)
/** The slot of the tile that a wall belongs to, and what becomes of the thing: 0 goes with the house whose plot it stands on, below 0 it stays as everything does that nobody marked,
 * and above it is the year in which its kind came to the city. The third is the year in which those parts of a landmark go that stand on no plot, or 0. */
const own=uniform(new Vector3(),'vec3').onObjectUpdate(({object},self)=>
  (self as unknown as {value:Vector3}).value.set(((object as Mesh|null)?.material as {slot?:number}|undefined)?.slot??0,(object?.userData.fate as number|undefined)??-1,(object?.userData.built as number|undefined)??0))

/** The last number of a house. Those above it are for trees in the open. */
export const LAST=253
export const houseAt=(slot:F,index:F)=>houses.load(ivec2(int(index),int(slot))) as unknown as V4
/** The house at a place in metres, as its slot and its number there. The number 0 is no house. */
export function plotAt(p:V2){
  const cell=floor(p).toVar(),at=cell.sub(floor(cell.div(SIDE)).mul(SIDE)),two=(plots.load(ivec2(at)) as unknown as V4).mul(255).add(.5).floor().toVar()
  const off=abs(cell.sub(middle))
  return {slot:two.y,index:select(max(off.x,off.y).lessThan(SIDE/2-SIZE),two.x,0) as F}
}
/** The least storey of a house in metres, and what the next number stands for. */
const LOW=2.64,FINE=.021
/** The number of a house, and by how much the pattern of its wall climbs in a metre: not at all (0), by a metre (1), or by a storey of so many metres. */
export const plotNumber=(house:number,storey=0)=>house+256*(!storey?0:storey===1?1:Math.max(2,Math.min(127,2+Math.round((storey-LOW)/FINE))))
/** Which house a corner of a wall belongs to. It lies in the spare part of the packed normal. */
function plotOf(){
  const both=(attribute<'vec2'>('plot','vec2') as V2).y.mul(32767).add(.5).floor().toVar(),code=both.div(256).floor().toVar()
  return {slot:own.x as unknown as F,index:both.sub(code.mul(256)) as F,rate:select(code.lessThan(.5),0,select(code.lessThan(1.5),1,code.sub(2).mul(FINE).add(LOW).reciprocal())) as unknown as F}
}
/** How far a corner of a wall has come down, in the measure of its pattern. The windows of the storeys that are left stay where they are. */
export const fallen=property('float','fallen') as unknown as F
/** For the walls: the height at which this house ends now, and 1 while it is a building site. */
export const site=varyingProperty('vec2','buildingSite') as unknown as V2

/** Where a plant stands. Every mention of its own would bind four more of the sixteen lists that a corner can have, so all plants share this one. */
export const standing=referenceAttribute('instanceMatrix','mat4') as unknown as Node<'mat4'>
/** Below this lies what is gone. */
export const GONE=-80
/** Years over which all things of a kind go, and metres that they sink by until they are out of sight. */
const SPREAD=9,DEEP=16
/** The same metres for a landmark, spire and all. */
const TALL=95
/** Marks the materials of plants. They grow from their roots and are never cut. */
export const plants=<M extends Material>(material:M)=>Object.assign(material,{grows:true})
const grows=(m:unknown)=>!!(m as {grows?:boolean}|undefined)?.grows

/** Puts whatever stands higher than its house does now onto the cut. The walls end there, the roof comes down to be a floor, and shadows, mirrors and
 * traced light follow, since they all draw these corners. */
const {setupPosition}=NodeMaterial.prototype
NodeMaterial.prototype.setupPosition=function(this:NodeMaterial,builder:NodeBuilder){
  const place=setupPosition.call(this,builder),{geometry,camera,object}=builder as unknown as {geometry:BufferGeometry;camera?:unknown;object:InstancedMesh}
  if(!ages()||!camera||!geometry.hasAttribute('position'))return place
  // Three gives a corner its place where a shader first reads it. Inside a branch it would do so again after it, and undo the cut.
  const local=positionLocal.toVar()
  if(grows(this)||grows(object.material)){
    if(object.isInstancedMesh)If(running.greaterThan(0),()=>{
      const root=standing.mul(vec4(0,0,0,1)).xyz.toVar(),{slot,index}=plotAt(root.xz)
      If(index.greaterThan(0),()=>{positionLocal.assign(mix(root,local,houseAt(slot,index).z) as unknown as V3)})
    })
    return place
  }
  // Only walls read where they end. Anything else would hand on a seventeenth value to its pixels, and a card then draws nothing.
  const owned=geometry.hasAttribute('plot'),ends=!!(this as {ends?:boolean}).ends
  if(owned)fallen.assign(0)
  if(ends)site.assign(vec2(0))
  If(owned?running.greaterThan(0):running.greaterThan(0).and(own.y.greaterThanEqual(0)),()=>{
    const world=(modelWorldMatrix as unknown as Node<'mat4'>).mul(vec4(local,1)).xyz.toVar(),at=owned?plotOf():plotAt(world.xz),{slot,index}=at,down=float(0).toVar()
    // A tall thing would still stand out of the ground when it has sunk, so it is gone after that.
    If(own.y.greaterThan(0),()=>{const left=smoothstep(own.y.sub(SPREAD),own.y,now).toVar();down.assign(select(left.greaterThan(0),left.oneMinus().mul(DEEP),world.y.sub(GONE)))})
    // The eaves of a landmark reach over its plot, and from afar there is no plot at all. The numbers of the trees are no houses either.
    if(!owned)If(own.z.greaterThan(0).and(index.lessThan(.5).or(index.greaterThan(LAST+.5))),()=>{down.assign(smoothstep(own.z.sub(SPREAD),own.z,now).oneMinus().mul(TALL))})
    If(index.greaterThan(0),()=>{
      const house=houseAt(slot,index).toVar()
      down.assign(max(down,world.y.sub(house.x)))
      if('rate' in at){
        fallen.assign(down.mul(at.rate as F))
        if(ends)site.assign(vec2(house.x,select(house.w.greaterThan(0).and(house.w.lessThan(1)),float(1),float(0)) as unknown as F))
      }
    })
    positionLocal.subAssign((modelWorldMatrixInverse as unknown as Node<'mat4'>).mul(vec4(vec3(0,down,0),0)).xyz)
  })
  return place
}
