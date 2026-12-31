import {BufferGeometry,InstancedMesh,Mesh,Sphere,type Material,type Object3D,type Vector3} from 'three'
import type {Grown,Lump,Piece} from '../optics/lumps.js'
import {pieceOf} from '../optics/shapes.js'
import {BRANCH,NAMES,SHAPE} from '../optics/tree.js'
import {crownsOf} from '../optics/rays.js'
import {litRoots} from '../optics/rooms.js'
import {complete,type Work} from '../../core/works.js'

/** Metres to the last house whose shape counts, and the share of its distance that anything has to be large. */
const REACH=420,LEAST=.006
/** Metres along a side of a square whose small things share one tree. */
const SQUARE=48
/** Triangles and branches that find room. */
const MOST=2_400_000,TOP=2048
const ball=new Sphere()
/** A square of the city's ground, 192 m along a side, from its corner at `x` and `z`. */
export interface Patch {key:string;x:number;z:number;h:Int16Array<ArrayBuffer>}

/** Only the card knows where leaves, blades and people are, and the dome of the sky, which goes along with the eye there. In the buffer it stays
 * over the middle of the city and would keep the sun from every place outside. Nobody sees what writes no colour.
 * Paint on a road lies on what is there already. Above its own snow it left dark bars. */
export const hidden=(m:Material)=>'positionNode' in m&&!!m.positionNode||'vertexNode' in m&&!!m.vertexNode||!m.colorWrite||m.polygonOffset||'translucent' in m||m.userData.unsolid===true

/** Somebody who stands, walks or sits. The card alone knows the true shape. */
export interface Body {x:number;y:number;z:number;yaw:number;pose?:string}
/** Metres to the last person who darkens the ground, and corners around a body. */
const CLOSE=60,ROUND=8
/** Legs, coat and head as rings with a middle, half a width and half a depth, a little inside the clothes, so that no light from a sleeve ends in its own body. */
const STANDS=[[[-.1,.02,.055,.09],[-.1,.42,.05,.055],[-.09,.86,.07,.075]],[[.1,.02,.055,.09],[.1,.42,.05,.055],[.09,.86,.07,.075]],[[0,.8,.13,.09],[0,1.15,.13,.085],[0,1.42,.16,.085],[0,1.5,.05,.05]],[[0,1.5,.04,.05],[0,1.6,.065,.08],[0,1.7,.045,.055]]]
const cloth=[.07,.07,.08] as const
/** Simple bodies for the people nearby, which only the later rays meet. */
export function bodiesOf(people:Iterable<Body>,eye:Vector3):Lump|undefined{
  const corners:number[]=[],index:number[]=[],places:number[]=[]
  for(const {x,y,z,yaw,pose} of people){
    // Whoever sits is on a bench or in a vehicle that already darkens the ground.
    if(pose==='sit'||Math.hypot(x-eye.x,z-eye.z)>CLOSE)continue
    const c=Math.cos(yaw),s=Math.sin(yaw)
    places.push(c,0,-s,0,0,1,0,0,s,0,c,0,x,y,z,1)
  }
  if(!places.length)return
  for(const part of STANDS)part.forEach(([x,y,wide,deep],k)=>{
    const from=corners.length/3
    for(let i=0;i<ROUND;i++){
      const a=i/ROUND*Math.PI*2
      corners.push(x+Math.sin(a)*wide,y,Math.cos(a)*deep)
      if(k){
        const j=(i+1)%ROUND,below=from-ROUND
        index.push(below+i,below+j,from+j,below+i,from+j,from+i)
      }
      if(k===part.length-1&&i>1)index.push(from,from+i-1,from+i)
    }
  })
  return {name:'people',pieces:[{at:{array:new Float32Array(corners),stride:3,offset:0,scale:1},index:new Uint16Array(index),first:0,end:index.length,both:false,places:new Float32Array(places),
    tints:Float32Array.from({length:places.length/16*3},(_,i)=>cloth[i%3])}]}
}

interface Heap {name:string;pieces:Piece[];near:number}
/** What stands around the eye as lumps for the workers, the nearest first. It goes on a little at a time. */
export function* lumpsAround(scene:Object3D,tiles:Iterable<Patch>,eye:Vector3):Work<Lump[]>{
  const heaps=new Map<string,Heap>(),grounds:{lump:Lump;near:number}[]=[]
  let seen=0
  const visit=function*(o:Object3D,housed=false):Generator<undefined>{
    if(!o.visible||o.userData.unsolid)return
    // A tram keeps its other bodies without a layer: open doors beside shut ones, and the plain shape for afar, a hand before the near one.
    if((o.layers.mask||o.userData.rays)&&o instanceof Mesh&&o.geometry instanceof BufferGeometry&&!Array.isArray(o.material)&&!hidden(o.material as Material)){
      const own:{boundingSphere:Sphere|null;computeBoundingSphere():void}=o instanceof InstancedMesh?o:o.geometry
      if(!own.boundingSphere)own.computeBoundingSphere()
      const {center,radius}=ball.copy(own.boundingSphere!).applyMatrix4(o.matrixWorld),far=Math.max(0,center.distanceTo(eye)-radius)
      if(far<REACH&&radius>far*LEAST&&radius<5000){
        const piece=pieceOf(o,housed)
        if(piece){
          const name=radius>SQUARE?o.uuid:`${Math.floor(center.x/SQUARE)} ${Math.floor(center.z/SQUARE)}`,heap=heaps.get(name)??{name,pieces:[],near:Infinity}
          heap.pieces.push(piece)
          heap.near=Math.min(heap.near,far)
          heaps.set(name,heap)
          if(++seen%40===0)yield
        }
      }
    }
    for(const child of o.children)yield* visit(child,housed||litRoots().has(child))
  }
  yield* visit(scene)
  for(const tile of tiles){
    const {x,z,h}=tile,near=Math.hypot(Math.max(x-eye.x,0,eye.x-x-192),Math.max(z-eye.z,0,eye.z-z-192))
    if(near<REACH*2)grounds.push({near,lump:{name:'ground '+tile.key,ground:{x,z,h},crowns:crownsOf(tile)}})
  }
  return [...grounds,...[...heaps.values()].map(({name,pieces,near})=>({near,lump:{name,pieces}}))].sort((a,b)=>a.near-b.near).map(({lump})=>lump)
}
export const allAround=(...of:Parameters<typeof lumpsAround>)=>complete(lumpsAround(...of))

/** All trees in one list, tied together by a small one at its start. */
export function joinTrees(grown:readonly Grown[]){
  const kept:Grown[]=[]
  let count=0,many=TOP
  for(const g of grown)if(g.count&&count+g.count<=MOST&&kept.length<TOP-1){kept.push(g);count+=g.count;many+=g.rows.length/(BRANCH*4)}
  const rows=new Float32Array(many*BRANCH*4),shapes=new Float32Array(Math.max(1,count)*SHAPE*4),leaves:{low:readonly number[];high:readonly number[];at:number}[]=[]
  let first=0,branch=TOP
  for(const {rows:r,shapes:s,low,high,count} of kept){
    const start=branch*BRANCH*4
    rows.set(r,start)
    for(let o=0;o<r.length;o+=16)for(const n of [o+3,o+7])rows[start+n]=r[n]<0?r[n]-first*NAMES:r[n]+branch
    shapes.set(s,first*SHAPE*4)
    leaves.push({low,high,at:branch})
    first+=count
    branch+=r.length/(BRANCH*4)
  }
  rows.fill(1e9,0,16)
  rows[3]=rows[7]=0
  let used=0
  type Leaf=typeof leaves[number]
  const box=(list:readonly Leaf[])=>({low:[0,1,2].map(k=>Math.min(...list.map(l=>l.low[k]))),high:[0,1,2].map(k=>Math.max(...list.map(l=>l.high[k])))})
  const grow=(list:readonly Leaf[]):number=>{
    if(list.length===1)return list[0].at
    const own=used++,{low,high}=box(list),k=high[0]-low[0]>high[2]-low[2]?0:2,sorted=list.toSorted((a,b)=>a.low[k]+a.high[k]-b.low[k]-b.high[k]),half=sorted.length>>1
    ;[sorted.slice(0,half),sorted.slice(half)].forEach((side,i)=>{
      const inner=box(side),o=own*BRANCH*4+i*8
      rows.set(inner.low,o)
      rows.set(inner.high,o+4)
      rows[own*BRANCH*4+3+i*4]=grow(side)
    })
    return own
  }
  if(leaves.length===1){
    rows.set(leaves[0].low,0)
    rows.set(leaves[0].high,4)
    rows[3]=leaves[0].at
  }else if(leaves.length)grow(leaves)
  return {rows,shapes,count,lumps:kept.length}
}
