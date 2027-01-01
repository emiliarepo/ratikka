import {Box3,BufferGeometry,InstancedMesh,Mesh,Sphere,type Material,type Object3D,type Vector3} from 'three'
import type {Grown,Lump,Piece} from '../optics/lumps.js'
import {pieceOf} from '../optics/shapes.js'
import {BRANCH,NAMES,SHAPE,growTree,leafOf} from '../optics/tree.js'
import {crownsOf} from '../optics/rays.js'
import {litRoots} from '../optics/rooms.js'
import {complete,type Work} from '../../core/works.js'
import {everybody} from '../bodies.js'

/** Metres to the last house whose shape counts, and the share of its distance that anything has to be large. */
const REACH=420,LEAST=.006
/** Metres along a side of a square whose small things share one tree. */
const SQUARE=48
/** Triangles that find room. */
const MOST=2_400_000
/** Branches of the small tree over all others. */
const TOP=16384
const ball=new Sphere(),box=new Box3()
/** A square of the city's ground, 192 m along a side, from its corner at `x` and `z`. */
export interface Patch {key:string;x:number;z:number;h:Int16Array<ArrayBuffer>}

/** Only the card knows where leaves, blades and people are, and the dome of the sky, which goes along with the eye there. In the buffer it stays
 * over the middle of the city and would keep the sun from every place outside. Nobody sees what writes no colour.
 * Paint on a road lies on what is there already. Above its own snow it left dark bars. */
export const hidden=(m:Material)=>'positionNode' in m&&!!m.positionNode||'vertexNode' in m&&!!m.vertexNode||!m.colorWrite||m.polygonOffset||'translucent' in m||m.userData.unsolid===true

/** Metres to the last person who darkens the ground. */
const CLOSE=60
/** The people drawn nearby, on the street, in a hall or in a train, just as they stand. A plain doll for each cut into the neck of whoever looked down, and it had no shoes to darken the floor. */
export function bodiesOf(scene:Object3D,eye:Vector3,lid=Infinity):Lump[]{
  return everybody(scene,eye,CLOSE,lid).map((piece,i)=>({name:'person '+i,pieces:[piece]}))
}

/** Whether all of a shape lies higher than that. */
function above(o:Mesh,lid:number){
  const own:{boundingBox:Box3|null;computeBoundingBox():void}=o instanceof InstancedMesh?o:o.geometry
  if(!own.boundingBox)own.computeBoundingBox()
  return box.copy(own.boundingBox!).applyMatrix4(o.matrixWorld).min.y>=lid
}
interface Heap {name:string;pieces:Piece[];near:number}
/** What stands around the eye as lumps for the workers, the nearest first. It goes on a little at a time. Far below the street, `lid` is its height: a ray that
 * finds a gap in the rock has nothing to look for among the houses up there. */
export function* lumpsAround(scene:Object3D,tiles:Iterable<Patch>,eye:Vector3,lid=Infinity):Work<Lump[]>{
  const heaps=new Map<string,Heap>(),grounds:{lump:Lump;near:number}[]=[]
  let seen=0
  const visit=function*(o:Object3D,housed=false):Generator<undefined>{
    if(!o.visible||o.userData.unsolid)return
    // A tram keeps its other bodies without a layer: open doors beside shut ones, and the plain shape for afar, a hand before the near one.
    if((o.layers.mask||o.userData.rays)&&o instanceof Mesh&&o.geometry instanceof BufferGeometry&&!Array.isArray(o.material)&&!hidden(o.material as Material)){
      const own:{boundingSphere:Sphere|null;computeBoundingSphere():void}=o instanceof InstancedMesh?o:o.geometry
      if(!own.boundingSphere)own.computeBoundingSphere()
      const {center,radius}=ball.copy(own.boundingSphere!).applyMatrix4(o.matrixWorld),far=Math.max(0,center.distanceTo(eye)-radius)
      if(far<REACH&&radius>far*LEAST&&radius<5000&&!(center.y+radius>=lid&&above(o,lid))){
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
  if(lid===Infinity)for(const tile of tiles){
    const {x,z,h}=tile,near=Math.hypot(Math.max(x-eye.x,0,eye.x-x-192),Math.max(z-eye.z,0,eye.z-z-192))
    if(near<REACH*2)grounds.push({near,lump:{name:'ground '+tile.key,ground:{x,z,h},crowns:crownsOf(tile)}})
  }
  return [...grounds,...[...heaps.values()].map(({name,pieces,near})=>({near,lump:{name,pieces}}))].sort((a,b)=>a.near-b.near).map(({lump})=>lump)
}
export const allAround=(...of:Parameters<typeof lumpsAround>)=>complete(lumpsAround(...of))

/** A branch or a leaf of any tree with the box around it. */
interface Bough {low:ArrayLike<number>;high:ArrayLike<number>;at:number;size:number}
const bough=(low:ArrayLike<number>,high:ArrayLike<number>,at:number):Bough=>{
  const [x,y,z]=[0,1,2].map(k=>high[k]-low[k])
  return {low,high,at,size:x*y+y*z+z*x}
}
/** All trees in one list, tied together by a small one at its start. The squares of a city overlap, as each reaches from its tunnels to its roofs. A ray
 * that had to leave through all of them met nobody who stood there, so the largest boxes are opened until the small tree is full. */
export function joinTrees(grown:readonly Grown[]){
  const kept:Grown[]=[]
  let count=0,many=TOP
  for(const g of grown)if(g.count&&count+g.count<=MOST&&kept.length<TOP-1){kept.push(g);count+=g.count;many+=g.rows.length/(BRANCH*4)}
  const rows=new Float32Array(many*BRANCH*4),shapes=new Float32Array(Math.max(1,count)*SHAPE*4)
  let first=0,branch=TOP
  // The largest stands first, and each is at least as large as those at twice its place.
  const heap:Bough[]=[],done:Bough[]=[]
  const push=(b:Bough)=>{
    let i=heap.push(b)-1
    while(i){
      const up=i-1>>1
      if(heap[up].size>=b.size)break
      heap[i]=heap[up]
      i=up
    }
    heap[i]=b
  }
  const pop=()=>{
    const top=heap[0],last=heap.pop()!
    let i=0
    for(let next=1;next<heap.length;next=2*i+1){
      if(next+1<heap.length&&heap[next+1].size>heap[next].size)next++
      if(heap[next].size<=last.size)break
      heap[i]=heap[next]
      i=next
    }
    if(heap.length)heap[i]=last
    return top
  }
  for(const {rows:r,shapes:s,low,high,count} of kept){
    const start=branch*BRANCH*4
    rows.set(r,start)
    for(let o=0;o<r.length;o+=16)for(const n of [o+3,o+7])rows[start+n]=r[n]<0?r[n]-first*NAMES:r[n]+branch
    shapes.set(s,first*SHAPE*4)
    push(bough(low,high,branch))
    first+=count
    branch+=r.length/(BRANCH*4)
  }
  while(heap.length&&heap.length+done.length<TOP-1){
    const one=pop()
    if(one.at<0){done.push(one);continue}
    for(const o of [one.at*BRANCH*4,one.at*BRANCH*4+8]){
      // A tree of a single leaf has a second side that no ray can reach.
      if(rows[o]<1e8)push(bough(rows.slice(o,o+3),rows.slice(o+4,o+7),rows[one.at*BRANCH*4+(o%16?7:3)]))
    }
  }
  const all=[...done,...heap]
  rows.fill(1e9,0,16)
  rows[3]=rows[7]=0
  if(all.length){
    const corners=new Float32Array(all.length*9)
    all.forEach(({low,high},i)=>{for(let k=0;k<3;k++){corners[i*9+k]=corners[i*9+6+k]=low[k];corners[i*9+3+k]=high[k]}})
    const top=growTree(corners,all.length,1)
    for(let o=3;o<top.rows.length;o+=4)if(o%16<8&&top.rows[o]<0)top.rows[o]=all[top.order[leafOf(top.rows[o]).first]].at
    rows.set(top.rows)
  }
  return {rows,shapes,count,lumps:kept.length}
}
