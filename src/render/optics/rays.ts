import {Box3,InstancedMesh,Mesh,Object3D,Sphere,Vector3} from 'three'
import type {Node} from 'three/webgpu'
import {Break,If,Loop,abs,array,cross,dot,float,floor,fract,instancedArray,int,max,min,select,vec3,vec4} from 'three/tsl'
import {number} from '../gpu/nodes.js'
import {BRANCH,NAMES,SHAPE} from './tree.js'
import type {CasterCity} from './distance.js'
import {LEAF,NEEDLE,type Crowns,type Grown,type Heights,type Lump} from './lumps.js'
import {litRoots} from './rooms.js'
import {piecesOf} from './shapes.js'

type F=Node<'float'>
type V3=Node<'vec3'>
type V4=Node<'vec4'>
/** Triangles and branches at most. The first branches tie the houses together. */
const MOST=1_200_000,BRANCHES=768_000,TOP=2048
/** Metres from the eye at which a house comes in and goes out, and within which its light is wrong without it. */
const NEAR=120,FAR=190,CLOSE=45
/** Metres from one look at the houses to the next at most. No ride makes them in ten pictures. */
const STRIDE=12
/** A group of so many metres is no house. Its parts come and go with the eye, so each counts for itself. */
const WIDE=400
/** Numbers that go to the graphics card in one picture. */
const PART=400_000

/** Half the width of a crown as a share of the height of the tree, as in town/ground/shelter.ts, and the height of its middle. */
const CROWN=.27,MIDDLE=.63
const bare=new Set(['bush','grass','flower']),evergreen=new Set(['spruce','pine'])
export function crownsOf(tile:object):Crowns{
  if(!('plants' in tile)||!Array.isArray(tile.plants))return new Float32Array(0)
  return Float32Array.from((tile.plants as readonly (readonly [number,number,number,number,string])[]).filter(([,,,height,kind])=>height>3&&!bare.has(kind))
    .flatMap(([x,y,z,height,kind])=>[x,y+height*MIDDLE,z,Math.min(6.5,height*CROWN),evergreen.has(kind)?NEEDLE:LEAF]))
}
const heights=(tile:object|undefined):tile is Heights=>!!tile&&'h' in tile&&tile.h instanceof Int16Array
/** Gives out places in a row, and takes them back. */
export function createRoom(from:number,size:number){
  let free=[{at:from,size}]
  return {
    take(wanted:number){
      const gap=free.find(g=>g.size>=wanted)
      if(!gap)return
      const {at}=gap
      gap.at+=wanted
      gap.size-=wanted
      free=free.filter(g=>g.size)
      return at
    },
    give(at:number,size:number){
      free.push({at,size})
      free.sort((a,b)=>a.at-b.at)
      free=free.reduce<typeof free>((out,g)=>{
        const last=out.at(-1)
        if(last&&last.at+last.size===g.at)last.size+=g.size
        else out.push(g)
        return out
      },[])
    }}
}
const wide=({min,max}:Box3)=>Math.max(max.x-min.x,max.z-min.z)>WIDE
const blank=(from:object,box:Box3):Kept=>({from,box:box.clone(),count:0,many:0,first:-1,branch:-1,sent:0,linked:false})
interface Kept {from:object;box:Box3;grown?:Grown;count:number;many:number;first:number;branch:number;sent:number;linked:boolean;/** It is a lit hall. */hall?:boolean;/** It has nothing that could stop a ray. */empty?:boolean;/** All of it was hidden when it was asked for. */hidden?:boolean}

/** The triangles on the graphics card, and the walk through them. */
function plantTree(){
  const tree=instancedArray(BRANCHES*BRANCH,'vec4'),shapes=instancedArray(MOST*SHAPE,'vec4')
  /** The share of the light that a crown in leaf keeps. */
  const leaves=number(.65)
  const branches=tree.toReadOnly(),sides=shapes.toReadOnly()
  /** Metres to the first triangle that faces a ray, below `reach` if there is one, and its place in the list. A ray that starts inside a
   * wall leaves it, for the shapes here are a little plainer than what the picture shows. */
  const strike=(from:V3,way:V3,reach:F,luck:F)=>{
    const safe=(v:F)=>select(abs(v).lessThan(1e-7),1e-7,v),turned=vec3(1).div(vec3(safe(way.x),safe(way.y),safe(way.z))).toVar()
    const best=float(reach).toVar(),found=float(-1).toVar(),stack=array('float',32).toVar() as unknown as {element(i:Node<'int'>):F},deep=int(0).toVar(),at=float(0).toVar()
    const box=(low:V4,high:V4)=>{
      const a=low.xyz.sub(from).mul(turned).toVar(),b=high.xyz.sub(from).mul(turned).toVar(),near=min(a,b).toVar(),far=max(a,b).toVar()
      const enter=max(max(near.x,near.y),max(near.z,0)).toVar()
      return select(enter.lessThanEqual(min(min(far.x,far.y),min(far.z,best))),enter,1e9).toVar()
    }
    Loop(220,()=>{
      const back=int(0).toVar()
      If(at.lessThan(0),()=>{
        const name=at.negate().toVar(),first=floor(name.sub(1).div(NAMES)).toVar(),many=name.sub(first.mul(NAMES)).toVar()
        Loop({start:int(0),end:int(many),type:'int'},({i}:{i:Node<'int'>})=>{
          const row=int(first).add(i).mul(SHAPE).toVar(),a=sides.element(row).toVar(),u=sides.element(row.add(1)).xyz.toVar(),v=sides.element(row.add(2)).xyz.toVar()
          const h=cross(way,v).toVar(),det=dot(u,h).toVar(),s=from.sub(a.xyz).toVar(),q=cross(s,u).toVar(),f=float(1).div(det).toVar()
          const b=f.mul(dot(s,h)).toVar(),c=f.mul(dot(way,q)).toVar(),t=f.mul(dot(v,q)).toVar()
          const porous=a.w.lessThan(LEAF+.5).and(fract(luck.add(first.add(float(i)).mul(.618034))).greaterThan(select(a.w.lessThan(NEEDLE+.5),.8,leaves)))
          If(porous.not().and(det.greaterThan(1e-9)).and(b.greaterThanEqual(0)).and(c.greaterThanEqual(0)).and(b.add(c).lessThanEqual(1)).and(t.greaterThan(.001)).and(t.lessThan(best)),()=>{
            best.assign(t)
            found.assign(first.add(float(i)))
          })
        })
        back.assign(1)
      }).Else(()=>{
        const row=int(at).mul(BRANCH).toVar(),a=branches.element(row).toVar(),b=branches.element(row.add(1)).toVar()
        const one=box(a,b),two=box(branches.element(row.add(2)),branches.element(row.add(3)))
        const first=one.lessThanEqual(two)
        If(min(one,two).greaterThanEqual(1e8),()=>{back.assign(1)}).Else(()=>{
          If(max(one,two).lessThan(1e8),()=>{
            stack.element(deep).assign(select(first,b.w,a.w))
            deep.addAssign(1)
          })
          at.assign(select(first,a.w,b.w))
        })
      })
      If(back.greaterThan(0),()=>{
        If(deep.lessThanEqual(0),()=>{Break()})
        deep.subAssign(1)
        at.assign(stack.element(deep))
      })
    })
    return {metres:best,found}
  }
  /** The way a triangle faces towards a ray, and its colour, below 0 for the ground. */
  const shapeAt=(found:F,way:V3)=>{
    const row=int(found).mul(SHAPE).toVar(),a=sides.element(row).toVar(),flat=cross(sides.element(row.add(1)).xyz,sides.element(row.add(2)).xyz).normalize().toVar()
    const ink=a.w.toVar(),b=floor(ink.div(65536)).toVar(),g=floor(ink.sub(b.mul(65536)).div(256)).toVar(),c=vec3(ink.sub(b.mul(65536)).sub(g.mul(256)),g,b).div(255).toVar()
    return {normal:flat.mul(select(dot(flat,way).greaterThan(0),-1,1)).toVar(),paint:vec4(c.mul(c),ink)}
  }
  return {tree,shapes,leaves,strike,shapeAt}
}
let shared:ReturnType<typeof plantTree>|undefined
/** The one tree of the city, for the light and for the mirrors. It takes 70 MB, so only Ultra may ask for it. */
export const cityTree=()=>shared??=plantTree()

/** The triangles of the city around the eye, and what a ray meets among them. Each house has a tree of its own, grown by a worker,
 * and a small one ties them together. */
export function createRays(city:CasterCity){
  const own=cityTree(),{tree,shapes,leaves,strike,shapeAt}=own,rows=tree.value,corners=shapes.value,rowsArray=rows.array as Float32Array,cornersArray=corners.array as Float32Array
  const room={shapes:createRoom(0,MOST),branches:createRoom(TOP,BRANCHES-TOP)}
  const kept=new Map<string,Kept>(),boxes=new WeakMap<object,{box:Box3;parts:number}>(),state={count:0,houses:0,/** Is something still missing close by? */bare:true,/** Metres to the nearest thing that should be there and is not yet. */whole:0,/** Do all lit rooms close by have their walls? */walled:false},ball=new Sphere()
  /** Where the eye was at the last look at the houses. */
  const looked=new Vector3(Infinity)
  /** What was in the hands of a worker that failed. */
  const failed=new Set<string>()
  let worker:Worker|undefined,busy=0,tick=0,settled=false
  function write(to:typeof rows,array:Float32Array,at:number,count:number){
    to.addUpdateRange(at,count)
    to.needsUpdate=true
    return array.subarray(at,at+count)
  }
  function boxOf(root:Object3D){
    const parts=root.children.length,known=boxes.get(root)
    if(known&&(known.parts===parts||wide(known.box)))return known.box
    const box=new Box3()
    root.traverse(o=>{
      if(!(o instanceof Mesh))return
      const own=o instanceof InstancedMesh?o:o.geometry
      if(!own.boundingSphere)own.computeBoundingSphere()
      box.union(ball.copy(own.boundingSphere!).applyMatrix4(o.matrixWorld).getBoundingBox(new Box3()))
    })
    boxes.set(root,{box,parts})
    return box
  }
  function* housesOf(root:Object3D):Generator<Object3D>{
    for(const child of root.children)if(child.visible&&!litRoots().has(child)){
      if(child instanceof Mesh||!wide(boxOf(child)))yield child
      else yield* housesOf(child)
    }
  }
  /** Ties together what is on the graphics card. */
  function tie(){
    const all=[...kept.values()].filter(k=>k.linked),out=write(rows,rowsArray,0,Math.max(1,kept.size)*BRANCH*4)
    let used=0
    const grow=(list:Kept[]):number=>{
      if(list.length===1)return list[0].branch
      const own=used++,box=list.reduce((b,k)=>b.union(k.box),new Box3()),size=box.getSize(new Vector3()),axis=size.x>size.z?'x':'z'
      const middle=(k:Kept)=>k.box.min[axis]+k.box.max[axis],sorted=list.toSorted((a,b)=>middle(a)-middle(b)),half=sorted.length>>1
      ;[sorted.slice(0,half),sorted.slice(half)].forEach((side,i)=>{
        const inner=side.reduce((b,k)=>b.union(k.box),new Box3()),o=own*BRANCH*4+i*8
        inner.min.toArray(out,o)
        inner.max.toArray(out,o+4)
        out[own*BRANCH*4+3+i*4]=grow(side)
      })
      return own
    }
    out.fill(1e9,0,16)
    out[3]=out[7]=0
    if(all.length===1){
      all[0].box.min.toArray(out,0)
      all[0].box.max.toArray(out,4)
      out[3]=all[0].branch
    }else if(all.length)grow(all)
    Object.assign(state,{houses:all.length,count:all.reduce((n,k)=>n+k.count,0)})
  }
  function drop(name:string,{count,many,first,branch,linked}:Kept){
    kept.delete(name)
    if(first>=0){
      room.shapes.give(first,count)
      room.branches.give(branch,many)
    }
    return linked
  }
  /** Metres from the eye. The hall around it comes before every house. */
  const metresTo=({box,hall}:Kept,eye:Vector3)=>box.isEmpty()?Infinity:box.distanceToPoint(eye)||(hall?-1:0)
  const halls=()=>[...litRoots()].filter(room=>room.visible&&room.parent?.visible)
  /** Do all lit halls close by have their walls on the card? */
  const walled=(eye:Vector3)=>halls().every(room=>{
    const k=kept.get(room.uuid),box=boxOf(room)
    return k?.linked||k?.empty||box.isEmpty()||box.distanceToPoint(eye)>=CLOSE
  })
  /** Sends a part of what has arrived. */
  function send(eye:Vector3){
    let left=PART,news=false,waits=false
    // What is half sent goes on, then the nearest. In the order of their coming, a house far off that found no room kept the hall around the eye out for good.
    const due=[...kept.values()].filter(k=>k.grown&&!k.linked).sort((a,b)=>Number(b.first>=0)-Number(a.first>=0)||metresTo(a,eye)-metresTo(b,eye))
    for(const k of due){
      const {grown}=k
      if(!grown||left<=0)continue
      if(k.first<0){
        // A hall is a third of all there is room for. While it waits, no small house may take the gaps that open for it.
        if(waits)continue
        k.count=grown.count
        k.many=grown.rows.length/16
        const first=room.shapes.take(k.count),branch=first===undefined?undefined:room.branches.take(k.many)
        if(first===undefined||branch===undefined){
          if(first!==undefined)room.shapes.give(first,k.count)
          // What is close counts more. The farthest of the others makes room, and comes back when the eye does.
          const [name,last]=[...kept].filter(([,o])=>o.linked).reduce((a,b)=>metresTo(b[1],eye)>metresTo(a[1],eye)?b:a,['',k])
          if(last!==k)news=drop(name,last)||news
          waits=true
          continue
        }
        k.first=first
        k.branch=branch
        const {rows:r}=grown
        for(let o=0;o<r.length;o+=16)for(const n of [o+3,o+7])r[n]=r[n]<0?r[n]-first*NAMES:r[n]+branch
      }
      const {rows:r,shapes:s}=grown,total=r.length+s.length
      while(left>0&&k.sent<total){
        const inRows=k.sent<r.length,from=inRows?r:s,at=inRows?k.sent:k.sent-r.length,n=Math.min(left,from.length-at)
        write(inRows?rows:corners,inRows?rowsArray:cornersArray,(inRows?k.branch*16:k.first*SHAPE*4)+at,n).set(from.subarray(at,at+n))
        k.sent+=n
        left-=n
      }
      if(k.sent===total){
        k.linked=news=true
        k.grown=undefined
        k.box.min.fromArray(grown.low)
        k.box.max.fromArray(grown.high)
      }
    }
    return news
  }
  /** Brings the houses around the eye, a few at a time. Says whether all of them are there. `deep` below the street only stations come, and the houses above stay as they are. */
  function follow(eye:Vector3,deep=false){
    let news=send(eye)
    // One jump may lead into a hall whose walls are not there yet. Ten pictures later its ceiling had the blue of the night sky, which came in where the floor should be.
    const before=state.walled
    state.walled=walled(eye)
    // After a jump all of it is about another place. Trusted for even one picture, panes and lacquer find only sky.
    const moved=!(eye.distanceToSquared(looked)<STRIDE**2)
    if(tick++%10&&settled&&!moved&&(state.walled||!before))return settled&&!news
    looked.copy(eye)
    const wanted:{name:string;from:object;box:Box3;far:number;hall?:boolean;lump:()=>Lump}[]=[]
    if(!deep)for(const root of [city.layers.buildings,city.layers.bridges,city.layers.landmarks])if(root instanceof Object3D&&root.visible)for(const child of housesOf(root)){
      const box=boxOf(child),name=child.uuid
      wanted.push({name,from:child,box,far:box.isEmpty()?Infinity:box.distanceToPoint(eye),lump:()=>({name,pieces:piecesOf(child,litRoots())})})
    }
    for(const room of halls()){
      const box=boxOf(room),name=room.uuid,far=box.isEmpty()?Infinity:box.distanceToPoint(eye)
      // The room around the eye comes before the houses.
      wanted.push({name,from:room,hall:true,box,far:far||-1,lump:()=>({name,pieces:piecesOf(room,litRoots(),true)})})
    }
    if(!deep)for(const [key,{tile}] of city.active)if(heights(tile)){
      const {x,z,h}=tile,box=new Box3(new Vector3(x,eye.y,z),new Vector3(x+192,eye.y,z+192)),name='ground '+key
      wanted.push({name,from:tile,box,far:box.distanceToPoint(eye),lump:()=>({name,ground:{x,z,h},crowns:crownsOf(tile)})})
    }
    const byName=new Map(wanted.map(w=>[w.name,w]))
    for(const [name,k] of kept){
      const now=byName.get(name)
      // A house can come with its walls still hidden. Once counted as empty, it was missing for as long as the eye stayed near.
      const shown=k.hidden&&now&&now.far<NEAR&&piecesOf(k.from as Object3D,litRoots(),now.hall).length>0
      if(shown||(now?now.from!==k.from||now.far>FAR:!deep))news=drop(name,k)||news
    }
    const missing=wanted.filter(w=>w.far<NEAR&&!kept.has(w.name)).sort((a,b)=>a.far-b.far)
    for(const {name,from,box,hall,lump} of missing){
      if(busy>=2||kept.size>=TOP)break
      const work=lump()
      if('pieces' in work&&!work.pieces.length){
        kept.set(name,{...blank(from,box),empty:true,hidden:true})
        continue
      }
      worker??=start()
      busy++
      kept.set(name,{...blank(from,box),hall})
      worker.postMessage(work)
    }
    if(news)tie()
    state.whole=wanted.reduce((least,{name,far})=>{const k=kept.get(name);return far>=NEAR||k?.linked||k?.empty?least:Math.min(least,Math.max(0,far))},Infinity)
    state.bare=state.whole<CLOSE
    state.walled=walled(eye)
    settled=!missing.length&&!busy&&![...kept.values()].some(k=>k.grown&&!k.linked)
    return settled
  }
  function start(){
    const own=new Worker(new URL('./shapes-worker.js',import.meta.url),{type:'module',name:'RC light'})
    own.onmessage=({data}:MessageEvent<Grown>)=>{
      busy--
      const k=kept.get(data.name)
      if(!k)return
      if(data.count)k.grown=data
      else k.empty=true
    }
    own.onerror=event=>{
      event.preventDefault()
      busy=0
      own.terminate()
      worker=undefined
      // What it had in hand is asked for again, once. Left waiting, those houses were missing for the rest of the ride.
      for(const [name,k] of [...kept])if(!k.grown&&!k.linked&&!k.empty){
        if(failed.has(name))k.empty=true
        else{failed.add(name);kept.delete(name)}
      }
      settled=false
    }
    return own
  }
  return {follow,leaves,strike,shapeAt,state,rows:rowsArray,shapes:cornersArray,dispose(){worker?.terminate();if(shared===own)shared=undefined;for(const store of [tree,shapes])(store.value as unknown as {dispose?():void}).dispose?.()}}
}
export type Rays=ReturnType<typeof createRays>
