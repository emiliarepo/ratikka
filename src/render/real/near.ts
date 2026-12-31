import {BufferGeometry,InstancedMesh,Mesh,Sphere,type Material,type Object3D,type Vector3} from 'three'
import type {Tile} from '../../town/ground/spatial.js'
import type {Grown,Lump,Piece} from '../optics/lumps.js'
import {pieceOf} from '../optics/shapes.js'
import {BRANCH,NAMES,SHAPE} from '../optics/tree.js'
import {crownsOf} from '../optics/rays.js'
import {complete,type Work} from '../../core/works.js'

/** Metres to the last house whose shape counts, and the share of its distance that anything has to be large. */
const REACH=420,LEAST=.006
/** Metres along a side of a square whose small things share one tree. */
const SQUARE=48
/** Triangles and branches that find room. */
const MOST=2_400_000,TOP=2048
const ball=new Sphere()

/** Only the card knows where leaves, blades and people are. */
const hidden=(m:Material)=>'positionNode' in m&&!!m.positionNode||'translucent' in m||m.userData.unsolid===true

interface Heap {name:string;pieces:Piece[];near:number}
/** What stands around the eye as lumps for the workers, the nearest first. It goes on a little at a time. */
export function* lumpsAround(scene:Object3D,tiles:Iterable<Tile>,eye:Vector3):Work<Lump[]>{
  const heaps=new Map<string,Heap>(),grounds:{lump:Lump;near:number}[]=[]
  let seen=0
  const visit=function*(o:Object3D):Generator<undefined>{
    if(!o.visible||o.userData.unsolid)return
    if(o instanceof Mesh&&o.geometry instanceof BufferGeometry&&!Array.isArray(o.material)&&!hidden(o.material as Material)){
      const own:{boundingSphere:Sphere|null;computeBoundingSphere():void}=o instanceof InstancedMesh?o:o.geometry
      if(!own.boundingSphere)own.computeBoundingSphere()
      const {center,radius}=ball.copy(own.boundingSphere!).applyMatrix4(o.matrixWorld),far=Math.max(0,center.distanceTo(eye)-radius)
      if(far<REACH&&radius>far*LEAST&&radius<5000){
        const piece=pieceOf(o)
        if(piece){
          const name=radius>SQUARE?o.uuid:`${Math.floor(center.x/SQUARE)} ${Math.floor(center.z/SQUARE)}`,heap=heaps.get(name)??{name,pieces:[],near:Infinity}
          heap.pieces.push(piece)
          heap.near=Math.min(heap.near,far)
          heaps.set(name,heap)
          if(++seen%40===0)yield
        }
      }
    }
    for(const child of o.children)yield* visit(child)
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
    for(let o=0;o<r.length;o+=16)for(const n of [o+3,o+7])r[n]=r[n]<0?r[n]-first*NAMES:r[n]+branch
    rows.set(r,branch*BRANCH*4)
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
